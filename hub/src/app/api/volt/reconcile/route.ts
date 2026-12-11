import {createAdminClient} from '@/lib/supabase/admin'
import {requireVoltAdmin} from '@/lib/volt/access'
import {validId} from '@/lib/volt/types'
import {recoverVoltCheckout,recoverVoltMonthly} from '@/lib/volt/recovery'
import {consumeServerRateLimit} from '@/lib/serverRateLimit'
export const dynamic='force-dynamic'
const json=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}})
export async function POST(request:Request){
 const gate=await requireVoltAdmin(request);if(gate.error)return gate.error
 if(Number(request.headers.get('content-length'))>1000)return json({error:'Request too large'},413)
 const body=await request.json().catch(()=>null)
 if(body?.scope!=='monthly'&&!validId(body?.checkoutId))return json({error:'Choose a checkout to check.'},400)
 const rate=await consumeServerRateLimit(gate.userId!,'volt_payment_recovery',4,300)
 if(!rate.available||!rate.allowed)return json({error:'Please wait before checking again.'},429)
 try{return json(body.scope==='monthly'?await recoverVoltMonthly(createAdminClient(),gate.userId!):await recoverVoltCheckout(createAdminClient(),gate.userId!,body.checkoutId))}
 catch{return json({error:'Payment verification is unavailable. Your payment has not been retried.'},503)}
}
