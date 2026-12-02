-- Compare each snapshot outcome once. Expanding the same multi-book JSON
-- array separately for every old quote made cold snapshots unnecessarily costly.
-- This changes only the leased recorder; it does not replay stored observations.
do $$ begin
  if position('jsonb_array_elements(incoming->''prices'')' in
    pg_get_functiondef('public.record_bestbook_frame(uuid,jsonb,bigint,timestamptz,boolean,jsonb,jsonb,boolean)'::regprocedure))=0
  then raise exception 'Unexpected BestBook snapshot recorder version'; end if;
end $$;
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

  with incoming_ids as materialized (
    select l->>'id' id from jsonb_array_elements(p_lines) l
  ), incoming_keys as materialized (
    select l->>'id' id,p->>'book' book,p->>'side' side
    from jsonb_array_elements(p_lines) l
    cross join lateral jsonb_array_elements(l->'prices') p
  ), withdrawn as materialized (
    select old.line_id,old.book,old.side
    from bestbook_current_prices old
    join incoming_ids l on l.id=old.line_id
    left join incoming_keys i on i.id=old.line_id and i.book=old.book and i.side=old.side
    where old.event_id=v_id and old.payload is not null and i.id is null
  ), recorded as (
    insert into bestbook_price_history(event_id,line_id,book,side,observed_at,payload)
    select v_id,line_id,book,side,p_received_at,null from withdrawn returning id
  ) update bestbook_current_prices p
    set payload=null,observed_at=p_received_at,changed_at=p_received_at
    from withdrawn w
    where p.event_id=v_id and p.line_id=w.line_id and p.book=w.book and p.side=w.side;

  insert into bestbook_lines(event_id,line_id,payload,observed_at,changed_at,first_observed_at,opening_prices)
    select v_id,l->>'id',(l-'prices')||jsonb_build_object('prices','[]'::jsonb),p_received_at,p_received_at,
      coalesce(prior.first_observed_at,(select h.first_observed_at from bestbook_line_history h where h.event_id=v_id and h.line_id=l->>'id' order by h.observed_at desc,h.id desc limit 1),p_received_at),coalesce(prior.opening_prices,'[]')
    from jsonb_array_elements(p_lines) l left join bestbook_lines prior on prior.event_id=v_id and prior.line_id=l->>'id'
  on conflict(event_id,line_id) do update set observed_at=excluded.observed_at,changed_at=excluded.changed_at,payload=excluded.payload
    where bestbook_lines.payload is distinct from excluded.payload;
  get diagnostics v_count=row_count;
  with incoming_ids as materialized(select l->>'id' id from jsonb_array_elements(p_lines) l),
  removed_ids as materialized(select value id from jsonb_array_elements_text(p_removed)),
  deleted as (
    delete from bestbook_lines old where old.event_id=v_id and (
      old.line_id in(select id from removed_ids)
      or p_complete and old.line_id not in(select id from incoming_ids)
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
    changed_at=case when bestbook_current_prices.payload-ARRAY['since','book_ts','size'] is distinct from excluded.payload-ARRAY['since','book_ts','size'] then excluded.changed_at else bestbook_current_prices.changed_at end
    where bestbook_current_prices.payload is distinct from excluded.payload;
  if p_complete or jsonb_array_length(p_removed)>0 then
    update bestbook_current_prices p set payload=null,observed_at=p_received_at,changed_at=p_received_at
      where p.event_id=v_id and p.payload is not null and p.line_id not in(select l.line_id from bestbook_lines l where l.event_id=v_id);
  end if;
  return jsonb_build_object('observed',v_count,'changed',v_changed,'removed',v_removed);
end $$;


notify pgrst, 'reload schema';
