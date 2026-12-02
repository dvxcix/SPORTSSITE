-- Persist one event's buffered observations as sets, retaining every economic
-- transition in receipt order instead of executing a full SQL function per tick.
create or replace function public.record_bestbook_price_batch(p_owner uuid,p_frames jsonb) returns jsonb
language plpgsql security invoker set search_path=public,pg_temp set statement_timeout='18s' as $$
declare first_frame jsonb; last_frame jsonb; v_id text; v_prior bestbook_events%rowtype;
  v_changed integer;v_removed integer;v_observed integer;
begin
  if jsonb_typeof(p_frames) is distinct from 'array' or jsonb_array_length(p_frames) not between 1 and 256 or pg_column_size(p_frames)>4000000 then raise exception 'Invalid BestBook price batch'; end if;
  first_frame:=p_frames->0;last_frame:=p_frames->(jsonb_array_length(p_frames)-1);v_id:=first_frame->'event'->>'id';
  if exists(select 1 from (
    select f,lag((f->>'at')::timestamptz) over(order by ord) prior_at from jsonb_array_elements(p_frames) with ordinality frames(f,ord)
  ) frames where f->'event' is distinct from first_frame->'event' or (f->>'at')::timestamptz<prior_at
    or (f->>'at')::timestamptz>clock_timestamp() or (f->>'at')::timestamptz<clock_timestamp()-interval '5 minutes'
    or (f->>'seq')::bigint<0 or jsonb_typeof(f->'prices') is distinct from 'array' or jsonb_typeof(f->'removedPrices') is distinct from 'array'
    or jsonb_array_length(f->'prices')+jsonb_array_length(f->'removedPrices')>30000)
  then raise exception 'Invalid BestBook batch receipt order'; end if;
  select * into v_prior from bestbook_events where id=v_id for update;
  if v_prior.epoch=p_owner and v_prior.frame_at>(first_frame->>'at')::timestamptz then raise exception 'BestBook frame out of order'; end if;
  perform record_bestbook_frame(p_owner,last_frame->'event',(last_frame->>'seq')::bigint,(last_frame->>'at')::timestamptz,(last_frame->>'live')::boolean,'[]','[]',false);

  with frames as (
    select f,ord,(f->>'at')::timestamptz at from jsonb_array_elements(p_frames) with ordinality frames(f,ord)
  ), raw as (
    select ord,at,1 part,p,n from frames cross join lateral jsonb_array_elements(f->'prices') with ordinality prices(p,n)
    union all
    select ord,at,2,p,n from frames cross join lateral jsonb_array_elements(f->'removedPrices') with ordinality prices(p,n)
  ), dedup as (
    select distinct on(ord,part,p->>'line',p->>'book',p->>'side') ord,at,part,n,p->>'line' line_id,p->>'book' book,p->>'side' side,case when part=1 then p else null::jsonb end price
    from raw order by ord,part,p->>'line',p->>'book',p->>'side',n desc
  ), changes as materialized (
    select d.* from dedup d join bestbook_lines l on l.event_id=v_id and l.line_id=d.line_id
    where length(d.book) between 1 and 40 and d.side in ('yes','no')
  ), ordered as (
    select c.*,row_number() over w number,lag(price) over w previous
    from changes c window w as(partition by line_id,book,side order by ord,part,n)
  ), economic as (
    select o.* from ordered o join bestbook_lines l on l.event_id=v_id and l.line_id=o.line_id
    left join lateral(select p from jsonb_array_elements(l.payload->'prices') p where p->>'book'=o.book and p->>'side'=o.side limit 1) prior on o.number=1
    where (case when o.number=1 then prior.p else o.previous end)-ARRAY['since','book_ts','size'] is distinct from o.price-ARRAY['since','book_ts','size']
  ), history as (
    insert into bestbook_price_history(event_id,line_id,book,side,observed_at,payload)
      select v_id,line_id,book,side,at,price from economic order by ord,part,n
    returning line_id,observed_at,payload
  ), latest as (
    select distinct on(line_id,book,side) line_id,book,side,price from changes order by line_id,book,side,ord desc,part desc,n desc
  ), firsts as (
    select distinct on(line_id,book,side) line_id,book,side,price||jsonb_build_object('observed_at',at) price
    from changes where price is not null order by line_id,book,side,ord,part,n
  ), grouped as (
    select line_id,max(at) observed_at from changes group by line_id
  ), updated as (
    update bestbook_lines l set observed_at=g.observed_at,
      changed_at=coalesce((select max(h.observed_at) from history h where h.line_id=l.line_id),l.changed_at),
      payload=jsonb_set(l.payload,'{prices}',coalesce((select jsonb_agg(p) from (
        select p from jsonb_array_elements(l.payload->'prices') p where not exists(select 1 from latest t where t.line_id=l.line_id and t.book=p->>'book' and t.side=p->>'side')
        union all select t.price from latest t where t.line_id=l.line_id and t.price is not null
      ) prices),'[]')),
      opening_prices=l.opening_prices||coalesce((select jsonb_agg(f.price) from firsts f where f.line_id=l.line_id and not exists(select 1 from jsonb_array_elements(l.opening_prices) p where p->>'book'=f.book and p->>'side'=f.side)),'[]')
    from grouped g where l.event_id=v_id and l.line_id=g.line_id returning l.line_id
  ) select (select count(*) from history where payload is not null),(select count(*) from history where payload is null),(select count(*) from updated) into v_changed,v_removed,v_observed;
  return jsonb_build_object('changed',v_changed,'removed',v_removed,'observed',v_observed);
