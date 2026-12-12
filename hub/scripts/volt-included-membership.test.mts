import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'
import { verifyMembershipAllowance, eligibleVoltMembershipPlan, VOLT_INCLUDED_CREDITS } from '../src/lib/volt/membershipAllowance.ts'
import { remainingPercent } from '../src/lib/volt/member.ts'

const user='00000000-0000-4000-8000-000000000001',other='00000000-0000-4000-8000-000000000002'
const plan='plan_2uISqRWL3Re5v'
const member={id:'mem_owned',account_id:'biz_owned',variant_id:plan,product_id:'prod_membership',user_id:'user_owned',status:'active',cancel_at_period_end:false,created_at:'2026-01-31T12:00:00Z',current_period_start:'2026-12-01T12:00:00Z',current_period_end:'2027-01-01T12:00:00Z'}
const payment={id:'pay_paid',account_id:'biz_owned',variant_id:plan,product_id:'prod_membership',membership_id:member.id,currency:'usd',status:'paid',substatus:'succeeded',total:{amount:'29.99',currency:'usd'},billing_reason:'subscription_cycle',paid_at:'2026-12-01T12:01:00Z',line_items:[{variant_id:plan,quantity:1}],metadata:{internal_user_id:user}}
const input={userId:user,whopUserId:'user_owned',membershipId:member.id,accountId:'biz_owned',canonicalPlanId:plan,membership:member,payment,now:Date.parse('2026-12-11T12:00:00Z')}
test('only paid Ultimate plans qualify; old Advanced, free and creator plans do not',()=>{
 assert.equal(eligibleVoltMembershipPlan(plan),true);assert.equal(eligibleVoltMembershipPlan('plan_Q1Ey6RMgjS9XQ'),true)
 for(const p of ['free','advanced','plan_3QSVT9Mr4cxVt','plan_C0wvFkX0sqiPm','plan_creator'])assert.equal(eligibleVoltMembershipPlan(p),false)
 assert.equal(verifyMembershipAllowance(input).paymentId,'pay_paid');assert.equal(VOLT_INCLUDED_CREDITS,1667)
})
test('allowance needs canonical paid coverage, exact ownership and a non-free, non-prorated payment',()=>{
 for(const patch of [{status:'pending'},{substatus:'refunded'},{substatus:'partially_refunded'},{total:{amount:'0',currency:'usd'}},{currency:'eur'},{membership_id:'mem_foreign'},{account_id:'biz_creator'},{variant_id:'plan_foreign'},{product_id:'prod_foreign'},{billing_reason:'manual'},{billing_reason:'subscription_update'},{line_items:[{variant_id:plan,quantity:-1}]},{metadata:{internal_user_id:other}},{paid_at:'2025-01-01T00:00:00Z'}])assert.throws(()=>verifyMembershipAllowance({...input,payment:{...payment,...patch}}))
 for(const patch of [{status:'trialing'},{status:'canceled'},{current_period_end:'2026-12-02T00:00:00Z'},{created_at:null},{user_id:'user_foreign'}])assert.throws(()=>verifyMembershipAllowance({...input,membership:{...member,...patch}}))
 assert.equal(verifyMembershipAllowance({...input,membership:{...member,status:'canceling',cancel_at_period_end:true}}).renews,false)
})
test('included and paid monthly pools share one dial without including persistent top-ups',()=>{
 assert.equal(remainingPercent({status:'active',available:2400,extra:1000,monthly:null,included:{total:1667,remaining:1400,endsAt:'2027-01-01',renews:true,retailCents:1000},checkoutEnabled:false,offers:[]}),83)
})

