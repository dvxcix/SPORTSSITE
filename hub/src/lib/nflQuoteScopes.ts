export type NflQuoteScope = { book?: string; market?: string; full?: boolean; players?: string[] }

/** A comparison/drawer adds depth; it must not replace the board's book scope. */
export function nflExtraQuoteScopes(players: string[], market?: string, book = 'all'): NflQuoteScope | NflQuoteScope[] | undefined {
  const scopes: NflQuoteScope[] = []
  if (market) scopes.push({ book, market, full: true })
  if (players.length) scopes.push({ players, full: true })
  return scopes.length > 1 ? scopes : scopes[0]
}

export async function applyNflQuoteScopes<T>(base: T, scope: NflQuoteScope | NflQuoteScope[] | undefined, load: (base: T, scope?: NflQuoteScope) => Promise<T>) {
  let result = base
  for (const item of Array.isArray(scope) ? scope : [scope]) result = await load(result, item).catch(() => result)
  return result
}
