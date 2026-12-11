import 'server-only'
import { createAdminClient } from './supabase/admin'
import { nbaSharedCache } from './nbaSharedCache'
import { nflBoardPublicShares,nflBoardPublicResearch, type NflShareCapture } from './nflBoardPublicShares'

/** Shared, source-only public history. Never starts a collector or reads a
 * mutable current table for an archived game. Optional failures hide no odds. */
export async function getNflBoardPublicShares(game:{id:string;gameday:string;away:{abbr:string};home:{abbr:string}},market:string,cutoff:string) {
  const frames = await loadNflBoardPublicCaptures(game, cutoff)
  const latest=frames.map(frame=>frame.captured_at).sort().at(-1)??'none'
  const result=await nbaSharedCache(`nfl:public-market-research:v2:${game.id}:${cutoff}:${market}:${latest}`,30,0,
    async()=>Object.fromEntries(nflBoardPublicShares(frames,game,market,Date.parse(cutoff),Date.now(),true)),5)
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
  return (await nbaSharedCache(`nfl:board-public-shares:v1:${game.id}:${cutoff}${asOf?':at:'+asOf:''}`,30,0,async()=>{
    const read=(ascending:boolean,limit:number)=>createAdminClient().from('nfl_pikkit_picks_snapshot_history').select('snapshot,captured_at').eq('game_id',game.id).lt('captured_at',cutoff).lte('captured_at',new Date(now).toISOString()).order('captured_at',{ascending}).limit(limit).abortSignal(AbortSignal.timeout(1500))
    const [recent,first]=await Promise.all([read(false,2),read(true,4)])
    if(recent.error)throw new Error('Public activity unavailable')
    const raw=[...(recent.data??[]),...(!first.error?first.data??[]:[])] as NflShareCapture[]
    return [...new Map(raw.map(frame=>[frame.captured_at,{...frame,opening:!first.error&&((first.data??[]) as NflShareCapture[]).some(row=>row.captured_at===frame.captured_at)}])).values()]
  },5)).value
}
