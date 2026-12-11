import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { build } from 'esbuild'
import { PGlite } from '@electric-sql/pglite'
const owner='00000000-0000-4000-8000-000000000001',other='00000000-0000-4000-8000-000000000002',checkout='00000000-0000-4000-8000-000000000003'
test('checkout status reads the real PostgreSQL schema after fulfillment and refund',async t=>{
 const pg=new PGlite(),state={user:owner,denied:false}
 try{
  await pg.exec(`create role anon;create role authenticated;create role service_role bypassrls;create table users(id uuid primary key,account_type text);grant select on users to service_role;insert into users values('${owner}','admin'),('${other}','user')`)
  for(const name of ['20261211095514_volt_private_pilot.sql','20261211105557_volt_opus_memory.sql','20261211121322_volt_efficiency_accounting.sql','20261211132011_volt_member_accounts.sql','20261211184731_volt_membership_allowance.sql'])await pg.exec(await readFile('supabase/migrations/'+name,'utf8'))
  await pg.exec(`set role service_role;insert into volt_accounts(user_id) values('${owner}');insert into volt_checkout_sessions(id,user_id,offer_key,whop_configuration_id,state) values('${checkout}','${owner}','topup-1000-v1','ch_owned','ready')`)
  const db={from(table:string){let fields='*',order='',limit='';const params:unknown[]=[],where:string[]=[]
   const run=async()=>{try{return{data:(await pg.query(`select ${fields} from ${table}${where.length?' where '+where.join(' and '):''}${order}${limit}`,params)).rows,error:null}}catch(error){return{data:null,error}}}
   const q={select(v:string){fields=v;return q},eq(k:string,v:unknown){params.push(v);where.push(`${k}=$${params.length}`);return q},in(k:string,vs:unknown[]){const placeholders=vs.map(v=>{params.push(v);return '$'+params.length});where.push(`${k} in (${placeholders.join(',')})`);return q},not(k:string,op:string,v:unknown){assert.equal(op,'is');assert.equal(v,null);where.push(`${k} is not null`);return q},order(k:string){order=` order by ${k} desc`;return q},limit(n:number){limit=` limit ${n}`;return q},async maybeSingle(){const r=await run();return{...r,data:r.data?.[0]??null}},async single(){const r=await run();return{...r,data:r.data?.[0]??null,error:r.error??(!r.data?.length?new Error('Missing'):null)}},then(done:(v:unknown)=>unknown){return run().then(done)}};return q}}
  Object.assign(globalThis,{voltCheckoutStatusFixture:{db,state}})
  const mocks:Record<string,string>={
   'server-only':'',
   '@/lib/supabase/admin':'export const createAdminClient=()=>globalThis.voltCheckoutStatusFixture.db',
   '@/lib/volt/access':'export const requireVoltAdmin=async()=>globalThis.voltCheckoutStatusFixture.state.denied?{error:Response.json({}, {status:403})}:{userId:globalThis.voltCheckoutStatusFixture.state.user}',
   '@/lib/volt/accounts':'export const readVoltAccount=async()=>{throw Error("No account read expected")}',
   '@/lib/volt/commerce':'export const voltWhop=async()=>{throw Error("No provider call expected")};export const verifyVoltOffer=async()=>{}',
   './commerce':'export const voltWhop=async(path)=>{if(path!=="/memberships/mem_monthly")throw Error("Unexpected membership");return {id:"mem_monthly",account_id:"biz_owned",variant_id:"plan_monthly"}}',
   '@/lib/serverRateLimit':'export const consumeServerRateLimit=async()=>{throw Error("No rate call expected")}',
  }
  const built=await build({stdin:{contents:"export {GET,POST} from './src/app/api/volt/checkout/route';export {readOwnedVoltPlan} from './src/lib/volt/recovery'",loader:'ts',resolveDir:resolve('.')},bundle:true,write:false,platform:'node',format:'cjs',tsconfig:'tsconfig.json',plugins:[{name:'status-database',setup(b){b.onResolve({filter:/.*/},a=>a.path in mocks?{path:a.path,namespace:'stub'}:undefined);b.onLoad({filter:/.*/,namespace:'stub'},a=>({contents:mocks[a.path],loader:'js'}))}}]})
  const target={exports:{} as {GET:(r:Request)=>Promise<Response>;POST:(r:Request)=>Promise<Response>;readOwnedVoltPlan:(db:unknown,user:string)=>Promise<{member:{id:string}}>}}
  new Function('module','exports','require',built.outputFiles[0].text)(target,target.exports,createRequire(import.meta.url))
  const read=()=>target.exports.GET(new Request('https://www.slipsurge.com/api/volt/checkout?id='+checkout))
  await t.test('unpaid checkout stays awaiting',async()=>assert.equal((await(await read()).json()).status,'awaiting'))
  await pg.query(`select volt_fulfill_purchase($1,'topup-1000-v1','pay_status',$2,'ch_owned',null,now(),null)`,[owner,checkout])
  await t.test('canonical ledger fulfillment is visible without a nonexistent revoked_at column',async()=>{const r=await read();assert.equal(r.status,200);assert.equal((await r.json()).status,'fulfilled');assert.equal(r.headers.get('cache-control'),'private, no-store')})
  await pg.query("select volt_revoke_payment_credits('pay_status','refund')")
  await t.test('refunded grant is shown as refunded',async()=>assert.equal((await(await read()).json()).status,'refunded'))
  await t.test('foreign sessions and non-admin callers cannot inspect payment state',async()=>{state.user=other;assert.equal((await read()).status,404);state.user=owner;state.denied=true;assert.equal((await read()).status,403);state.denied=false})
  await t.test('public purchases remain hard disabled even for an authenticated admin',async()=>assert.equal((await target.exports.POST(new Request('https://www.slipsurge.com/api/volt/checkout',{method:'POST'}))).status,403))
  await t.test('a newer top-up membership cannot hide the existing monthly plan',async()=>{
   const monthly='00000000-0000-4000-8000-000000000004',topup='00000000-0000-4000-8000-000000000005'
   await pg.exec(`update volt_credit_catalog set whop_account_id='biz_owned',whop_product_id='prod_owned',whop_variant_id='plan_monthly' where offer_key='plus-v1';insert into volt_checkout_sessions(id,user_id,offer_key,whop_configuration_id,state) values('${monthly}','${owner}','plus-v1','ch_monthly','ready'),('${topup}','${owner}','topup-1000-v1','ch_later','ready')`)
   await pg.query("select volt_fulfill_purchase($1,'plus-v1','pay_monthly',$2,'ch_monthly','mem_monthly',now(),now()+interval '30 days')",[owner,monthly])
   await pg.query("select volt_fulfill_purchase($1,'topup-1000-v1','pay_later',$2,'ch_later','mem_topup',now(),null)",[owner,topup])
   await pg.exec("reset role;update volt_purchases set created_at=now()+interval '1 minute' where payment_id='pay_later';set role service_role")
   assert.equal((await target.exports.readOwnedVoltPlan(db,owner)).member.id,'mem_monthly')
   await assert.rejects(target.exports.readOwnedVoltPlan(db,other),/No monthly plan/)
  })
  await t.test('overlapping real paid plan allocations remain visible in the monthly meter',async()=>{
   const pro='00000000-0000-4000-8000-000000000006'
   await pg.exec(`insert into volt_checkout_sessions(id,user_id,offer_key,whop_configuration_id,state) values('${pro}','${owner}','pro-v1','ch_pro','ready')`)
   await pg.query("select volt_fulfill_purchase($1,'pro-v1','pay_pro',$2,'ch_pro','mem_pro',now(),now()+interval '30 days',true)",[owner,pro])
   const {value}= (await pg.query<{value:{monthly:{total:number;remaining:number;renews:boolean};available:number;extra:number}}>('select volt_member_balance($1) value',[owner])).rows[0]
   assert.equal(value.monthly.total,8500);assert.equal(value.monthly.remaining,8500);assert.equal(value.monthly.renews,true);assert.equal(value.available,9500);assert.equal(value.extra,1000)
  })
 }finally{await pg.close()}
})
