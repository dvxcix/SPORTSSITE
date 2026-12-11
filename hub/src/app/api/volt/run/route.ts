import { createAdminClient } from '@/lib/supabase/admin'
import { requireVoltAdmin } from '@/lib/volt/access'
import { validId, parseVoltContext, VOLT_PAID_CREDITS, type VoltEvent } from '@/lib/volt/types'
import { runVoltAgent, type VoltAgentState } from '@/lib/volt/claude'
import { executeVoltTool, VOLT_TOOLS } from '@/lib/volt/research'
import { recallVoltResearch, VOLT_RECALL_TOOL } from '@/lib/volt/memory'
import { voltReferences } from '@/lib/volt/efficiency'
import { readVoltAccount } from '@/lib/volt/accounts'
import { voltCustomerId } from '@/lib/volt/identity'
import { registerVoltProviderProfile } from '@/lib/volt/profile'
export const maxDuration = 180
export const dynamic = 'force-dynamic'
export async function POST(request: Request) {
  const gate = await requireVoltAdmin(request); if (gate.error) return gate.error
  const json = (error: string, status: number) => Response.json({ error }, { status, headers: { 'Cache-Control': 'private, no-store' } })
  const key = process.env.ANTHROPIC_API_KEY
  if (!key) return json('VOLT is temporarily unavailable. Please try again shortly.', 503)
  if (Number(request.headers.get('content-length')) > 12000) return json('Request too large', 413)
  const body = await request.json().catch(() => null)
  if (!body || !validId(body.chatId) || !validId(body.id) || typeof body.prompt !== 'string' || !body.prompt.trim() || body.prompt.length > 4000) return json('Add a question of up to 4,000 characters.', 400)
  const db = createAdminClient(), userId = gate.userId!, prompt = body.prompt.trim()
  const reservation = await db.rpc('volt_begin_run', { p_user: userId, p_chat: body.chatId, p_run: body.id, p_prompt: prompt })
  if (reservation.error) return json('Chat unavailable. Open one of your saved conversations.', 403)
  if (reservation.data !== 'started') return json(reservation.data === 'duplicate' ? 'This request is already saved. Reopen the conversation to see its status.' : reservation.data === 'busy' ? 'Research is already running. Wait for it to finish or stop it first.' : 'Private pilot usage limit reached. No paid credits or charges are enabled.', 409)
  const [history, chat, account] = await Promise.all([
    db.from('volt_runs').select('prompt,answer,usage_details').eq('chat_id', body.chatId).eq('user_id', userId).eq('status', 'complete').order('created_at', { ascending: false }).limit(50),
    db.from('volt_chats').select('spark_id').eq('id', body.chatId).eq('user_id', userId).maybeSingle(),
    readVoltAccount(userId).catch(() => null),
  ])
  const memory = chat.data ? await db.from('volt_sparks').select('research_memory').eq('id', chat.data.spark_id).eq('user_id', userId).maybeSingle() : null
  if (history.error || chat.error || !chat.data || memory?.error || !memory?.data || !account) {
    await db.from('volt_runs').update({ status: 'failed', error_message: 'Saved context unavailable', reserved_usd: 0, finished_at: new Date().toISOString() }).eq('id', body.id).eq('user_id', userId)
    return json('Saved context unavailable. Please try again.', 503)
  }
  const researchMemory: string = memory.data.research_memory
  const abort = new AbortController(), signal = AbortSignal.any([request.signal, abort.signal, AbortSignal.timeout(110000)])
  const state: VoltAgentState = { answer: '', sources: [], meter: { input_tokens: 0, output_tokens: 0, cost_usd: 0, tool_calls: 0, usage_uncertain: false } }
  const creditBudget=Math.max(0,Math.min(1000,Math.floor(account.usage.available)))
  let creditReservation:Promise<void>|null=null
  const spend=VOLT_PAID_CREDITS?{maxUsd:creditBudget/1000,beforeCall:()=>creditReservation??=(async()=>{
    const result=await db.rpc('volt_reserve_credits',{p_user:userId,p_run:body.id,p_amount:creditBudget})
    if(result.error||result.data!=='reserved')throw new Error('You do not have enough available usage for this research.')
  })()}:undefined
  const stream = new ReadableStream({
    async start(controller) {
      let connected = true
      const emit = (event: VoltEvent) => { if (connected) try { controller.enqueue(new TextEncoder().encode(JSON.stringify(event) + '\n')) } catch { connected = false; abort.abort() } }
      const save = async (extra: Record<string, unknown> = {}) => {
        state.meter.usage_details ??= { version: 1, route: 'agent', calls: [] }
        state.meter.usage_details.references = voltReferences(state.sources)
        const result = VOLT_PAID_CREDITS&&typeof extra.status==='string'
          ? await db.rpc('volt_finish_paid_run',{p_user:userId,p_run:body.id,p_answer:state.answer,p_sources:state.sources,p_meter:state.meter,p_status:extra.status,p_error:typeof extra.error_message==='string'?extra.error_message:null}).abortSignal(AbortSignal.timeout(6000))
          : await db.from('volt_runs').update({ answer: state.answer, sources: state.sources, ...state.meter, ...extra }).eq('id', body.id).eq('user_id', userId).eq('status', 'running').abortSignal(AbortSignal.timeout(6000))
        if (result.error) throw new Error('Research could not be saved. Reopen this chat before retrying.')
      }
      emit({ type: 'run', id: body.id })
      try {
        await runVoltAgent({ key, prompt, memory: researchMemory, spend, beforeModel:async()=>{
          if(VOLT_PAID_CREDITS&&(account.account.billing_hold||creditBudget<1))throw new Error('Add usage before starting this research.')
          let profileId=account.account.provider_profile_id
          if(!profileId&&VOLT_PAID_CREDITS){try{profileId=await registerVoltProviderProfile(userId)}catch{throw new Error('Your VOLT account needs attention. Please contact support.')}}
          return {userId:voltCustomerId(userId),...(profileId?{profileId}:{})}
        }, context: parseVoltContext(body.context), action: ['game_markets', 'team_loss', 'category_gain'].includes(body.action) ? body.action : undefined, history: (history.data ?? []).reverse().map(r => ({ prompt: r.prompt, answer: r.answer, references: r.usage_details?.references })), tools: [...VOLT_TOOLS, VOLT_RECALL_TOOL], execute: (name, value) => name === 'recall_research' ? recallVoltResearch(userId, value, signal) : executeVoltTool(name, value), signal, state, emit, checkpoint: () => save() })
        await save({ status: 'complete', finished_at: new Date().toISOString(), reserved_usd: 0 })
        emit({ type: 'done' })
      } catch (error) {
        const message = signal.aborted ? 'Research stopped. Your conversation is saved.' : error instanceof Error ? error.message : 'Research unavailable. Please try again.'
        try { await save({ status: signal.aborted ? 'interrupted' : 'failed', error_message: message, finished_at: new Date().toISOString(), ...(state.meter.usage_uncertain ? {} : { reserved_usd: 0 }) }) } catch { /* Reservation remains for reconciliation if persistence is unavailable. */ }
        emit({ type: 'error', error: message })
      } finally { if (connected) try { controller.close() } catch { /* Client has left. */ } }
    },
    cancel() { abort.abort() },
  })
  return new Response(stream, { headers: { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'private, no-store, no-transform', 'X-Accel-Buffering': 'no' } })
}
