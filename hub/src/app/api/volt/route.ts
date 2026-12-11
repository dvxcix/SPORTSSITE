import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireVoltAdmin } from '@/lib/volt/access'
import { parseSpark, summarizeUsage, validId, VOLT_PAID_CREDITS, type VoltRun } from '@/lib/volt/types'
import { voltEvaluationEnabled } from '@/lib/volt/evaluationConfig'
export const dynamic = 'force-dynamic'
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } })

export async function GET(request: Request) {
  const gate = await requireVoltAdmin(request); if (gate.error) return gate.error
  const db = createAdminClient(), userId = gate.userId!
  const params = new URL(request.url).searchParams, chat = params.get('chat'), before = params.get('before')
  if (before && (!/^\d{4}-\d{2}-\d{2}T[\d:.]+(?:Z|[+-]\d{2}:\d{2})$/.test(before) || !Number.isFinite(Date.parse(before)))) return json({ error: 'Invalid history cursor' }, 400)
  if (chat && !validId(chat)) return json({ error: 'Invalid chat' }, 400)
  if (chat) {
    const own = await db.from('volt_chats').select('id').eq('id', chat).eq('user_id', userId).maybeSingle()
    if (own.error) return json({ error: 'Saved chats unavailable' }, 503)
    if (!own.data) return json({ error: 'Chat not found' }, 404)
    let query = db.from('volt_runs').select('id,chat_id,prompt,answer,sources,status,error_message,created_at,input_tokens,output_tokens,cost_usd,tool_calls').eq('chat_id', chat).eq('user_id', userId).order('created_at', { ascending: false }).limit(51)
    if (before) query = query.lt('created_at', before)
    const result = await query, page = (result.data ?? []).slice(0, 50)
    return result.error ? json({ error: 'Conversation unavailable' }, 503) : json({ runs: page.reverse(), before: (result.data?.length ?? 0) > 50 ? page[0]?.created_at : null })
  }
  // A deterministic default prevents duplicate Sparks from simultaneous first visits.
  const seed = await db.from('volt_sparks').upsert({ id: userId, user_id: userId, name: 'VOLT', color: '#b4f64a', jersey: 'nba', number: 7 }, { onConflict: 'id', ignoreDuplicates: true })
  if (seed.error) return json({ error: 'Private pilot storage is not ready' }, 503)
  let chatsQuery = db.from('volt_chats').select('id,title,spark_id,updated_at').eq('user_id', userId).order('updated_at', { ascending: false }).limit(101)
  if (before) chatsQuery = chatsQuery.lt('updated_at', before)
  const [sparks, chats, usage] = await Promise.all([
    db.from('volt_sparks').select('id,name,color,jersey,number,research_memory').eq('user_id', userId).order('created_at').limit(8),
    chatsQuery,
    db.from('volt_runs').select('input_tokens,output_tokens,cost_usd,tool_calls,status').eq('user_id', userId).gte('created_at', new Date().toISOString().slice(0, 10)).limit(101),
  ])
  if (sparks.error || chats.error || usage.error) return json({ error: 'Private pilot storage is unavailable' }, 503)
  const chatPage = (chats.data ?? []).slice(0, 100)
  return json({ sparks: sparks.data, chats: chatPage, nextChatsBefore: (chats.data?.length ?? 0) > 100 ? chatPage.at(-1)?.updated_at : null, usage: summarizeUsage(usage.data as VoltRun[]), paidCredits: VOLT_PAID_CREDITS, providerReady: !!process.env.ANTHROPIC_API_KEY, canEvaluate: voltEvaluationEnabled() })
}
export async function POST(request: Request) {
  const gate = await requireVoltAdmin(request); if (gate.error) return gate.error
  if (Number(request.headers.get('content-length')) > 6000) return json({ error: 'Request too large' }, 413)
  const body = await request.json().catch(() => null), db = createAdminClient(), userId = gate.userId!
  if (!body || !validId(body.id)) return json({ error: 'Invalid request' }, 400)
  if (body.action === 'create_spark') {
    const spark = parseSpark(body.spark)
    if (!spark) return json({ error: 'Choose a name, color, jersey and number from 0 to 99' }, 400)
    const result = await db.from('volt_sparks').insert({ ...spark, id: body.id, user_id: userId }).select('id,name,color,jersey,number,research_memory').single()
    return result.error ? json({ error: 'Spark could not be created. You can have up to eight Sparks.' }, 409) : json({ spark: result.data })
  }
  if (body.action === 'save_spark') {
    const spark = parseSpark(body.spark)
    if (!spark) return json({ error: 'Choose a name, color, jersey and number from 0 to 99' }, 400)
    // Customization edits an existing owned Spark; identity cannot be reassigned.
    const result = await db.from('volt_sparks').update(spark).eq('id', body.id).eq('user_id', userId).select('id,name,color,jersey,number,research_memory').maybeSingle()
    return result.error ? json({ error: 'Spark could not be saved' }, 503) : result.data ? json({ spark: result.data }) : json({ error: 'Spark not found' }, 404)
  }
  if (body.action === 'create_chat' && validId(body.sparkId)) {
    const owned = await db.from('volt_sparks').select('id').eq('id', body.sparkId).eq('user_id', userId).maybeSingle()
    if (owned.error) return json({ error: 'Spark unavailable' }, 503)
    if (!owned.data) return json({ error: 'Spark not found' }, 404)
    const result = await db.from('volt_chats').upsert({ id: body.id, user_id: userId, spark_id: body.sparkId }, { onConflict: 'id', ignoreDuplicates: true }).select('id,title,spark_id,updated_at').maybeSingle()
    return result.error || !result.data ? json({ error: 'Chat could not be created' }, 409) : json({ chat: result.data })
  }
  return json({ error: 'Unsupported action' }, 400)
}
