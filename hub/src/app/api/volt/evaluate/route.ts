import { createAdminClient } from '@/lib/supabase/admin'
import { requireVoltAdmin } from '@/lib/volt/access'
import { runVoltAgent, type VoltAgentState } from '@/lib/volt/claude'
import { executeVoltTool, VOLT_TOOLS } from '@/lib/volt/research'
import { evaluationCase, evaluationExpected, gradeEvaluation, VOLT_EVAL_CASES, VOLT_EVAL_MODES, voltEvaluationEnabled, type VoltEvalCase, type VoltEvalMode } from '@/lib/volt/evaluation'
import { voltReferences } from '@/lib/volt/efficiency'
import { validId } from '@/lib/volt/types'
export const dynamic = 'force-dynamic'
export const maxDuration = 180
export async function POST(request: Request) {
  const gate = await requireVoltAdmin(request); if (gate.error) return gate.error
  if (!voltEvaluationEnabled()) return Response.json({ error: 'Not found' }, { status: 404 })
  if (Number(request.headers.get('content-length')) > 2000) return Response.json({ error: 'Request too large' }, { status: 413 })
  const body = await request.json().catch(() => null)
  if (!body || !validId(body.chatId) || !validId(body.id) || !VOLT_EVAL_CASES.includes(body.scenario) || !VOLT_EVAL_MODES.includes(body.mode)) return Response.json({ error: 'Invalid evaluation' }, { status: 400 })
  const mode = body.mode as VoltEvalMode, scenario = body.scenario as VoltEvalCase, native = mode === 'database'
  if (native && !scenario.endsWith('moneyline')) return Response.json({ error: 'No database-only case' }, { status: 400 })
  const key = process.env.ANTHROPIC_API_KEY; if (!key) return Response.json({ error: 'Provider unavailable' }, { status: 503 })
  const test = evaluationCase(scenario, native), db = createAdminClient(), userId = gate.userId!
  const reserved = await db.rpc('volt_begin_run', { p_user: userId, p_chat: body.chatId, p_run: body.id, p_prompt: `[Evaluation ${mode}/${scenario}] ${test.prompt}` })
  if (reserved.error || reserved.data !== 'started') return Response.json({ error: 'Evaluation limit or chat unavailable' }, { status: 409 })
  const state: VoltAgentState = { answer: '', sources: [], meter: { input_tokens: 0, output_tokens: 0, cost_usd: 0, tool_calls: 0, usage_uncertain: false } }
  const started = Date.now(), signal = AbortSignal.any([request.signal, AbortSignal.timeout(110000)])
  const observations: unknown[] = []
  let failure: string | null = null
  try {
    await runVoltAgent({ key, prompt: test.prompt, context: test.context, history: test.history, model: mode === 'haiku' ? 'claude-haiku-5-5' : mode === 'sonnet' ? 'claude-sonnet-5-5' : 'claude-opus-5-5', baseline: mode === 'baseline', direct: native, cache: mode !== 'baseline', tools: VOLT_TOOLS, execute: async (name, value) => { const result = await executeVoltTool(name, value); observations.push(result.data); return result }, signal, state, emit: () => {} })
  } catch (error) { failure = error instanceof Error ? error.message : 'Evaluation failed' }
  state.meter.usage_details ??= { version: 1, route: 'evaluation', calls: [] }
  state.meter.usage_details.route = `evaluation:${mode}:${scenario}`
  state.meter.usage_details.references = voltReferences(state.sources)
  const saved = await db.from('volt_runs').update({ answer: state.answer, sources: state.sources, ...state.meter, status: failure ? 'failed' : 'complete', error_message: failure, finished_at: new Date().toISOString(), ...(state.meter.usage_uncertain ? {} : { reserved_usd: 0 }) }).eq('id', body.id).eq('user_id', userId).eq('status', 'running')
  if (saved.error) return Response.json({ error: 'Evaluation receipt could not be saved' }, { status: 503 })
  const expected = evaluationExpected(scenario, state.sources, observations), grade = gradeEvaluation(state.answer, expected, native, state.sources.length)
  const sourceProof = scenario.startsWith('long_chat') || state.sources.some(s => !!s.artifact && new URLSearchParams(s.href.split('?')[1] ?? '').get('game') === test.context?.game)
  const nativeProof = !native || state.meter.model === 'none' && state.meter.input_tokens === 0 && state.meter.output_tokens === 0
  const goldenReady = scenario !== 'nfl_research' || expected.biggestCategoryGain != null && Array.isArray(expected.crossedAhead)
  return Response.json({ id: body.id, scenario, mode, expected, ms: Date.now() - started, answer: state.answer, grade: { checks: [...grade.checks, { field: 'Guarded source artifact', passed: sourceProof }, { field: 'Native calls bypass provider', passed: nativeProof }, { field: 'Complete research reference', passed: goldenReady }], passed: !failure && grade.passed && sourceProof && nativeProof && goldenReady }, error: failure, meter: state.meter, sourceCount: state.sources.length }, { headers: { 'Cache-Control': 'private, no-store' } })
}
