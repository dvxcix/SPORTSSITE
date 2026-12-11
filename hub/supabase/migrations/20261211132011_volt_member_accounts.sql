-- Additive storage only. Does NOT grant member table access, enable paid credits,
-- change pilot admission/budgets, publish products, or grant any free balance.
do $$ begin
  if not exists(select 1 from pg_class where oid='public.volt_runs'::regclass and relrowsecurity) then raise exception 'VOLT RLS preflight failed'; end if;
  if has_table_privilege('authenticated','public.volt_runs','select') or has_table_privilege('anon','public.volt_runs','select') then raise exception 'Unexpected VOLT public access'; end if;
end $$;

alter table public.volt_runs add constraint volt_runs_id_owner unique(id,user_id);
create table public.volt_accounts(
 user_id uuid primary key references public.users(id) on delete cascade,
 active_spark_id uuid, animated boolean not null default true,
 provider_profile_id text unique check(provider_profile_id ~ '^uprof_[A-Za-z0-9]+$'),
 provider_status text not null default 'pending' check(provider_status in ('pending','creating','ready','review')),
 provider_claimed_at timestamptz, billing_hold boolean not null default false,
 created_at timestamptz not null default now(),
 foreign key(active_spark_id,user_id) references public.volt_sparks(id,user_id)
);
-- Preserve attribution of existing pilot requests without granting credits.
insert into public.volt_accounts(user_id) select distinct user_id from public.volt_sparks;
create table public.volt_credit_catalog(
 offer_key text primary key, title text not null, kind text not null check(kind in ('monthly','topup')),
 credits integer not null check(credits>0), price_cents integer not null check(price_cents>0),
 currency text not null default 'usd' check(currency='usd'),
 whop_product_id text, whop_variant_id text unique, whop_account_id text,
 provisioning_state text not null default 'pending' check(provisioning_state in ('pending','creating','ready','review')),
 provisioning_id uuid, provisioning_started_at timestamptz,
 enabled boolean not null default false,
 check(not enabled or (whop_product_id is not null and whop_variant_id is not null and whop_account_id is not null and whop_product_id ~ '^prod_' and whop_variant_id ~ '^(plan_|var_)' and whop_account_id ~ '^biz_'))
);
insert into public.volt_credit_catalog(offer_key,title,kind,credits,price_cents) values
 ('plus-v1','VOLT Plus','monthly',2500,1200),('pro-v1','VOLT Pro','monthly',6000,2400),('topup-1000-v1','1,000 credits','topup',1000,600);
create table public.volt_credit_buckets(
 id uuid primary key default gen_random_uuid(), user_id uuid not null references public.volt_accounts(user_id),
 source_key text not null unique, payment_id text not null unique check(payment_id ~ '^pay_'), offer_key text not null references public.volt_credit_catalog(offer_key),
 kind text not null check(kind in ('monthly','topup')), amount integer not null check(amount>0),
 remaining integer not null check(remaining>=0 and remaining<=amount),
 starts_at timestamptz not null, expires_at timestamptz, revoked boolean not null default false,renews boolean not null default false,
 created_at timestamptz not null default now(), unique(id,user_id),
 check(expires_at is null or expires_at>starts_at),check(kind<>'monthly' or expires_at is not null)
);
create index volt_credit_owner on public.volt_credit_buckets(user_id,expires_at,created_at);
create index volt_credit_payment on public.volt_credit_buckets(payment_id);
create unique index volt_monthly_period on public.volt_credit_buckets(user_id,starts_at) where kind='monthly' and not revoked;
create table public.volt_credit_reservations(
 run_id uuid primary key references public.volt_runs(id),user_id uuid not null references public.volt_accounts(user_id),
 reserved integer not null check(reserved>0),charged integer check(charged>=0 and charged<=reserved),
 state text not null default 'reserved' check(state in ('reserved','uncertain','settled')),
 created_at timestamptz not null default now(),settled_at timestamptz,
 foreign key(run_id,user_id) references public.volt_runs(id,user_id)
);
create table public.volt_credit_ledger(
 id bigint generated always as identity primary key,user_id uuid not null references public.volt_accounts(user_id),
 bucket_id uuid not null,run_id uuid references public.volt_runs(id),
 entry_key text not null unique,kind text not null check(kind in ('grant','reserve','release','consume','revoke')),
 delta integer not null,charged integer not null default 0 check(charged>=0),created_at timestamptz not null default now(),
 foreign key(bucket_id,user_id) references public.volt_credit_buckets(id,user_id),
 foreign key(run_id,user_id) references public.volt_runs(id,user_id)
);
create index volt_credit_ledger_owner on public.volt_credit_ledger(user_id,created_at desc);
create table public.volt_checkout_sessions(
 id uuid primary key,user_id uuid not null references public.volt_accounts(user_id),offer_key text not null references public.volt_credit_catalog(offer_key),
 whop_configuration_id text unique, state text not null default 'creating' check(state in ('creating','ready','review')),
 created_at timestamptz not null default now(),unique(id,user_id)
);
create table public.volt_purchases(
 payment_id text primary key,user_id uuid not null references public.volt_accounts(user_id),
 checkout_id uuid not null,offer_key text not null references public.volt_credit_catalog(offer_key),
 membership_id text,grant_id uuid not null references public.volt_credit_buckets(id),created_at timestamptz not null default now(),
 foreign key(checkout_id,user_id) references public.volt_checkout_sessions(id,user_id)
);

