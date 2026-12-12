import { Store, LifeBuoy, Trophy, TrendingUp } from 'lucide-react'
import { isNbaToolHref } from '@/lib/nbaAccessPolicy'
import { researchSportForPath } from './researchNavigation'
import { areaNavigation, type ProductArea, type ProductNavItem } from './navigationConfig'

export type NavigationDestination = ProductNavItem & { area: ProductArea; sport: 'nba' | 'nfl' | 'mlb' | null }

/** One destination catalog for the header and keyboard search. No gated data is read. */
export const navigationDestinations: NavigationDestination[] = (() => {
  const seen = new Set<string>()
  const extras: Array<ProductNavItem & { area: ProductArea }> = [
    { href: '/picks', label: 'Picks', icon: TrendingUp, area: 'social' },
    { href: '/leaderboard', label: 'Leaderboard', icon: Trophy, area: 'social' },
    { href: '/creators', label: 'Creators', icon: Store, area: 'commerce' },
    { href: '/creators/studio', label: 'Creator Studio', icon: Store, area: 'commerce' },
    { href: '/support', label: 'Help & support', icon: LifeBuoy, area: 'account' },
  ]
  return [...Object.entries(areaNavigation).flatMap(([area, items]) => items.map(item => ({ ...item, area: area as ProductArea }))), ...extras].flatMap(item => {
    if ((item.ultimateOnly && !isNbaToolHref(item.href)) || seen.has(item.href)) return []
    seen.add(item.href)
    return [{ ...item, sport: researchSportForPath(item.href.split('?')[0]) }]
  })
})()

export function navigationMatches(query: string, access: { mlb: boolean; nfl: boolean }, limit = 8) {
  const words = query.trim().toLowerCase().split(/\s+/)
  if (query.trim().length < 2) return []
  return navigationDestinations.filter(item => (item.sport !== 'mlb' || access.mlb) && (item.sport !== 'nfl' || access.nfl))
    .filter(item => words.every(word => `${item.label} ${item.shortLabel ?? ''} ${item.area}`.toLowerCase().includes(word))).slice(0, limit)
}

const destinationsByHref = new Map(navigationDestinations.map(item => [item.href, item]))

/** Instant member shortcuts. Use the same access-aware URL builder as search matches. */
export function navigationShortcuts(path: string, nfl: boolean, nba: boolean) {
  const league = nfl && (researchSportForPath(path) === 'nfl' || !nba) ? '/the-sideline' : '/the-paint'
  const other = league === '/the-paint' ? '/the-sideline' : '/the-paint'
  const paths = [league, league + '?view=odds-board', other, other + '?view=odds-board', '/picks', '/groups']
  return paths.flatMap(href => {
    const item = destinationsByHref.get(href)
    return item && (item.sport !== 'nfl' || nfl) && (item.sport !== 'nba' || nba) ? [item] : []
  })
}
