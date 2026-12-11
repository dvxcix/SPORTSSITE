import assert from 'node:assert/strict'
import test from 'node:test'
import {verifiedVoltPayment,moneyCents} from '../src/lib/volt/payment.ts'
import {voltCustomerHeaders,voltCustomerId} from '../src/lib/volt/identity.ts'
const user='00000000-0000-4000-8000-000000000001',checkout='00000000-0000-4000-8000-000000000002'
const offer={offer_key:'plus-v1',kind:'monthly',price_cents:1200,credits:2500,whop_variant_id:'plan_volt',whop_product_id:'prod_volt',whop_account_id:'biz_slipsurge'}
// Current API documented shape; illustrative fixtures, never a captured payment.
const payment={id:'pay_paid',account_id:'biz_slipsurge',variant_id:'plan_volt',product_id:'prod_volt',currency:'usd',status:'paid',substatus:'succeeded',subtotal:{amount:'12.00',currency:'usd'},total:{amount:'12.00',currency:'usd'},paid_at:'2026-12-10T12:00:00Z',membership_id:'mem_paid',checkout_configuration_id:'ch_owned',metadata:{internal_user_id:user,slipsurge_volt_offer_key:'plus-v1',slipsurge_volt_checkout:checkout},line_items:[{variant_id:'plan_volt',quantity:1}]}
const membership={id:'mem_paid',account_id:'biz_slipsurge',variant_id:'plan_volt',current_period_start:'2026-12-01T00:00:00Z',current_period_end:'2027-01-01T00:00:00Z'}
test('payment grants use verified paid amount, owned metadata and actual billing period',()=>{const p=verifiedVoltPayment(payment,offer,membership);assert.equal(p.userId,user);assert.equal(p.checkoutId,checkout);assert.equal(p.start,'2026-12-01T00:00:00.000Z');assert.equal(p.end,'2027-01-01T00:00:00.000Z')})
test('expanded membership account identity preserves paid periods and rejects conflicting scalar references',()=>{
 const expanded={...membership,account_id:undefined,account:{id:'biz_slipsurge'}}
 assert.equal(verifiedVoltPayment(payment,offer,expanded).end,'2027-01-01T00:00:00.000Z')
 assert.throws(()=>verifiedVoltPayment(payment,offer,{...expanded,account_id:'biz_other'}),/conflict/)
})
test('a provider paid event alone cannot grant wrong business/product/quantity, pending or refunded funds',()=>{
 for(const change of [{account_id:'biz_wrong'},{product_id:'prod_wrong'},{variant_id:'plan_wrong'},{status:'pending'},{substatus:'refunded'},{substatus:'partially_refunded'},{paid_at:null},{subtotal:{amount:'1200',currency:'usd'}},{total:{amount:'0',currency:'usd'}},{metadata:{...payment.metadata,internal_user_id:'someone'}},{line_items:[{variant_id:'plan_volt',quantity:2}]},{line_items:[]}])assert.throws(()=>verifiedVoltPayment({...payment,...change},offer,membership))
})
test('late payments never receive a fabricated newest billing period or a different membership',()=>{assert.throws(()=>verifiedVoltPayment(payment,offer,{...membership,current_period_start:'2026-12-20T00:00:00Z'}),/period/);assert.throws(()=>verifiedVoltPayment(payment,offer,{...membership,id:'mem_other'}),/membership/);assert.throws(()=>verifiedVoltPayment(payment,offer,{...membership,current_period_end:null}),/period/)})
test('one-time top-ups do not acquire a made-up expiration or monthly membership requirement',()=>{const topup={...offer,kind:'topup'};assert.equal(verifiedVoltPayment(payment,topup).end,null);assert.equal(moneyCents({amount:'12.3',currency:'usd'}),1230);assert.equal(moneyCents({amount:'12.345',currency:'usd'}),null)})
test('provider attribution is stable, opaque and server-supplied; invalid profile headers fail closed',()=>{assert.equal(voltCustomerId(user),voltCustomerId(user));assert.notEqual(voltCustomerId(user),user);assert.match(voltCustomerId(user),/^[a-f0-9]{64}$/);assert.notEqual(voltCustomerId(user),voltCustomerId(checkout));assert.deepEqual(voltCustomerHeaders({userId:voltCustomerId(user),profileId:'uprof_valid'}),{'anthropic-user-profile-id':'uprof_valid'});assert.throws(()=>voltCustomerHeaders({userId:user,profileId:'bad\r\nheader'}))})
