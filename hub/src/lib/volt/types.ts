import type { PaintGame, PaintGameOdds } from '@/lib/nbaPaint'
import type { NbaGameOverview, NbaGameMarket } from '@/lib/nbaGameOverview'
import type { NflGameOverview } from '@/lib/nflGameOverview'
import type { SidelineGame } from '@/app/the-sideline/types'
import type { NflGameLineBook } from '@/lib/nflOddsTypes'
import type { PublicShareSeries } from '@/lib/publicPickShares'
import type { PublicPickTotal } from '@/lib/publicPickTotals'

export const VOLT_MODEL = 'claude-opus-5-5'
export const VOLT_PAID_CREDITS = false as const
export const SPARK_COLORS = ['#b4f64a', '#8dd8ff', '#c4afff', '#ffbd86', '#ff9db7'] as const
export type Spark = { id: string; name: string; color: string; jersey: 'nba' | 'nfl'; number: number; research_memory?: string }
export type VoltChat = { id: string; title: string; spark_id: string; updated_at: string }
export type VoltQuote = { book: string; line: number | string | null; openingLine?: number | null; type: string; current: unknown; opening: unknown; at: string | null }
export type VoltPlayerCard = { id: string; name: string; team: string; image: string | null; teamLogo: string | null; shares: PublicShareSeries | null; picks: PublicPickTotal | null; otherMarkets: PublicPickTotal[]; quotes: VoltQuote[] }
export type VoltArtifact =
  | { kind: 'nba-game'; game: PaintGame; quotes: PaintGameOdds[]; overview: NbaGameOverview | null; market: NbaGameMarket }
  | { kind: 'nfl-game'; game: SidelineGame; quotes: NflGameLineBook[]; overview: NflGameOverview | null; market: NbaGameMarket }
  | { kind: 'players'; market: string; players: VoltPlayerCard[] }
export type VoltSource = { id: string; title: string; href: string; sport: 'nba' | 'nfl'; observedAt: string | null; note: string; artifact?: VoltArtifact; rows?: { name: string; detail: string; image?: string | null }[] }
export type VoltRun = { id: string; chat_id: string; prompt: string; answer: string; sources: VoltSource[]; status: 'running' | 'complete' | 'failed' | 'interrupted'; error_message: string | null; created_at: string; input_tokens: number; output_tokens: number; cost_usd: number; tool_calls: number }
export type VoltUsage = { requests: number; inputTokens: number; outputTokens: number; estimatedCostUsd: number; toolCalls: number; uncertainRequests: number }
export type VoltEvent = { type: 'run'; id: string } | { type: 'text'; text: string } | { type: 'activity'; label: string } | { type: 'source'; source: VoltSource } | { type: 'done' } | { type: 'error'; error: string }
export type VoltContext = { sport: 'nba' | 'nfl'; date?: string; game?: string; market?: string }
export function parseVoltContext(value: unknown): VoltContext | undefined {
  if (!value || typeof value !== 'object') return undefined
  const v = value as Record<string, unknown>
  if (v.sport !== 'nba' && v.sport !== 'nfl') return undefined
  return { sport: v.sport, ...(typeof v.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v.date) ? { date: v.date } : {}), ...(typeof v.game === 'string' && /^[\w-]{1,64}$/.test(v.game) ? { game: v.game } : {}), ...(typeof v.market === 'string' && /^[a-z0-9_]{1,64}$/.test(v.market) ? { market: v.market } : {}) }
}
export function validId(value: unknown): value is string { return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value) }
export function parseSpark(value: unknown): Omit<Spark, 'id'> | null {
  if (!value || typeof value !== 'object') return null
  const v = value as Record<string, unknown>
  if (v.research_memory != null && (typeof v.research_memory !== 'string' || v.research_memory.length > 3000)) return null
  if (typeof v.name !== 'string' || !v.name.trim() || v.name.trim().length > 32 || !SPARK_COLORS.includes(v.color as typeof SPARK_COLORS[number]) || !['nba', 'nfl'].includes(String(v.jersey)) || !Number.isInteger(v.number) || Number(v.number) < 0 || Number(v.number) > 99) return null
  return { name: v.name.trim(), color: v.color as string, jersey: v.jersey as Spark['jersey'], number: Number(v.number), ...(typeof v.research_memory === 'string' ? { research_memory: v.research_memory.trim() } : {}) }
}
export function summarizeUsage(runs: Pick<VoltRun, 'input_tokens' | 'output_tokens' | 'cost_usd' | 'tool_calls' | 'status'>[]): VoltUsage {
  return runs.reduce((out, r) => ({ requests: out.requests + 1, inputTokens: out.inputTokens + r.input_tokens, outputTokens: out.outputTokens + r.output_tokens, estimatedCostUsd: out.estimatedCostUsd + Number(r.cost_usd), toolCalls: out.toolCalls + r.tool_calls, uncertainRequests: out.uncertainRequests + Number(r.status !== 'complete') }), { requests: 0, inputTokens: 0, outputTokens: 0, estimatedCostUsd: 0, toolCalls: 0, uncertainRequests: 0 })
}
