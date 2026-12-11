import { NextResponse } from 'next/server'
import { requirePaintAccess } from '@/lib/paintAccess'
import { getPaintGame,getPaintRoster } from '@/lib/nbaPaintData'
import { getNbaBoardPublicCaptures } from '@/lib/nbaBoardPublicData'
import { nbaBoardPublicShares,nbaBoardPublicPickTotals } from '@/lib/nbaBoardPublicShares'
import { readNbaPregameResearch } from '@/lib/nbaPregameResearchData'
import { nbaGameStart,nbaPregameOpen,nbaOddsMode } from '@/lib/nbaOddsMode'
import { nbaSharedCache } from '@/lib/nbaSharedCache'
import { publicWorkspaceGames } from '@/lib/publicWorkspaceScope'
import { boardShareMarkets } from '@/lib/mainBoardPublicShares'
import { PAINT_MARKETS,type PaintBoard } from '@/lib/nbaPaint'

export const dynamic='force-dynamic'
export const maxDuration=30
export async function GET(request:Request) {
  const gate=await requirePaintAccess();if(gate.error)return gate.error
  const params=new URL(request.url).searchParams,id=params.get('game')??'',markets=boardShareMarkets(params.get('markets')),mode=nbaOddsMode(params.get('mode'))
  if(!/^\d{1,10}$/.test(id)||Number(id)<=0||!markets||markets.some(market=>!PAINT_MARKETS.some(item=>item.key===market)))return NextResponse.json({error:'Invalid public research scope'},{status:400})
  try {
    const game=await getPaintGame(Number(id)),tip=nbaGameStart(game)
    if(!publicWorkspaceGames([game],'nba').length)return NextResponse.json({error:'Game not found'},{status:404})
    if(tip==null)throw new Error('Public observation cutoff unavailable')
    const open=nbaPregameOpen(game)
    const source=(await nbaSharedCache(`nba:main-board-public-source:v1:${game.id}:${mode}:${tip}:${open?'open':'closed'}`,30,0,async()=>{
      const [captures,roster]=await Promise.all([
        getNbaBoardPublicCaptures(game,mode),
        open?getPaintRoster(game):readNbaPregameResearch<PaintBoard>(game,'board:v1').then(frame=>{if(!frame)throw new Error('Saved roster unavailable');return frame.value.players}),
      ])
      if(mode==='pregame'&&open&&!nbaPregameOpen(game))throw new Error('Saved roster pending')
      return {captures,roster:roster.map(player=>({id:player.id,team:{id:player.team.id}}))}
    },5)).value
    const series=Object.fromEntries(markets.map(market=>[market,Object.fromEntries(nbaBoardPublicShares(source.captures,source.roster,game.id,market,mode,tip))]))
    const result={gameId:id,mode,series,...(params.get('counts')==='1'?{pickTotals:nbaBoardPublicPickTotals(source.captures,source.roster,game.id,mode,tip)}:{})}
    if(Buffer.byteLength(JSON.stringify(result))>1024*1024)throw new Error('Public research exceeds capacity')
    return NextResponse.json(result,{headers:{'Cache-Control':'private, no-store'}})
  } catch {return NextResponse.json({error:'Public shares are temporarily unavailable'},{status:503})}
}
