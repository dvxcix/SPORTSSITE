import assert from 'node:assert/strict'
import test from 'node:test'
import {readFile} from 'node:fs/promises'
import {PGlite} from '@electric-sql/pglite'
const db = new PGlite(), a='00000000-0000-4000-8000-000000000001', b='00000000-0000-4000-8000-000000000002', chat='00000000-0000-4000-8000-000000000003'
test('member wallet and settings preserve isolation, payment uniqueness and credit accounting',async t=>{
 try {
  await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create table users(id uuid primary key,account_type text);grant select on users to service_role;insert into users values('${a}','admin'),('${b}','user');`)
  for(const file of ['20261211095514_volt_private_pilot.sql','20261211105557_volt_opus_memory.sql','20261211121322_volt_efficiency_accounting.sql','20261211132011_volt_member_accounts.sql']) await db.exec(await readFile('supabase/migrations/'+file,'utf8'))
  await db.exec(`set role service_role;insert into volt_sparks(id,user_id,name,color,jersey,number) values('${a}','${a}','VOLT','#b4f64a','nba',7),('${b}','${b}','Other','#b4f64a','nfl',8);insert into volt_chats(id,user_id,spark_id) values('${chat}','${a}','${a}');insert into volt_accounts(user_id,active_spark_id) values('${a}','${a}'),('${b}','${b}');`)
  const start='2026-12-01T00:00:00Z',end='2099-01-01T00:00:00Z'
  const grant=(user:string,offer:string,payment:string,finish:string|null=end)=>db.query<{id:string}>(`select volt_grant_credits($1,$2,$3,$4,$5,$6) id`,[user,offer,'payment:'+payment,payment,start,finish])
  const run=async()=>{const id=crypto.randomUUID();await db.query(`insert into volt_runs(id,user_id,chat_id,prompt,model) values($1,$2,$3,'Research','claude-opus-5-5')`,[id,a,chat]);return id}
  const reserve=(id:string,n:number)=>db.query<{value:string}>(`select volt_reserve_credits($1,$2,$3) value`,[a,id,n])
  const settle=(id:string,n:number,uncertain=false)=>db.query<{value:string}>(`select volt_settle_credits($1,$2,$3,$4) value`,[a,id,n,uncertain])
  await t.test('all seven new tables and billing functions deny Data API roles',async()=>{
   for(const role of ['anon','authenticated']){await db.exec('set role '+role);for(const table of ['volt_accounts','volt_credit_catalog','volt_credit_buckets','volt_credit_reservations','volt_credit_ledger','volt_checkout_sessions','volt_purchases'])await assert.rejects(db.query('select * from '+table),/permission denied/);await assert.rejects(db.query(`select volt_grant_credits('${a}','plus-v1','test','pay_test',now(),now()+interval '1 month')`),/permission denied/);await db.exec('reset role')};await db.exec('set role service_role')
  })
  await t.test('active Spark foreign key cannot select another account’s character',async()=>{await assert.rejects(db.query('update volt_accounts set active_spark_id=$1 where user_id=$2',[b,a]),/foreign key/);assert.equal((await db.query<{n:number}>('select count(*)::int n from volt_credit_buckets')).rows[0].n,0)})
  const monthly=(await grant(a,'plus-v1','pay_month')).rows[0].id
  await t.test('signed payment replay returns one immutable grant; conflicting owner cannot claim it',async()=>{
   assert.equal((await grant(a,'plus-v1','pay_month')).rows[0].id,monthly)
   await assert.rejects(grant(b,'plus-v1','pay_month'),/credit grant conflict/)
   await assert.rejects(db.query(`select volt_grant_credits($1,'plus-v1','different-source','pay_month',$2,$3)`,[a,start,end]),/unique/)
   assert.equal((await db.query<{n:number}>(`select count(*)::int n from volt_credit_ledger where kind='grant'`)).rows[0].n,1)
  })
  await t.test('credits reserve once, settle actual usage and return unused allowance once',async()=>{
   const id=await run();assert.equal((await reserve(id,500)).rows[0].value,'reserved');assert.equal((await reserve(id,500)).rows[0].value,'reserved');await assert.rejects(reserve(id,501),/conflict/)
   assert.equal((await settle(id,73)).rows[0].value,'settled');assert.equal((await settle(id,73)).rows[0].value,'settled');await assert.rejects(settle(id,74),/conflict/)
   assert.equal((await db.query<{remaining:number}>('select remaining from volt_credit_buckets where id=$1',[monthly])).rows[0].remaining,2427)
  })
  await t.test('a run cannot reserve or settle against a different owner',async()=>{
   const id=await run();await grant(b,'topup-1000-v1','pay_other',null)
   await assert.rejects(db.query('select volt_reserve_credits($1,$2,100)',[b,id]),/not owned/)
   await assert.rejects(db.query('insert into volt_credit_reservations(run_id,user_id,reserved) values($1,$2,100)',[id,b]),/foreign key/)
  })
  await t.test('uncertain provider usage keeps its reservation until known settlement',async()=>{
   const id=await run();await reserve(id,500);assert.equal((await settle(id,0,true)).rows[0].value,'uncertain')
   assert.equal((await db.query<{remaining:number}>('select remaining from volt_credit_buckets where id=$1',[monthly])).rows[0].remaining,1927)
   await settle(id,50);assert.equal((await db.query<{remaining:number}>('select remaining from volt_credit_buckets where id=$1',[monthly])).rows[0].remaining,2377)
  })
  await t.test('insufficient balance and out-of-budget settlement cannot overdraw',async()=>{
   const id=await run();assert.equal((await reserve(id,2500)).rows[0].value,'insufficient');await reserve(id,20);await assert.rejects(settle(id,21),/outside reservation/);await settle(id,0)
  })
  await t.test('monthly credits are spent before persistent top-ups and ledger reconciles',async()=>{
   const extra=(await grant(a,'topup-1000-v1','pay_topup',null)).rows[0].id,id=await run();await reserve(id,2500);await settle(id,2400)
   const buckets=await db.query<{id:string;remaining:number}>('select id,remaining from volt_credit_buckets where user_id=$1',[a]);assert.equal(buckets.rows.find(r=>r.id===monthly)?.remaining,0);assert.equal(buckets.rows.find(r=>r.id===extra)?.remaining,977)
   const mismatch=await db.query<{n:number}>(`select count(*)::int n from volt_credit_buckets b where b.remaining<>(select coalesce(sum(delta),0) from volt_credit_ledger l where l.bucket_id=b.id)`);assert.equal(mismatch.rows[0].n,0)
  })
  await t.test('expired/future monthly grants cannot inflate currently available usage',async()=>{
   await db.query(`select volt_grant_credits($1,'plus-v1','expired','pay_expired','2026-01-01','2026-02-01')`,[a]);await db.query(`select volt_grant_credits($1,'plus-v1','future','pay_future','2098-01-01','2099-01-01')`,[a]);const id=await run();assert.equal((await reserve(id,1000)).rows[0].value,'insufficient')
  })
  await t.test('full refunds revoke unspent credits once and put spent-payment accounts on hold',async()=>{
   assert.equal((await db.query<{n:number}>(`select volt_revoke_payment_credits('pay_topup','refund1') n`)).rows[0].n,977)
   assert.equal((await db.query<{n:number}>(`select volt_revoke_payment_credits('pay_topup','refund1') n`)).rows[0].n,0)
   assert.equal((await db.query<{billing_hold:boolean}>('select billing_hold from volt_accounts where user_id=$1',[a])).rows[0].billing_hold,true)
   assert.equal((await reserve(await run(),1)).rows[0].value,'unavailable')
  })
  await t.test('service cannot rewrite the credit ledger or silently enable a catalog without verified IDs',async()=>{
   await assert.rejects(db.query(`update volt_credit_ledger set delta=999`),/permission denied|immutable/);await assert.rejects(db.query(`update volt_credit_catalog set enabled=true`),/check constraint/)
   assert.equal((await db.query<{n:number}>(`select count(*)::int n from volt_credit_catalog where enabled`)).rows[0].n,0)
   assert.equal((await db.query<{def:boolean}>(`select bool_or(prosecdef) def from pg_proc where proname in ('volt_grant_credits','volt_reserve_credits','volt_settle_credits','volt_revoke_payment_credits')`)).rows[0].def,false)
  })
  await t.test('purchase fulfillment is atomic, bound to the exact owned checkout, and replay-safe',async()=>{
   const checkout=crypto.randomUUID();await db.query(`insert into volt_checkout_sessions(id,user_id,offer_key,whop_configuration_id,state) values($1,$2,'topup-1000-v1','ch_owned','ready')`,[checkout,b])
   const fulfill=(user:string,config:string)=>db.query<{id:string}>(`select volt_fulfill_purchase($1,'topup-1000-v1','pay_fulfill',$2,$3,'mem_paid',$4,null) id`,[user,checkout,config,start])
   await assert.rejects(fulfill(a,'ch_owned'),/ownership/);await assert.rejects(fulfill(b,'ch_wrong'),/identity/)
   const first=(await fulfill(b,'ch_owned')).rows[0].id;assert.equal((await fulfill(b,'ch_owned')).rows[0].id,first)
   assert.equal((await db.query<{n:number}>(`select count(*)::int n from volt_purchases where payment_id='pay_fulfill'`)).rows[0].n,1)
  })
  await t.test('answer persistence and paid-credit settlement are one transaction; failed answers release their allowance',async()=>{
   const ownedChat=crypto.randomUUID();await db.query(`insert into volt_chats(id,user_id,spark_id) values($1,$2,$2)`,[ownedChat,b])
   async function paidRun(){const id=crypto.randomUUID();await db.query(`insert into volt_runs(id,user_id,chat_id,prompt,model) values($1,$2,$3,'Research','claude-opus-5-5')`,[id,b,ownedChat]);await db.query(`select volt_reserve_credits($1,$2,1000)`,[b,id]);return id}
   const id=await paidRun(),meter={model:'claude-opus-5-5',input_tokens:1000,output_tokens:100,cost_usd:.03,tool_calls:1,usage_uncertain:false,usage_details:{version:1}}
   const finish=(sources:unknown,status='complete')=>db.query(`select volt_finish_paid_run($1,$2,'Real answer',$3,$4,$5,null)`,[b,id,JSON.stringify(sources),JSON.stringify(meter),status])
   await assert.rejects(finish({invalid:'sources'}),/check constraint/)
   assert.equal((await db.query<{state:string}>('select state from volt_credit_reservations where run_id=$1',[id])).rows[0].state,'reserved')
   await finish([]);await finish([]);const row=(await db.query<{charged:number;status:string;answer:string}>(`select x.charged,r.status,r.answer from volt_credit_reservations x join volt_runs r on r.id=x.run_id where r.id=$1`,[id])).rows[0];assert.equal(row.charged,30);assert.equal(row.status,'complete');assert.equal(row.answer,'Real answer')
   const failed=await paidRun();await db.query(`select volt_finish_paid_run($1,$2,'','[]',$3,'failed','Provider unavailable')`,[b,failed,JSON.stringify(meter)]);assert.equal((await db.query<{charged:number}>('select charged from volt_credit_reservations where run_id=$1',[failed])).rows[0].charged,0)
   const balance=(await db.query<{value:{pending:number;available:number}}>('select volt_member_balance($1) value',[b])).rows[0].value;assert.equal(balance.pending,0);assert.equal(balance.available,1970)
  })
  await t.test('monthly checkout retries reuse identity and unresolved checkouts block a second charge path',async()=>{
   await db.exec(`update volt_credit_catalog set whop_product_id='prod_checkout',whop_variant_id='plan_checkout',whop_account_id='biz_checkout',enabled=true where offer_key='pro-v1'`)
   const id=crypto.randomUUID(),open=(user:string,request=id)=>db.query<{id:string}>(`select volt_open_checkout($1,'pro-v1',$2) id`,[user,request])
   assert.equal((await open(b)).rows[0].id,id);assert.equal((await open(b)).rows[0].id,id)
   await assert.rejects(open(b,crypto.randomUUID()),/monthly checkout already open/)
   await assert.rejects(open(a),/billing account unavailable/)
   await db.query(`update volt_accounts set billing_hold=false where user_id=$1`,[a])
   await assert.rejects(open(a),/checkout ownership conflict/)
   assert.equal((await db.query<{n:number}>(`select count(*)::int n from volt_checkout_sessions where user_id=$1 and offer_key='pro-v1'`,[b])).rows[0].n,1)
  })
  await t.test('administrator reports aggregate balances and top-ups without private conversation content',async()=>{
   const report=(await db.query<{value:{members:Array<{user_id:string;remaining:number;topup_credits:number;topup_purchases:number}>;totals:{members:number}}}>(`select volt_admin_usage(now()-interval '30 days','remaining_asc',0) value`)).rows[0].value
   assert.equal(report.totals.members,2);const member=report.members.find(m=>m.user_id===b)!;assert.equal(member.remaining,1970);assert.equal(member.topup_credits,2000);assert.equal(member.topup_purchases,2)
   assert.doesNotMatch(JSON.stringify(report),/Real answer|Research|sources|prompt|answer/)
   await db.exec('set role authenticated');await assert.rejects(db.query(`select volt_admin_usage(now()-interval '30 days')`),/permission denied/);await assert.rejects(db.query(`select volt_open_checkout($1,'pro-v1',$2)`,[b,crypto.randomUUID()]),/permission denied/);await db.exec('set role service_role')
  })
 } finally {await db.close()}
})
