import { publicPickShares } from '../src/lib/publicPickShares'

/** Illustrative data confined to the credential-free private review server. */
export function reviewPublicShares(game:string,players:{key:string;team:string}[],requested:string[],observedAt:string) {
  const markets=[...new Set([...requested,'first_td','anytime_td','points','rebounds','assists'])]
  const now=Date.parse(observedAt)
  const frames=[0,1].map(frame=>({game,at:new Date(now-(frame===0?3600000:0)).toISOString(),complete:true,opening:frame===0,
    rows:players.flatMap((player,i)=>markets.flatMap((market,m)=>{
      if(i===players.length-1||frame===0&&i===players.length-2)return []
      return [{player:player.key,team:player.team,market,picks:i===players.length-3?0:Math.max(0,120+i*7+m*11+(frame===1?((i%3)-1)*(m+1)*15:0)),at:new Date(now-(frame===0?3600000:0)).toISOString()}]
    }))}))
  return Object.fromEntries(requested.map(market=>[market,Object.fromEntries(publicPickShares(frames,market,{game,end:now+1,asOf:now}))]))
}
