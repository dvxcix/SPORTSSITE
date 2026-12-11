-- Private VOLT efficiency accounting only. Preserve existing receipts, RLS,
-- grants, the invoker reservation RPC, admin/MFA gates and all spend guards.
do $$ begin
  if not exists (select 1 from pg_class where oid='public.volt_runs'::regclass and relrowsecurity) then
    raise exception 'VOLT RLS preflight failed';
  end if;
  if has_table_privilege('anon','public.volt_runs','select') or has_table_privilege('authenticated','public.volt_runs','select') then
    raise exception 'VOLT table privilege preflight failed';
  end if;
end $$;
alter table public.volt_runs add column usage_details jsonb not null default '{}'::jsonb
  check (jsonb_typeof(usage_details)='object' and pg_column_size(usage_details)<=16384);
alter table public.volt_runs drop constraint volt_runs_model_check;
alter table public.volt_runs add constraint volt_runs_model_check
  check (model in ('claude-opus-5-5','claude-sonnet-5-5','claude-haiku-5-5','none'));
comment on column public.volt_runs.usage_details is 'Private provider accounting: model calls, fresh/read/write token categories, cache TTLs and historical references. Not customer credits.';
