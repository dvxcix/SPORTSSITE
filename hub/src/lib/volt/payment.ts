import { validId } from './types'
import { voltWhopIdentity } from './whopIdentity'
export type VoltPaymentOffer={offer_key:string;kind:string;price_cents:number;credits:number;whop_variant_id:string;whop_product_id:string;whop_account_id:string}
export function moneyCents(value:unknown){
 if(!value||typeof value!=='object')return null
 const m=value as {amount?:unknown;currency?:unknown}
 if(m.currency!=='usd'||typeof m.amount!=='string'||!/^\d+(?:\.\d{1,2})?$/.test(m.amount))return null
 const [whole,fraction='']=m.amount.split('.'),n=Number(whole)*100+Number(fraction.padEnd(2,'0'))
 return Number.isSafeInteger(n)?n:null
}
/** Only canonical current-version provider objects, not a browser success or
 * an unverified webhook body. Names/emails/card data never enter our ledger. */
export function verifiedVoltPayment(payment:Record<string,unknown>,offer:VoltPaymentOffer,membership?:Record<string,unknown>){
 const metadata=payment.metadata as Record<string,unknown>|undefined
 if(voltWhopIdentity(payment,'account')!==offer.whop_account_id||payment.variant_id!==offer.whop_variant_id||voltWhopIdentity(payment,'product')!==offer.whop_product_id||payment.currency!=='usd'||!/^pay_[A-Za-z0-9]+$/.test(String(payment.id))||moneyCents(payment.subtotal)!==offer.price_cents)throw new Error('VOLT payment scope mismatch')
 if(!metadata||metadata.slipsurge_volt_offer_key!==offer.offer_key||!validId(metadata.internal_user_id)||!validId(metadata.slipsurge_volt_checkout))throw new Error('VOLT payment account link unavailable')
 const total=moneyCents(payment.total)
 if(payment.status!=='paid'||payment.substatus!=='succeeded'||total==null||total<=0)throw new Error('VOLT payment is not fully paid')
 const lines=Array.isArray(payment.line_items)?payment.line_items.filter(l=>l&&typeof l==='object'&&l.variant_id===offer.whop_variant_id):[]
 if(lines.length!==1||(payment.line_items as unknown[]).length!==1||lines[0].quantity!==1)throw new Error('VOLT payment quantity mismatch')
 if(payment.billing_reason&&!(offer.kind==='monthly'?['subscription_create','subscription_cycle','subscription']:['one_time']).includes(String(payment.billing_reason)))throw new Error('Unsupported VOLT billing reason')
 const paid=typeof payment.paid_at==='string'?Date.parse(payment.paid_at):NaN
 if(!Number.isFinite(paid)||paid>Date.now()+60000)throw new Error('VOLT payment time unavailable')
 let start=new Date(paid).toISOString(),end:string|null=null
 if(offer.kind==='monthly'){
  if(!membership||membership.id!==payment.membership_id||voltWhopIdentity(membership,'account')!==offer.whop_account_id||membership.variant_id!==offer.whop_variant_id)throw new Error('VOLT membership scope mismatch')
  const before=Date.parse(String(membership.current_period_start)),after=Date.parse(String(membership.current_period_end))
  // A delayed old payment must never grant the newest month twice.
  if(!Number.isFinite(before)||!Number.isFinite(after)||after<=before||paid<before||paid>=after)throw new Error('VOLT paid period needs reconciliation')
  start=new Date(before).toISOString();end=new Date(after).toISOString()
 }
 return {userId:metadata.internal_user_id,checkoutId:metadata.slipsurge_volt_checkout,paymentId:String(payment.id),configurationId:payment.checkout_configuration_id,start,end,renews:membership?.status==='active'&&membership.cancel_at_period_end===false}
}
