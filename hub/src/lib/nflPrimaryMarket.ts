import type { NflMarketOffer, NflOddsPlayer, NflPlayerMarket } from './nflOddsTypes'
import { americanImpliedProbability } from './nflMarketMath'
import { consistentNflYardagePlayer } from './nflYardageContracts'

/** Compact display selection, not a prediction: prefer a two-sided balanced line.
 * Full alternate ladders remain separate markets in the player expansion. */
export function nflPrimaryMarket(player: NflOddsPlayer | null, propType: string, vendor?: string, kind?: NflMarketOffer['type']): NflPlayerMarket | null {
  const candidates = (player ? consistentNflYardagePlayer(player).markets : []).filter(market => market.propType === propType)
    .filter(market => !['anytime_td', 'first_td', 'anytime_td_1h'].includes(propType) || market.line == null || market.line <= 1)
    .map(market => ({ ...market, offers: market.offers.filter(offer => !offer.isOpeningOnly && (!vendor || offer.vendor === vendor) && (!kind || offer.type === kind)
      && americanImpliedProbability(offer.type === 'over_under' ? offer.current.over : offer.current.odds) != null) }))
    .filter(market => market.offers.length)
  const score = (market: NflPlayerMarket) => {
    const offers = vendor ? market.offers.filter(offer => offer.vendor === vendor) : market.offers
    return Math.min(...offers.map(offer => {
      const price = offer.current.over ?? offer.current.odds
      if (price == null) return 100
      const probability = americanImpliedProbability(price)!
      return (offer.type === 'over_under' ? 0 : 2) + Math.abs(probability - 0.5)
    }))
  }
  return candidates.sort((a, b) => score(a) - score(b) || a.key.localeCompare(b.key))[0] ?? null
}
