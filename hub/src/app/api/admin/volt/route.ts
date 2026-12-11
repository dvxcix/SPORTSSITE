import { createAdminClient } from '@/lib/supabase/admin'
import { requireVoltAdmin } from '@/lib/volt/access'
import { validId, VOLT_PAID_CREDITS } from '@/lib/volt/types'
import { readVoltAccount } from '@/lib/volt/accounts'
import { registerVoltProviderProfile } from '@/lib/volt/profile'
import { voltEvaluationEnabled } from '@/lib/volt/evaluationConfig'
import { prepareVoltBilling } from '@/lib/volt/commerce'
import { consumeServerRateLimit } from '@/lib/serverRateLimit'
export const dynamic = 'force-dynamic'
export async function GET(request: Request) {
 const gate=await requireVoltAdmin(request);if(gate.error)return gate.error
 const p=new URL(request.url).searchParams,sort=p.get('sort')??'cost_desc',offset=Number(p.get('offset')??0)
 if(!['cost_desc','cost_asc','requests_desc','remaining_asc'].includes(sort)||!Number.isSafeInteger(offset)||offset<0||offset>100000)return Response.json({error:'Invalid usage scope'},{status:400})
 const db=createAdminClient(),usage=await db.rpc('volt_admin_usage',{p_start:new Date(Date.now()-30*86400000).toISOString(),p_sort:sort,p_offset:offset})
 if(usage.error)return Response.json({error:'Usage reporting is temporarily unavailable.'},{status:503})
 const ids=usage.data.members.map((m:{user_id:string})=>m.user_id),[users,catalog]=await Promise.all([ids.length?db.from('users').select('id,username,display_name,avatar_url').in('id',ids):Promise.resolve({data:[],error:null}),db.from('volt_credit_catalog').select('offer_key,title,kind,credits,price_cents,whop_product_id,whop_variant_id,whop_account_id,enabled').order('price_cents')])
 if(users.error||catalog.error)return Response.json({error:'Usage reporting is temporarily unavailable.'},{status:503})
 return Response.json({...usage.data,members:usage.data.members.map((m:{user_id:string})=>({...m,user:users.data?.find(u=>u.id===m.user_id)??null})),catalog:catalog.data,paidCredits:VOLT_PAID_CREDITS,canEvaluate:voltEvaluationEnabled()},{headers:{'Cache-Control':'private, no-store'}})
}
export async function POST(request:Request){
 const gate=await requireVoltAdmin(request);if(gate.error)return gate.error
 if(Number(request.headers.get('content-length'))>1000)return Response.json({error:'Request too large'},{status:413})
 const body=await request.json().catch(()=>null)
 if(body?.action==='prepare_billing'){
  const rate=await consumeServerRateLimit(gate.userId!,'volt_billing_setup',3,300)
  if(!rate.available||!rate.allowed)return Response.json({error:'Please wait before retrying billing setup.'},{status:429})
  try{return Response.json(await prepareVoltBilling())}catch(e){return Response.json({error:e instanceof Error?e.message:'Billing setup unavailable'},{status:503})}
 }
 if(body?.action!=='register_profile'||!validId(body.userId))return Response.json({error:'Invalid action'},{status:400})
 const user=await createAdminClient().from('users').select('id').eq('id',body.userId).maybeSingle()
 if(user.error||!user.data)return Response.json({error:'Account unavailable'},{status:404})
 try{await readVoltAccount(body.userId);await registerVoltProviderProfile(body.userId);return Response.json({saved:true})}catch(e){return Response.json({error:e instanceof Error?e.message:'Registration unavailable'},{status:503})}
}
