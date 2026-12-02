-- Provider counters can decrease across subscriptions in one socket. Preserve
-- provider seq, but enforce the actual per-event receipt order instead.
-- Only this source RPC receives the bounded 18s statement timeout.
alter table public.bestbook_events add column frame_at timestamptz;
update public.bestbook_events set frame_at=received_at;
alter table public.bestbook_events alter column frame_at set not null;
create or replace function public.record_bestbook_frame(
  p_owner uuid,p_event jsonb,p_seq bigint,p_received_at timestamptz,
  p_live boolean,p_lines jsonb,p_removed jsonb default '[]',p_complete boolean default false
) returns jsonb language plpgsql security invoker set search_path=public,pg_temp set statement_timeout='18s' as $$
declare
  v_id text:=p_event->>'id'; v_start timestamptz; v_prior bestbook_events%rowtype;
  v_count integer; v_changed integer:=0; v_removed integer:=0;
begin
  if not exists(select 1 from bestbook_stream_lease where singleton and owner=p_owner and expires_at>clock_timestamp()) then raise exception 'BestBook lease unavailable'; end if;
  if p_seq<0 or p_received_at>clock_timestamp() or p_received_at<clock_timestamp()-interval '2 minutes'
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
      coalesce((select jsonb_agg(first_price.payload || jsonb_build_object('observed_at',first_price.observed_at)) from (select distinct on(h.book,h.side) h.payload,h.observed_at from bestbook_price_history h where h.event_id=v_id and h.line_id=l->>'id' and h.payload is not null order by h.book,h.side,h.observed_at,h.id) first_price),l->'prices')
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
