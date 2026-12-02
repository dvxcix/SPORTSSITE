-- Thin price deltas avoid re-writing every bookmaker on a line for one tick.
-- Event metadata, lease, cutoff and receipt order use the same atomic guard.
create function public.record_bestbook_price_delta(
  p_owner uuid,p_event jsonb,p_seq bigint,p_received_at timestamptz,
  p_live boolean,p_prices jsonb,p_removed_prices jsonb default '[]'
) returns jsonb language plpgsql security invoker set search_path=public,pg_temp set statement_timeout='18s' as $$
declare v_id text:=p_event->>'id'; v_changed integer:=0; v_removed integer:=0; v_observed integer:=0;
begin
  if jsonb_typeof(p_prices) is distinct from 'array' or jsonb_array_length(p_prices)>15000
    or jsonb_typeof(p_removed_prices) is distinct from 'array' or jsonb_array_length(p_removed_prices)>15000
    or pg_column_size(p_prices)+pg_column_size(p_removed_prices)>8000000
    or exists(select 1 from jsonb_array_elements(p_prices||p_removed_prices) p where
      coalesce(length(p->>'line'),0) not between 1 and 400 or coalesce(length(p->>'book'),0) not between 1 and 40
      or coalesce(p->>'side','') not in ('yes','no'))
  then raise exception 'Invalid BestBook price delta'; end if;
  perform record_bestbook_frame(p_owner,p_event,p_seq,p_received_at,p_live,'[]','[]',false);

  with incoming as (
    select distinct on(p->>'line',p->>'book',p->>'side') p
    from jsonb_array_elements(p_prices) with ordinality incoming(p,ordinal)
    order by p->>'line',p->>'book',p->>'side',ordinal desc
  ) insert into bestbook_price_history(event_id,line_id,book,side,observed_at,payload)
    select v_id,i.p->>'line',i.p->>'book',i.p->>'side',p_received_at,i.p
    from incoming i join bestbook_lines l on l.event_id=v_id and l.line_id=i.p->>'line'
    left join lateral(select old from jsonb_array_elements(l.payload->'prices') old where old->>'book'=i.p->>'book' and old->>'side'=i.p->>'side' limit 1) prior on true
    where prior.old-ARRAY['since','book_ts','size'] is distinct from i.p-ARRAY['since','book_ts','size'];
  get diagnostics v_changed=row_count;

  with incoming as (
    select distinct on(p->>'line',p->>'book',p->>'side') p
    from jsonb_array_elements(p_prices) with ordinality incoming(p,ordinal)
    order by p->>'line',p->>'book',p->>'side',ordinal desc
  ), grouped as (
    select p->>'line' id,jsonb_agg(p) prices from incoming group by p->>'line'
  ) update bestbook_lines l set
    payload=jsonb_set(l.payload,'{prices}',
      coalesce((select jsonb_agg(old) from jsonb_array_elements(l.payload->'prices') old where not exists(select 1 from jsonb_array_elements(g.prices) p where p->>'book'=old->>'book' and p->>'side'=old->>'side')),'[]')||g.prices),
    observed_at=p_received_at,
    changed_at=case when exists(select 1 from bestbook_price_history h where h.event_id=v_id and h.line_id=l.line_id and h.observed_at=p_received_at) then p_received_at else l.changed_at end,
    opening_prices=l.opening_prices||coalesce((select jsonb_agg(p||jsonb_build_object('observed_at',p_received_at)) from jsonb_array_elements(g.prices) p where not exists(select 1 from jsonb_array_elements(l.opening_prices) old where old->>'book'=p->>'book' and old->>'side'=p->>'side')),'[]')
    from grouped g where l.event_id=v_id and l.line_id=g.id;
  get diagnostics v_observed=row_count;

  insert into bestbook_price_history(event_id,line_id,book,side,observed_at,payload)
    select distinct v_id,l.line_id,old->>'book',old->>'side',p_received_at,null::jsonb
    from bestbook_lines l cross join lateral jsonb_array_elements(l.payload->'prices') old
    join jsonb_array_elements(p_removed_prices) p on p->>'line'=l.line_id and p->>'book'=old->>'book' and p->>'side'=old->>'side'
    where l.event_id=v_id;
  get diagnostics v_removed=row_count;
  update bestbook_lines l set
    payload=jsonb_set(l.payload,'{prices}',coalesce((select jsonb_agg(old) from jsonb_array_elements(l.payload->'prices') old where not exists(select 1 from jsonb_array_elements(p_removed_prices) p where p->>'line'=l.line_id and p->>'book'=old->>'book' and p->>'side'=old->>'side')),'[]')),
    observed_at=p_received_at,changed_at=p_received_at
    where l.event_id=v_id and exists(select 1 from jsonb_array_elements(l.payload->'prices') old join jsonb_array_elements(p_removed_prices) p on p->>'line'=l.line_id and p->>'book'=old->>'book' and p->>'side'=old->>'side');
  return jsonb_build_object('observed',v_observed,'changed',v_changed,'removed',v_removed);
