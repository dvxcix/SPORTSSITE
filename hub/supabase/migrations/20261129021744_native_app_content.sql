create table if not exists public.native_app_content (
  id boolean primary key default true check (id),
  revision uuid not null default gen_random_uuid(),
  draft jsonb not null default '{"version":1,"copy":{},"notices":{}}',
  published jsonb not null default '{"version":1,"copy":{},"notices":{}}',
  previous jsonb,
  published_at timestamptz,
  updated_by uuid
);

alter table public.native_app_content enable row level security;
revoke all on table public.native_app_content from public, anon, authenticated;
grant select, update on table public.native_app_content to service_role;

insert into public.native_app_content (id)
values (true)
on conflict (id) do nothing;
