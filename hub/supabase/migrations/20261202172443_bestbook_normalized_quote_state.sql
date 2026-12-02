-- Current outcomes are small indexed rows. Frequent updates must not rewrite
-- large multi-book market JSON arrays. This copies existing observations with
-- their original times; it is not a new capture or historical backfill.
set local statement_timeout='120s';
set local work_mem='2MB';
create table public.bestbook_current_prices(
 event_id text not null references public.bestbook_events(id) on delete cascade,
 line_id text not null,book text not null,side text not null check(side in ('yes','no')),
 payload jsonb,observed_at timestamptz not null,changed_at timestamptz not null,opening_price jsonb not null,
 primary key(event_id,line_id,book,side)
);
alter table public.bestbook_current_prices enable row level security;
revoke all on public.bestbook_current_prices from public,anon,authenticated;
grant all on public.bestbook_current_prices to service_role;
insert into bestbook_current_prices(event_id,line_id,book,side,payload,observed_at,changed_at,opening_price)
 select l.event_id,l.line_id,o->>'book',o->>'side',current_price.p,l.observed_at,l.changed_at,o
 from bestbook_lines l cross join lateral jsonb_array_elements(l.opening_prices) o left join lateral(select p from jsonb_array_elements(l.payload->'prices') p where p->>'book'=o->>'book' and p->>'side'=o->>'side' limit 1) current_price on true;

create or replace function public.record_bestbook_frame(
  p_owner uuid,p_event jsonb,p_seq bigint,p_received_at timestamptz,
  p_live boolean,p_lines jsonb,p_removed jsonb default '[]',p_complete boolean default false
) returns jsonb language plpgsql security invoker set search_path=public,pg_temp set statement_timeout='18s' set work_mem='2MB' as $$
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
  if not p_complete and jsonb_array_length(p_lines)=0 and jsonb_array_length(p_removed)=0 then return jsonb_build_object('observed',0,'changed',0,'removed',0);end if;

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
    from incoming i left join bestbook_current_prices prior on prior.event_id=v_id and prior.line_id=i.id and prior.book=i.price->>'book' and prior.side=i.price->>'side'
    where prior.payload-ARRAY['since','book_ts','size'] is distinct from i.price-ARRAY['since','book_ts','size'];
  get diagnostics v_changed=row_count;

  insert into bestbook_price_history(event_id,line_id,book,side,observed_at,payload)
    select v_id,old.line_id,old.book,old.side,p_received_at,null from bestbook_current_prices old
    join jsonb_array_elements(p_lines) incoming on incoming->>'id'=old.line_id
    where old.event_id=v_id and old.payload is not null and not exists(select 1 from jsonb_array_elements(incoming->'prices') p where p->>'book'=old.book and p->>'side'=old.side);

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
      select v_id,d.line_id,p.book,p.side,p_received_at,null from deleted d join bestbook_current_prices p on p.event_id=v_id and p.line_id=d.line_id where p.payload is not null returning id
  ) insert into bestbook_line_history(event_id,line_id,observed_at,epoch,seq,payload,opening_prices,first_observed_at)
    select v_id,line_id,p_received_at,p_owner,p_seq,null,'[]',first_observed_at from deleted;
  get diagnostics v_removed=row_count;
  insert into bestbook_current_prices(event_id,line_id,book,side,payload,observed_at,changed_at,opening_price)
    select v_id,l->>'id',p->>'book',p->>'side',p,p_received_at,p_received_at,
      coalesce(prior.opening_price,(select h.payload||jsonb_build_object('observed_at',h.observed_at) from bestbook_price_history h where h.event_id=v_id and h.line_id=l->>'id' and h.book=p->>'book' and h.side=p->>'side' and h.payload is not null order by h.observed_at,h.id limit 1),p||jsonb_build_object('observed_at',p_received_at))
    from jsonb_array_elements(p_lines) l cross join lateral jsonb_array_elements(l->'prices') p
    left join bestbook_current_prices prior on prior.event_id=v_id and prior.line_id=l->>'id' and prior.book=p->>'book' and prior.side=p->>'side'
  on conflict(event_id,line_id,book,side) do update set payload=excluded.payload,observed_at=excluded.observed_at,
    changed_at=case when bestbook_current_prices.payload-ARRAY['since','book_ts','size'] is distinct from excluded.payload-ARRAY['since','book_ts','size'] then excluded.changed_at else bestbook_current_prices.changed_at end;
  update bestbook_current_prices p set payload=null,observed_at=p_received_at,changed_at=p_received_at
    from jsonb_array_elements(p_lines) l where p.event_id=v_id and p.line_id=l->>'id' and p.payload is not null
    and not exists(select 1 from jsonb_array_elements(l->'prices') current_price where current_price->>'book'=p.book and current_price->>'side'=p.side);
  if p_complete or jsonb_array_length(p_removed)>0 then
    update bestbook_current_prices p set payload=null,observed_at=p_received_at,changed_at=p_received_at
      where p.event_id=v_id and p.payload is not null and not exists(select 1 from bestbook_lines l where l.event_id=v_id and l.line_id=p.line_id);
  end if;
  update bestbook_lines l set opening_prices=(select jsonb_agg(p.opening_price) from bestbook_current_prices p where p.event_id=v_id and p.line_id=l.line_id)
    from jsonb_array_elements(p_lines) incoming where l.event_id=v_id and l.line_id=incoming->>'id';
  return jsonb_build_object('observed',v_count,'changed',v_changed,'removed',v_removed);
