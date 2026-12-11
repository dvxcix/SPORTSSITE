import assert from 'node:assert/strict'
import test from 'node:test'
import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import {build} from 'esbuild'
const user='00000000-0000-4000-8000-000000000001',checkout='00000000-0000-4000-8000-000000000002'
const offer={offer_key:'topup-1000-v1',kind:'topup',price_cents:600,credits:1000,whop_variant_id:'plan_volt',whop_product_id:'prod_volt',whop_account_id:'biz_slipsurge'}
const base={id:'pay_valid',account_id:'biz_slipsurge',variant_id:'plan_volt',product_id:'prod_volt',currency:'usd',status:'paid',substatus:'succeeded',subtotal:{amount:'6.00',currency:'usd'},total:{amount:'6.00',currency:'usd'},paid_at:'2026-01-11T00:00:00Z',checkout_configuration_id:'ch_valid',membership_id:null,line_items:[{variant_id:'plan_volt',quantity:1}],metadata:{internal_user_id:user,slipsurge_volt_offer_key:offer.offer_key,slipsurge_volt_checkout:checkout}}
const fixture={payment:{...base} as Record<string,unknown>,bound:false,membership:{} as Record<string,unknown>,prior:false,held:false,calls:[] as Array<{name:string;args:Record<string,unknown>}>}
const db={from(table:string){const filters:Array<[string,unknown]>=[];let patch:unknown;const q={select(){return q},eq(k:string,v:unknown){filters.push([k,v]);return q},order(){return q},limit(){return q},update(v:unknown){patch=v;return q},async maybeSingle(){return {data:table==='volt_credit_catalog'?(filters.some(([k,v])=>k==='whop_variant_id'&&v===offer.whop_variant_id)?offer:null):fixture.bound&&filters.some(([k])=>k==='membership_id')?{user_id:user,checkout_id:checkout,offer_key:offer.offer_key}:fixture.prior?{payment_id:'pay_valid',offer_key:offer.offer_key,user_id:user}:null,error:null}},then(done:(v:unknown)=>unknown){assert.equal(table,'volt_accounts');assert.deepEqual(patch,{billing_hold:true});assert.ok(filters.some(([k,v])=>k==='user_id'&&v===user));fixture.held=true;return Promise.resolve({error:null}).then(done)}};return q},async rpc(name:string,args:Record<string,unknown>){fixture.calls.push({name,args});return {data:'grant-id',error:null}}}
Object.assign(globalThis,{voltWebhookFixture:fixture})
const built=await build({stdin:{contents:"export {handleVoltWebhook} from './src/lib/volt/webhook'",loader:'ts',resolveDir:resolve('.')},bundle:true,write:false,platform:'node',format:'cjs',tsconfig:'tsconfig.json',plugins:[{name:'whop-fixture',setup(b){b.onResolve({filter:/^(server-only|\.\/commerce)$/},a=>({path:a.path,namespace:'stub'}));b.onLoad({filter:/.*/,namespace:'stub'},a=>({contents:a.path==='server-only'?'':'export const voltWhop=async(path)=>path.startsWith("/memberships/")?globalThis.voltWebhookFixture.membership:globalThis.voltWebhookFixture.payment',loader:'js'}))}}]})
const target={exports:{} as {handleVoltWebhook:(db:unknown,id:string,type:string,data:Record<string,unknown>)=>Promise<boolean>}}
new Function('module','exports','require',built.outputFiles[0].text)(target,target.exports,createRequire(import.meta.url))
const reset=()=>{fixture.payment={...base};fixture.bound=false;fixture.membership={};fixture.prior=false;fixture.held=false;fixture.calls=[]}
const send=(type='payment.succeeded',data:Record<string,unknown>={id:'pay_valid',variant_id:'plan_volt'})=>target.exports.handleVoltWebhook(db,'event',type,data)
test('ordinary tier events pass through, while confirmed VOLT payments fulfill only the owned offer',async()=>{
 reset();assert.equal(await send('payment.succeeded',{id:'pay_other',variant_id:'plan_tier'}),false);assert.equal(fixture.calls.length,0)
 assert.equal(await send(),true);assert.equal(fixture.calls.length,1);assert.equal(fixture.calls[0].name,'volt_fulfill_purchase');assert.equal(fixture.calls[0].args.p_user,user);assert.equal(fixture.calls[0].args.p_checkout,checkout)
})
test('replayed payments do not allocate another grant and wrong provider scope cannot grant',async()=>{
 reset();fixture.prior=true;assert.equal(await send(),true);assert.equal(fixture.calls.length,0)
 fixture.payment={...base,account_id:'biz_other'};await assert.rejects(send(),/business mismatch/);assert.equal(fixture.calls.length,0)
})
test('a refund or dispute event can never become a purchase grant while canonical status is still paid',async()=>{
 for(const type of ['refund.created','refund.updated','dispute.created']){reset();assert.equal(await send(type,{payment_id:'pay_valid'}),true);assert.equal(fixture.calls.length,0);fixture.prior=true;await send(type,{payment_id:'pay_valid'});assert.equal(fixture.held,true);assert.equal(fixture.calls.length,0)}
})
test('confirmed full refunds revoke once through the payment-bound database operation',async()=>{
 reset();fixture.payment={...base,substatus:'refunded'};assert.equal(await send('refund.updated',{payment_id:'pay_valid'}),true);assert.deepEqual(fixture.calls,[{name:'volt_revoke_payment_credits',args:{p_payment:'pay_valid',p_event:'event'}}])
})

test('renewals without duplicated checkout metadata require the original verified membership binding',async()=>{reset();fixture.bound=true;const original=offer.kind;offer.kind='monthly';fixture.payment={...base,id:'pay_renewal',membership_id:'mem_owned',billing_reason:'subscription_cycle',metadata:null,checkout_configuration_id:null};fixture.membership={id:'mem_owned',account:{id:'biz_slipsurge'},variant_id:'plan_volt',status:'active',cancel_at_period_end:false,current_period_start:'2026-01-01T00:00:00Z',current_period_end:'2026-02-01T00:00:00Z'};try{await target.exports.handleVoltWebhook(db,'renewal','payment.succeeded',{id:'pay_renewal',variant_id:'plan_volt'});assert.equal(fixture.calls[0].args.p_user,user);assert.equal(fixture.calls[0].args.p_checkout,checkout);fixture.calls=[];fixture.payment.metadata={internal_user_id:'00000000-0000-4000-8000-000000000099'};await assert.rejects(target.exports.handleVoltWebhook(db,'conflict','payment.succeeded',{id:'pay_renewal',variant_id:'plan_volt'}),/conflict/);assert.equal(fixture.calls.length,0);fixture.bound=false;fixture.payment.metadata=null;await assert.rejects(target.exports.handleVoltWebhook(db,'missing','payment.succeeded',{id:'pay_renewal',variant_id:'plan_volt'}),/original verified/)}finally{offer.kind=original;reset()}})
