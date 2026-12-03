import type { NflOddsPlayer, SidelineOddsBoard } from './nflOddsTypes'
import { americanImpliedProbability } from './nflMarketMath'

const YARDAGE = new Set(['receiving_yards', 'rushing_yards', 'rushing_receiving_yards', 'passing_yards', 'passing_rushing_yards'])

/** A provider can publish a combined line under an individual-yardage label.
 * Do not guess its intended market. Withhold an O/U contradicted by at least
 * two newer native rungs from the same book and exact market. Stored source
 * observations remain untouched. The wide margin tolerates normal book vig. */
export function consistentNflYardagePlayer<T extends NflOddsPlayer>(player: T): T {
  const native = player.markets.flatMap(market => !YARDAGE.has(market.propType) ? [] : market.offers.flatMap(offer => {
    const line = offer.line ?? market.line, probability = americanImpliedProbability(offer.current.odds), at = Date.parse(offer.updatedAt ?? '')
    return offer.type === 'milestone' && !offer.isOpeningOnly && line != null && Number.isFinite(line) && probability != null && Number.isFinite(at)
      ? [{ prop: market.propType, book: offer.vendor, threshold: line - .5, probability, at }] : []
  }))
  if (!native.length) return player
  let changed = false
  const markets = player.markets.map(market => {
    if (!YARDAGE.has(market.propType)) return market
    const offers = market.offers.filter(offer => {
      const line = offer.line ?? market.line, probability = americanImpliedProbability(offer.current.over), at = Date.parse(offer.updatedAt ?? '')
      if (offer.type !== 'over_under' || offer.isOpeningOnly || line == null || !Number.isFinite(line) || probability == null || !Number.isFinite(at)) return true
      const lower = new Set<number>(), higher = new Set<number>()
      for (const rung of native) {
        if (rung.prop !== market.propType || rung.book !== offer.vendor || rung.at < at) continue
        if (rung.threshold < line && probability > rung.probability + .1) lower.add(rung.threshold)
        if (rung.threshold > line && probability < rung.probability - .1) higher.add(rung.threshold)
      }
      return lower.size < 2 && higher.size < 2
    })
    if (offers.length === market.offers.length) return market
    changed = true
    return { ...market, offers }
  }).filter(market => market.offers.length)
  return changed ? { ...player, markets } : player
}

export function consistentNflYardageBoard<T extends SidelineOddsBoard>(board: T): T {
  return { ...board, players: board.players.map(consistentNflYardagePlayer) }
}