end $$;
revoke all on function public.record_bestbook_price_delta(uuid,jsonb,bigint,timestamptz,boolean,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.record_bestbook_price_delta(uuid,jsonb,bigint,timestamptz,boolean,jsonb,jsonb) to service_role;

-- Amortize network/transaction overhead without dropping intermediate changes.
-- Each event's buffered observations are still applied in receipt order.
create function public.record_bestbook_price_batch(p_owner uuid,p_frames jsonb) returns jsonb
language plpgsql security invoker set search_path=public,pg_temp set statement_timeout='18s' as $$
declare f jsonb; r jsonb; v_changed integer:=0; v_removed integer:=0;
begin
  if jsonb_typeof(p_frames) is distinct from 'array' or jsonb_array_length(p_frames) not between 1 and 256 or pg_column_size(p_frames)>4000000 then raise exception 'Invalid BestBook price batch'; end if;
  for f in select value from jsonb_array_elements(p_frames) loop
    r:=record_bestbook_price_delta(p_owner,f->'event',(f->>'seq')::bigint,(f->>'at')::timestamptz,(f->>'live')::boolean,f->'prices',f->'removedPrices');
    v_changed:=v_changed+(r->>'changed')::integer;v_removed:=v_removed+(r->>'removed')::integer;
  end loop;
  return jsonb_build_object('changed',v_changed,'removed',v_removed);
end $$;
revoke all on function public.record_bestbook_price_batch(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.record_bestbook_price_batch(uuid,jsonb) to service_role;

-- Pending event writes cannot be presented as freshly persisted by a heartbeat.
drop function public.heartbeat_bestbook_stream(uuid,boolean);
create function public.heartbeat_bestbook_stream(p_owner uuid,p_live boolean,p_pending jsonb default '[]') returns integer
language plpgsql security invoker set search_path=public,pg_temp as $$
declare v_count integer;
begin
  if not exists(select 1 from bestbook_stream_lease where singleton and owner=p_owner and expires_at>clock_timestamp()) then raise exception 'BestBook lease unavailable'; end if;
  if jsonb_typeof(p_pending) is distinct from 'array' or jsonb_array_length(p_pending)>2000 then raise exception 'Invalid BestBook pending events'; end if;
  update bestbook_events set received_at=clock_timestamp(),live=p_live where epoch=p_owner
    and (not p_live or not exists(select 1 from jsonb_array_elements_text(p_pending) pending where pending=bestbook_events.id));
  get diagnostics v_count=row_count;return v_count;
end $$;
revoke all on function public.heartbeat_bestbook_stream(uuid,boolean,jsonb) from public,anon,authenticated;
grant execute on function public.heartbeat_bestbook_stream(uuid,boolean,jsonb) to service_role;
notify pgrst, 'reload schema';