end $$;


-- Persist one event's buffered observations as sets, retaining every economic
-- transition in receipt order instead of executing a full SQL function per tick.
create or replace function public.record_bestbook_price_batch(p_owner uuid,p_frames jsonb) returns jsonb
language plpgsql security invoker set search_path=public,pg_temp set statement_timeout='18s' set work_mem='2MB' as $$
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
    select o.* from ordered o left join bestbook_current_prices prior on prior.event_id=v_id and prior.line_id=o.line_id and prior.book=o.book and prior.side=o.side
    where (case when o.number=1 then prior.payload else o.previous end)-ARRAY['since','book_ts','size'] is distinct from o.price-ARRAY['since','book_ts','size']
  ), history as (
    insert into bestbook_price_history(event_id,line_id,book,side,observed_at,payload)
      select v_id,line_id,book,side,at,price from economic order by ord,part,n
    returning line_id,observed_at,payload
  ), latest as (
    select distinct on(line_id,book,side) line_id,book,side,price from changes order by line_id,book,side,ord desc,part desc,n desc
  ), firsts as (
    select distinct on(line_id,book,side) line_id,book,side,price||jsonb_build_object('observed_at',at) price
    from changes where price is not null order by line_id,book,side,ord,part,n
  ), history_groups as (
    select line_id,book,side,max(at) changed_at from economic group by line_id,book,side
  ), grouped as (
    select line_id,book,side,max(at) observed_at from changes group by line_id,book,side
  ), updated as (
    insert into bestbook_current_prices(event_id,line_id,book,side,payload,observed_at,changed_at,opening_price)
      select v_id,t.line_id,t.book,t.side,t.price,g.observed_at,coalesce(h.changed_at,prior.changed_at,g.observed_at),coalesce(prior.opening_price,f.price)
      from latest t join grouped g using(line_id,book,side) left join firsts f using(line_id,book,side) left join history_groups h using(line_id,book,side)
      left join bestbook_current_prices prior on prior.event_id=v_id and prior.line_id=t.line_id and prior.book=t.book and prior.side=t.side
      where t.price is not null or prior.line_id is not null
    on conflict(event_id,line_id,book,side) do update set payload=excluded.payload,observed_at=excluded.observed_at,changed_at=excluded.changed_at
    returning line_id
  ) select (select count(*) from history where payload is not null),(select count(*) from history where payload is null),(select count(*) from updated) into v_changed,v_removed,v_observed;
  return jsonb_build_object('changed',v_changed,'removed',v_removed,'observed',v_observed);
end $$;



create or replace function public.read_bestbook_lines(p_event_id text,p_before timestamptz default null,p_book text default null,p_type text default null)
returns table(payload jsonb,observed_at timestamptz,changed_at timestamptz,first_observed_at timestamptz,opening_prices jsonb)
language plpgsql security invoker set search_path=public,pg_temp as $$
begin
  if p_before is null then
    return query select jsonb_set(l.payload,'{prices}',p.prices),greatest(l.observed_at,p.observed_at),greatest(l.changed_at,p.changed_at),l.first_observed_at,p.openings
      from bestbook_lines l join lateral(select jsonb_agg(c.payload) filter(where c.payload is not null) prices,jsonb_agg(c.opening_price) openings,max(c.observed_at) observed_at,max(c.changed_at) changed_at
        from bestbook_current_prices c where c.event_id=p_event_id and c.line_id=l.line_id and (p_book is null or c.book=p_book)) p on p.prices is not null
      where l.event_id=p_event_id and (p_type is null or l.payload->>'type'=p_type);
  else
    -- Include withdrawal revisions before selecting the latest line. Filtering
    -- null payloads first would silently revive a removed quote in an archive.
    return query with latest as (
      select distinct on(h.line_id) h.* from bestbook_line_history h
      where h.event_id=p_event_id and h.observed_at<p_before
      order by h.line_id,h.observed_at desc,h.id desc
    ) select h.payload || jsonb_build_object('prices',prices.payload),greatest(h.observed_at,prices.changed_at),greatest(h.observed_at,prices.changed_at),h.first_observed_at,openings.payload
      from latest h
      join lateral (select jsonb_agg(p.payload) filter(where p.payload is not null) as payload,max(p.observed_at) as changed_at from (
        select distinct on(p.book,p.side) p.payload,p.observed_at from bestbook_price_history p where p.event_id=p_event_id and p.line_id=h.line_id and p.observed_at<p_before and (p_book is null or p.book=p_book) order by p.book,p.side,p.observed_at desc,p.id desc
      ) p) prices on prices.payload is not null
      join lateral (select jsonb_agg(p.payload || jsonb_build_object('observed_at',p.observed_at)) as payload from (
        select distinct on(p.book,p.side) p.payload,p.observed_at from bestbook_price_history p where p.event_id=p_event_id and p.line_id=h.line_id and p.observed_at<p_before and p.payload is not null and (p_book is null or p.book=p_book) order by p.book,p.side,p.observed_at,p.id
      ) p) openings on true
      where h.payload is not null and (p_type is null or h.payload->>'type'=p_type);
  end if;
end $$;

alter function public.record_bestbook_event_batches(uuid,jsonb) set work_mem='2MB';
notify pgrst, 'reload schema';
