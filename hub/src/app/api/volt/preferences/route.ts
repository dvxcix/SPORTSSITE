import { createAdminClient } from '@/lib/supabase/admin'
import { requireVoltAdmin } from '@/lib/volt/access'
import { readVoltAccount } from '@/lib/volt/accounts'
import { validId } from '@/lib/volt/types'
export const dynamic = 'force-dynamic'
export async function GET(request: Request) {
  const gate = await requireVoltAdmin(request); if (gate.error) return gate.error
  try {
    const { account } = await readVoltAccount(gate.userId!)
    const spark = account.active_spark_id ? await createAdminClient().from('volt_sparks').select('id,name,color,jersey,number').eq('id', account.active_spark_id).eq('user_id', gate.userId!).maybeSingle() : null
    if (spark?.error) throw new Error()
    return Response.json({ spark: spark?.data ?? null, animated: account.animated }, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch { return Response.json({ error: 'Your Spark could not be loaded.' }, { status: 503 }) }
}
export async function POST(request: Request) {
  const gate = await requireVoltAdmin(request); if (gate.error) return gate.error
  if (Number(request.headers.get('content-length')) > 1000) return Response.json({ error: 'Request too large' }, { status: 413 })
  const body = await request.json().catch(() => null)
  if (!body || !validId(body.sparkId) || typeof body.animated !== 'boolean') return Response.json({ error: 'Choose one of your Sparks.' }, { status: 400 })
  const db = createAdminClient(), owned = await db.from('volt_sparks').select('id').eq('id', body.sparkId).eq('user_id', gate.userId!).maybeSingle()
  if (owned.error || !owned.data) return Response.json({ error: 'Spark unavailable' }, { status: 404 })
  const result = await db.from('volt_accounts').upsert({ user_id: gate.userId!, active_spark_id: body.sparkId, animated: body.animated }, { onConflict: 'user_id' })
  return result.error ? Response.json({ error: 'Your Spark could not be saved.' }, { status: 503 }) : Response.json({ saved: true })
}
