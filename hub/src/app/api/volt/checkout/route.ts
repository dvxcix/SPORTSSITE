import { voltWhopIdentity } from '@/lib/volt/whopIdentity'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireVoltAdmin } from '@/lib/volt/access'
import { readVoltAccount } from '@/lib/volt/accounts'
import { VOLT_OFFERS } from '@/lib/volt/member'
import { validId, VOLT_PAID_CREDITS } from '@/lib/volt/types'
import { voltWhop, verifyVoltOffer } from '@/lib/volt/commerce'
import { isTrustedWhopUrl } from '@/lib/whopUrl'
import { PLATFORM_URL } from '@/lib/platform'
import { consumeServerRateLimit } from '@/lib/serverRateLimit'
export const dynamic='force-dynamic'
const json=(value:unknown,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'private, no-store'}})
export async function GET(request:Request){
 const gate=await requireVoltAdmin(request);if(gate.error)return gate.error
 const id=new URL(request.url).searchParams.get('id');if(!validId(id))return json({error:'Invalid checkout'},400)
 const db=createAdminClient(),session=await db.from('volt_checkout_sessions').select('id').eq('id',id).eq('user_id',gate.userId!).maybeSingle()
 if(session.error||!session.data)return json({error:'Checkout unavailable'},404)
 const paid=await db.from('volt_purchases').select('payment_id,grant_id').eq('checkout_id',id).eq('user_id',gate.userId!).order('created_at',{ascending:false}).limit(1)
 if(paid.error)return json({error:'Payment verification unavailable'},503)
 if(!paid.data.length)return json({status:'awaiting'})
 const grant=await db.from('volt_credit_buckets').select('revoked_at').eq('id',paid.data[0].grant_id).eq('user_id',gate.userId!).single()
 if(grant.error)return json({error:'Payment verification unavailable'},503)
 return json({status:grant.data.revoked_at?'refunded':'fulfilled'})
}
export async function POST(request:Request){
 const gate=await requireVoltAdmin(request);if(gate.error)return gate.error
 if(!VOLT_PAID_CREDITS)return json({error:'Purchases are closed during the private pilot.'},403)
 if(Number(request.headers.get('content-length'))>1000)return json({error:'Request too large'},413)
 const body=await request.json().catch(()=>null),offer=VOLT_OFFERS.find(o=>o.key===body?.offerKey)
 if(!offer||!validId(body?.id))return json({error:'Choose a usage option.'},400)
 const rate=await consumeServerRateLimit(gate.userId!,'volt_checkout',6,300);if(!rate.available||!rate.allowed)return json({error:'Please wait before opening another checkout.'},429)
 try{
  const {account,usage}=await readVoltAccount(gate.userId!);if(account.billing_hold)return json({error:'Your billing account needs review.'},409)
  if(offer.kind==='monthly'&&usage.monthly)return json({error:'You already have a monthly plan. Manage it before changing plans.'},409)
  const db=createAdminClient(),catalog=await db.from('volt_credit_catalog').select('*').eq('offer_key',offer.key).eq('enabled',true).single()
  if(catalog.error||catalog.data.credits!==offer.credits||catalog.data.price_cents!==offer.priceCents||!catalog.data.whop_variant_id)return json({error:'This usage option is unavailable.'},503)
  await verifyVoltOffer(offer,catalog.data.whop_account_id,catalog.data.whop_product_id,catalog.data.whop_variant_id)
  if(offer.kind==='monthly'){
   const prior=await db.from('volt_purchases').select('membership_id').eq('user_id',gate.userId!).not('membership_id','is',null).order('created_at',{ascending:false}).limit(1).maybeSingle()
   if(prior.error)throw new Error('Membership lookup unavailable')
   if(prior.data){const member=await voltWhop('/memberships/'+prior.data.membership_id);if(member.id!==prior.data.membership_id||voltWhopIdentity(member,'account')!==catalog.data.whop_account_id)throw new Error('Membership verification unavailable');if(['active','trialing','past_due','paused'].includes(member.status))return json({error:'Manage your existing monthly plan before starting another.'},409)}
  }
  const opened=await db.rpc('volt_open_checkout',{p_user:gate.userId!,p_offer:offer.key,p_id:body.id})
  if(opened.error)return json({error:opened.error.message?.includes('monthly checkout already open')?'A monthly checkout is already open. Finish the original checkout or contact support.':'Checkout is unavailable. Please try again.'},409)
  const existing=await db.from('volt_checkout_sessions').select('*').eq('id',body.id).maybeSingle()
  if(existing.error)return json({error:'Checkout unavailable'},503)
  if(existing.data&&(existing.data.user_id!==gate.userId!||existing.data.offer_key!==offer.key))return json({error:'Checkout unavailable'},404)
  if(existing.data&&(existing.data.state==='review'||Date.now()-Date.parse(existing.data.created_at)>23*3600000))return json({error:'This checkout needs review. Please contact SlipSurge support.'},409)
  if(!existing.data)throw new Error('Checkout session unavailable')
  let configurationId=existing.data?.whop_configuration_id
  if(!configurationId){
   const configuration=await voltWhop('/checkout_configurations',{account_id:catalog.data.whop_account_id,variant_id:catalog.data.whop_variant_id,metadata:{internal_user_id:gate.userId!,slipsurge_volt_offer_key:offer.key,slipsurge_volt_checkout:body.id},redirect_url:`${PLATFORM_URL}/settings/volt?checkout=${body.id}`},`volt:checkout:${body.id}`)
   if(!/^ch_[A-Za-z0-9]+$/.test(configuration.id))throw new Error('Checkout could not be verified.')
   configurationId=configuration.id
   const saved=await db.from('volt_checkout_sessions').update({whop_configuration_id:configurationId,state:'ready'}).eq('id',body.id).eq('user_id',gate.userId!)
   if(saved.error)throw new Error('Checkout storage needs review.')
  }
  const configuration=await voltWhop('/checkout_configurations/'+configurationId)
  if(voltWhopIdentity(configuration,'variant')!==catalog.data.whop_variant_id||voltWhopIdentity(configuration,'account')!==catalog.data.whop_account_id||configuration.metadata?.internal_user_id!==gate.userId!||configuration.metadata?.slipsurge_volt_checkout!==body.id||configuration.metadata?.slipsurge_volt_offer_key!==offer.key||!isTrustedWhopUrl(configuration.purchase_url))throw new Error('Checkout ownership could not be verified.')
  return json({checkoutId:body.id,configurationId,purchaseUrl:configuration.purchase_url})
 }catch{return json({error:'Checkout is temporarily unavailable. Please try again.'},503)}
}
