import { nbaBoardPublicShares } from './nbaBoardPublicShares'
import { nbaPublicRowAt, nbaPublicVerifiedVersion } from './nbaPublic'
import type { NbaPublicView } from './nbaPublicHistory'
import type { NbaOddsMode } from './nbaOddsMode'
import type { PublicShareSeries } from './publicPickShares'

/** Exact winning-event identities. A team-first or method prop cannot borrow
 * game-first activity. Unqualified legacy First Basket is not guessed. */
export const NBA_FIRST_PUBLIC_MARKETS = {
  first_score: 'first_basket_including_ft',
  first_field_goal: 'first_field_goal',
} as const

export type NbaFirstBasketActivity = { picks: number | null; at: string | null; shares: PublicShareSeries | null }
export type NbaFirstBasketPublicGame = Record<string, Record<string, NbaFirstBasketActivity>>
export type NbaFirstBasketPublicSlate = Record<string, NbaFirstBasketPublicGame>

export function nbaFirstBasketPublic(
  captures: (NbaPublicView & { opening?: boolean })[],
  players: readonly { id: number; team: { id: number } }[],
  gameId: number, mode: NbaOddsMode, tip: number, now = Date.now(),
): NbaFirstBasketPublicGame {
  const inPhase = (at: number) => Number.isFinite(at) && at <= now && (mode === 'pregame' ? at < tip : at >= tip)
  const valid = captures.filter(frame => frame.snapshot.gameId === gameId && frame.snapshot.complete && inPhase(Date.parse(frame.captured_at)))
    .sort((a,b) => Date.parse(a.captured_at)-Date.parse(b.captured_at))
  const latest = valid.at(-1)
  if (!latest) return {}
  return Object.fromEntries(Object.entries(NBA_FIRST_PUBLIC_MARKETS).map(([offerMarket, publicMarket]) => {
    const shares = nbaBoardPublicShares(valid, players, gameId, publicMarket, mode, tip, now)
    const rows = latest.snapshot.rows.filter(row => row.market === publicMarket && Number.isSafeInteger(row.playerId) && row.playerId > 0)
    const identities = new Map<number, typeof rows>()
    for (const row of rows) identities.set(row.playerId, [...(identities.get(row.playerId) ?? []), row])
    return [offerMarket, Object.fromEntries([...identities].map(([playerId, observations]) => {
      const candidate = observations.length === 1 ? observations[0] : null
      const row = candidate && nbaPublicVerifiedVersion(candidate.normalizationVersion ?? latest.snapshot.normalizationVersion)
        && Number.isSafeInteger(candidate.picks) && candidate.picks >= 0 && candidate.picks <= 10_000_000
        && inPhase(Date.parse(nbaPublicRowAt(candidate, latest.snapshot)))
        && Date.parse(nbaPublicRowAt(candidate, latest.snapshot)) <= Date.parse(latest.captured_at) ? candidate : null
      return [String(playerId), { picks: row?.picks ?? null, at: row ? nbaPublicRowAt(row, latest.snapshot) : null, shares: shares.get(String(playerId)) ?? null }]
    }))]
  }))
}