-- Serialize checkout creation per owner. An unresolved monthly checkout must
-- be reconciled, never replaced with a second potentially chargeable one.
create function public.volt_open_checkout(p_user uuid,p_offer text,p_id uuid)
returns uuid language plpgsql security invoker set search_path='' as $$
declare a public.volt_accounts;s public.volt_checkout_sessions;k text;
begin
 select * into a from public.volt_accounts where user_id=p_user for update;
 if not found or a.billing_hold then raise exception 'billing account unavailable';end if;
 select * into s from public.volt_checkout_sessions where id=p_id;
 if found then
  if s.user_id<>p_user or s.offer_key<>p_offer then raise exception 'checkout ownership conflict';end if;
  return s.id;
 end if;
 select kind into k from public.volt_credit_catalog where offer_key=p_offer and enabled;
 if not found then raise exception 'usage offer unavailable';end if;
 if k='monthly' then
  if exists(select 1 from public.volt_credit_buckets where user_id=p_user and kind='monthly' and not revoked and starts_at<=now() and expires_at>now()) then raise exception 'monthly plan already active';end if;
  if exists(select 1 from public.volt_checkout_sessions c join public.volt_credit_catalog o on o.offer_key=c.offer_key where c.user_id=p_user and o.kind='monthly' and not exists(select 1 from public.volt_purchases p where p.checkout_id=c.id)) then raise exception 'monthly checkout already open';end if;
 end if;
 insert into public.volt_checkout_sessions(id,user_id,offer_key) values(p_id,p_user,p_offer);
 return p_id;
end$$;
revoke all on function public.volt_open_checkout(uuid,text,uuid) from public,anon,authenticated;
grant execute on function public.volt_open_checkout(uuid,text,uuid) to service_role;
create index volt_purchases_membership on public.volt_purchases(membership_id,user_id);

create function public.volt_immutable_ledger() returns trigger language plpgsql security invoker set search_path='' as $$begin raise exception 'credit ledger is immutable';end$$;
create trigger volt_credit_ledger_immutable before update or delete on public.volt_credit_ledger for each row execute function public.volt_immutable_ledger();

