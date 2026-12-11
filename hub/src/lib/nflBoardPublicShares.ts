import { canonicalizeNflPikkitMarket, type NflPikkitMarket, type NflPikkitSnapshot } from './nflPikkit'
import { nflMatchupTeam } from './nflMatchupBoard'
import { normalizeNflPlayerName } from './nflPlayerName'
import { publicPickShares, publicPickMarketResearch, packPublicMarketActivity, type PublicPickFrame } from './publicPickShares'
import { publicPickTotals } from './publicPickTotals'

export const nflPublicSharePlayer = (name:string,team:string) => JSON.stringify([nflMatchupTeam(team),normalizeNflPlayerName(name)])
export type NflShareCapture = { captured_at:string;snapshot:NflPikkitSnapshot;opening?:boolean }

/** Old snapshots retain original labels and category prefixes even when
 * their normalized key collapsed distinct contracts. Use that evidence. */
export function nflPublicShareMarket(category:Pick<NflPikkitMarket,'propType'|'rawKey'|'rawLabel'|'label'>) {
  const raw=category.propType||category.rawKey,label=category.rawLabel||category.label
  const period=/_(1q|2q|3q|4q|1h|2h)$/.exec(raw)?.[1]
    ?? (/\b(?:first|1st)\s+half\b/i.test(label)?'1h':/\b(?:second|2nd)\s+half\b/i.test(label)?'2h':null)
  const cleanLabel=label.replace(/\b(?:first|1st|second|2nd)\s+half\b/gi,'').trim()
  const base=canonicalizeNflPikkitMarket(raw.replace(/_(1q|2q|3q|4q|1h|2h)$/,''),cleanLabel)
  const typed=raw.replace(/_(1q|2q|3q|4q|1h|2h)$/,'')
  const contract=/^passing:/i.test(category.rawKey)&&/\btds?\b|touchdown/i.test(label)?'passing_tds'
    :/^defensive:/i.test(category.rawKey)&&base==='interceptions'?'defensive_interceptions'
      :/\b(?:first|1st)\s+(?:td|touchdown)\s+scorer\b/i.test(cleanLabel)?'first_td'
        :['anytime_td','first_td','two_plus_td','three_plus_td','four_plus_td'].includes(typed)?typed:base
  // Unidentified legacy period data is unavailable, never a full-game count.
  if(!period&&/quarter|half|\b[1-4]q\b|\b[12]h\b/i.test(label))return null
  return period?`${contract}_${period}`:contract
}

type NflPublicGame = {id:string;gameday:string;away:{abbr:string};home:{abbr:string}}
function nflPublicFrames(captures:NflShareCapture[], game:NflPublicGame):PublicPickFrame[] {
  const expected=[game.away.abbr,game.home.abbr].map(nflMatchupTeam).sort()
  return captures.flatMap(({snapshot,captured_at:at,opening})=>{
    const actual=[snapshot?.awayTeam,snapshot?.homeTeam].map(team=>typeof team==='string'?nflMatchupTeam(team):'').sort()
    if(snapshot?.gameId!==game.id||snapshot.gameDate!==game.gameday||actual.some((team,index)=>team!==expected[index])||!Array.isArray(snapshot.markets)||snapshot.markets.length>200)return []
    const mirrors=new Map<string,{signature:string;origins:Set<string>}>()
    return [{game:game.id,at,opening,complete:true,rows:snapshot.markets.flatMap(category=>{
      const prop=nflPublicShareMarket(category)
      if(!prop||snapshot.invalidMarkets?.includes(prop)||snapshot.invalidMarkets?.includes(category.propType)||!Array.isArray(category.players)||category.players.length>160)return []
      const rows=category.players.map(player=>{
        const team=player.team?nflMatchupTeam(player.team):null
        return {player:nflPublicSharePlayer(player.playerName||player.playerKey,team??''),team:team&&expected.includes(team)?team:null,market:prop,picks:player.picks,at}
      })
      // The source lists this same combo under both Rushing and Receiving.
      // Collapse only matching complete lists from those two known origins.
      // Conflicting counts or duplicates within one origin still fail closed.
      const mirror=/^(receiving|rushing):rushing_receiving_yards(?:_(1q|2q|3q|4q|1h|2h))?$/.exec(category.rawKey)
      if(mirror&&prop===category.rawKey.slice(category.rawKey.indexOf(':')+1)){
        const signature=JSON.stringify(rows.map(row=>[row.player,row.team,row.picks]).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b))))
        const previous=mirrors.get(prop)
        if(previous&&previous.signature===signature&&!previous.origins.has(mirror[1])){previous.origins.add(mirror[1]);return []}
        if(!previous)mirrors.set(prop,{signature,origins:new Set([mirror[1]])})
      }
      return rows
    })}]
  })
}

/** Count totals and cross-market shares from one verified, phase-bounded source. */
export function nflBoardPublicResearch(captures:NflShareCapture[],game:NflPublicGame,markets:string[],cutoff:number,now=Date.now()) {
  const frames=nflPublicFrames(captures,game),window={game:game.id,end:cutoff,asOf:now}
  const series=Object.fromEntries(markets.map(market=>{
    return [market,Object.fromEntries(publicPickShares(frames,market,window))]
  }))
  return {series,pickTotals:publicPickTotals(frames,window,true)}
}

export function nflBoardPublicShares(captures:NflShareCapture[], game:NflPublicGame, market:string, cutoff:number, now=Date.now(),includeMarkets=false) {
  const frames=nflPublicFrames(captures,game)
  const result=(includeMarkets?publicPickMarketResearch:publicPickShares)(frames,market,{game:game.id,end:cutoff,asOf:now})
  return includeMarkets?new Map([...result].map(([player,series])=>[player,packPublicMarketActivity(series)])):result
}
