import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'

const user='00000000-0000-4000-8000-000000000001',plan='plan_2uISqRWL3Re5v'
const start=new Date(Date.now()-10*86400000).toISOString(),end=new Date(Date.now()+20*86400000).toISOString()
const state={tier:'ultimate',plan,foreign:false,unpaid:false,refunded:false,repeat:false,dbFail:false,pages:0,requests:[] as string[],calls:[] as Array<{name:string;args:any}>}
const member=()=>({id:'mem_owned',variant_id:plan,account:{id:'biz_owned'},product:{id:'prod_membership'},status:'active',current_period_start:start,current_period_end:end,created_at:start,cancel_at_period_end:false})
const payment=()=>({id:'pay_owned',account_id:state.foreign?'biz_foreign':'biz_owned',variant_id:plan,product_id:'prod_membership',membership_id:'mem_owned',status:state.unpaid?'pending':'paid',substatus:state.refunded?'refunded':'succeeded',total:{amount:'29.99',currency:'usd'},currency:'usd',billing_reason:'subscription_cycle',paid_at:start,line_items:[{variant_id:plan,quantity:1}],metadata:null})
const db={from(table:string){const q={select(){return q},eq(){return q},update(){return q},async maybeSingle(){return{error:null,data:table==='users'?{tier:state.tier,whop_plan_id:state.plan,whop_membership_id:'mem_owned',whop_user_id:null}:table==='volt_membership_receipts'?{user_id:user,account_id:'biz_owned',variant_id:plan}:null}},then(done:(value:any)=>unknown){return Promise.resolve({error:null}).then(done)}};return q},async rpc(name:string,args:any){state.calls.push({name,args});return{error:state.dbFail?new Error('Unavailable'):null,data:'bucket'}}}
const built=await build({stdin:{contents:"export {syncVoltMembershipAllowance,handleVoltMembershipRefund,VOLT_MEMBERSHIP_ALLOWANCE_ENABLED} from './src/lib/volt/membershipBilling'",resolveDir:resolve('.'),loader:'ts'},bundle:true,write:false,platform:'node',format:'cjs',tsconfig:'tsconfig.json',plugins:[{name:'membership-fixture',setup(b){b.onResolve({filter:/^(server-only|\.\/commerce|@\/lib\/whopRepricedUltimate)$/},a=>({path:a.path,namespace:'stub'}));b.onLoad({filter:/.*/,namespace:'stub'},a=>({contents:a.path==='server-only'?'':a.path==='./commerce'?"export const VOLT_WHOP_VERSION='2026-12-09-2'":"export const resolveRepricedUltimatePlan=async()=>null",loader:'js'}))}}]})
const target={exports:{} as {VOLT_MEMBERSHIP_ALLOWANCE_ENABLED:boolean;syncVoltMembershipAllowance:(db:unknown,id:string)=>Promise<any>;handleVoltMembershipRefund:(db:unknown,id:string,type:string,data:unknown,source:string)=>Promise<boolean>}}
new Function('module','exports','require',built.outputFiles[0].text)(target,target.exports,createRequire(import.meta.url))
const original=globalThis.fetch,originalKey=process.env.WHOP_API_KEY
const reset=()=>{Object.assign(state,{tier:'ultimate',plan,foreign:false,unpaid:false,refunded:false,repeat:false,dbFail:false,pages:0,requests:[],calls:[]})}
process.env.WHOP_API_KEY='synthetic-membership-key'
globalThis.fetch=(async(url,init)=>{
 const u=new URL(String(url));state.requests.push(u.pathname+u.search);assert.equal(u.origin,'https://api.whop.com');assert.ok(!init?.method||init.method==='GET');assert.equal(new Headers(init?.headers).get('Api-Version-Date'),'2026-12-09-2')
 if(u.pathname.endsWith('/memberships/mem_owned'))return Response.json(member())
 if(u.pathname.includes('/variants/'))return Response.json({id:plan,account:{id:'biz_owned'},product:{id:'prod_membership'}})
 if(u.pathname.endsWith('/payments')){state.pages++;assert.equal(u.searchParams.get('membership_id'),'mem_owned');assert.equal(u.searchParams.get('account_id'),'biz_owned');return Response.json({data:state.repeat?[]:[{id:'pay_owned',status:state.unpaid?'pending':'paid',paid_at:start}],page_info:{has_next_page:state.repeat,end_cursor:'same'}})}
 return Response.json(payment())
}) as typeof fetch

test.after(()=>{globalThis.fetch=original;if(originalKey===undefined)delete process.env.WHOP_API_KEY;else process.env.WHOP_API_KEY=originalKey})
test('allowance stays dormant; only an owned Ultimate subscription with a canonical paid receipt is reconciled',async()=>{
 reset();assert.equal(target.exports.VOLT_MEMBERSHIP_ALLOWANCE_ENABLED,false)
 assert.deepEqual(await target.exports.syncVoltMembershipAllowance(db,user),{eligible:true})
 assert.equal(state.calls.length,1);assert.equal(state.calls[0].name,'volt_sync_membership_allowance');assert.equal(state.calls[0].args.p_user,user);assert.equal(state.calls[0].args.p_payment,'pay_owned');assert.equal(state.calls[0].args.p_end,end);assert.equal('p_amount' in state.calls[0].args,false)
})
test('old Advanced and free accounts never trigger billing requests or grants',async()=>{
 for(const tier of ['free','advanced']){reset();state.tier=tier;assert.deepEqual(await target.exports.syncVoltMembershipAllowance(db,user),{eligible:false});assert.equal(state.requests.length,0);assert.equal(state.calls.length,0)}
})
test('unpaid renewals, foreign canonical payments and database failures cannot fabricate allowance',async()=>{
 reset();state.unpaid=true;assert.deepEqual(await target.exports.syncVoltMembershipAllowance(db,user),{eligible:false});assert.equal(state.calls.length,0)
 reset();state.foreign=true;await assert.rejects(target.exports.syncVoltMembershipAllowance(db,user),/scope mismatch/);assert.equal(state.calls.length,0)
 reset();state.dbFail=true;await assert.rejects(target.exports.syncVoltMembershipAllowance(db,user),/reconciled/)
})
test('missed refunds revoke only canonical payment-bound credits; creator events never touch base membership',async()=>{
 reset();state.refunded=true;assert.deepEqual(await target.exports.syncVoltMembershipAllowance(db,user),{eligible:false});assert.equal(state.calls[0].name,'volt_revoke_membership_allowance')
 reset();state.refunded=true;assert.equal(await target.exports.handleVoltMembershipRefund(db,'event','refund.updated',{payment_id:'pay_owned'},'main'),true);assert.equal(state.calls[0].args.p_payment,'pay_owned')
 reset();assert.equal(await target.exports.handleVoltMembershipRefund(db,'event','refund.updated',{payment_id:'pay_owned'},'creator'),false);assert.equal(state.requests.length,0)
})
test('repeating provider cursors fail promptly rather than claiming successful recovery',async()=>{
 reset();state.repeat=true;await assert.rejects(target.exports.syncVoltMembershipAllowance(db,user),/cursor/);assert.equal(state.pages,2);assert.equal(state.calls.length,0)
})
