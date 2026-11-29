-- Native credentials stay on the server and are removed after revocation.
create table if not exists public.native_apple_sign_in_tokens (
  apple_subject text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  refresh_ciphertext text
);

create index if not exists native_apple_sign_in_tokens_user_id_idx
  on public.native_apple_sign_in_tokens (user_id);

alter table public.native_apple_sign_in_tokens enable row level security;
revoke all on public.native_apple_sign_in_tokens from public, anon, authenticated;
grant select, insert, update, delete on public.native_apple_sign_in_tokens to service_role;
