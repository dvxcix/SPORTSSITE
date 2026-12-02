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
  ), last_groups as (
    select line_id,jsonb_agg(jsonb_build_object('book',book,'side',side)) keys,
      coalesce(jsonb_agg(price) filter(where price is not null),'[]') prices from latest group by line_id
  ), first_groups as (
    select line_id,jsonb_agg(price) prices from firsts group by line_id
  ), history_groups as (
    select line_id,max(observed_at) changed_at from history group by line_id
  ), grouped as (
    select line_id,max(at) observed_at from changes group by line_id
  ), updated as (
    update bestbook_lines l set observed_at=g.observed_at,
      changed_at=coalesce(h.changed_at,l.changed_at),
      payload=jsonb_set(l.payload,'{prices}',coalesce((select jsonb_agg(p) from jsonb_array_elements(l.payload->'prices') p
        where not exists(select 1 from jsonb_array_elements(t.keys) k where k->>'book'=p->>'book' and k->>'side'=p->>'side')),'[]')||t.prices),
      opening_prices=l.opening_prices||coalesce((select jsonb_agg(p) from jsonb_array_elements(f.prices) p
        where not exists(select 1 from jsonb_array_elements(l.opening_prices) old where old->>'book'=p->>'book' and old->>'side'=p->>'side')),'[]')
    from grouped g join last_groups t on t.line_id=g.line_id left join first_groups f on f.line_id=g.line_id left join history_groups h on h.line_id=g.line_id
    where l.event_id=v_id and l.line_id=g.line_id returning l.line_id
  ) select (select count(*) from history where payload is not null),(select count(*) from history where payload is null),(select count(*) from updated) into v_changed,v_removed,v_observed;
  return jsonb_build_object('changed',v_changed,'removed',v_removed,'observed',v_observed);
end $$;


notify pgrst, 'reload schema';
