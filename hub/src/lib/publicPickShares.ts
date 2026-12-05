/** Public-pick activity, independent of sportsbook prices and displayed rungs. */
export type PublicPickRow = { player: string; team: string | null; market: string; picks: number; at: string }
export type PublicPickFrame = { game: string; at: string; rows: PublicPickRow[]; complete: boolean; opening?: boolean }
export type PublicSharePoint = { value: number; count: number; total: number; pool: number; at: string; coverage: string }
export type PublicShareSnapshot = { team: PublicSharePoint | null; category: PublicSharePoint | null }
export type PublicShareSeries = { opening: PublicShareSnapshot | null; previous: PublicShareSnapshot | null; current: PublicShareSnapshot }
export type PublicShareKind = 'team' | 'category'
export type ShareDirection = 'any' | 'gain' | 'loss' | 'flat' | 'unavailable'
export type OddsResearchSort = 'name' | 'player' | 'shortened' | 'lengthened' | 'team_gain' | 'team_loss' | 'category_gain' | 'category_loss'
export type OddsResearchFilters = { movement: ShareDirection; team: ShareDirection; category: ShareDirection; secondary: OddsResearchSort | 'none' }
export const EMPTY_ODDS_RESEARCH_FILTERS: OddsResearchFilters = { movement: 'any', team: 'any', category: 'any', secondary: 'none' }
export const publicSharePlayerKey = (game: string | number, player: string | number, team: string | number) => JSON.stringify([String(game), String(player), String(team)])
const validCount = (n: number) => Number.isSafeInteger(n) && n >= 0 && n <= 10_000_000

/** Unknown rows are not zeros. Ambiguous duplicates invalidate their denominator. */
function sharesInFrame(frame: PublicPickFrame, market: string): Map<string, PublicShareSnapshot> {
  const unique = new Map<string, PublicPickRow>(), duplicateMarkets = new Set<string>(), duplicatePlayers = new Set<string>()
  for (const row of frame.rows) {
    if (!row.player || !row.market || !validCount(row.picks) || !Number.isFinite(Date.parse(row.at)) || Date.parse(row.at) > Date.parse(frame.at)) {
      if (row.market) duplicateMarkets.add(row.market)
      if (row.player) duplicatePlayers.add(row.player)
      continue
    }
    const id = JSON.stringify([row.player, row.market])
    if (unique.has(id)) { duplicateMarkets.add(row.market); duplicatePlayers.add(row.player) }
    else unique.set(id, row)
  }
  const rows = [...unique.values()], selected = rows.filter(row => row.market === market)
  type Pool = { total:number;at:string;markets:string[];size:number }
  const teamPools=new Map<string,Pool>(),ownPools=new Map<string,Pool>()
  const add=(pools:Map<string,Pool>,key:string,row:PublicPickRow)=>{
    const pool=pools.get(key)??{total:0,at:row.at,markets:[],size:0}
    pool.total+=row.picks;pool.size++;pool.markets.push(row.market)
    if(Date.parse(row.at)>Date.parse(pool.at))pool.at=row.at
    pools.set(key,pool)
  }
  for(const row of rows){add(ownPools,row.player,row);if(row.market===market&&row.team)add(teamPools,row.team,row)}
  // Unmapped public players still count. If their team is unknown, a team
  // percentage cannot be established safely for either side of this market.
  const unknownTeam = selected.some(row => !row.team && row.picks > 0)
  const result = new Map<string, PublicShareSnapshot>()
  for (const row of selected) {
    const own=ownPools.get(row.player)!
    const point = (pool: Pool | undefined, coverage: string): PublicSharePoint | null => {
      return pool&&pool.total>0 ? { value: row.picks / pool.total, count: row.picks, total:pool.total, pool: pool.size, at:pool.at, coverage } : null
    }
    result.set(row.player, {
      team: row.team && !unknownTeam && !duplicateMarkets.has(market) ? point(teamPools.get(row.team), market) : null,
      category: !duplicatePlayers.has(row.player) ? point(own, own.markets.sort().join('|')) : null,
    })
  }
  return result
}

/** A source snapshot has one game and one phase. No post-start record can
 * become a pregame baseline, including after a corrected earlier kickoff. */
