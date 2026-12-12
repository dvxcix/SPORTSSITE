/** Public-pick activity, independent of sportsbook prices and displayed rungs. */
export type PublicPickRow = { player: string; team: string | null; market: string; picks: number; at: string }
export type PublicPickFrame = { game: string; at: string; rows: PublicPickRow[]; complete: boolean; opening?: boolean }
export type PublicSharePoint = { value: number; count: number; total: number; pool: number; at: string; coverage: string }
export type PublicShareSnapshot = { team: PublicSharePoint | null; category: PublicSharePoint | null; picks?:{count:number;at:string}|null }
/** Category, recorded count, latest/open/earlier shares, their original times,
 * and coverage-change flags (opening=1, earlier=2). Never rung estimates. */
export type PublicMarketTeamActivity = [number|null,number|null,number|null,string|null,string|null,string|null]
export type PublicMarketActivity = [string,number|null,number|null,number|null,number|null,string|null,string|null,string|null,number,PublicMarketTeamActivity?]
export type PackedPublicMarketActivity = [string,number|null,number|null,number|null,number|null,number|null,number|null,number|null,number,[number|null,number|null,number|null,number|null,number|null,number|null]?]
export type PublicShareSeries = { opening: PublicShareSnapshot | null; previous: PublicShareSnapshot | null; current: PublicShareSnapshot; markets?:PublicMarketActivity[];marketRows?:PackedPublicMarketActivity[];marketTimes?:string[] }
export type PublicShareKind = 'team' | 'category'
export type ShareDirection = 'any' | 'gain' | 'loss' | 'flat' | 'unavailable'
export type OddsResearchSort = 'name' | 'player' | 'shortened' | 'lengthened' | 'team_gain' | 'team_loss' | 'category_gain' | 'category_loss'
export type OddsResearchFilters = { movement: ShareDirection; team: ShareDirection; category: ShareDirection; secondary: OddsResearchSort | 'none' }
export const EMPTY_ODDS_RESEARCH_FILTERS: OddsResearchFilters = { movement: 'any', team: 'any', category: 'any', secondary: 'none' }
export const publicSharePlayerKey = (game: string | number, player: string | number, team: string | number) => JSON.stringify([String(game), String(player), String(team)])
const validCount = (n: number) => Number.isSafeInteger(n) && n >= 0 && n <= 10_000_000

/** Unknown rows are not zeros. Ambiguous duplicates invalidate their denominator. */
function indexFrame(frame: PublicPickFrame) {
  const capturedAt = Date.parse(frame.at)
  const unique = new Map<string, PublicPickRow>(), duplicateMarkets = new Set<string>(), duplicatePlayers = new Set<string>(), invalidCounts=new Set<string>()
  for (const row of frame.rows) {
    const at = Date.parse(row.at)
    if (!row.player || !row.market || !validCount(row.picks) || !Number.isFinite(at) || at > capturedAt) {
      if (row.market) duplicateMarkets.add(row.market)
      if (row.player) duplicatePlayers.add(row.player)
      invalidCounts.add(JSON.stringify([row.player,row.market]))
      continue
    }
    const id = JSON.stringify([row.player, row.market])
    if (unique.has(id)) { duplicateMarkets.add(row.market); duplicatePlayers.add(row.player); invalidCounts.add(id) }
    else unique.set(id, row)
  }
  const byMarket = new Map<string, PublicPickRow[]>()
  type Pool = { total:number;at:string;markets:string[];size:number }
  const ownPools = new Map<string,Pool>()
  const add=(pools:Map<string,Pool>,key:string,row:PublicPickRow)=>{
    const pool=pools.get(key)??{total:0,at:row.at,markets:[],size:0}
    pool.total+=row.picks;pool.size++;pool.markets.push(row.market)
    if(Date.parse(row.at)>Date.parse(pool.at))pool.at=row.at
    pools.set(key,pool)
  }
  for (const row of unique.values()) {
    add(ownPools, row.player, row)
    const group = byMarket.get(row.market) ?? []
    group.push(row)
    byMarket.set(row.market, group)
  }
  const coverage = new Map([...ownPools].map(([player, pool]) => [player, pool.markets.sort().join('|')]))
  return (market: string): Map<string, PublicShareSnapshot> => {
    const selected = byMarket.get(market) ?? []
    const teamPools = new Map<string, Pool>()
    for (const row of selected) if (row.team) add(teamPools, row.team, row)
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
        picks:invalidCounts.has(JSON.stringify([row.player,row.market]))?null:{count:row.picks,at:row.at},
        team: row.team && !unknownTeam && !duplicateMarkets.has(market) ? point(teamPools.get(row.team), market) : null,
        category: !duplicatePlayers.has(row.player) ? point(own, coverage.get(row.player)!) : null,
      })
    }
    return result
  }
}