create function public.volt_grant_credits(p_user uuid,p_offer text,p_source text,p_payment text,p_start timestamptz,p_end timestamptz default null)
returns uuid language plpgsql security invoker set search_path='' as $$
declare c public.volt_credit_catalog; b public.volt_credit_buckets;result uuid;
begin
 select * into c from public.volt_credit_catalog where offer_key=p_offer;
 if not found or p_start is null or (c.kind='monthly' and (p_end is null or p_end<=p_start)) or (c.kind='topup' and p_end is not null) then raise exception 'invalid credit grant';end if;
 insert into public.volt_accounts(user_id) values(p_user) on conflict do nothing;
 perform 1 from public.volt_accounts where user_id=p_user for update;
 select * into b from public.volt_credit_buckets where source_key=p_source;
 if found then
  if b.user_id<>p_user or b.offer_key<>p_offer or b.payment_id<>p_payment or b.starts_at<>p_start or b.expires_at is distinct from p_end then raise exception 'credit grant conflict';end if;
  return b.id;
 end if;
 insert into public.volt_credit_buckets(user_id,source_key,payment_id,offer_key,kind,amount,remaining,starts_at,expires_at)
 values(p_user,p_source,p_payment,p_offer,c.kind,c.credits,c.credits,p_start,p_end) returning id into result;
 insert into public.volt_credit_ledger(user_id,bucket_id,entry_key,kind,delta) values(p_user,result,'grant:'||p_source,'grant',c.credits);
 return result;
end$$;

create function public.volt_reserve_credits(p_user uuid,p_run uuid,p_amount integer)
returns text language plpgsql security invoker set search_path='' as $$
declare a public.volt_accounts; r public.volt_credit_reservations;b public.volt_credit_buckets;leftover integer:=p_amount;take integer;
begin
 if p_amount<1 or p_amount>10000 then raise exception 'invalid credit reservation';end if;
 select * into a from public.volt_accounts where user_id=p_user for update;
 if not found or a.billing_hold then return 'unavailable';end if;
 if not exists(select 1 from public.volt_runs where id=p_run and user_id=p_user and status='running') then raise exception 'run not owned or running';end if;
 select * into r from public.volt_credit_reservations where run_id=p_run;
 if found then
  if r.user_id<>p_user or r.reserved<>p_amount then raise exception 'credit reservation conflict';end if;
  return r.state;
 end if;
 if (select coalesce(sum(remaining),0) from public.volt_credit_buckets where user_id=p_user and not revoked and starts_at<=now() and (expires_at is null or expires_at>now()))<p_amount then return 'insufficient';end if;
 insert into public.volt_credit_reservations(run_id,user_id,reserved) values(p_run,p_user,p_amount);
 for b in select * from public.volt_credit_buckets where user_id=p_user and not revoked and remaining>0 and starts_at<=now() and (expires_at is null or expires_at>now()) order by expires_at asc nulls last,created_at,id for update loop
  take:=least(leftover,b.remaining);
  update public.volt_credit_buckets set remaining=remaining-take where id=b.id;
  insert into public.volt_credit_ledger(user_id,bucket_id,run_id,entry_key,kind,delta) values(p_user,b.id,p_run,'reserve:'||p_run||':'||b.id,'reserve',-take);
  leftover:=leftover-take;exit when leftover=0;
 end loop;
 return 'reserved';
end$$;

create function public.volt_settle_credits(p_user uuid,p_run uuid,p_charge integer,p_uncertain boolean default false)
returns text language plpgsql security invoker set search_path='' as $$
declare r public.volt_credit_reservations;e record;spend integer;leftover integer:=p_charge;release integer;
begin
 perform 1 from public.volt_accounts where user_id=p_user for update;
 select * into r from public.volt_credit_reservations where run_id=p_run;
 if not found then return 'none';end if;
 if r.user_id<>p_user then raise exception 'reservation not owned';end if;
 if p_charge<0 or p_charge>r.reserved then raise exception 'charge outside reservation';end if;
 if r.state='settled' then
  if r.charged<>p_charge or p_uncertain then raise exception 'credit settlement conflict';end if;return 'settled';
 end if;
 if p_uncertain then update public.volt_credit_reservations set state='uncertain' where run_id=p_run;return 'uncertain';end if;
 for e in select l.bucket_id,-l.delta as amount,b.revoked from public.volt_credit_ledger l join public.volt_credit_buckets b on b.id=l.bucket_id where l.run_id=p_run and l.kind='reserve' order by b.expires_at asc nulls last,b.created_at,b.id loop
  spend:=least(leftover,e.amount);release:=e.amount-spend;
  if release>0 and not e.revoked then
   update public.volt_credit_buckets set remaining=remaining+release where id=e.bucket_id;
   insert into public.volt_credit_ledger(user_id,bucket_id,run_id,entry_key,kind,delta) values(p_user,e.bucket_id,p_run,'release:'||p_run||':'||e.bucket_id,'release',release);
  end if;
  insert into public.volt_credit_ledger(user_id,bucket_id,run_id,entry_key,kind,delta,charged) values(p_user,e.bucket_id,p_run,'consume:'||p_run||':'||e.bucket_id,'consume',0,spend);
  leftover:=leftover-spend;
 end loop;
 update public.volt_credit_reservations set state='settled',charged=p_charge,settled_at=now() where run_id=p_run;
 return 'settled';
