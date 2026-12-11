-- Private pilot only. Retain prior Sonnet receipts; new reservations use Opus.
-- No customer access, billing, membership or collector changes.
alter table public.volt_sparks add column research_memory text not null default '' check (length(research_memory)<=3000);
alter table public.volt_runs drop constraint volt_runs_model_check;
alter table public.volt_runs add constraint volt_runs_model_check check (model in ('claude-sonnet-5-5','claude-opus-5-5'));
create or replace function public.volt_begin_run(p_user uuid,p_chat uuid,p_run uuid,p_prompt text)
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
  insert into public.volt_runs(id,user_id,chat_id,prompt,model) values(p_run,p_user,p_chat,p_prompt,'claude-opus-5-5');
  update public.volt_chats set updated_at=now(),title=case when title='New research' then left(p_prompt,80) else title end where id=p_chat and user_id=p_user;
  return 'started';
end $$;
revoke all on function public.volt_begin_run(uuid,uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.volt_begin_run(uuid,uuid,uuid,text) to service_role;
