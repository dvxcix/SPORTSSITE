import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { voltWhop } from './commerce'
import { verifiedVoltPayment, type VoltPaymentOffer } from './payment'
import { voltWhopIdentity } from './whopIdentity'
const object=(value:unknown):Record<string,unknown>=>value&&typeof value==='object'?value as Record<string,unknown>:{}
const text=(value:unknown)=>typeof value==='string'?value:null

/** Called only after main-business signature verification. Known VOLT events
 * never enter tier/creator membership reconciliation. No browser grants. */
export async function handleVoltWebhook(db:SupabaseClient,eventId:string,type:string|undefined,data:Record<string,unknown>){
 const meta=object(data.metadata),variant=text(data.variant_id)||text(data.plan_id)||text(object(data.plan).id)
 let payment:Record<string,unknown>|null=null
 const refund=type?.startsWith('refund.')||type?.startsWith('dispute.')
 const paymentId=type==='payment.succeeded'?text(data.id):refund?text(data.payment_id)||text(data.payment)||text(object(data.payment).id):null
 if(refund&&paymentId&&/^pay_[A-Za-z0-9]+$/.test(paymentId))payment=await voltWhop('/payments/'+paymentId)
 const candidate=text(payment?.variant_id)||variant
 if(!candidate){if(meta.slipsurge_volt_offer_key)throw new Error('VOLT payment identity unavailable');return false}
 const catalog=await db.from('volt_credit_catalog').select('offer_key,kind,price_cents,credits,whop_variant_id,whop_product_id,whop_account_id').eq('whop_variant_id',candidate).maybeSingle()
 if(catalog.error)throw new Error('VOLT billing catalog unavailable')
 if(!catalog.data){if(meta.slipsurge_volt_offer_key)throw new Error('Unknown VOLT usage offer');return false}
 if(type?.startsWith('membership.')){
  const id=text(data.id);if(!id||!/^mem_[A-Za-z0-9]+$/.test(id))throw new Error('VOLT membership identity unavailable')
  const current=await voltWhop('/memberships/'+id)
  if(current.id!==id||voltWhopIdentity(current,'account')!==catalog.data.whop_account_id||current.variant_id!==candidate)throw new Error('VOLT membership business mismatch')
  const purchases=await db.from('volt_purchases').select('grant_id').eq('membership_id',id)
  if(purchases.error)throw new Error('VOLT membership lookup failed')
  if(purchases.data.length){const updated=await db.from('volt_credit_buckets').update({renews:current.status==='active'&&current.cancel_at_period_end===false}).in('id',purchases.data.map(p=>p.grant_id));if(updated.error)throw new Error('VOLT renewal status unavailable')}
  return true
 }
 if(type!=='payment.succeeded'&&!refund)return true
 if(!paymentId||!/^pay_[A-Za-z0-9]+$/.test(paymentId))throw new Error('VOLT payment identity unavailable')
 payment??=await voltWhop('/payments/'+paymentId)
 if(!payment||typeof payment!=='object'||Array.isArray(payment))throw new Error('VOLT payment response unavailable')
 const offer=catalog.data as VoltPaymentOffer
 if(payment.id!==paymentId||voltWhopIdentity(payment,'account')!==offer.whop_account_id||payment.variant_id!==offer.whop_variant_id)throw new Error('VOLT payment business mismatch')
 if(['refunded','auto_refunded'].includes(String(payment.substatus))){const revoked=await db.rpc('volt_revoke_payment_credits',{p_payment:paymentId,p_event:eventId});if(revoked.error)throw new Error('VOLT refund reconciliation failed');return true}
 if(refund||payment.substatus!=='succeeded'){
  const purchase=await db.from('volt_purchases').select('user_id').eq('payment_id',paymentId).maybeSingle()
  if(purchase.error)throw new Error('VOLT payment lookup failed')
  if(purchase.data){const held=await db.from('volt_accounts').update({billing_hold:true}).eq('user_id',purchase.data.user_id);if(held.error)throw new Error('VOLT payment review failed')}
  return true
 }
 const prior=await db.from('volt_purchases').select('payment_id,offer_key').eq('payment_id',paymentId).maybeSingle()
 if(prior.error)throw new Error('VOLT purchase lookup failed')
 if(prior.data){if(prior.data.offer_key!==offer.offer_key)throw new Error('VOLT purchase conflict');return true}
 // Recurring charges may omit checkout metadata. Bind them only through an
 // existing verified membership purchase; conflicting metadata is never replaced.
 if(offer.kind==='monthly'&&payment.billing_reason==='subscription_cycle'){
  const membershipId=text(payment.membership_id)
  if(!membershipId||!/^mem_[A-Za-z0-9]+$/.test(membershipId))throw new Error('VOLT renewal membership unavailable')
  const bound=await db.from('volt_purchases').select('user_id,checkout_id,offer_key').eq('membership_id',membershipId).eq('offer_key',offer.offer_key).order('created_at').limit(1).maybeSingle()
  if(bound.error||!bound.data)throw new Error('VOLT renewal needs the original verified purchase')
  const expected={internal_user_id:bound.data.user_id,slipsurge_volt_checkout:bound.data.checkout_id,slipsurge_volt_offer_key:bound.data.offer_key},metadata=object(payment.metadata)
  for(const [key,value] of Object.entries(expected))if(metadata[key]!=null&&metadata[key]!==value)throw new Error('VOLT renewal identity conflict')
  payment={...payment,metadata:{...metadata,...expected}}
 }
 const membership=offer.kind==='monthly'&&/^mem_[A-Za-z0-9]+$/.test(String(payment.membership_id))?await voltWhop('/memberships/'+payment.membership_id):undefined
 const verified=verifiedVoltPayment(payment,offer,membership)
 const fulfilled=await db.rpc('volt_fulfill_purchase',{p_user:verified.userId,p_offer:offer.offer_key,p_payment:verified.paymentId,p_checkout:verified.checkoutId,p_configuration:typeof verified.configurationId==='string'?verified.configurationId:null,p_membership:text(payment.membership_id),p_start:verified.start,p_end:verified.end,p_renews:verified.renews})
 if(fulfilled.error)throw new Error('VOLT credits could not be fulfilled')
 return true
}