end$$;

create function public.volt_revoke_payment_credits(p_payment text,p_event text) returns integer language plpgsql security invoker set search_path='' as $$
declare b public.volt_credit_buckets;owner_id uuid;removed integer:=0;
begin
 select user_id into owner_id from public.volt_credit_buckets where payment_id=p_payment;
 if not found then return 0;end if;
 perform 1 from public.volt_accounts where user_id=owner_id for update;
 for b in select * from public.volt_credit_buckets where payment_id=p_payment and not revoked order by user_id,id for update loop
  update public.volt_credit_buckets set revoked=true,remaining=0 where id=b.id;
  insert into public.volt_credit_ledger(user_id,bucket_id,entry_key,kind,delta) values(b.user_id,b.id,'revoke:'||p_event||':'||b.id,'revoke',-b.remaining);
  if b.remaining<b.amount then update public.volt_accounts set billing_hold=true where user_id=b.user_id;end if;
  removed:=removed+b.remaining;
 end loop;
 return removed;
end$$;

alter table public.volt_accounts enable row level security;
alter table public.volt_credit_catalog enable row level security;
alter table public.volt_credit_buckets enable row level security;
alter table public.volt_credit_reservations enable row level security;
alter table public.volt_credit_ledger enable row level security;
alter table public.volt_checkout_sessions enable row level security;
revoke all on public.volt_accounts,public.volt_credit_catalog,public.volt_credit_buckets,public.volt_credit_reservations,public.volt_credit_ledger,public.volt_checkout_sessions from public,anon,authenticated;
grant select,insert,update on public.volt_accounts,public.volt_credit_catalog,public.volt_credit_buckets,public.volt_credit_reservations,public.volt_checkout_sessions to service_role;
grant select,insert on public.volt_credit_ledger to service_role;
grant usage,select on sequence public.volt_credit_ledger_id_seq to service_role;
revoke all on function public.volt_immutable_ledger(),public.volt_grant_credits(uuid,text,text,text,timestamptz,timestamptz),public.volt_reserve_credits(uuid,uuid,integer),public.volt_settle_credits(uuid,uuid,integer,boolean),public.volt_revoke_payment_credits(text,text) from public,anon,authenticated;
grant execute on function public.volt_immutable_ledger(),public.volt_grant_credits(uuid,text,text,text,timestamptz,timestamptz),public.volt_reserve_credits(uuid,uuid,integer),public.volt_settle_credits(uuid,uuid,integer,boolean),public.volt_revoke_payment_credits(text,text) to service_role;