/** All categories come from the same verified game/phase history as the selected
 * market. Cached by the caller, independent of book, prices, rungs and filters. */
export function publicPickMarketResearch(frames:PublicPickFrame[],market:string,window:{game:string;start?:number;end:number;asOf:number}) {
  const history=publicPickHistory(frames,window)
  const selected=history(market),byPlayer=new Map<string,PublicMarketActivity[]>()
  const markets=[...new Set(frames.flatMap(frame=>frame.game===window.game&&frame.complete&&Array.isArray(frame.rows)&&frame.rows.length<=12000?frame.rows.flatMap(row=>typeof row.market==='string'&&/^[a-z0-9_]{1,80}$/.test(row.market)?[row.market]:[]):[]))].sort().slice(0,200)
  for(const key of markets)for(const [player,series] of key===market?selected:history(key)){
    if(!selected.has(player))continue
    const current=series.current.category
    const count=series.current.picks?.count??current?.count??series.current.team?.count??null
    if(count==null&&current==null)continue
    const list=byPlayer.get(player)??[]
    list.push(publicShareMarketActivity(key,series))
    byPlayer.set(player,list)
  }
  return new Map([...selected].map(([player,series])=>[player,{...series,markets:byPlayer.get(player)??[]}]))
}
export function publicShareMarketActivity(market:string,series:PublicShareSeries):PublicMarketActivity {
  const current=series.current.category,first=series.opening?.category,previous=series.previous?.category
  return [market,series.current.picks?.count??current?.count??series.current.team?.count??null,current?.value??null,first?.value??null,previous?.value??null,current?.at??series.current.picks?.at??null,first?.at??null,previous?.at??null,
    Number(!!current&&!!first&&current.coverage!==first.coverage)+2*Number(!!current&&!!previous&&current.coverage!==previous.coverage),
    [series.current.team?.value??null,series.opening?.team?.value??null,series.previous?.team?.value??null,series.current.team?.at??null,series.opening?.team?.at??null,series.previous?.team?.at??null]]
}
export function publicMarketActivityChange(row:PublicMarketActivity,baseline:'opening'|'previous'='opening',kind:PublicShareKind='category') {
  const team=row[9],current=kind==='team'?team?.[0]:row[2],before=kind==='team'?team?.[baseline==='opening'?1:2]:row[baseline==='opening'?3:4]
  const beforeAt=Date.parse((kind==='team'?team?.[baseline==='opening'?4:5]:row[baseline==='opening'?6:7])??''),currentAt=Date.parse((kind==='team'?team?.[3]:row[5])??'')
  if(current==null||before==null||!Number.isFinite(current)||!Number.isFinite(before)||!Number.isFinite(beforeAt)||!Number.isFinite(currentAt)||beforeAt>=currentAt)return null
  const change=(current-before)*100
  return Math.abs(change)<=0.000001?0:change
}
/** Dictionary-code original observation strings, without rounding shares or
 * extending source times, so date-wide boards retain their existing budgets. */
