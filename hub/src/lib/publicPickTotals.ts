import { publicPickShares, type PublicPickFrame } from './publicPickShares'

export type PublicPickTotal = {
  market: string
  current: { count: number; at: string }
  opening: { count: number; at: string } | null
}
export type PlayerPublicPickTotals = Record<string, PublicPickTotal[]>
const validPoint = (point: PublicPickTotal['current']) => point && Number.isSafeInteger(point.count)
  && point.count >= 0 && point.count <= 10_000_000 && typeof point.at === 'string' && Number.isFinite(Date.parse(point.at))

export function validPublicPickTotal(row: PublicPickTotal): boolean {
  return !!row && typeof row.market === 'string' && /^[a-z0-9_]{1,80}$/.test(row.market)
    && !!validPoint(row.current) && (row.opening == null || !!validPoint(row.opening))
}

/** Count changes, not share/probability points. A first observation is not a gain from zero. */
export function publicPickTotalChange(row: PublicPickTotal | null | undefined): number | null {
  if (!row || !validPublicPickTotal(row) || !row.opening || Date.parse(row.opening.at) >= Date.parse(row.current.at)) return null
  return row.current.count - row.opening.count
}

/** Reuses complete, verified game/phase observations and duplicate handling.
 * One count per market: never sum books, prices or estimated milestone counts. */
export function publicPickTotals(frames: PublicPickFrame[], window: { game: string; start?: number; end: number; asOf: number }): PlayerPublicPickTotals {
  const markets = [...new Set(frames.flatMap(frame => frame.game === window.game && frame.complete && Array.isArray(frame.rows) && frame.rows.length <= 12000
    ? frame.rows.flatMap(row => typeof row.market === 'string' && /^[a-z0-9_]{1,80}$/.test(row.market) ? [row.market] : []) : []))].sort().slice(0,200)
  const result = new Map<string, PublicPickTotal[]>()
  for (const market of markets) for (const [player,series] of publicPickShares(frames,market,window)) {
    const current = series.current.picks
    if (!current) continue
    const row = { market, current, opening: series.opening?.picks ?? null }
    if (validPublicPickTotal(row)) {
      const rows = result.get(player) ?? []
      rows.push(row)
      result.set(player,rows)
    }
  }
  return Object.fromEntries(result)
}

export const NBA_INLINE_PICK_MARKETS = ['points','rebounds','assists','threes'] as const
export function inlinePickMarkets(selected: string): string[] {
  return [...new Set([selected,...NBA_INLINE_PICK_MARKETS])]
}