alter table public.volt_purchases enable row level security;
revoke all on public.volt_purchases from public,anon,authenticated;
grant select,insert on public.volt_purchases to service_role;
create function public.volt_fulfill_purchase(p_user uuid,p_offer text,p_payment text,p_checkout uuid,p_configuration text,p_membership text,p_start timestamptz,p_end timestamptz,p_renews boolean default false)
returns uuid language plpgsql security invoker set search_path='' as $$
declare s public.volt_checkout_sessions;p public.volt_purchases;grant_id uuid;
begin
 perform 1 from public.volt_accounts where user_id=p_user for update;
 select * into s from public.volt_checkout_sessions where id=p_checkout and user_id=p_user and offer_key=p_offer;
 if not found or s.state<>'ready' then raise exception 'checkout ownership unavailable';end if;
 if p_configuration is distinct from s.whop_configuration_id and not(p_configuration is null and p_membership is not null and exists(select 1 from public.volt_purchases where user_id=p_user and membership_id=p_membership and checkout_id=p_checkout and offer_key=p_offer)) then raise exception 'checkout identity mismatch';end if;
 select * into p from public.volt_purchases where payment_id=p_payment;
 if found then
  if p.user_id<>p_user or p.checkout_id<>p_checkout or p.offer_key<>p_offer or p.membership_id is distinct from p_membership then raise exception 'purchase conflict';end if;return p.grant_id;
 end if;
 grant_id:=public.volt_grant_credits(p_user,p_offer,'payment:'||p_payment,p_payment,p_start,p_end);
 if p_end is not null then update public.volt_credit_buckets set renews=p_renews where id=grant_id;end if;
 insert into public.volt_purchases(payment_id,user_id,checkout_id,offer_key,membership_id,grant_id) values(p_payment,p_user,p_checkout,p_offer,p_membership,grant_id);
 return grant_id;
end$$;
revoke all on function public.volt_fulfill_purchase(uuid,text,text,uuid,text,text,timestamptz,timestamptz,boolean) from public,anon,authenticated;
grant execute on function public.volt_fulfill_purchase(uuid,text,text,uuid,text,text,timestamptz,timestamptz,boolean) to service_role;

create index volt_runs_global_time on public.volt_runs(created_at desc);
create function public.volt_admin_usage(p_start timestamptz,p_sort text default 'cost_desc',p_offset integer default 0)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare result jsonb;
begin
 if p_start is null or p_start<now()-interval '366 days' or p_start>now() or p_sort not in ('cost_desc','cost_asc','requests_desc','remaining_asc') or p_offset<0 or p_offset>100000 then raise exception 'invalid usage scope';end if;
 with usage as(select user_id,count(*) as requests,sum(cost_usd) as cost,sum(input_tokens) as input,sum(output_tokens) as output,count(*) filter(where usage_uncertain) as uncertain,count(*) filter(where created_at>=date_trunc('day',now())) as today_requests,sum(case when created_at>=date_trunc('day',now()) then case when usage_uncertain or status='running' then greatest(cost_usd,reserved_usd) else cost_usd end else 0 end) as today_spend from public.volt_runs where created_at>=p_start group by user_id),
 balances as(select user_id,sum(remaining) as remaining,sum(amount) as purchased from public.volt_credit_buckets where not revoked and starts_at<=now() and (expires_at is null or expires_at>now()) group by user_id),
 topups as(select user_id,sum(amount) as credits,count(*) as purchases from public.volt_credit_buckets where kind='topup' and not revoked group by user_id),
 members as(select a.user_id,a.billing_hold,a.provider_status,a.provider_profile_id,coalesce(u.requests,0) as requests,coalesce(u.cost,0) as cost,coalesce(u.input,0) as input,coalesce(u.output,0) as output,coalesce(u.uncertain,0) as uncertain,coalesce(u.today_requests,0) as today_requests,coalesce(u.today_spend,0) as today_spend,coalesce(b.remaining,0) as remaining,coalesce(b.purchased,0) as purchased,coalesce(t.credits,0) as topup_credits,coalesce(t.purchases,0) as topup_purchases from public.volt_accounts a left join usage u on u.user_id=a.user_id left join balances b on b.user_id=a.user_id left join topups t on t.user_id=a.user_id),
 page as(select * from members order by case when p_sort='cost_desc' then cost end desc,case when p_sort='cost_asc' then cost end asc,case when p_sort='requests_desc' then requests end desc,case when p_sort='remaining_asc' then remaining end asc,user_id limit 100 offset p_offset)
 select jsonb_build_object('members',(select coalesce(jsonb_agg(to_jsonb(p)),'[]') from page p),'totals',(select jsonb_build_object('members',count(*),'requests',coalesce(sum(requests),0),'cost',coalesce(sum(cost),0),'uncertain',coalesce(sum(uncertain),0)) from members)) into result;
 return result;
