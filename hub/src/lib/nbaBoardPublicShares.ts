import type { NbaPublicView } from './nbaPublicHistory'
import { nbaPublicVerifiedVersion } from './nbaPublic'
import { publicPickShares, type PublicPickFrame } from './publicPickShares'

export function nbaBoardPublicShares(captures: (NbaPublicView & {opening?:boolean})[], players: readonly { id:number;team:{id:number} }[], gameId:number, market:string, mode:'pregame'|'live', tip:number, now=Date.now()) {
  const teams=new Map(players.map(player=>[player.id,String(player.team.id)]))
  const frames:PublicPickFrame[]=captures.map(frame=>({game:String(frame.snapshot.gameId),at:frame.captured_at,complete:frame.snapshot.complete,opening:frame.opening,
    rows:frame.snapshot.rows.map(row=>({player:String(row.playerId),team:teams.get(row.playerId)??null,market:row.market,
      picks:nbaPublicVerifiedVersion(row.normalizationVersion??frame.snapshot.normalizationVersion)?row.picks:NaN,at:row.capturedAt??frame.captured_at}))}))
  return publicPickShares(frames,market,{game:String(gameId),start:mode==='live'?tip:undefined,end:mode==='pregame'?tip:Infinity,asOf:now})
}
