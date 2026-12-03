import type { PublicShareSeries } from './publicPickShares'

export type MainBoardPublicShares = Record<string,Record<string,PublicShareSeries>>
export function boardShareMarkets(value:string|null):string[]|null {
  const markets=[...new Set((value??'').split(','))].sort()
  return markets.length>0&&markets.length<=48&&markets.every(market=>/^[a-z0-9_]{1,80}$/.test(market))?markets:null
}
