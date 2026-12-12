import assert from 'node:assert/strict'
import test from 'node:test'
import {build} from 'esbuild'
import {resolve} from 'node:path'
import {createRequire} from 'node:module'
const owner='00000000-0000-4000-8000-000000000001',id='00000000-0000-4000-8000-000000000002'
const offer={offer_key:'topup-1000-v1',kind:'topup',price_cents:600,credits:1000,whop_variant_id:'plan_owned',whop_product_id:'prod_owned',whop_account_id:'biz_owned',enabled:true}
const fixture={foreign:false,conflict:false,denied:false,pages:0,fulfilled:0,mutation:false,incomplete:false,monthly:false,calls:[] as string[]}
const configuration=()=>({id:'ch_owned',account_id:'biz_owned',variant:{id:'plan_owned'},...(fixture.conflict?{variant_id:'plan_foreign'}:{}),metadata:{internal_user_id:owner,slipsurge_volt_checkout:id,slipsurge_volt_offer_key:offer.offer_key},purchase_url:'https://whop.com/checkout/ch_owned'})
const db={from(table:string){const filters:Record<string,unknown>={};const q={select(){return q},eq(k:string,v:unknown){filters[k]=v;return q},in(){return q},not(){return q},order(){return q},limit(){return q},async maybeSingle(){if(table==='volt_checkout_sessions'){assert.equal(filters.user_id??owner,owner);return{data:fixture.foreign?null:{id,user_id:owner,offer_key:offer.offer_key,whop_configuration_id:'ch_owned',created_at:new Date().toISOString(),state:'ready'},error:null}}return{data:table==='volt_purchases'&&fixture.monthly?{membership_id:'mem_owned',offer_key:offer.offer_key,grant_id:'grant_owned'}:null,error:null}},async single(){return{data:{...offer,kind:fixture.monthly?'monthly':offer.kind},error:null}}};return q},async rpc(){return {data:id,error:null}}}
async function remote(path:string,body?:unknown){fixture.calls.push(path);if(body){fixture.mutation=true;throw Error('Recovery cannot mutate provider payments')}
 if(path.startsWith('/memberships/'))return {id:'mem_owned',account:{id:'biz_owned'},variant_id:'plan_owned',current_period_start:'2026-01-01T00:00:00Z',current_period_end:'2026-02-01T00:00:00Z'}
 if(path.startsWith('/checkout_configurations/'))return configuration()
 if(path.startsWith('/payments?')){fixture.pages++;const p=new URL('https://whop.test'+path);assert.equal(p.searchParams.get('account_id'),'biz_owned');if(fixture.monthly)assert.equal(p.searchParams.get('membership_id'),'mem_owned');else assert.equal(p.searchParams.get('variant_id'),'plan_owned');return{data:fixture.pages===1||fixture.incomplete?[]:[{id:'pay_owned',checkout_configuration_id:'ch_owned'},...(fixture.monthly?[]:[{id:'pay_foreign',checkout_configuration_id:'ch_foreign'}])],page_info:{has_next_page:fixture.pages===1||fixture.incomplete,end_cursor:'page'+fixture.pages}}}
 return {membership_id:'mem_owned',paid_at:'2026-01-11T00:00:00Z',id:'pay_owned',account_id:fixture.foreign?'biz_foreign':'biz_owned',variant_id:'plan_owned',checkout_configuration_id:'ch_owned',status:'paid',substatus:'succeeded',metadata:{internal_user_id:owner,slipsurge_volt_checkout:id,slipsurge_volt_offer_key:offer.offer_key}}
}
Object.assign(globalThis,{voltRecoveryFixture:{fixture,db,remote,owner}})
const mocks:Record<string,string>={
 'server-only':'',
 '@/lib/supabase/admin':'export const createAdminClient=()=>globalThis.voltRecoveryFixture.db',
 '@/lib/volt/access':'export const requireVoltAdmin=async()=>globalThis.voltRecoveryFixture.fixture.denied?{error:Response.json({}, {status:403})}:{userId:globalThis.voltRecoveryFixture.owner}',
 '@/lib/volt/accounts':'export const readVoltAccount=async()=>({account:{billing_hold:false},usage:{}})',
 '@/lib/serverRateLimit':'export const consumeServerRateLimit=async()=>({available:true,allowed:true})',
 '@/lib/volt/types':'export const VOLT_PAID_CREDITS=true;export const validId=value=>typeof value==="string"&&/^[a-f0-9-]{36}$/.test(value)',
 './commerce':'export const voltWhop=(...args)=>globalThis.voltRecoveryFixture.remote(...args)',
 '@/lib/volt/commerce':'export const voltWhop=(...args)=>globalThis.voltRecoveryFixture.remote(...args);export const verifyVoltOffer=async()=>{}',
 './webhook':'export const handleVoltWebhook=async()=>{globalThis.voltRecoveryFixture.fixture.fulfilled++;return true}',
}
const built=await build({stdin:{contents:"export {recoverVoltCheckout,recoverVoltMonthly,voltPlanView} from './src/lib/volt/recovery';export {POST} from './src/app/api/volt/checkout/route'",loader:'ts',resolveDir:resolve('.')},bundle:true,write:false,platform:'node',format:'cjs',tsconfig:'tsconfig.json',plugins:[{name:'billing-fixture',setup(b){b.onResolve({filter:/.*/},a=>a.path in mocks?{path:a.path,namespace:'stub'}:undefined);b.onLoad({filter:/.*/,namespace:'stub'},a=>({contents:mocks[a.path],loader:'js'}))}}]})
const target={exports:{} as {recoverVoltMonthly:(db:unknown,user:string)=>Promise<{complete:boolean;matched:boolean}>;recoverVoltCheckout:(db:unknown,user:string,id:string)=>Promise<{complete:boolean;matched:boolean}>,POST:(req:Request)=>Promise<Response>,voltPlanView:(m:Record<string,unknown>)=>{manageUrl:string|null}}}
new Function('module','exports','require',built.outputFiles[0].text)(target,target.exports,createRequire(import.meta.url))
const reset=()=>{fixture.foreign=false;fixture.conflict=false;fixture.denied=false;fixture.pages=0;fixture.fulfilled=0;fixture.mutation=false;fixture.incomplete=false;fixture.monthly=false;fixture.calls=[]}
test('current expanded checkout variant is accepted; conflicting scalar identity is rejected',async()=>{reset();const request=()=>new Request('https://www.slipsurge.com/api/volt/checkout',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,offerKey:offer.offer_key,price:-1,quantity:-10,userId:'foreign'})});const r=await target.exports.POST(request());assert.equal(r.status,200);assert.equal((await r.json()).configurationId,'ch_owned');assert.equal(fixture.mutation,false);fixture.conflict=true;assert.equal((await target.exports.POST(request())).status,503)})
test('recovery follows actual cursors, excludes other checkouts and only reconciles canonical owned payments',async()=>{reset();const result=await target.exports.recoverVoltCheckout(db,owner,id);assert.equal(result.complete,true);assert.equal(result.matched,true);assert.equal(fixture.pages,2);assert.equal(fixture.fulfilled,1);assert.equal(fixture.mutation,false);assert.equal(fixture.calls.some(p=>p.includes('pay_foreign')),false)})
test('another account cannot use recovery to inspect or grant its checkout',async()=>{reset();fixture.foreign=true;await assert.rejects(target.exports.recoverVoltCheckout(db,owner,id),/unavailable/);assert.equal(fixture.calls.length,0);assert.equal(fixture.fulfilled,0)})
test('large provider histories stop honestly instead of claiming complete recovery',async()=>{reset();fixture.incomplete=true;const result=await target.exports.recoverVoltCheckout(db,owner,id);assert.equal(result.complete,false);assert.equal(fixture.pages,3);assert.equal(fixture.fulfilled,0)})
test('billing management accepts only canonical Whop HTTPS URLs without embedded credentials',()=>{for(const manage_url of ['javascript:alert(1)','https://whop.com.evil.test','https://user:secret@whop.com/x','http://whop.com/x'])assert.equal(target.exports.voltPlanView({manage_url}).manageUrl,null)})

test('missed renewal receipts are recovered only through a previously owned verified membership',async()=>{reset();fixture.monthly=true;const result=await target.exports.recoverVoltMonthly(db,owner);assert.equal(result.complete,true);assert.equal(result.matched,true);assert.equal(fixture.fulfilled,1);assert.equal(fixture.mutation,false)})
