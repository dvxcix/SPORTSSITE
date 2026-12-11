import { voltWhopIdentity } from '@/lib/volt/whopIdentity'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireVoltAdmin } from '@/lib/volt/access'
import { voltWhop } from '@/lib/volt/commerce'
import { consumeServerRateLimit } from '@/lib/serverRateLimit'
export const dynamic='force-dynamic'
const json=(value:unknown,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'private, no-store'}})

/** Membership identity comes only from this account's verified purchases. */
async function ownedPlan(userId:string){
 const db=createAdminClient()
 const paid=await db.from('volt_purchases').select('membership_id,offer_key,grant_id').eq('user_id',userId).not('membership_id','is',null).order('created_at',{ascending:false}).limit(1).maybeSingle()
 if(paid.error||!paid.data)throw new Error('No monthly plan is available.')
 const offer=await db.from('volt_credit_catalog').select('whop_account_id,whop_variant_id,kind').eq('offer_key',paid.data.offer_key).single()
 const id=paid.data.membership_id
 if(offer.error||offer.data.kind!=='monthly'||!/^mem_[A-Za-z0-9]+$/.test(id))throw new Error('Plan verification unavailable.')
 const member=await voltWhop('/memberships/'+id)
 if(member.id!==id||voltWhopIdentity(member,'account')!==offer.data.whop_account_id||member.variant_id!==offer.data.whop_variant_id)throw new Error('Plan ownership could not be verified.')
 return {db,member,paid:paid.data}
}
export async function GET(request:Request){
 const gate=await requireVoltAdmin(request);if(gate.error)return gate.error
 try{const {member}=await ownedPlan(gate.userId!);return json({renews:member.status==='active'&&member.cancel_at_period_end===false,endsAt:member.current_period_end})}
 catch{return json({error:'Your monthly plan could not be loaded. Please try again.'},503)}
}
export async function POST(request:Request){
 const gate=await requireVoltAdmin(request);if(gate.error)return gate.error
 const body=await request.json().catch(()=>null)
 if(body?.action!=='stop_renewal')return json({error:'Choose a plan action.'},400)
 const rate=await consumeServerRateLimit(gate.userId!,'volt_plan',4,300)
 if(!rate.available||!rate.allowed)return json({error:'Please wait before retrying.'},429)
 try{
  const {db,member,paid}=await ownedPlan(gate.userId!)
  if(member.status!=='active'||!Number.isFinite(Date.parse(member.current_period_end)))return json({error:'This plan is no longer renewing.'},409)
  if(member.cancel_at_period_end!==true){
   await voltWhop('/memberships/'+member.id,{cancel_at_period_end:true},'volt:stop-renewal:'+member.id,'PATCH')
   const confirmed=await voltWhop('/memberships/'+member.id)
   if(confirmed.id!==member.id||voltWhopIdentity(confirmed,'account')!==voltWhopIdentity(member,'account')||confirmed.variant_id!==member.variant_id||confirmed.cancel_at_period_end!==true)throw new Error('Cancellation not yet confirmed')
  }
  const saved=await db.from('volt_credit_buckets').update({renews:false}).eq('id',paid.grant_id).eq('user_id',gate.userId!)
  if(saved.error)throw new Error('Plan status could not be saved')
  return json({saved:true})
 }catch{return json({error:'We could not confirm the renewal change. Please retry before your renewal date.'},503)}
}