test('included wallet database: replay, monthly expiry, upgrade, refund and access isolation',async t=>{
 const db=new PGlite()
 try{
  await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create table users(id uuid primary key,account_type text);grant select on users to service_role;insert into users values('${user}','admin'),('${other}','user')`)
  for(const name of ['20261211095514_volt_private_pilot.sql','20261211105557_volt_opus_memory.sql','20261211121322_volt_efficiency_accounting.sql','20261211132011_volt_member_accounts.sql','20261211184731_volt_membership_allowance.sql'])await db.exec(await readFile('supabase/migrations/'+name,'utf8'))
  await db.exec('set role service_role')
  const start=new Date(Date.now()-10*86400000).toISOString(),end=new Date(Date.now()+365*86400000).toISOString()
  const grant=(owner=user,pay='pay_included',membership='mem_ultimate',finish=end,renews=true)=>db.query<{id:string}>(`select volt_sync_membership_allowance($1,$2,$3,'biz_owned','${plan}',$4,$5,$4,$6) id`,[owner,pay,membership,start,finish,renews])
  let bucket=''
  await t.test('grant is fixed, separate from paid plans, and replay cannot refill spent usage',async()=>{
   bucket=(await grant()).rows[0].id
   assert.equal((await grant()).rows[0].id,bucket)
   await db.query(`insert into volt_sparks(id,user_id,name,color,jersey,number) values($1,$1,'VOLT','#b4f64a','nba',7);`,[user])
   await db.query(`insert into volt_chats(id,user_id,spark_id) values($1,$1,$1)`,[user])
   const run=crypto.randomUUID();await db.query(`insert into volt_runs(id,user_id,chat_id,prompt,model) values($1,$2,$2,'Research','claude-opus-5-5')`,[run,user])
   await db.query('select volt_reserve_credits($1,$2,500)',[user,run]);await db.query('select volt_settle_credits($1,$2,267,false)',[user,run])
   await grant();assert.equal((await db.query<{n:number}>('select remaining n from volt_credit_buckets where id=$1',[bucket])).rows[0].n,1400)
   const balance=(await db.query<{v:any}>('select volt_member_balance($1) v',[user])).rows[0].v
   assert.equal(balance.included.total,1667);assert.equal(balance.included.retailCents,1000);assert.equal(balance.monthly,null);assert.equal(balance.available,1400)
  })
  await t.test('annual payments supply one anniversary month at a time; Jan 31 and time zones remain stable',async()=>{
   for(const [at,start,end] of [['2027-02-28T12:00:00Z','2027-02-28T12:00:00Z','2027-03-31T12:00:00Z'],['2027-03-30T12:00:00Z','2027-02-28T12:00:00Z','2027-03-31T12:00:00Z'],['2027-03-31T12:00:00Z','2027-03-31T12:00:00Z','2027-04-30T12:00:00Z']]){
    const r=(await db.query<{starts_at:Date;ends_at:Date}>(`select * from volt_membership_month('2026-01-31T12:00:00Z',$1)`,[at])).rows[0]
    assert.equal(new Date(r.starts_at).toISOString(),new Date(start).toISOString());assert.equal(new Date(r.ends_at).toISOString(),new Date(end).toISOString())
   }
   await db.exec("set timezone='Pacific/Honolulu'");assert.equal((await grant()).rows[0].id,bucket);await db.exec("set timezone='UTC'")
   const duration=(await db.query<{days:number}>('select extract(epoch from expires_at-starts_at)/86400 days from volt_credit_buckets where id=$1',[bucket])).rows[0].days
   assert.ok(Number(duration)<=31)
   await grant(user,'pay_included','mem_ultimate',end,false)
   const annual=(await db.query<{v:any}>('select volt_member_balance($1) v',[user])).rows[0].v
   assert.equal(annual.included.renews,true,'A paid annual membership still resets monthly after stopping next year’s renewal')
  })
  await t.test('another Ultimate subscription or upgrade cannot create a second allowance that month',async()=>{
   assert.equal((await grant(user,'pay_upgrade','mem_new')).rows[0].id,bucket)
   assert.equal((await db.query<{n:number}>("select count(*)::int n from volt_credit_buckets where kind='included'")).rows[0].n,1)
   await assert.rejects(grant(other,'pay_included'),/receipt conflict/)
   await assert.rejects(grant(user,'pay_expired','mem_expired',new Date(Date.now()-86400000).toISOString()),/coverage/)
  })
  await t.test('included allowance does not block a paid VOLT plan or merge with persistent top-ups',async()=>{
   await db.query(`select volt_grant_credits($1,'topup-1000-v1','payment:pay_extra','pay_extra',now(),null)`,[user])
   await db.exec("update volt_credit_catalog set whop_product_id='prod_v',whop_variant_id='plan_v',whop_account_id='biz_owned',enabled=true where offer_key='plus-v1'")
   await db.query(`select volt_open_checkout($1,'plus-v1',$2)`,[user,crypto.randomUUID()])
   const balance=(await db.query<{v:any}>('select volt_member_balance($1) v',[user])).rows[0].v
   assert.equal(balance.extra,1000);assert.equal(balance.monthly,null);assert.equal(balance.available,2400)
  })
  await t.test('refunds revoke once across receipt changes, preserve top-ups and hold already-spent balances',async()=>{
   assert.equal((await db.query<{n:number}>("select volt_revoke_membership_allowance('pay_included','event') n")).rows[0].n,1400)
   assert.equal((await db.query<{n:number}>("select volt_revoke_membership_allowance('pay_included','event2') n")).rows[0].n,0)
   const balance=(await db.query<{v:any}>('select volt_member_balance($1) v',[user])).rows[0].v
   assert.equal(balance.included,null);assert.equal(balance.extra,1000)
   assert.equal((await db.query<{v:boolean}>('select billing_hold v from volt_accounts where user_id=$1',[user])).rows[0].v,true)
   await assert.rejects(grant(),/revoked/)
  })
  await t.test('Data API roles cannot read receipt identities or grant/revoke allowances',async()=>{
   for(const role of ['anon','authenticated']){
    await db.exec('set role '+role)
    for(const table of ['volt_membership_receipts','volt_membership_bucket_receipts'])await assert.rejects(db.query('select * from '+table),/permission denied/)
    await assert.rejects(grant(),/permission denied/);await assert.rejects(db.query("select volt_revoke_membership_allowance('pay_included','event')"),/permission denied/)
    await db.exec('reset role')
   }
  })
 }finally{await db.close()}
})
