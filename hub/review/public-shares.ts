import { publicPickShares, publicPickMarketResearch } from '../src/lib/publicPickShares'
import { publicPickTotals } from '../src/lib/publicPickTotals'

/** Illustrative data confined to the credential-free private review server. */
function reviewFrames(game:string,players:{key:string;team:string}[],requested:string[],observedAt:string) {
  const defaults=/^\d+$/.test(game)?['points','rebounds','assists','threes','first_score']:['first_td','anytime_td','passing_yards','rushing_yards','receiving_yards','receptions']
  const markets=[...new Set([...requested,...defaults])]
  const now=Date.parse(observedAt)
  const frames=[0,1].map(frame=>({game,at:new Date(now-(frame===0?3600000:0)).toISOString(),complete:true,opening:frame===0,
    rows:players.flatMap((player,i)=>markets.flatMap((market,m)=>{
      if(i===players.length-1||frame===0&&i===players.length-2)return []
      return [{player:player.key,team:player.team,market,picks:i===players.length-3?0:Math.max(0,120+i*7+m*11+(frame===1?((i%3)-1)*(m+1)*15:0)),at:new Date(now-(frame===0?3600000:0)).toISOString()}]
    }))}))
  // Regression fixture: an observed category-share decline stays filterable
  // when additional categories become recorded. Never served in production.
  if(requested.includes('threes')&&players.length){
    frames.forEach((frame,i)=>{
      const player=players[0],at=frame.at
      frame.rows=frame.rows.filter(row=>row.player!==player.key)
      frame.rows.push(...(i===0?[['threes',7],['points',76]]:[['threes',254],['points',2872],['steals',31]]).map(([market,picks])=>({player:player.key,team:player.team,market:String(market),picks:Number(picks),at})))
    })
  }
  return frames
}
export function reviewPublicShares(game:string,players:{key:string;team:string}[],requested:string[],observedAt:string,includeMarkets=false) {
  const frames=reviewFrames(game,players,requested,observedAt),now=Date.parse(observedAt)
  return Object.fromEntries(requested.map(market=>[market,Object.fromEntries((includeMarkets?publicPickMarketResearch:publicPickShares)(frames,market,{game,end:now+1,asOf:now}))]))
}
export function reviewPickTotals(game:string,players:{key:string;team:string}[],requested:string[],observedAt:string,includeActivity=false) {
  const now=Date.parse(observedAt)
  return publicPickTotals(reviewFrames(game,players,requested,observedAt),{game,end:now+1,asOf:now},includeActivity)
}
