import type { HistoryTurn } from './efficiency'
import type { VoltEvalCase } from './evaluationConfig'
export { VOLT_EVAL_CASES, VOLT_EVAL_MODES, voltEvaluationEnabled, type VoltEvalCase, type VoltEvalMode } from './evaluationConfig'
export function evaluationCase(id: VoltEvalCase, native: boolean) {
  const json = ' Return one JSON object only, without prose or fences.'
  if (id === 'nba_moneyline') return { prompt: native ? 'Show NYK at CHA moneyline December 10, 2026 using DraftKings' : 'For NBA NYK at CHA on December 10, 2026, read DraftKings moneyline and public splits. Give nykOpen, nykNow, nykBetsPct, nykMoneyPct. Percent values are 0-100.' + json, context: { sport: 'nba' as const, date: '2026-12-10', game: '24975417' }, expected: { nykOpen: -224, nykNow: -180, nykBetsPct: 92, nykMoneyPct: 96 }, history: [] as HistoryTurn[] }
  if (id === 'nfl_moneyline') return { prompt: native ? 'Show MIN at NE moneyline December 10, 2026 using FanDuel' : 'For NFL MIN at NE, game 2026_14_MIN_NE on December 10, 2026, read FanDuel moneyline and public splits. Give minOpen, minNow, minBetsPct, minMoneyPct. Percent values are 0-100.' + json, context: { sport: 'nfl' as const, date: '2026-12-10', game: '2026_14_MIN_NE' }, expected: { minOpen: -300, minNow: -250, minBetsPct: 80, minMoneyPct: 90 }, history: [] as HistoryTurn[] }
  if (id === 'nba_player') return { prompt: 'Read Jalen Brunson points research for NBA NYK at CHA game 24975417 on December 10, 2026 using FanDuel. Give player, picksOpen, picksNow, teamShareLost (boolean), categoryShareLost (boolean). Never infer a crossing from current ranks.' + json, context: { sport: 'nba' as const, date: '2026-12-10', game: '24975417', market: 'points' }, expected: { player: 'Jalen Brunson', picksOpen: 85, picksNow: 1146, teamShareLost: true, categoryShareLost: true }, history: [] as HistoryTurn[] }
  const history: HistoryTurn[] = Array.from({ length: 40 }, (_, i) => ({ prompt: i === 0 ? 'Keep Jalen Brunson flagged even if his share rises. Do not silently drop him.' : `Research note ${i}: keep team and category shares separate; do not treat these historical notes as current prices.`, answer: 'Historical conversation context. No new game observations in this note. '.repeat(30), references: { players: i === 0 ? ['Jalen Brunson (NYK)'] : [], scopes: [] } }))
  return { prompt: (id === 'long_chat_followup' ? 'Repeat the original retained player and ATD passing-touchdown rule. ' : 'Which player did I originally ask you to retain even if their share rises? ') + 'Give retainedPlayer and passingTdCountsForAtd (boolean). If unavailable say unknown; do not invent.' + json, context: undefined, expected: { retainedPlayer: 'Jalen Brunson', passingTdCountsForAtd: false }, history }
}
export function gradeEvaluation(answer: string, expected: Record<string, unknown>, native: boolean, sourceCount: number) {
  if (native) return { passed: sourceCount > 0, checks: [{ field: 'Real card attached', passed: sourceCount > 0 }] }
  let value: Record<string, unknown> = {}
  try { value = JSON.parse(answer.replace(/^\s*```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '').trim()) } catch { /* Invalid output is a failed check, never repaired into a pass. */ }
  const checks = Object.entries(expected).map(([field, target]) => ({ field, passed: typeof target === 'number' ? typeof value[field] === 'number' && Math.abs(Number(value[field]) - target) < .05 : value[field] === target }))
  return { passed: checks.every(c => c.passed), checks }
}
