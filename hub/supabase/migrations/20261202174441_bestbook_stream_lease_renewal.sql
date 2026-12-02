-- Renew a short lease only while this owner is connected to a healthy source.
-- A crashed process still expires within 295 seconds, independently of the
-- longer bounded receiver window.
create or replace function public.heartbeat_bestbook_stream(p_owner uuid,p_live boolean,p_pending jsonb default '[]') returns integer
language plpgsql security invoker set search_path=public,pg_temp set statement_timeout='8s' as $$
declare v_count integer;
begin
  if not exists(select 1 from bestbook_stream_lease where singleton and owner=p_owner and expires_at>clock_timestamp()) then raise exception 'BestBook lease unavailable'; end if;
  if jsonb_typeof(p_pending) is distinct from 'array' or jsonb_array_length(p_pending)>2000 then raise exception 'Invalid BestBook pending events'; end if;
  if p_live then update bestbook_stream_lease set expires_at=clock_timestamp()+interval '295 seconds' where singleton and owner=p_owner;end if;
  update bestbook_events set received_at=clock_timestamp(),live=p_live where epoch=p_owner
    and (not p_live or not exists(select 1 from jsonb_array_elements_text(p_pending) pending where pending=bestbook_events.id));
  get diagnostics v_count=row_count;return v_count;
end $$;
notify pgrst, 'reload schema';
