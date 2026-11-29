-- Keep draft copy and schedules out of the publicly readable site settings.
create table public.native_ultimate_campaign (
  id boolean primary key default true check (id),
  value text not null
);

alter table public.native_ultimate_campaign enable row level security;

revoke all on table public.native_ultimate_campaign from public, anon, authenticated;
grant select, insert, update on table public.native_ultimate_campaign to service_role;