end$$;
revoke all on function public.volt_admin_usage(timestamptz,text,integer) from public,anon,authenticated;
grant execute on function public.volt_admin_usage(timestamptz,text,integer) to service_role;

create function public.volt_member_balance(p_user uuid) returns jsonb language sql stable security invoker set search_path='' as $$
 with current_buckets as(select b.*,c.title from public.volt_credit_buckets b join public.volt_credit_catalog c on c.offer_key=b.offer_key where b.user_id=p_user and not b.revoked and b.starts_at<=now() and (b.expires_at is null or b.expires_at>now())),
 monthly as(select jsonb_build_object('total',amount,'remaining',remaining,'endsAt',expires_at,'renews',renews,'name',title) as value from current_buckets where kind='monthly' order by expires_at,created_at limit 1)
 select jsonb_build_object('available',(select coalesce(sum(remaining),0) from current_buckets),'extra',(select coalesce(sum(remaining),0) from current_buckets where kind='topup'),'monthly',(select value from monthly),'pending',(select coalesce(sum(reserved),0) from public.volt_credit_reservations where user_id=p_user and state in ('reserved','uncertain')))
$$;
revoke all on function public.volt_member_balance(uuid) from public,anon,authenticated;
grant execute on function public.volt_member_balance(uuid) to service_role;

create function public.volt_finish_paid_run(p_user uuid,p_run uuid,p_answer text,p_sources jsonb,p_meter jsonb,p_status text,p_error text default null)
returns text language plpgsql security invoker set search_path='' as $$
declare r public.volt_runs;reserved integer;cost numeric:=coalesce((p_meter->>'cost_usd')::numeric,0);uncertain boolean:=coalesce((p_meter->>'usage_uncertain')::boolean,false);charge integer;
begin
 if p_status not in ('complete','failed','interrupted') or cost<0 or jsonb_typeof(p_meter)<>'object' then raise exception 'invalid run settlement';end if;
 perform 1 from public.volt_accounts where user_id=p_user for update;
 select * into r from public.volt_runs where id=p_run and user_id=p_user for update;
 if not found then raise exception 'run not owned';end if;
 if r.status<>'running' then
  if r.status=p_status and r.answer=p_answer and r.cost_usd=cost and r.sources=p_sources then return r.status;end if;
  raise exception 'run settlement conflict';
 end if;
 select x.reserved into reserved from public.volt_credit_reservations x where x.run_id=p_run and x.user_id=p_user;
 if cost>0 and reserved is null then raise exception 'credit reservation missing';end if;
 charge:=case when p_status='complete' then least(ceil(cost*1000)::integer,coalesce(reserved,0)) else 0 end;
 perform public.volt_settle_credits(p_user,p_run,charge,uncertain);
 if reserved is not null and cost*1000>reserved then update public.volt_accounts set billing_hold=true where user_id=p_user;end if;
 update public.volt_runs set answer=p_answer,sources=p_sources,status=p_status,error_message=p_error,finished_at=now(),
  input_tokens=coalesce((p_meter->>'input_tokens')::integer,0),output_tokens=coalesce((p_meter->>'output_tokens')::integer,0),tool_calls=coalesce((p_meter->>'tool_calls')::integer,0),
  model=coalesce(p_meter->>'model',model),usage_details=coalesce(p_meter->'usage_details','{}'),cost_usd=cost,usage_uncertain=uncertain,reserved_usd=case when uncertain then reserved_usd else 0 end
 where id=p_run and user_id=p_user;
 return p_status;
end$$;
revoke all on function public.volt_finish_paid_run(uuid,uuid,text,jsonb,jsonb,text,text) from public,anon,authenticated;
grant execute on function public.volt_finish_paid_run(uuid,uuid,text,jsonb,jsonb,text,text) to service_role;