export function packPublicMarketActivity(series:PublicShareSeries):PublicShareSeries {
  if(!series.markets)return series
  const times:string[]=[],seen=new Map<string,number>()
  const index=(at:string|null)=>{if(at==null)return null;const old=seen.get(at);if(old!=null)return old;const next=times.length;times.push(at);seen.set(at,next);return next}
  return {...series,markets:undefined,marketTimes:times,marketRows:series.markets.map(row=>{
    const packed:PackedPublicMarketActivity=[row[0],row[1],row[2],row[3],row[4],index(row[5]),index(row[6]),index(row[7]),row[8]]
    if(row[9])packed.push([row[9][0],row[9][1],row[9][2],index(row[9][3]),index(row[9][4]),index(row[9][5])])
    return packed
  })}
}
export function publicMarketActivityRows(series:PublicShareSeries|null|undefined):PublicMarketActivity[] {
  if(Array.isArray(series?.markets))return series.markets.slice(0,200)
  if(!Array.isArray(series?.marketRows)||series.marketRows.length>200||!Array.isArray(series.marketTimes)||series.marketTimes.length>1200)return []
  const times=series.marketTimes
  const at=(index:number|null)=>index==null?null:Number.isSafeInteger(index)&&index>=0&&index<times.length?times[index]:null
  return series.marketRows.flatMap(row=>{
    if(!Array.isArray(row)||![9,10].includes(row.length))return []
    const decoded:PublicMarketActivity=[row[0],row[1],row[2],row[3],row[4],at(row[5]),at(row[6]),at(row[7]),row[8]]
    const team=row[9]
    if(team!==undefined){if(!Array.isArray(team)||team.length!==6)return [];decoded.push([team[0],team[1],team[2],at(team[3]),at(team[4]),at(team[5])])}
    return [decoded]
  })
}

type PublicPickWindow = { game: string; start?: number; end: number; asOf: number }

/** A source snapshot has one game and one phase. No post-start record can
 * become a pregame baseline, including after a corrected earlier kickoff. */
export function publicPickShares(frames: PublicPickFrame[], market: string, window: PublicPickWindow): Map<string, PublicShareSeries> {
  return publicPickHistory(frames,window)(market)
}

/** Index each eligible capture once for this read. All categories share its
 * player totals and invalid-row checks. Team pools remain market-specific. */
export function publicPickHistory(frames: PublicPickFrame[], window: PublicPickWindow): (market: string) => Map<string, PublicShareSeries> {
  const unique = new Map<number, PublicPickFrame>()
  for (const frame of frames) {
    const at = Date.parse(frame.at)
    if (frame.game === window.game && frame.complete && Array.isArray(frame.rows) && frame.rows.length <= 12_000 && Number.isFinite(at) && at <= window.asOf && at < window.end && (window.start == null || at >= window.start)) unique.set(at, {...frame,rows:frame.rows.map(row=>{
      const observed=Date.parse(row.at)
      return observed<=window.asOf&&observed<window.end&&(window.start==null||observed>=window.start)?row:{...row,picks:NaN}
    })})
  }
  const ordered = [...unique].sort(([a], [b]) => a - b).map(([, frame]) => frame)
  const declared=frames.some(frame=>frame.opening!==undefined)
  const latest = ordered.at(-1)
  if (!latest) return (): Map<string, PublicShareSeries> => new Map()
  const currentFrame = indexFrame(latest)
  const previousFrame = ordered.length > 1 ? indexFrame(ordered.at(-2)!) : null
  const openingFrames = ordered.slice(0,-1).flatMap((frame,index) => {
    if (declared && frame.opening !== true) return []
    return [index === ordered.length - 2 && previousFrame ? previousFrame : indexFrame(frame)]
  })
  return (market: string): Map<string, PublicShareSeries> => {
    const latest = currentFrame(market)
    const firstFrames = openingFrames.map(frame => frame(market))
    const previous = previousFrame?.(market)
    return new Map([...latest].map(([player, current]) => {
      const team=firstFrames.map(frame=>frame.get(player)?.team).find(point=>point!=null)??null
      const category=firstFrames.map(frame=>frame.get(player)?.category).find(point=>point!=null)??null
      const picks=firstFrames.map(frame=>frame.get(player)?.picks).find(point=>point!=null)??null
      return [player,{current,opening:team||category||picks?{team,category,picks}:null,previous:previous?.get(player)??null}]
    }))
  }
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
