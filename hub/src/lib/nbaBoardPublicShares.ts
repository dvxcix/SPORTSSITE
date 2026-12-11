import type { NbaPublicView } from './nbaPublicHistory'
import { nbaPublicVerifiedVersion } from './nbaPublic'
import { publicPickShares, publicPickMarketResearch, packPublicMarketActivity, type PublicPickFrame } from './publicPickShares'
import { publicPickTotals } from './publicPickTotals'

function nbaPublicFrames(captures: (NbaPublicView & {opening?:boolean})[], players: readonly { id:number;team:{id:number} }[]):PublicPickFrame[] {
  const teams=new Map(players.map(player=>[player.id,String(player.team.id)]))
  return captures.map(frame=>({game:String(frame.snapshot.gameId),at:frame.captured_at,complete:frame.snapshot.complete,opening:frame.opening,
    rows:frame.snapshot.rows.map(row=>({player:String(row.playerId),team:teams.get(row.playerId)??null,market:row.market,
      picks:nbaPublicVerifiedVersion(row.normalizationVersion??frame.snapshot.normalizationVersion)?row.picks:NaN,at:row.capturedAt??frame.captured_at}))}))
}

export function nbaBoardPublicPickTotals(captures: (NbaPublicView & {opening?:boolean})[], players: readonly { id:number;team:{id:number} }[], gameId:number, mode:'pregame'|'live', tip:number, now=Date.now(),includeActivity=false) {
  return publicPickTotals(nbaPublicFrames(captures,players),{game:String(gameId),start:mode==='live'?tip:undefined,end:mode==='pregame'?tip:Infinity,asOf:now},includeActivity)
}

export function nbaBoardPublicShares(captures: (NbaPublicView & {opening?:boolean})[], players: readonly { id:number;team:{id:number} }[], gameId:number, market:string, mode:'pregame'|'live', tip:number, now=Date.now(),includeMarkets=false) {
  const frames=nbaPublicFrames(captures,players)
  const result=(includeMarkets?publicPickMarketResearch:publicPickShares)(frames,market,{game:String(gameId),start:mode==='live'?tip:undefined,end:mode==='pregame'?tip:Infinity,asOf:now})
  return includeMarkets?new Map([...result].map(([player,series])=>[player,packPublicMarketActivity(series)])):result
}
