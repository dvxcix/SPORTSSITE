import { NextResponse } from 'next/server'
import { requireNflAccess } from '@/lib/nflAccess'
import { getSidelineGames } from '../data'
import { sharedNflOddsBoardClocks } from '@/lib/nflOddsBoardClock'
import { publicWorkspaceGames } from '@/lib/publicWorkspaceScope'
import { getNflBoardPublicShareMarkets,getNflBoardPublicResearch } from '@/lib/nflBoardPublicSharesData'
import { boardShareMarkets } from '@/lib/mainBoardPublicShares'

export const dynamic='force-dynamic'
export const maxDuration=30
export async function GET(request:Request) {
  const gate=await requireNflAccess();if(gate.error)return gate.error
  const params=new URL(request.url).searchParams,id=params.get('game')??'',markets=boardShareMarkets(params.get('markets')),at=params.get('at')??undefined
  if(!/^[\w-]{1,64}$/.test(id)||!markets||at&&(!Number.isFinite(Date.parse(at))||Date.parse(at)>Date.now()))return NextResponse.json({error:'Invalid public research scope'},{status:400})
  try {
    const schedule=await getSidelineGames(undefined,id),games=publicWorkspaceGames(schedule.games,'nfl'),game=games.find(game=>game.id===id)
    if(!game)return NextResponse.json({error:'Game not found'},{status:404})
    const proof=await sharedNflOddsBoardClocks(game.gameday,games),cutoff=proof.clocks.find(clock=>clock.id===id)?.cutoff
    if(!cutoff)throw new Error('Public observation cutoff unavailable')
    const asOf=at?new Date(at).toISOString():undefined
    const research=params.get('counts')==='1'?await getNflBoardPublicResearch(game,markets,cutoff,asOf):{series:await getNflBoardPublicShareMarkets(game,markets,cutoff,asOf)}
    const result={gameId:id,mode:'pregame',...research}
    if(Buffer.byteLength(JSON.stringify(result))>1024*1024)throw new Error('Public research exceeds capacity')
    return NextResponse.json(result,{headers:{'Cache-Control':'private, no-store'}})
  } catch {return NextResponse.json({error:'Public shares are temporarily unavailable'},{status:503})}
}
