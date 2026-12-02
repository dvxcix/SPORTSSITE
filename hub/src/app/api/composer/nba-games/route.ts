import { getBestBookNba } from '@/lib/bestbookResearch'
import { nbaMergePropSources } from '@/lib/nbaSupplementalProps'
import { NextResponse } from 'next/server'
import { requirePaintAccess } from '@/lib/paintAccess'
import { getPaintSchedule, getPaintRoster, getPaintPrices, getPaintMarketRoster } from '@/lib/nbaPaintData'
import { nbaComposerGame } from '@/lib/nbaComposer'
import { hydrateNbaPlayers } from '@/lib/nbaDirectory'
import { getNbaOddsGame } from '@/lib/nbaOddsClockData'
import { nbaPickGameOpen } from '@/lib/nbaOddsMode'

export const maxDuration = 60
export async function GET(request: Request) {
  const gate = await requirePaintAccess()
  if (gate.error) return gate.error
  try {
    const params=new URL(request.url).searchParams,requestedGame=params.get('game'),requestedPlayer=params.get('player')
    if(requestedGame&&!/^\d{1,10}$/.test(requestedGame)||requestedPlayer&&!/^bdl:\d{1,10}$/.test(requestedPlayer))return NextResponse.json({error:'Choose a valid player'},{status:400})
    const { games, date } = await getPaintSchedule(params.get('date') ?? undefined)
    const payload = await Promise.all(games.filter(game=>!requestedGame||String(game.id)===requestedGame).map(async scheduled => {
      const game = await getNbaOddsGame(scheduled)
      if (!nbaPickGameOpen(game)) return nbaComposerGame(game, [], [])
      const [roster, prices] = await Promise.all([getPaintRoster(game), getPaintPrices(game, 'pregame')])
      const portraits = new Map((await hydrateNbaPlayers(roster)).map(player => [`bdl:${player.id}`, player.headshot]))
      const extra=requestedPlayer?await getBestBookNba(game,(await getPaintMarketRoster(game)).filter(player=>'bdl:'+player.id===requestedPlayer),'pregame',{full:true,nativeMilestones:prices.props.filter(quote=>quote.market.type==='milestone'&&quote.oddsProvider!=='bestbook'&&quote.quoteSource?.provider!=='bestbook')}).catch(()=>null):null
      const result = nbaComposerGame(game, roster, extra?nbaMergePropSources(prices.props,extra.props):prices.props)
      return { ...result, players: result.players.map(player => ({ ...player, headshot_url: portraits.get(player.player_id) ?? null })) }
    }))
    return NextResponse.json({ date, games: payload }, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch { return NextResponse.json({ error: 'NBA games could not load. Please try again.' }, { status: 503 }) }
}
