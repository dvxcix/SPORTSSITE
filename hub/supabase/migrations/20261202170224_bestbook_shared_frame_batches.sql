-- One network write carries independent games. Each game's state/history is
-- still validated and applied atomically and in its own receipt order.
create function public.record_bestbook_event_batches(p_owner uuid,p_batches jsonb) returns jsonb
language plpgsql security invoker set search_path=public,pg_temp set statement_timeout='18s' as $$
declare b jsonb;r jsonb;v_changed integer:=0;v_removed integer:=0;
begin
  if jsonb_typeof(p_batches) is distinct from 'array' or jsonb_array_length(p_batches) not between 1 and 32 or pg_column_size(p_batches)>32000000 then raise exception 'Invalid BestBook event batches'; end if;
  for b in select value from jsonb_array_elements(p_batches) loop
    if b ? 'frames' then r:=record_bestbook_price_batch(p_owner,b->'frames');
    else r:=record_bestbook_frame(p_owner,b->'event',(b->>'seq')::bigint,(b->>'at')::timestamptz,(b->>'live')::boolean,b->'lines',b->'removed',(b->>'complete')::boolean);
    end if;
    v_changed:=v_changed+coalesce((r->>'changed')::integer,0);v_removed:=v_removed+coalesce((r->>'removed')::integer,0);
  end loop;
  return jsonb_build_object('changed',v_changed,'removed',v_removed);
end $$;
revoke all on function public.record_bestbook_event_batches(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.record_bestbook_event_batches(uuid,jsonb) to service_role;
notify pgrst, 'reload schema';
