import assert from 'node:assert/strict'
import test from 'node:test'
import { chooseVoltModel, compactVoltFacts, priceVoltUsage, voltHistory } from '../src/lib/volt/efficiency.ts'
import { directCardIntent, tryVoltDirect } from '../src/lib/volt/direct.ts'
import { claudeTurn, runVoltAgent, type VoltAgentState } from '../src/lib/volt/claude.ts'
import { gradeEvaluation, voltEvaluationEnabled } from '../src/lib/volt/evaluation.ts'
import type { VoltSource } from '../src/lib/volt/types.ts'

const scope = { sport: 'nba' as const, date: '2026-12-10', game: '24975417', market: 'points' }
const source: VoltSource = { id: 'real-card', title: 'NYK at CHA', sport: 'nba', href: '/the-paint?date=2026-12-10&game=24975417', observedAt: null, note: '' }
const slate = { data: { exact: true, games: [{ id: '24975417', away: 'NYK', home: 'CHA' }, { id: '123', away: 'BOS', home: 'DET' }] }, source }
const freshState = (): VoltAgentState => ({ answer: '', sources: [], meter: { input_tokens: 0, output_tokens: 0, cost_usd: 0, tool_calls: 0, usage_uncertain: false } })
test('real database cards bypass Claude, preserve the original source, and cost no model tokens', async () => {
  const state = freshState(), calls: string[] = []
  await runVoltAgent({ key: 'unused', prompt: 'Where is the money on NYK at CHA?', context: scope, history: [], tools: [], signal: new AbortController().signal, state, emit: () => {}, execute: async (name, input) => { calls.push(name); if (name === 'get_slate') return slate; assert.deepEqual(input, { sport: 'nba', date: scope.date, gameId: scope.game, market: 'moneyline' }); return { data: { actual: true }, source } }, fetcher: (async () => { throw new Error('Must not call a model') }) as typeof fetch })
  assert.deepEqual(calls, ['get_slate', 'game_markets']); assert.deepEqual(state.sources, [source]); assert.equal(state.meter.model, 'none'); assert.equal(state.meter.cost_usd, 0); assert.equal(state.meter.input_tokens, 0)
})
test('native routing refuses ambiguous games, unsupported interpretations and unparsed dates', async () => {
  for (const prompt of ['Show the Knicks moneyline', 'Show BOS moneyline', 'Show NFL NBA moneyline', 'Show the moneyline tomorrow', 'Show moneyline NYK at BOS', 'Compare NYK and CHA moneylines', 'Show every game moneyline', 'Show the live moneyline', 'Why did the moneyline move?', 'Show receiving yards', 'Show the moneyline using UnknownBook']) {
    let cardCalls = 0
    const result = await tryVoltDirect({ prompt, context: scope, signal: new AbortController().signal, onRead: () => {}, execute: async name => { if (name === 'get_slate') return slate; cardCalls++; return { data: {}, source } } })
    assert.equal(result, null, prompt); assert.equal(cardCalls, 0, prompt)
  }
  assert.equal(directCardIntent('Show the spread and total'), null)
})
test('explicit dates, book scope and quick research filters use the existing exact guarded tools', async () => {
  const calls: unknown[] = []
  const execute = async (name: string, input: unknown) => { calls.push({ name, input }); return name === 'get_slate' ? slate : { data: {}, source } }
  await tryVoltDirect({ prompt: 'Show NYK at CHA moneyline December 10, 2026 using DraftKings', context: { ...scope, date: '2026-12-11' }, execute, signal: new AbortController().signal, onRead: () => {} })
  assert.deepEqual(calls.at(-1), { name: 'game_markets', input: { sport: 'nba', date: '2026-12-10', gameId: scope.game, market: 'moneyline', book: 'draftkings' } })
  await tryVoltDirect({ prompt: 'Team share losses', context: scope, action: 'team_loss', execute, signal: new AbortController().signal, onRead: () => {} })
  assert.deepEqual(calls.at(-1), { name: 'research_game', input: { sport: 'nba', date: scope.date, gameId: scope.game, market: 'points', team: 'loss', sort: 'team_loss' } })
})
test('caching preserves every research number, unit note, missing value and source clock', () => {
  const input = { image: 'portrait', note: 'Shares are fractions', cutoff: 'original', warnings: ['Missing opening'], rows: [{ picks: 0, team: .2, open: null, at: 'original', image: 'portrait', otherMarkets: [{ now: 22, before: null }] }] }
  assert.deepEqual(compactVoltFacts(input), { note: 'Shares are fractions', cutoff: 'original', warnings: ['Missing opening'], rows: [{ picks: 0, team: .2, open: null, at: 'original', otherMarkets: [{ now: 22, before: null }] }] })
  assert.equal(input.rows[0].image, 'portrait')
})
test('all cache token categories are billed exactly once at their model and TTL rates', () => {
  const usage = { input_tokens: 100, output_tokens: 200, cache_read_input_tokens: 10000, cache_creation_input_tokens: 3000, cache_creation: { ephemeral_5m_input_tokens: 1000, ephemeral_1h_input_tokens: 2000 } }
  assert.equal(priceVoltUsage('claude-opus-5-5', usage).usd, .0274)
  assert.equal(priceVoltUsage('claude-sonnet-5-5', usage).usd, .0137)
  assert.equal(priceVoltUsage('claude-haiku-5-5', usage).usd, .000735)
  assert.equal(priceVoltUsage('claude-opus-5-5', { cache_creation_input_tokens: 1000 }).usd, .008)
  assert.equal(priceVoltUsage('claude-haiku-5-5', { input_tokens: 100001 }).usd, .050001)
  assert.equal(priceVoltUsage('claude-opus-5-5', usage).input, 13100)
})
test('long chats retain historical player references and questions without carrying every old answer', () => {
  const turns = Array.from({ length: 44 }, (_, i) => ({ prompt: i === 0 ? 'Keep Jalen Brunson even if his share rises.' : `Research question ${i}`, answer: 'Long prior analysis. '.repeat(400), references: { players: i === 0 ? ['Jalen Brunson (NYK)'] : [], scopes: [source.href] } }))
  const result = voltHistory(turns)
  assert.match(result.references, /Jalen Brunson/); assert.match(result.references, /even if his share rises/)
  assert.ok(result.messages.length >= 4 && result.messages.length <= 12); assert.ok(JSON.stringify(result).length < 39000); assert.equal(turns.length, 44)
})
test('unknown and complex research stays on Opus; only definition explanations route to Sonnet', () => {
  assert.equal(chooseVoltModel('Explain team share vs category share'), 'claude-sonnet-5-5')
  for (const p of ['Find hidden touchdown players', 'Explain why this player lost team share', 'Explain Brunson losing team share', 'What is the moneyline for every game?', 'Compare category share and teammate crossings', 'Show all players']) assert.equal(chooseVoltModel(p), 'claude-opus-5-5')
})
test('real streaming accounting treats message usage as cumulative, including mixed cache TTLs', async () => {
  const state = freshState()
  const events = [{ type: 'message_start', message: { usage: { input_tokens: 100, cache_read_input_tokens: 10000, cache_creation_input_tokens: 3000, cache_creation: { ephemeral_5m_input_tokens: 1000, ephemeral_1h_input_tokens: 2000 } } } }, { type: 'message_delta', usage: { output_tokens: 100 } }, { type: 'message_delta', usage: { output_tokens: 200 }, delta: { stop_reason: 'end_turn' } }, { type: 'message_stop' }]
  await claudeTurn({ key: 'test', messages: [], tools: [], system: 'Owner only dynamic suffix', stableSystem: 'Shared static instructions', model: 'claude-sonnet-5-5', state, signal: new AbortController().signal, emit: () => {}, fetcher: (async (_url, req) => {
    const body = JSON.parse(String(req?.body)); assert.deepEqual(body.cache_control, { type: 'ephemeral' }); assert.equal(body.system[0].cache_control.ttl, '1h'); assert.equal(body.system[1].cache_control, undefined)
    return new Response(events.map(e => `data: ${JSON.stringify(e)}\n\n`).join(''), { status: 200 })
  }) as typeof fetch })
  assert.equal(state.meter.input_tokens, 13100); assert.equal(state.meter.output_tokens, 200); assert.equal(state.meter.cost_usd, .0137); assert.equal(state.meter.usage_details?.calls.length, 1); assert.equal(state.meter.usage_uncertain, false)
})
test('evaluation is unavailable on production and invalid answers cannot be scored as passes', () => {
  const previous = { env: process.env.VERCEL_ENV, ref: process.env.VERCEL_GIT_COMMIT_REF }
  try {
    process.env.VERCEL_ENV = 'production'; process.env.VERCEL_GIT_COMMIT_REF = 'codex/volt-efficient-research'; assert.equal(voltEvaluationEnabled(), false)
    process.env.VERCEL_ENV = 'preview'; assert.equal(voltEvaluationEnabled(), true)
    process.env.VERCEL_GIT_COMMIT_REF = 'another-branch'; assert.equal(voltEvaluationEnabled(), false)
  } finally { if (previous.env === undefined) delete process.env.VERCEL_ENV; else process.env.VERCEL_ENV = previous.env; if (previous.ref === undefined) delete process.env.VERCEL_GIT_COMMIT_REF; else process.env.VERCEL_GIT_COMMIT_REF = previous.ref }
  assert.equal(gradeEvaluation('invented', { picks: 10 }, false, 1).passed, false)
  assert.equal(gradeEvaluation('{"picks":12}', { picks: 10 }, false, 1).passed, false)
  assert.equal(gradeEvaluation('{"picks":10}', { picks: 10 }, false, 1).passed, true)
  assert.equal(gradeEvaluation('{"nykBetsPct":92.15,"nykMoneyPct":95.99}', { nykBetsPct: 92.15416379903648, nykMoneyPct: 95.98739206791859 }, false, 1).passed, true)
  assert.equal(gradeEvaluation('{"retainedPlayer":"Jalen Brunson (NYK)"}', { retainedPlayer: 'Jalen Brunson' }, false, 0).passed, true)
  assert.equal(gradeEvaluation('{"retainedPlayer":"Jalen Green"}', { retainedPlayer: 'Jalen Brunson' }, false, 0).passed, false)
  assert.equal(gradeEvaluation('{"crossedAhead":["B","A"]}', { crossedAhead: ['A', 'B'] }, false, 1).passed, true)
  assert.equal(gradeEvaluation('{"crossedAhead":["B"]}', { crossedAhead: ['A', 'B'] }, false, 1).passed, false)
})
test('a provider stream without final billing metadata keeps its reservation rather than claiming free success', async () => {
  const state = freshState()
  await assert.rejects(claudeTurn({ key: 'test', messages: [], tools: [], system: 'test', state, signal: new AbortController().signal, emit: () => {}, fetcher: (async () => new Response('data: {"type":"message_stop"}\n\n')) as typeof fetch }), /usage confirmation/)
  assert.equal(state.meter.usage_uncertain, true); assert.equal(state.meter.usage_details?.calls[0].complete, false)
})
