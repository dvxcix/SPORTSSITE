import 'server-only'
import { createAdminClient } from './supabase/admin'
import { nbaSharedCache } from './nbaSharedCache'
import { nflBoardPublicShares, type NflShareCapture } from './nflBoardPublicShares'

/** Shared, source-only public history. Never starts a collector or reads a
 * mutable current table for an archived game. Optional failures hide no odds. */
export async function getNflBoardPublicShares(game:{id:string;gameday:string;away:{abbr:string};home:{abbr:string}},market:string,cutoff:string) {
  const stop=Date.parse(cutoff),now=Date.now()
  if(!Number.isFinite(stop))return new Map()
  const frames=(await nbaSharedCache(`nfl:board-public-shares:v1:${game.id}:${cutoff}`,30,0,async()=>{
    const read=(ascending:boolean,limit:number)=>createAdminClient().from('nfl_pikkit_picks_snapshot_history').select('snapshot,captured_at').eq('game_id',game.id).lt('captured_at',cutoff).lte('captured_at',new Date(now).toISOString()).order('captured_at',{ascending}).limit(limit).abortSignal(AbortSignal.timeout(1500))
    const [recent,first]=await Promise.all([read(false,2),read(true,4)])
    if(recent.error)throw new Error('Public activity unavailable')
    const raw=[...(recent.data??[]),...(!first.error?first.data??[]:[])] as NflShareCapture[]
    return [...new Map(raw.map(frame=>[frame.captured_at,{...frame,opening:!first.error&&((first.data??[]) as NflShareCapture[]).some(row=>row.captured_at===frame.captured_at)}])).values()]
  },5)).value
  return nflBoardPublicShares(frames,game,market,stop,now)
}
