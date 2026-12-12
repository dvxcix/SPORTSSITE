import { publicPickHistory,publicShareMarketActivity, type PublicPickFrame,type PublicMarketActivity } from './publicPickShares'

export type PublicPickTotal = {
  market: string
  current: { count: number; at: string }
  opening: { count: number; at: string } | null
  activity?: PublicMarketActivity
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
export function publicPickTotals(frames: PublicPickFrame[], window: { game: string; start?: number; end: number; asOf: number },includeActivity=false): PlayerPublicPickTotals {
  const markets = [...new Set(frames.flatMap(frame => frame.game === window.game && frame.complete && Array.isArray(frame.rows) && frame.rows.length <= 12000
    ? frame.rows.flatMap(row => typeof row.market === 'string' && /^[a-z0-9_]{1,80}$/.test(row.market) ? [row.market] : []) : []))].sort().slice(0,200)
  const result = new Map<string, PublicPickTotal[]>()
  const history = publicPickHistory(frames,window)
  for (const market of markets) for (const [player,series] of history(market)) {
    const current = series.current.picks
    if (!current) continue
    const row:PublicPickTotal = { market, current, opening: series.opening?.picks ?? null,...(includeActivity?{activity:publicShareMarketActivity(market,series)}:{}) }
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

const NFL_INLINE_PICK_MARKETS=['anytime_td','receiving_yards','receptions','rushing_yards','passing_yards','passing_tds','rushing_receiving_yards','first_td']
/** Only recorded categories apply; a QB's passing TD remains a separate market. */
export function nflInlinePickMarkets(rows:PublicPickTotal[],selected:string,position?:string):string[] {
  const recorded=new Set(rows.filter(validPublicPickTotal).map(row=>row.market))
  const priority=position==='QB'?['anytime_td','passing_yards','passing_tds','rushing_yards','first_td']
    :position==='RB'||position==='FB'?['anytime_td','rushing_yards','receiving_yards','receptions','rushing_receiving_yards','first_td']
    :position==='WR'||position==='TE'?['anytime_td','receiving_yards','receptions','first_td','rushing_yards']:NFL_INLINE_PICK_MARKETS
  return [...new Set([selected,...priority.filter(market=>recorded.has(market)),...recorded])].slice(0,4)
}
