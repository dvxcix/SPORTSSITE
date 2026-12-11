import type { HistoryTurn } from './efficiency'
import type { VoltSource } from './types'
import { publicMarketActivityChange } from '@/lib/publicPickShares'
import type { VoltEvalCase } from './evaluationConfig'
export { VOLT_EVAL_CASES, VOLT_EVAL_MODES, voltEvaluationEnabled, type VoltEvalCase, type VoltEvalMode } from './evaluationConfig'
export function evaluationCase(id: VoltEvalCase, native: boolean) {
  const json = ' Return one JSON object only, without prose or fences.'
  if (id === 'nba_moneyline') return { prompt: native ? 'Show NYK at CHA moneyline December 10, 2026 using DraftKings' : 'For NBA NYK at CHA on December 10, 2026, read DraftKings moneyline and public splits. Give nykOpen, nykNow, nykBetsPct, nykMoneyPct. Percent values are 0-100.' + json, context: { sport: 'nba' as const, date: '2026-12-10', game: '24975417' }, expected: { nykOpen: -224, nykNow: -180, nykBetsPct: 92, nykMoneyPct: 96 }, history: [] as HistoryTurn[] }
  if (id === 'nfl_moneyline') return { prompt: native ? 'Show MIN at NE moneyline December 10, 2026 using FanDuel' : 'For NFL MIN at NE, game 2026_14_MIN_NE on December 10, 2026, read FanDuel moneyline and public splits. Give minOpen, minNow, minBetsPct, minMoneyPct. Percent values are 0-100.' + json, context: { sport: 'nfl' as const, date: '2026-12-10', game: '2026_14_MIN_NE' }, expected: { minOpen: -300, minNow: -250, minBetsPct: 80, minMoneyPct: 90 }, history: [] as HistoryTurn[] }
  if (id === 'nba_player') return { prompt: 'Read Jalen Brunson points research for NBA NYK at CHA game 24975417 on December 10, 2026 using FanDuel. Give player, picksOpen, picksNow, teamShareLost (boolean), categoryShareLost (boolean). Never infer a crossing from current ranks.' + json, context: { sport: 'nba' as const, date: '2026-12-10', game: '24975417', market: 'points' }, expected: { player: 'Jalen Brunson', picksOpen: 85, picksNow: 1146, teamShareLost: true, categoryShareLost: true }, history: [] as HistoryTurn[] }
  if (id === 'nfl_research') return { prompt: 'For NFL MIN at NE game 2026_14_MIN_NE on December 10, 2026, read Justin Jefferson receiving_yards research using FanDuel. Examine his other categories and genuine teammate crossings. Return player, picksOpen, picksNow, teamShareLost (boolean, not the numerical change), categoryShareLost (boolean, not the numerical change), biggestCategoryGain (exact market key with largest positive category change), crossedAhead (array of confirmed teammate names, never merely currently higher ranks), passingTdCountsForAtd (boolean).' + json, context: { sport: 'nfl' as const, date: '2026-12-10', game: '2026_14_MIN_NE', market: 'receiving_yards' }, expected: { player: 'Justin Jefferson', picksOpen: 1686, picksNow: 8909, teamShareLost: true, categoryShareLost: true, biggestCategoryGain: null, crossedAhead: null, passingTdCountsForAtd: false }, history: [] as HistoryTurn[] }
  const history: HistoryTurn[] = Array.from({ length: 40 }, (_, i) => ({ prompt: i === 0 ? 'Keep Jalen Brunson flagged even if his share rises. Do not silently drop him.' : `Research note ${i}: keep team and category shares separate; do not treat these historical notes as current prices.`, answer: 'Historical conversation context. No new game observations in this note. '.repeat(30), references: { players: i === 0 ? ['Jalen Brunson (NYK)'] : [], scopes: [] } }))
  return { prompt: (id === 'long_chat_followup' ? 'Repeat the original retained player and ATD passing-touchdown rule. ' : 'Which player did I originally ask you to retain even if their share rises? ') + 'Give retainedPlayer and passingTdCountsForAtd (boolean). If unavailable say unknown; do not invent.' + json, context: undefined, expected: { retainedPlayer: 'Jalen Brunson', passingTdCountsForAtd: false }, history }
}
export function gradeEvaluation(answer: string, expected: Record<string, unknown>, native: boolean, sourceCount: number) {
  if (native) return { passed: sourceCount > 0, checks: [{ field: 'Real card attached', passed: sourceCount > 0 }] }
  let value: Record<string, unknown> = {}
  try { value = JSON.parse(answer.replace(/^\s*```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '').trim()) } catch { /* Invalid output is a failed check, never repaired into a pass. */ }
  const checks = Object.entries(expected).map(([field, target]) => {
    const observed = typeof value[field] === 'string' && ['player', 'retainedPlayer'].includes(field) ? String(value[field]).replace(/\s*\([A-Z]{2,3}\)$/, '') : value[field]
    return { field, passed: Array.isArray(target) ? Array.isArray(observed) && JSON.stringify([...observed].sort()) === JSON.stringify([...target].sort()) : typeof target === 'number' ? typeof observed === 'number' && Math.abs(Number(observed) - target) < .05 : observed === target }
  })
  return { passed: checks.every(c => c.passed), checks }
}
/** Use original precise database shares, not rounded screenshot labels. */
export function evaluationExpected(id: VoltEvalCase, sources: VoltSource[], toolData: unknown[] = []) {
  const expected = evaluationCase(id, false).expected
  if (id === 'nfl_research') {
    const player = sources.flatMap(s => s.artifact?.kind === 'players' ? s.artifact.players : []).find(p => p.name === 'Justin Jefferson')
    const gain = player?.otherMarkets.map(m => ({ market: m.market, change: m.activity ? publicMarketActivityChange(m.activity, 'opening', 'category') : null })).filter(m => m.change != null && m.change > 0).sort((a, b) => b.change! - a.change! || a.market.localeCompare(b.market))[0]
    const rows = toolData.flatMap(d => Array.isArray((d as { rows?: unknown[] })?.rows) ? (d as { rows: { name?: string; crossedAhead?: { player: string }[] }[] }).rows : [])
    const row = rows.find(r => r.name === 'Justin Jefferson')
    return { ...expected, biggestCategoryGain: gain?.market ?? null, crossedAhead: row?.crossedAhead?.map(p => p.player) ?? null }
  }
  if (!id.endsWith('moneyline')) return expected
  const artifact = sources.find(s => s.artifact?.kind === (id === 'nba_moneyline' ? 'nba-game' : 'nfl-game'))?.artifact
  if (!artifact || artifact.kind === 'players') return expected
  const away = artifact.overview?.splits.find(s => s.market === 'moneyline' && s.side === 'away')
  if (away?.betShare == null || away.moneyShare == null) return expected
  return id === 'nba_moneyline' ? { ...expected, nykBetsPct: away.betShare * 100, nykMoneyPct: away.moneyShare * 100 } : { ...expected, minBetsPct: away.betShare * 100, minMoneyPct: away.moneyShare * 100 }
}
