import { voltWhopIdentity } from '@/lib/volt/whopIdentity'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireVoltAdmin } from '@/lib/volt/access'
import { voltWhop } from '@/lib/volt/commerce'
import {readOwnedVoltPlan,voltPlanView} from '@/lib/volt/recovery'
import { consumeServerRateLimit } from '@/lib/serverRateLimit'
export const dynamic='force-dynamic'
const json=(value:unknown,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'private, no-store'}})

export async function GET(request:Request){
 const gate=await requireVoltAdmin(request);if(gate.error)return gate.error
 try{const {member}=await readOwnedVoltPlan(createAdminClient(),gate.userId!);return json(voltPlanView(member))}
 catch{return json({error:'Your monthly plan could not be loaded. Please try again.'},503)}
}
export async function POST(request:Request){
 const gate=await requireVoltAdmin(request);if(gate.error)return gate.error
 const body=await request.json().catch(()=>null)
 if(body?.action!=='stop_renewal')return json({error:'Choose a plan action.'},400)
 const rate=await consumeServerRateLimit(gate.userId!,'volt_plan',4,300)
 if(!rate.available||!rate.allowed)return json({error:'Please wait before retrying.'},429)
 try{
  const {db,member,paid}=await readOwnedVoltPlan(createAdminClient(),gate.userId!)
  if(!['active','past_due','trialing'].includes(member.status)||!Number.isFinite(Date.parse(member.current_period_end)))return json({error:'This plan is no longer renewing.'},409)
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
