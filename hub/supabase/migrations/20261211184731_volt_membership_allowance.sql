-- Service-only, dormant until the pilot gates are deliberately changed.
-- No historical replay, customer grants, catalog activation or public access.
do $$ begin
 if not exists(select 1 from pg_class where oid='public.volt_credit_buckets'::regclass and relrowsecurity)
 or has_table_privilege('authenticated','public.volt_credit_buckets','select')
 or has_table_privilege('anon','public.volt_credit_buckets','select') then raise exception 'VOLT wallet preflight failed';end if;
end $$;

alter table public.volt_accounts add column allowance_anchor timestamptz;
create table public.volt_membership_receipts(
 payment_id text primary key check(payment_id ~ '^pay_[A-Za-z0-9]+$'),
 user_id uuid not null references public.volt_accounts(user_id),
 membership_id text not null check(membership_id ~ '^mem_[A-Za-z0-9]+$'),
 account_id text not null check(account_id ~ '^biz_[A-Za-z0-9]+$'),
 variant_id text not null check(variant_id ~ '^plan_[A-Za-z0-9]+$'),
 coverage_start timestamptz not null,coverage_end timestamptz not null,
 revoked boolean not null default false,verified_at timestamptz not null default now(),
 check(coverage_end>coverage_start),unique(payment_id,user_id)
);
alter table public.volt_membership_receipts enable row level security;
revoke all on public.volt_membership_receipts from public,anon,authenticated;
grant select,insert,update on public.volt_membership_receipts to service_role;
create index volt_membership_receipts_owner on public.volt_membership_receipts(user_id,coverage_end);

alter table public.volt_credit_buckets alter column payment_id drop not null;
alter table public.volt_credit_buckets alter column offer_key drop not null;
alter table public.volt_credit_buckets drop constraint volt_credit_buckets_kind_check;
alter table public.volt_credit_buckets add column membership_payment_id text;
alter table public.volt_credit_buckets add constraint volt_bucket_membership_receipt
 foreign key(membership_payment_id,user_id) references public.volt_membership_receipts(payment_id,user_id);
alter table public.volt_credit_buckets add constraint volt_bucket_kind
 check(kind in ('monthly','topup','included'));
alter table public.volt_credit_buckets add constraint volt_bucket_source
 check((kind='included' and payment_id is null and offer_key is null and membership_payment_id is not null and expires_at is not null)
 or (kind in ('monthly','topup') and payment_id is not null and offer_key is not null and membership_payment_id is null));
create unique index volt_included_period on public.volt_credit_buckets(user_id,starts_at) where kind='included';
create table public.volt_membership_bucket_receipts(
 bucket_id uuid not null,user_id uuid not null,payment_id text not null,
 primary key(bucket_id,payment_id),
 foreign key(bucket_id,user_id) references public.volt_credit_buckets(id,user_id),
 foreign key(payment_id,user_id) references public.volt_membership_receipts(payment_id,user_id)
);
alter table public.volt_membership_bucket_receipts enable row level security;
revoke all on public.volt_membership_bucket_receipts from public,anon,authenticated;
grant select,insert on public.volt_membership_bucket_receipts to service_role;

create function public.volt_membership_month(p_anchor timestamptz,p_at timestamptz)
returns table(starts_at timestamptz,ends_at timestamptz) language plpgsql immutable security invoker
set search_path='' set timezone='UTC' as $$
declare n integer;
begin
 if p_anchor is null or p_at is null or p_at<p_anchor then raise exception 'invalid allowance anniversary';end if;
 n:=(extract(year from p_at)::int-extract(year from p_anchor)::int)*12+extract(month from p_at)::int-extract(month from p_anchor)::int;
 starts_at:=p_anchor+make_interval(months=>n);
 if starts_at>p_at then n:=n-1;starts_at:=p_anchor+make_interval(months=>n);end if;
 ends_at:=p_anchor+make_interval(months=>n+1);
 return next;
end $$;
revoke all on function public.volt_membership_month(timestamptz,timestamptz) from public,anon,authenticated;
grant execute on function public.volt_membership_month(timestamptz,timestamptz) to service_role;

create function public.volt_sync_membership_allowance(p_user uuid,p_payment text,p_membership text,p_account text,p_variant text,
 p_start timestamptz,p_end timestamptz,p_anchor timestamptz,p_renews boolean default false)
returns uuid language plpgsql security invoker set search_path='' set timezone='UTC' as $$
declare a public.volt_accounts;r public.volt_membership_receipts;b public.volt_credit_buckets;
 window_start timestamptz;window_end timestamptz;result uuid;source text;anniversary timestamptz;
