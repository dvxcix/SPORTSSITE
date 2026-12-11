import type { VoltQuote } from './types'
const record = (value: unknown): Record<string, unknown> => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}
const price = (value: unknown) => typeof value === 'number' && Number.isFinite(value) && Math.abs(value) >= 100 ? value : null

/** NBA uses opening.over/under objects; NFL uses numeric over/under/odds.
 * Match exact contract/line identity before displaying an opening comparison. */
export function voltQuoteRows(quote: VoltQuote) {
  const current = record(quote.current), opening = record(quote.opening)
  const comparable = quote.openingLine == null || Number(quote.openingLine) === Number(quote.line)
  return (quote.type === 'milestone' ? ['yes'] : ['over', 'under']).map(side => {
    const key = side === 'yes' ? 'over' : side, before = record(opening[key])
    return {
      side,
      current: price(current[side === 'yes' ? 'odds' : `${side}_odds`] ?? current[side]),
      opening: comparable ? price(before.odds ?? opening[side === 'yes' ? 'odds' : side]) : null,
      at: typeof before.at === 'string' ? before.at : undefined,
    }
  })
}
