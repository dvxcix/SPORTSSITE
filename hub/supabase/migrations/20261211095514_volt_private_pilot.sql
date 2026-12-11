-- Private admin pilot only. No credit sales, membership changes or collector jobs.
create table public.volt_sparks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  name text not null check (length(name) between 1 and 32),
  color text not null check (color in ('#b4f64a','#8dd8ff','#c4afff','#ffbd86','#ff9db7')),
  jersey text not null check (jersey in ('nba','nfl')),
  number integer not null check (number between 0 and 99),
  created_at timestamptz not null default now(),
  unique (id,user_id)
);
create index volt_sparks_owner on public.volt_sparks(user_id,created_at);
create function public.volt_spark_capacity() returns trigger language plpgsql security invoker set search_path='' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(new.user_id::text,0));
  if not exists(select 1 from public.volt_sparks where id=new.id) and (select count(*) from public.volt_sparks where user_id=new.user_id)>=8 then raise exception 'spark capacity'; end if;
  return new;
end $$;
revoke all on function public.volt_spark_capacity() from public,anon,authenticated;
grant execute on function public.volt_spark_capacity() to service_role;
create trigger volt_spark_capacity before insert on public.volt_sparks for each row execute function public.volt_spark_capacity();
create table public.volt_chats (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  spark_id uuid not null,
  title text not null default 'New research' check (length(title) between 1 and 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id,user_id),
  foreign key (spark_id,user_id) references public.volt_sparks(id,user_id)
);
create index volt_chats_owner_updated on public.volt_chats(user_id,updated_at desc);
create table public.volt_runs (
  id uuid primary key,
  user_id uuid not null references public.users(id) on delete cascade,
  chat_id uuid not null,
  prompt text not null check (length(prompt) between 1 and 4000),
  answer text not null default '' check (length(answer)<=30000),
  sources jsonb not null default '[]'::jsonb check (jsonb_typeof(sources)='array' and pg_column_size(sources)<200000),
  model text not null check (model='claude-sonnet-5-5'),
  status text not null default 'running' check (status in ('running','complete','failed','interrupted')),
  error_message text,
  input_tokens integer not null default 0 check (input_tokens>=0),
  output_tokens integer not null default 0 check (output_tokens>=0),
  tool_calls integer not null default 0 check (tool_calls between 0 and 6),
  cost_usd numeric(12,6) not null default 0 check (cost_usd>=0),
  reserved_usd numeric(12,6) not null default 1 check (reserved_usd>=0),
  usage_uncertain boolean not null default false,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now()+interval '3 minutes',
  finished_at timestamptz,
  foreign key (chat_id,user_id) references public.volt_chats(id,user_id)
);
create index volt_runs_owner_time on public.volt_runs(user_id,created_at desc);
create index volt_runs_chat_time on public.volt_runs(chat_id,created_at);
alter table public.volt_sparks enable row level security;
alter table public.volt_chats enable row level security;
alter table public.volt_runs enable row level security;
-- Only the server API may access these tables. It checks fresh admin/MFA and ownership.
revoke all on public.volt_sparks,public.volt_chats,public.volt_runs from public,anon,authenticated;
grant select,insert,update on public.volt_sparks,public.volt_chats,public.volt_runs to service_role;

create function public.volt_begin_run(p_user uuid,p_chat uuid,p_run uuid,p_prompt text)
returns text language plpgsql security invoker set search_path='' as $$
declare existing public.volt_runs; n integer; spend numeric;
begin
  if not exists(select 1 from public.users where id=p_user and account_type='admin') then raise exception 'private pilot'; end if;
  if not exists(select 1 from public.volt_chats where id=p_chat and user_id=p_user) then raise exception 'chat not found'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_user::text,0));
  select * into existing from public.volt_runs where id=p_run;
  if found then
    if existing.user_id<>p_user or existing.chat_id<>p_chat or existing.prompt<>p_prompt then raise exception 'request conflict'; end if;
    return 'duplicate';
  end if;
  -- Expired workers retain their reservation: provider billing may be unknown.
  update public.volt_runs set status='interrupted',usage_uncertain=true,error_message='Research interrupted. Start a new request.',finished_at=now()
    where user_id=p_user and status='running' and expires_at<=now();
  if exists(select 1 from public.volt_runs where user_id=p_user and status='running') then return 'busy'; end if;
  select count(*),coalesce(sum(case when usage_uncertain or status='running' then greatest(cost_usd,reserved_usd) else cost_usd end),0)
    into n,spend from public.volt_runs where user_id=p_user and created_at>=date_trunc('day',now());
  if n>=100 or spend+1>10 then return 'budget'; end if;
  insert into public.volt_runs(id,user_id,chat_id,prompt,model) values(p_run,p_user,p_chat,p_prompt,'claude-sonnet-5-5');
  update public.volt_chats set updated_at=now(),title=case when title='New research' then left(p_prompt,80) else title end where id=p_chat and user_id=p_user;
  return 'started';
end $$;
revoke all on function public.volt_begin_run(uuid,uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.volt_begin_run(uuid,uuid,uuid,text) to service_role;
comment on table public.volt_runs is 'Private VOLT pilot usage ledger. Internal cost estimates only; no purchased credits or charges.';