begin
 if p_start is null or p_end is null or p_anchor is null or p_anchor>now() or p_start>now() or p_end<=now()
 or p_end<=p_start then raise exception 'invalid paid membership coverage';end if;
 insert into public.volt_accounts(user_id) values(p_user) on conflict do nothing;
 select * into a from public.volt_accounts where user_id=p_user for update;
 select * into r from public.volt_membership_receipts where payment_id=p_payment;
 if found then
  if r.user_id<>p_user or r.membership_id<>p_membership or r.account_id<>p_account or r.variant_id<>p_variant
  or r.coverage_start<>p_start or r.coverage_end<>p_end then raise exception 'membership receipt conflict';end if;
  if r.revoked then raise exception 'membership payment revoked';end if;
  update public.volt_membership_receipts set verified_at=now() where payment_id=p_payment;
 else
  insert into public.volt_membership_receipts(payment_id,user_id,membership_id,account_id,variant_id,coverage_start,coverage_end)
  values(p_payment,p_user,p_membership,p_account,p_variant,p_start,p_end);
 end if;
 if a.allowance_anchor is null then
  update public.volt_accounts set allowance_anchor=p_anchor where user_id=p_user;
  a.allowance_anchor:=p_anchor;
 end if;
 -- Always derive from the original anchor, so Jan 31 -> Feb 28 -> Mar 31.
 -- Upgrades, annual billing and duplicate payments never reset this clock.
 select m.starts_at,least(m.ends_at,p_end) into window_start,window_end from public.volt_membership_month(a.allowance_anchor,now()) m;
 anniversary:=window_start;
 if window_start<p_start then window_start:=greatest(window_start,p_start);end if;
 -- The allowance key uses its anniversary, independent of receipt coverage.
 source:='included:'||p_user::text||':'||extract(epoch from anniversary)::text;
 select * into b from public.volt_credit_buckets where source_key=source;
 if found then
  if b.user_id<>p_user or b.kind<>'included' then raise exception 'included allowance conflict';end if;
  insert into public.volt_membership_bucket_receipts(bucket_id,user_id,payment_id) values(b.id,p_user,p_payment) on conflict do nothing;
  if not b.revoked and window_end>b.expires_at then
   update public.volt_credit_buckets set expires_at=window_end,membership_payment_id=p_payment,renews=(p_renews or p_end>window_end) where id=b.id;
  elsif not b.revoked then update public.volt_credit_buckets set renews=(p_renews or p_end>b.expires_at) where id=b.id;end if;
  return b.id;
 end if;
 -- 1,667 whole credits rounds $10 retail up by 0.2 cents at the top-up rate.
 insert into public.volt_credit_buckets(user_id,source_key,kind,amount,remaining,starts_at,expires_at,membership_payment_id,renews)
 values(p_user,source,'included',1667,1667,window_start,window_end,p_payment,(p_renews or p_end>window_end)) returning id into result;
 insert into public.volt_membership_bucket_receipts(bucket_id,user_id,payment_id) values(result,p_user,p_payment);
 insert into public.volt_credit_ledger(user_id,bucket_id,entry_key,kind,delta) values(p_user,result,'grant:'||source,'grant',1667);
 return result;
end $$;
revoke all on function public.volt_sync_membership_allowance(uuid,text,text,text,text,timestamptz,timestamptz,timestamptz,boolean) from public,anon,authenticated;
grant execute on function public.volt_sync_membership_allowance(uuid,text,text,text,text,timestamptz,timestamptz,timestamptz,boolean) to service_role;

create function public.volt_revoke_membership_allowance(p_payment text,p_event text) returns integer
language plpgsql security invoker set search_path='' as $$
declare owner_id uuid;b public.volt_credit_buckets;removed integer:=0;
begin
 select user_id into owner_id from public.volt_membership_receipts where payment_id=p_payment;
 if not found then return 0;end if;
 perform 1 from public.volt_accounts where user_id=owner_id for update;
 update public.volt_membership_receipts set revoked=true,verified_at=now() where payment_id=p_payment;
 for b in select x.* from public.volt_credit_buckets x join public.volt_membership_bucket_receipts r on r.bucket_id=x.id
 where r.payment_id=p_payment and not x.revoked for update of x loop
  update public.volt_credit_buckets set remaining=0,revoked=true,renews=false where id=b.id;
  insert into public.volt_credit_ledger(user_id,bucket_id,entry_key,kind,delta)
  values(b.user_id,b.id,'membership-revoke:'||b.id,'revoke',-b.remaining);
  removed:=removed+b.remaining;
  if b.remaining<b.amount then update public.volt_accounts set billing_hold=true where user_id=owner_id;end if;
 end loop;
 return removed;
end $$;
revoke all on function public.volt_revoke_membership_allowance(text,text) from public,anon,authenticated;
grant execute on function public.volt_revoke_membership_allowance(text,text) to service_role;

create or replace function public.volt_member_balance(p_user uuid) returns jsonb language sql stable security invoker set search_path='' as $$
 with current_buckets as(select b.*,c.title from public.volt_credit_buckets b left join public.volt_credit_catalog c on c.offer_key=b.offer_key
 where b.user_id=p_user and not b.revoked and b.starts_at<=now() and (b.expires_at is null or b.expires_at>now())),
 monthly as(select jsonb_build_object('total',sum(amount),'remaining',sum(remaining),'endsAt',min(expires_at),'renews',bool_or(renews),
 'name',case when count(*)=1 then max(title) else 'VOLT plans' end) value
 from current_buckets where kind='monthly' having count(*)>0),
 included as(select jsonb_build_object('total',amount,'remaining',remaining,'endsAt',expires_at,'renews',renews,'retailCents',1000) value
 from current_buckets where kind='included' order by expires_at,created_at limit 1)
 select jsonb_build_object('available',(select coalesce(sum(remaining),0) from current_buckets),
 'extra',(select coalesce(sum(remaining),0) from current_buckets where kind='topup'),'monthly',(select value from monthly),
 'included',(select value from included),'pending',(select coalesce(sum(reserved),0) from public.volt_credit_reservations where user_id=p_user and state in ('reserved','uncertain')))
$$;
revoke all on function public.volt_member_balance(uuid) from public,anon,authenticated;
grant execute on function public.volt_member_balance(uuid) to service_role;
