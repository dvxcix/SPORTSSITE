import { nbaPrice, type PaintProp } from './nbaPaint'

/** One current observation per exact provider contract, never the best older price. */
export function nbaCurrentQuotes(props: readonly PaintProp[], market: string, book = 'all', side: 'over' | 'under' = 'over') {
  const current = new Map<string, PaintProp>()
  for (const offer of props) {
    // Providers may represent Over and Under as separate rows. The upstream
    // current view removes withdrawals; an opposite-side row is not a removal.
    if (offer.prop_type !== market || book !== 'all' && offer.vendor !== book || !Number.isFinite(Number(offer.line_value)) || nbaPrice(offer, side) == null) continue
    const key = [offer.game_id, offer.player_id, offer.vendor, offer.prop_type, offer.market.type, Number(offer.line_value)].join(':')
    const previous = current.get(key)
    if (!previous || (Date.parse(offer.updated_at) || 0) > (Date.parse(previous.updated_at) || 0)) current.set(key, offer)
  }
  return [...current.values()]
}

export function nbaQuoteFormats(props: readonly PaintProp[], preferred: PaintProp['market']['type']) {
  const milestone = props.some(offer => offer.market.type === 'milestone')
  const overUnder = props.some(offer => offer.market.type === 'over_under')
  const type = preferred === 'milestone' ? milestone || !overUnder ? 'milestone' : 'over_under' : overUnder || !milestone ? 'over_under' : 'milestone'
  return { type, milestone, overUnder }
}