end $$;

-- A leased collector drains within 290 seconds. Keep the actual receipt time;
-- delayed writes remain stale until the healthy stream confirms them. Reuse
-- existing openings, reading historical first prices only for real relistings.
create or replace function public.record_bestbook_frame(
  p_owner uuid,p_event jsonb,p_seq bigint,p_received_at timestamptz,
  p_live boolean,p_lines jsonb,p_removed jsonb default '[]',p_complete boolean default false
) returns jsonb language plpgsql security invoker set search_path=public,pg_temp set statement_timeout='18s' as $$
declare
  v_id text:=p_event->>'id'; v_start timestamptz; v_prior bestbook_events%rowtype;
  v_count integer; v_changed integer:=0; v_removed integer:=0;
begin
  if not exists(select 1 from bestbook_stream_lease where singleton and owner=p_owner and expires_at>clock_timestamp()) then raise exception 'BestBook lease unavailable'; end if;
  if p_seq<0 or p_received_at>clock_timestamp() or p_received_at<clock_timestamp()-interval '5 minutes'
     or coalesce(length(v_id),0) not between 1 and 200
     or coalesce(p_event->>'league','') not in ('nba','nfl','cbb','cfb','nhl')
     or jsonb_typeof(p_lines) is distinct from 'array' or jsonb_array_length(p_lines)>15000
     or pg_column_size(p_lines)>25000000 or jsonb_typeof(p_removed) is distinct from 'array' or jsonb_array_length(p_removed)>15000
  then raise exception 'Invalid BestBook frame'; end if;
  if exists(select 1 from jsonb_array_elements(p_lines) l where l->>'event' is distinct from v_id or coalesce(length(l->>'id'),0) not between 1 and 400 or jsonb_typeof(l->'prices') is distinct from 'array' or jsonb_array_length(l->'prices')>100)
     or (select count(distinct l->>'id') from jsonb_array_elements(p_lines) l)<>jsonb_array_length(p_lines)
  then raise exception 'Invalid BestBook identities'; end if;
  v_start:=(p_event->>'start')::timestamptz;
  select * into v_prior from bestbook_events where id=v_id for update;
  if found then
    if v_prior.league<>p_event->>'league' or v_prior.game_date<>(p_event->>'date')::date
       or v_prior.payload->'away'->>'id' is distinct from p_event->'away'->>'id'
       or v_prior.payload->'home'->>'id' is distinct from p_event->'home'->>'id'
    then raise exception 'BestBook event identity changed'; end if;
    if v_prior.epoch=p_owner and v_prior.frame_at>p_received_at then raise exception 'BestBook frame out of order'; end if;
    v_start:=least(v_start,v_prior.start_at);
  end if;
  insert into bestbook_events(id,league,game_date,start_at,payload,received_at,live,epoch,seq,frame_at)
  values(v_id,p_event->>'league',(p_event->>'date')::date,v_start,p_event,p_received_at,p_live,p_owner,p_seq,p_received_at)
  on conflict(id) do update set start_at=excluded.start_at,payload=excluded.payload,
    received_at=greatest(bestbook_events.received_at,excluded.received_at),live=excluded.live,epoch=excluded.epoch,seq=excluded.seq,frame_at=excluded.frame_at;

  -- Record only line metadata here. Price history is independent per outcome.
  with incoming as (select l->>'id' as id,l as payload from jsonb_array_elements(p_lines) l)
  insert into bestbook_line_history(event_id,line_id,observed_at,epoch,seq,payload,opening_prices,first_observed_at)
    select v_id,i.id,p_received_at,p_owner,p_seq,i.payload-'prices','[]',
      coalesce(prior.first_observed_at,historical.first_observed_at,p_received_at)
    from incoming i left join bestbook_lines prior on prior.event_id=v_id and prior.line_id=i.id
    left join lateral (select h.first_observed_at from bestbook_line_history h where prior.line_id is null and h.event_id=v_id and h.line_id=i.id order by h.observed_at desc,h.id desc limit 1) historical on true
    where prior.payload-'prices' is distinct from i.payload-'prices';

  with incoming as (select l->>'id' as id,p as price from jsonb_array_elements(p_lines) l cross join lateral jsonb_array_elements(l->'prices') p)
  insert into bestbook_price_history(event_id,line_id,book,side,observed_at,payload)
    select v_id,i.id,i.price->>'book',i.price->>'side',p_received_at,i.price
    from incoming i left join bestbook_lines old on old.event_id=v_id and old.line_id=i.id
    left join lateral(select p as price from jsonb_array_elements(old.payload->'prices') p where p->>'book'=i.price->>'book' and p->>'side'=i.price->>'side' limit 1) prior on true
    where prior.price-ARRAY['since','book_ts','size'] is distinct from i.price-ARRAY['since','book_ts','size'];
  get diagnostics v_changed=row_count;

  -- A complete line payload proves the removal of one of its book outcomes.
  insert into bestbook_price_history(event_id,line_id,book,side,observed_at,payload)
    select v_id,old.line_id,p->>'book',p->>'side',p_received_at,null from bestbook_lines old
    cross join lateral jsonb_array_elements(old.payload->'prices') p
    join jsonb_array_elements(p_lines) incoming on incoming->>'id'=old.line_id
    where old.event_id=v_id and not exists(select 1 from jsonb_array_elements(incoming->'prices') current_price where current_price->>'book'=p->>'book' and current_price->>'side'=p->>'side');

  insert into bestbook_lines(event_id,line_id,payload,observed_at,changed_at,first_observed_at,opening_prices)
    select v_id,l->>'id',l,p_received_at,p_received_at,
      coalesce((select h.first_observed_at from bestbook_line_history h where h.event_id=v_id and h.line_id=l->>'id' order by h.observed_at desc,h.id desc limit 1),p_received_at),
      coalesce((select prior.opening_prices || coalesce((select jsonb_agg(p || jsonb_build_object('observed_at',p_received_at)) from jsonb_array_elements(l->'prices') p where not exists(select 1 from jsonb_array_elements(prior.opening_prices) first_price where first_price->>'book'=p->>'book' and first_price->>'side'=p->>'side')),'[]') from bestbook_lines prior where prior.event_id=v_id and prior.line_id=l->>'id'),(select jsonb_agg(first_price.payload || jsonb_build_object('observed_at',first_price.observed_at)) from (select distinct on(h.book,h.side) h.payload,h.observed_at from bestbook_price_history h where h.event_id=v_id and h.line_id=l->>'id' and h.payload is not null order by h.book,h.side,h.observed_at,h.id) first_price),l->'prices')
    from jsonb_array_elements(p_lines) l
  on conflict(event_id,line_id) do update set
    observed_at=excluded.observed_at,
    changed_at=case when exists(select 1 from bestbook_price_history h where h.event_id=v_id and h.line_id=excluded.line_id and h.observed_at=p_received_at) or bestbook_lines.payload-'prices' is distinct from excluded.payload-'prices' then excluded.changed_at else bestbook_lines.changed_at end,
    opening_prices=excluded.opening_prices,payload=excluded.payload;
  get diagnostics v_count=row_count;
  with deleted as (
    delete from bestbook_lines old where old.event_id=v_id and (
      exists(select 1 from jsonb_array_elements_text(p_removed) rid where rid=old.line_id)
      or p_complete and not exists(select 1 from jsonb_array_elements(p_lines) l where l->>'id'=old.line_id)
    ) returning *
  ), price_removed as (
    insert into bestbook_price_history(event_id,line_id,book,side,observed_at,payload)
      select v_id,d.line_id,p->>'book',p->>'side',p_received_at,null from deleted d cross join lateral jsonb_array_elements(d.payload->'prices') p returning id
  ) insert into bestbook_line_history(event_id,line_id,observed_at,epoch,seq,payload,opening_prices,first_observed_at)
    select v_id,line_id,p_received_at,p_owner,p_seq,null,'[]',first_observed_at from deleted;
  get diagnostics v_removed=row_count;
  return jsonb_build_object('observed',v_count,'changed',v_changed,'removed',v_removed);
end $$;

notify pgrst, 'reload schema';