export function publicPickShares(frames: PublicPickFrame[], market: string, window: { game: string; start?: number; end: number; asOf: number }): Map<string, PublicShareSeries> {
  const unique = new Map<number, PublicPickFrame>()
  for (const frame of frames) {
    const at = Date.parse(frame.at)
    if (frame.game === window.game && frame.complete && Array.isArray(frame.rows) && frame.rows.length <= 12_000 && Number.isFinite(at) && at <= window.asOf && at < window.end && (window.start == null || at >= window.start)) unique.set(at, {...frame,rows:frame.rows.map(row=>{
      const observed=Date.parse(row.at)
      return observed<=window.asOf&&observed<window.end&&(window.start==null||observed>=window.start)?row:{...row,picks:NaN}
    })})
  }
  const ordered = [...unique].sort(([a], [b]) => a - b).map(([, frame]) => frame)
  if (!ordered.length) return new Map()
  const latest = sharesInFrame(ordered.at(-1)!, market)
  const declared=frames.some(frame=>frame.opening!==undefined)
  const firstFrames=ordered.slice(0,-1).filter(frame=>!declared||frame.opening===true).map(frame=>sharesInFrame(frame,market))
  const previous = ordered.length > 1 ? sharesInFrame(ordered.at(-2)!, market) : null
  return new Map([...latest].map(([player, current]) => {
    const team=firstFrames.map(frame=>frame.get(player)?.team).find(point=>point!=null)??null
    const category=firstFrames.map(frame=>frame.get(player)?.category).find(point=>point!=null)??null
    return [player,{current,opening:team||category?{team,category}:null,previous:previous?.get(player)??null}]
  }))
}

/** Change in the displayed, recorded shares. Category coverage can expand
 * between observations; disclose that separately, never silently discard
 * a visible change from every direction filter. Missing history stays null. */
export function publicShareChange(series: PublicShareSeries | null | undefined, kind: PublicShareKind, baseline: 'opening' | 'previous' = 'opening'): number | null {
  const current = series?.current[kind], before = series?.[baseline]?.[kind]
  if (!current || !before || !Number.isFinite(current.value) || !Number.isFinite(before.value)
    || !Number.isFinite(Date.parse(before.at)) || !Number.isFinite(Date.parse(current.at)) || Date.parse(before.at) >= Date.parse(current.at)) return null
  const delta=(current.value - before.value) * 100
  return Math.abs(delta)<=0.000001?0:delta
}

export function shareDirectionMatches(value: number | null | undefined, direction: ShareDirection): boolean {
  if (direction === 'any') return true
  if (direction === 'unavailable') return value == null || !Number.isFinite(value)
  if (value == null || !Number.isFinite(value)) return false
  return direction === 'gain' ? value > 0.000001 : direction === 'loss' ? value < -0.000001 : Math.abs(value) <= 0.000001
}
export function oddsResearchMatches(values: { movement: number | null; team: number | null; category: number | null }, filters: OddsResearchFilters): boolean {
  return shareDirectionMatches(values.movement, filters.movement) && shareDirectionMatches(values.team, filters.team) && shareDirectionMatches(values.category, filters.category)
}

/** Missing observations sort last in either direction. Secondary ordering is
 * explicit and never resets independent filters or the primary sort. */
export function compareOddsResearch(a: { name: string; movementGain: number | null; movementLoss: number | null; team: number | null; category: number | null }, b: typeof a, primary: OddsResearchSort, secondary: OddsResearchSort | 'none' = 'none'): number {
  const compare = (sort: OddsResearchSort) => {
    if (sort === 'name' || sort === 'player') return a.name.localeCompare(b.name)
    const key = sort.startsWith('team_') ? 'team' : sort.startsWith('category_') ? 'category' : sort === 'lengthened' ? 'movementLoss' : 'movementGain'
    const x = a[key], y = b[key], ascending = sort.endsWith('_loss') || sort === 'lengthened'
    if (x == null || y == null) return x == null ? y == null ? 0 : 1 : -1
    return Math.abs(x-y)<1e-9?0:(x - y) * (ascending ? 1 : -1)
  }
  return compare(primary) || (secondary === 'none' ? 0 : compare(secondary)) || a.name.localeCompare(b.name)
}
