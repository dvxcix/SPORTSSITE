import 'server-only'
import { createAdminClient } from './supabase/admin'
import { nbaSharedCache } from './nbaSharedCache'
import { nflBoardPublicShares,nflBoardPublicResearch, type NflShareCapture } from './nflBoardPublicShares'

/** One metadata-only read across the already authorized games. Absence is
 * meaningful only for a complete result. On any failure, use the existing
 * per-game history reads, including for games outside the polling window. */
export async function nflBoardPublicCaptureIndex(clocks: ReadonlyArray<{id:string;cutoff:string|null}>) {
  const limits = new Map(clocks.flatMap(({id,cutoff}) => cutoff ? [[id, Date.parse(cutoff)] as const] : []))
  if (limits.size < 2) return null
  const now = Date.now()
  try {
    const { data, error, count } = await createAdminClient().from('nfl_pikkit_picks_snapshot_history')
      .select('game_id,captured_at', { count:'exact' }).in('game_id', [...limits.keys()])
      .lt('captured_at',new Date(Math.max(...limits.values())).toISOString()).lte('captured_at',new Date(now).toISOString())
      .limit(1000).abortSignal(AbortSignal.timeout(1500))
    if (error || !Array.isArray(data) || count !== data.length) return null
    const latest = new Map<string,string>()
    for (const row of data) {
      const stop = limits.get(row.game_id), at = Date.parse(row.captured_at)
      if (!Number.isFinite(at) || !stop) return null
      if (at >= stop || at > now) continue
      const prior = latest.get(row.game_id)
      if (!prior || at > Date.parse(prior)) latest.set(row.game_id, row.captured_at)
    }
    return latest
  } catch { return null }
}

/** Shared, source-only public history. Never starts a collector or reads a
 * mutable current table for an archived game. Optional failures hide no odds. */
export async function getNflBoardPublicShares(game:{id:string;gameday:string;away:{abbr:string};home:{abbr:string}},market:string,cutoff:string,indexedLatest?:string) {
  // A complete index already identifies the exact market cache key. Avoid
  // fetching and leasing a second, much larger raw-frame cache just to find it.
  const source = indexedLatest ? null : await loadNflBoardPublicCaptures(game, cutoff)
  const latest = indexedLatest ?? source?.map(frame=>frame.captured_at).sort().at(-1) ?? 'none'
  const result=await nbaSharedCache(`nfl:public-market-research:v2:${game.id}:${cutoff}:${market}:${latest}`,30,0,async()=>{
    const frames = source ?? await readNflBoardPublicCaptures(game, cutoff, latest)
    if (!source && !frames.some(frame=>frame.captured_at===latest)) throw new Error('Public observation changed')
    return Object.fromEntries(nflBoardPublicShares(frames,game,market,Date.parse(cutoff),Date.now(),true))
  },5)
  return new Map(Object.entries(result.value))
}

export async function getNflBoardPublicShareMarkets(game:{id:string;gameday:string;away:{abbr:string};home:{abbr:string}},markets:string[],cutoff:string,asOf?:string) {
  const frames = await loadNflBoardPublicCaptures(game,cutoff,asOf)
  const now=asOf?Math.min(Date.now(),Date.parse(asOf)):Date.now()
  return Object.fromEntries(markets.map(market=>[market,Object.fromEntries(nflBoardPublicShares(frames,game,market,Date.parse(cutoff),now))]))
}

export async function getNflBoardPublicResearch(game:{id:string;gameday:string;away:{abbr:string};home:{abbr:string}},markets:string[],cutoff:string,asOf?:string) {
  const frames=await loadNflBoardPublicCaptures(game,cutoff,asOf)
  const now=asOf?Math.min(Date.now(),Date.parse(asOf)):Date.now()
  return nflBoardPublicResearch(frames,game,markets,Date.parse(cutoff),now)
}

async function loadNflBoardPublicCaptures(game:{id:string},cutoff:string,asOf?:string) {
  const stop=Date.parse(cutoff),now=asOf?Math.min(Date.now(),Date.parse(asOf)):Date.now()
  if(!Number.isFinite(stop)||!Number.isFinite(now))return []
  return (await nbaSharedCache(`nfl:board-public-shares:v1:${game.id}:${cutoff}${asOf?':at:'+asOf:''}`,30,0,()=>readNflBoardPublicCaptures(game,cutoff,new Date(now).toISOString()),5)).value
}

async function readNflBoardPublicCaptures(game:{id:string},cutoff:string,through:string) {
  const read=(ascending:boolean,limit:number)=>createAdminClient().from('nfl_pikkit_picks_snapshot_history').select('snapshot,captured_at').eq('game_id',game.id).lt('captured_at',cutoff).lte('captured_at',through).order('captured_at',{ascending}).limit(limit).abortSignal(AbortSignal.timeout(1500))
  const [recent,first]=await Promise.all([read(false,2),read(true,4)])
  if(recent.error)throw new Error('Public activity unavailable')
  const raw=[...(recent.data??[]),...(!first.error?first.data??[]:[])] as NflShareCapture[]
  return [...new Map(raw.map(frame=>[frame.captured_at,{...frame,opening:!first.error&&((first.data??[]) as NflShareCapture[]).some(row=>row.captured_at===frame.captured_at)}])).values()]
}
