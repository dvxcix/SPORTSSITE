import 'server-only'
import type {SupabaseClient} from '@supabase/supabase-js'
import {voltWhop} from './commerce'
import {handleVoltWebhook} from './webhook'
import {voltWhopIdentity} from './whopIdentity'
import {isTrustedWhopUrl} from '@/lib/whopUrl'
import {VOLT_OFFERS} from './member'

/** Only canonical payments belonging to an already owned checkout can recover
 * credits. No charge/retry/refund operation is ever invoked here. */
export async function recoverVoltCheckout(db:SupabaseClient,userId:string,id:string){
 const session=await db.from('volt_checkout_sessions').select('id,user_id,offer_key,whop_configuration_id,created_at').eq('id',id).eq('user_id',userId).maybeSingle()
 if(session.error||!session.data)throw new Error('Checkout unavailable')
 const offer=await db.from('volt_credit_catalog').select('*').eq('offer_key',session.data.offer_key).single()
 if(offer.error||!offer.data)throw new Error('Usage option unavailable')
 let after:string|undefined;const cursors=new Set<string>(),seen=new Set<string>(),deadline=Date.now()+35000;let found=false,refunded=false
 for(let page=0;page<3;page++){
  const query=new URLSearchParams({account_id:offer.data.whop_account_id,variant_id:offer.data.whop_variant_id,created_after:session.data.created_at,first:'25'})
  if(after)query.set('after',after)
  const result=await voltWhop('/payments?'+query)
  if(!Array.isArray(result.data)||typeof result.page_info?.has_next_page!=='boolean')throw new Error('Payment recovery unavailable')
  for(const entry of result.data){
   if(Date.now()>deadline||seen.size>=6)return {checked:true,matched:found,refunded,complete:false}
   if(!entry||typeof entry.id!=='string'||!/^pay_[A-Za-z0-9]+$/.test(entry.id))continue
   if(entry.checkout_configuration_id!==session.data.whop_configuration_id||!session.data.whop_configuration_id)continue
   if(seen.has(entry.id))continue;seen.add(entry.id)
   const payment=await voltWhop('/payments/'+entry.id)
   if(payment.id!==entry.id||voltWhopIdentity(payment,'account')!==offer.data.whop_account_id||payment.variant_id!==offer.data.whop_variant_id||payment.checkout_configuration_id!==session.data.whop_configuration_id||payment.metadata?.internal_user_id!==userId||payment.metadata?.slipsurge_volt_checkout!==id||payment.metadata?.slipsurge_volt_offer_key!==offer.data.offer_key)throw new Error('Payment recovery ownership mismatch')
   if(payment.status!=='paid'&&!['refunded','auto_refunded'].includes(payment.substatus))continue
   await handleVoltWebhook(db,'recovery:'+payment.id+':'+payment.substatus,'payment.succeeded',{id:payment.id,variant_id:payment.variant_id})
   found=true;refunded=['refunded','auto_refunded'].includes(payment.substatus)
  }
  if(!result.page_info?.has_next_page)return {checked:true,matched:found,refunded,complete:true}
  after=result.page_info.end_cursor
  if(!after||cursors.has(after))throw new Error('Payment recovery cursor unavailable')
  cursors.add(after)
 }
 return {checked:true,matched:found,complete:false}
}

export async function readOwnedVoltPlan(db:SupabaseClient,userId:string){
 const paid=await db.from('volt_purchases').select('membership_id,offer_key,grant_id').eq('user_id',userId).in('offer_key',VOLT_OFFERS.filter(offer=>offer.kind==='monthly').map(offer=>offer.key)).not('membership_id','is',null).order('created_at',{ascending:false}).limit(1).maybeSingle()
 if(paid.error||!paid.data)throw new Error('No monthly plan is available.')
 const offer=await db.from('volt_credit_catalog').select('whop_account_id,whop_variant_id,kind').eq('offer_key',paid.data.offer_key).single()
 const id=paid.data.membership_id
 if(offer.error||offer.data.kind!=='monthly'||!/^mem_[A-Za-z0-9]+$/.test(id))throw new Error('Plan verification unavailable.')
 const member=await voltWhop('/memberships/'+id)
 if(member.id!==id||voltWhopIdentity(member,'account')!==offer.data.whop_account_id||member.variant_id!==offer.data.whop_variant_id)throw new Error('Plan ownership could not be verified.')
 return {db,member,paid:paid.data}
}
export function voltPlanView(member:Record<string,unknown>){
 const end=typeof member.current_period_end==='string'&&Number.isFinite(Date.parse(member.current_period_end))?member.current_period_end:null
 return {status:String(member.status),renews:['active','past_due','trialing'].includes(String(member.status))&&member.cancel_at_period_end===false,endsAt:end,manageUrl:isTrustedWhopUrl(member.manage_url)?member.manage_url:null}
}

/** Recover missing renewal receipts only for this account's previously paid
 * membership. Provider reads and idempotent fulfillment never retry a charge. */
export async function recoverVoltMonthly(db:SupabaseClient,userId:string){
 const {member}=await readOwnedVoltPlan(db,userId),account=voltWhopIdentity(member,'account')
 const before=Date.parse(String(member.current_period_start)),end=Date.parse(String(member.current_period_end))
 if(!Number.isFinite(before)||!Number.isFinite(end)||end<=before)throw new Error('Membership period unavailable')
 let after:string|undefined,matched=false;const cursors=new Set<string>(),seen=new Set<string>(),deadline=Date.now()+35000
 for(let page=0;page<3;page++){
  const query=new URLSearchParams({account_id:account!,membership_id:member.id,first:'25'});if(after)query.set('after',after)
  const result=await voltWhop('/payments?'+query)
  if(!Array.isArray(result.data)||typeof result.page_info?.has_next_page!=='boolean')throw new Error('Renewal history unavailable')
  for(const entry of result.data){
   if(Date.now()>deadline||seen.size>=6)return {checked:true,matched,complete:false}
   if(!entry||typeof entry.id!=='string'||!/^pay_[A-Za-z0-9]+$/.test(entry.id)||seen.has(entry.id))continue
   seen.add(entry.id)
   const payment=await voltWhop('/payments/'+entry.id)
   if(payment.id!==entry.id||payment.membership_id!==member.id||payment.variant_id!==member.variant_id||voltWhopIdentity(payment,'account')!==account)throw new Error('Renewal payment ownership mismatch')
   const refunded=['refunded','auto_refunded'].includes(payment.substatus),paid=Date.parse(String(payment.paid_at))
   if(!refunded&&(payment.status!=='paid'||paid<before||paid>=end||!Number.isFinite(paid)))continue
   await handleVoltWebhook(db,'recovery:'+payment.id+':'+payment.substatus,'payment.succeeded',{id:payment.id,variant_id:payment.variant_id});matched=true
  }
  if(!result.page_info?.has_next_page)return {checked:true,matched,complete:true}
  after=result.page_info.end_cursor;if(!after||cursors.has(after))throw new Error('Renewal recovery cursor unavailable');cursors.add(after)
 }
 return {checked:true,matched,complete:false}
}
