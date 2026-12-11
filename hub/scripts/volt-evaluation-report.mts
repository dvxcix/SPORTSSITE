import { readFile, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { evaluationCase, gradeEvaluation } from '../src/lib/volt/evaluation.ts'
import type { VoltEvalCase } from '../src/lib/volt/evaluationConfig.ts'
const [input, output] = process.argv.slice(2)
if (!input || !output) throw new Error('Usage: volt-evaluation-report.mts input.json output.json')
const raw = await readFile(input, 'utf8')
type Row = { scenario: VoltEvalCase; mode: string; expected?: Record<string, unknown>; ms: number; answer: string; error: string | null; sourceCount: number; grade: unknown; meter: { model?: string; input_tokens: number; output_tokens: number; cost_usd: number; usage_details?: { calls: { input: number; read: number; fresh: number; write5m: number; write1h: number; complete: boolean }[] } } }
const rows: Row[] = JSON.parse(raw)
// Original first-pass labels were whole-percent UI labels. These precise gold
// values are from the same frozen source receipts, independently checked with
// a read-only database query. Answers and costs are never rewritten.
const exactShares = { nba_moneyline: { nykBetsPct: 92.15416379903648, nykMoneyPct: 95.98739206791859 }, nfl_moneyline: { minBetsPct: 79.89623865110247, minMoneyPct: 89.79891771848288 } }
const assessed = rows.map(r => {
  if (!Number.isFinite(r.meter.cost_usd) || r.meter.cost_usd < 0) throw new Error('Invalid cost receipt')
  const expected = r.expected ?? { ...evaluationCase(r.scenario, false).expected, ...(exactShares[r.scenario as keyof typeof exactShares] ?? {}) }
  const native = r.mode === 'database', grade = gradeEvaluation(r.answer, expected, native, r.sourceCount)
  const sourceProof = r.scenario.startsWith('long_chat') || r.sourceCount > 0
  const nativeProof = !native || r.meter.model === 'none' && r.meter.input_tokens === 0 && r.meter.output_tokens === 0 && r.meter.cost_usd === 0
  return { ...r, originalGrade: r.grade, expected, correctedGrade: { ...grade, passed: !r.error && grade.passed && sourceProof && nativeProof } }
})
const modes = [...new Set(assessed.map(r => r.mode))].map(mode => {
  const group = assessed.filter(r => r.mode === mode), calls = group.flatMap(r => r.meter.usage_details?.calls ?? [])
  const total = group.reduce((n, r) => n + r.meter.cost_usd, 0), inputTokens = group.reduce((n, r) => n + r.meter.input_tokens, 0), reads = calls.reduce((n, c) => n + c.read, 0)
  return { mode, requests: group.length, passed: group.filter(r => r.correctedGrade.passed).length, totalUsd: Math.round(total * 1e6) / 1e6, meanUsd: total / group.length, cacheReadTokens: reads, inputTokens, cacheReadFraction: inputTokens ? reads / inputTokens : 0, meanMs: group.reduce((n, r) => n + r.ms, 0) / group.length }
})
const report = { originalSha256: createHash('sha256').update(raw).digest('hex'), note: 'Regraded against precise frozen-source values; original outputs, original grades, usage and costs preserved. Small fixed-case evaluation, not broad research or load certification.', modes, results: assessed }
await writeFile(output, JSON.stringify(report, null, 2))
console.log(JSON.stringify({ output, modes }, null, 2))
