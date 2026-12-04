export type PickSport = 'MLB' | 'NFL' | 'NBA'
export type PickOffer = { vendor:string; side:'milestone'|'over'|'under'; odds:number }
export type PickMarket = { key:string; prop_type:string; label:string; line:number|null; offers:PickOffer[] }
export type PickPlayer = { player_id:string|null; mlb_id:number|null; name:string; team:string; position:string; headshot_url:string|null; team_logo_url?:string|null; markets:PickMarket[] }
export type PickGame = { gameKey:string; gamePk:string; gameDate:string; gameTime?:string|null; homeAbbr:string; awayAbbr:string; homeTeam:string; awayTeam:string; homeLogo?:string|null; awayLogo?:string|null; status:string; players:PickPlayer[] }
export type ComposedPick = { sport:PickSport; player_id:string|null; mlb_id:number|null; player_name:string; team:string|null; headshot_url:string|null; game_pk:string|null; game_date:string|null; prop_key:string; prop_label:string; line:string; numeric_line:number|null; market_side:PickOffer['side']; book:string|null; odds:number|null }

export function pickMarketLabel(market:PickMarket,side:PickOffer['side']) {
  if(market.prop_type==='double_double'||market.prop_type==='triple_double')return `${side==='under'?'No':'Yes'} ${market.label}`
  if(market.key.endsWith(':milestone')&&market.line!=null)return `${market.line}+ ${market.label}`
  if(side==='milestone'||market.line==null)return market.label
  return `${side==='over'?'Over':'Under'} ${market.line} ${market.label}`
}
export function composeListedPick(sport:PickSport,game:PickGame,player:PickPlayer,market:PickMarket,offer:PickOffer):ComposedPick {
  return {sport,player_id:player.player_id,mlb_id:player.mlb_id,player_name:player.name,team:player.team,headshot_url:player.headshot_url,
    game_pk:game.gamePk,game_date:game.gameDate,prop_key:market.prop_type,prop_label:market.label,line:pickMarketLabel(market,offer.side),
    numeric_line:market.line,market_side:offer.side,book:offer.vendor,odds:offer.odds}
}
export const pickRecordKey=(leg:ComposedPick)=>JSON.stringify([leg.sport,leg.game_pk,leg.player_id??leg.mlb_id,leg.prop_key,leg.numeric_line,leg.market_side,leg.book])

/** Adjacent real listings only. No rounded, modelled or cross-book rung. */
export function pickMilestoneNeighbors(leg:ComposedPick,games:PickGame[],existing:ComposedPick[]) {
  const game=games.find(game=>game.gamePk===leg.game_pk&&game.status==='Preview')
  const player=game?.players.find(player=>leg.player_id?player.player_id===leg.player_id:player.mlb_id===leg.mlb_id)
  if(!game||!player||leg.market_side!=='milestone'||leg.numeric_line==null)return {lower:null,higher:null}
  const used=new Set(existing.map(pickRecordKey)),byLine=new Map<number,ComposedPick|null>()
  for(const market of player.markets)if(market.prop_type===leg.prop_key&&market.line!=null&&market.line!==leg.numeric_line) {
    for(const offer of market.offers)if(offer.side==='milestone'&&offer.vendor===leg.book) {
      const next=composeListedPick(leg.sport,game,player,market,offer)
      if(used.has(pickRecordKey(next)))continue
      if(byLine.has(market.line)&&byLine.get(market.line)?.odds!==next.odds)byLine.set(market.line,null)
      else if(!byLine.has(market.line))byLine.set(market.line,next)
    }
  }
  const listed=[...byLine.values()].filter((item):item is ComposedPick=>item!=null).sort((a,b)=>a.numeric_line!-b.numeric_line!)
  return {lower:listed.findLast(item=>item.numeric_line!<leg.numeric_line!)??null,higher:listed.find(item=>item.numeric_line!>leg.numeric_line!)??null}
}
