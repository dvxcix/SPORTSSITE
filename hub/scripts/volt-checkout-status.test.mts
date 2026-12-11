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
  for(const name of ['20261211095514_volt_private_pilot.sql','20261211105557_volt_opus_memory.sql','20261211121322_volt_efficiency_accounting.sql','20261211132011_volt_member_accounts.sql'])await pg.exec(await readFile('supabase/migrations/'+name,'utf8'))
  await pg.exec(`set role service_role;insert into volt_accounts(user_id) values('${owner}');insert into volt_checkout_sessions(id,user_id,offer_key,whop_configuration_id,state) values('${checkout}','${owner}','topup-1000-v1','ch_owned','ready')`)
  const db={from(table:string){let fields='*',order='',limit='',params:unknown[]=[],where:string[]=[]
   const run=async()=>{try{return{data:(await pg.query(`select ${fields} from ${table}${where.length?' where '+where.join(' and '):''}${order}${limit}`,params)).rows,error:null}}catch(error){return{data:null,error}}}
   const q={select(v:string){fields=v;return q},eq(k:string,v:unknown){params.push(v);where.push(`${k}=$${params.length}`);return q},order(k:string){order=` order by ${k} desc`;return q},limit(n:number){limit=` limit ${n}`;return q},async maybeSingle(){const r=await run();return{...r,data:r.data?.[0]??null}},async single(){const r=await run();return{...r,data:r.data?.[0]??null,error:r.error??(!r.data?.length?new Error('Missing'):null)}},then(done:(v:unknown)=>unknown){return run().then(done)}};return q}}
  Object.assign(globalThis,{voltCheckoutStatusFixture:{db,state}})
  const mocks:Record<string,string>={
   'server-only':'',
   '@/lib/supabase/admin':'export const createAdminClient=()=>globalThis.voltCheckoutStatusFixture.db',
   '@/lib/volt/access':'export const requireVoltAdmin=async()=>globalThis.voltCheckoutStatusFixture.state.denied?{error:Response.json({}, {status:403})}:{userId:globalThis.voltCheckoutStatusFixture.state.user}',
   '@/lib/volt/accounts':'export const readVoltAccount=async()=>{throw Error("No account read expected")}',
   '@/lib/volt/commerce':'export const voltWhop=async()=>{throw Error("No provider call expected")};export const verifyVoltOffer=async()=>{}',
   '@/lib/serverRateLimit':'export const consumeServerRateLimit=async()=>{throw Error("No rate call expected")}',
  }
  const built=await build({stdin:{contents:"export {GET,POST} from './src/app/api/volt/checkout/route'",loader:'ts',resolveDir:resolve('.')},bundle:true,write:false,platform:'node',format:'cjs',tsconfig:'tsconfig.json',plugins:[{name:'status-database',setup(b){b.onResolve({filter:/.*/},a=>a.path in mocks?{path:a.path,namespace:'stub'}:undefined);b.onLoad({filter:/.*/,namespace:'stub'},a=>({contents:mocks[a.path],loader:'js'}))}}]})
  const target={exports:{} as {GET:(r:Request)=>Promise<Response>;POST:(r:Request)=>Promise<Response>}}
  new Function('module','exports','require',built.outputFiles[0].text)(target,target.exports,createRequire(import.meta.url))
  const read=()=>target.exports.GET(new Request('https://www.slipsurge.com/api/volt/checkout?id='+checkout))
  await t.test('unpaid checkout stays awaiting',async()=>assert.equal((await(await read()).json()).status,'awaiting'))
  await pg.query(`select volt_fulfill_purchase($1,'topup-1000-v1','pay_status',$2,'ch_owned',null,now(),null)`,[owner,checkout])
  await t.test('canonical ledger fulfillment is visible without a nonexistent revoked_at column',async()=>{const r=await read();assert.equal(r.status,200);assert.equal((await r.json()).status,'fulfilled');assert.equal(r.headers.get('cache-control'),'private, no-store')})
  await pg.query("select volt_revoke_payment_credits('pay_status','refund')")
  await t.test('refunded grant is shown as refunded',async()=>assert.equal((await(await read()).json()).status,'refunded'))
  await t.test('foreign sessions and non-admin callers cannot inspect payment state',async()=>{state.user=other;assert.equal((await read()).status,404);state.user=owner;state.denied=true;assert.equal((await read()).status,403);state.denied=false})
  await t.test('public purchases remain hard disabled even for an authenticated admin',async()=>assert.equal((await target.exports.POST(new Request('https://www.slipsurge.com/api/volt/checkout',{method:'POST'}))).status,403))
 }finally{await pg.close()}
})
