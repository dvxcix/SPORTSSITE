import { areaNavigation, type ProductNavItem } from './navigationConfig'
import type { ResearchSport } from './researchNavigation'

export type ResearchToolGroup = 'Boards' | 'Markets' | 'Matchups' | 'Trends'
export const researchToolGroupOrder: ResearchToolGroup[] = ['Boards', 'Markets', 'Matchups', 'Trends']
const nbaGroups: Record<string, ResearchToolGroup> = {
  'first-basket': 'Boards', cheatsheets: 'Boards', score: 'Boards', slate: 'Boards',
  odds: 'Markets', ladders: 'Markets', movement: 'Markets', public: 'Markets', 'game-markets': 'Markets',
  dvp: 'Matchups', matchup: 'Matchups', availability: 'Matchups',
  usage: 'Trends', tracking: 'Trends', divergence: 'Trends',
}
export function researchToolGroup(href: string): ResearchToolGroup | null {
  const [path, query] = href.split('?')
  const params = new URLSearchParams(query)
  if (path === '/the-paint') return nbaGroups[params.get('view') ?? ''] ?? null
  if (path === '/the-sideline') {
    const mode = params.get('mode')
    return mode === 'research' ? 'Matchups' : mode === 'cheatsheets' ? 'Boards' : mode === 'public' || mode === 'markets' ? 'Markets' : null
  }
  return null
}
export function researchToolSections(sport: ResearchSport, hasUltimate = true) {
  const prefix = sport === 'nba' ? '/the-paint' : sport === 'nfl' ? '/the-sideline' : null
  const items = areaNavigation.research.filter(item => prefix
    ? item.href.split('?')[0] === prefix
    : !item.href.startsWith('/the-paint') && !item.href.startsWith('/the-sideline') && !['/sports', '/workspace'].includes(item.href))
    .filter(item => sport === 'nba' || !item.ultimateOnly || hasUltimate)
  return [null, ...researchToolGroupOrder].map(group => ({
    label: group ?? 'Boards',
    items: items.filter(item => researchToolGroup(item.href) === group),
  })).filter(section => section.items.length)
}
export function researchWorkspaceValue(item: Pick<ProductNavItem, 'href'>) {
  const [path, query] = item.href.split('?')
  const params = new URLSearchParams(query)
  return path === '/the-paint' ? params.get('view') ?? 'research' : params.get('mode') ?? params.get('view') ?? ''
}
