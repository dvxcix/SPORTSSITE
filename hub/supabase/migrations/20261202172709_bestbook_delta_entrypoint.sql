-- Keep the private compatibility entry point on the same canonical quote state.
create or replace function public.record_bestbook_price_delta(
  p_owner uuid,p_event jsonb,p_seq bigint,p_received_at timestamptz,
  p_live boolean,p_prices jsonb,p_removed_prices jsonb default '[]'
) returns jsonb language sql security invoker set search_path=public,pg_temp set statement_timeout='18s' set work_mem='2MB' as $$
  select record_bestbook_price_batch(p_owner,jsonb_build_array(jsonb_build_object('event',p_event,'seq',p_seq,'at',p_received_at,'live',p_live,'prices',p_prices,'removedPrices',p_removed_prices)));
$$;
revoke all on function public.record_bestbook_price_delta(uuid,jsonb,bigint,timestamptz,boolean,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.record_bestbook_price_delta(uuid,jsonb,bigint,timestamptz,boolean,jsonb,jsonb) to service_role;
notify pgrst, 'reload schema';
