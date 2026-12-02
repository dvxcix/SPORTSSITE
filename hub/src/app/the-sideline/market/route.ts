import { nflExtraQuoteScopes } from '@/lib/nflQuoteScopes'
import { NextResponse } from 'next/server'
import { packSidelineBoard } from '@/lib/sidelineWire'
import { requireNflAccess } from '@/lib/nflAccess'
import { getSidelineMarketCapture, getSidelineGames, getSidelineOddsBundle, getSidelineTimeline, storedGameState } from '../data'
import { getNflTouchdownFeed } from '@/lib/nflTouchdownFeed'
import { getNflPublicResults } from '@/lib/nflPublicResultsServer'
import { nflPregameOpen } from '@/lib/nflPregameResearchData'
import { nflOddsBoardClockToken, sharedNflOddsBoardClocks } from '@/lib/nflOddsBoardClock'
import { publicWorkspaceGames, publicWorkspaceScope } from '@/lib/publicWorkspaceScope'
import { readNflVerifiedPlayerResults } from '@/lib/nflSidelineFinalsServer'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function GET(request: Request) {
  const gate = await requireNflAccess()
  if (gate.error) return gate.error
  const params = new URL(request.url).searchParams
  const id = params.get('game') ?? ''
  if (!/^[\w-]{1,64}$/.test(id)) return NextResponse.json({ error: 'Invalid game' }, { status: 400 })
  const focus=(params.get('extra_players')??'').split(',').filter(Boolean),extraBook=params.get('extra_book')??'all',extraMarket=params.get('extra_market')??undefined
  if(focus.length>4||focus.some(id=>!/^[-\w]{1,64}$/.test(id))||!/^[-\w]{1,40}$/.test(extraBook)||extraMarket&&!/^\w{1,80}$/.test(extraMarket))return NextResponse.json({error:'Invalid market scope'},{status:400})
  const extraScope=nflExtraQuoteScopes(focus,extraMarket,extraBook)
  const at = params.get('at')
  if (at && !Number.isFinite(Date.parse(at))) return NextResponse.json({ error: 'Invalid capture' }, { status: 400 })
  try {
    const schedule = await getSidelineGames(undefined, id)
    const games = publicWorkspaceGames(schedule.games, 'nfl')
    const game = games.find(item => item.id === id)
    if (!game) return NextResponse.json({ error: 'Game not found' }, { status: 404 })
    if (params.get('results') === 'only') {
      return NextResponse.json({ gameId:game.id, results:await readNflVerifiedPlayerResults(game) }, { headers:{ 'Cache-Control':'private, no-store' } })
    }
    if (params.get('oddsBoardToken') === 'only' && !at) {
      const proof = await sharedNflOddsBoardClocks(game.gameday, games)
      return NextResponse.json({ oddsBoardToken: { token: nflOddsBoardClockToken(publicWorkspaceGames(proof.clocks,'nfl')), observedAt: proof.observedAt }, gameState: storedGameState(game) }, { headers: { 'Cache-Control': 'private, no-store' } })
    }
    const beganOpen = nflPregameOpen(game)
    if (params.get('touchdowns') === '1' && !at) {
      const touchdowns = (await getNflTouchdownFeed(game.gameday)).filter(event => event.gameId === game.id)
      return NextResponse.json({ touchdowns }, { headers: { 'Cache-Control': 'private, no-store' } })
    }
    if (params.get('index') === '1') {
      return NextResponse.json({ timeline: await getSidelineTimeline(game) }, { headers: { 'Cache-Control': 'private, no-store' } })
    }
    if (params.get('summary') === '1' && !at) {
      const [bundle, results] = await Promise.all([
        getSidelineOddsBundle(game, extraScope),
        params.get('results') === '1' ? getNflPublicResults(game, null).catch(() => null) : Promise.resolve(undefined),
      ])
      const final = beganOpen && !nflPregameOpen(game) ? await getSidelineOddsBundle(game, extraScope) : bundle
      return NextResponse.json({ ...final, results }, { headers: { 'Cache-Control': 'private, no-store' } })
    }
    if (at) {
      const frame = await getSidelineMarketCapture(game, new Date(at).toISOString())
      return NextResponse.json({ frame: frame && params.get('packed')==='1' ? {...frame,board:packSidelineBoard(frame.board)} : frame }, { headers: { 'Cache-Control': 'private, no-store' } })
    }
    // Current-board polling also needs the slider index. Returning both in
    // one authenticated response avoids a second Function invocation every
    // 30 seconds for every open Sideline tab.
    const [bundle, timeline, touchdowns, boardClocks] = await Promise.all([
      getSidelineOddsBundle(game, extraScope),
      getSidelineTimeline(game),
      getNflTouchdownFeed(game.gameday),
      params.get('oddsBoardToken')==='1' ? sharedNflOddsBoardClocks(game.gameday,games).catch(()=>null) : Promise.resolve(undefined),
    ])
    const final = beganOpen && !nflPregameOpen(game) ? await getSidelineOddsBundle(game, extraScope) : bundle
    const oddsBoardToken=boardClocks===undefined?undefined:boardClocks===null?null:{token:nflOddsBoardClockToken(publicWorkspaceGames(boardClocks.clocks,'nfl')),observedAt:boardClocks.observedAt}
    const visibleTouchdowns=publicWorkspaceScope('nfl')?touchdowns.filter(event=>event.gameId===game.id):touchdowns
    return NextResponse.json(
      params.get('packed') === '1'
        ? { odds: packSidelineBoard(final.odds), gameState: final.gameState, touchdowns:visibleTouchdowns, timeline, oddsBoardToken }
        : { ...final, touchdowns:visibleTouchdowns, timeline, oddsBoardToken },
      { headers: { 'Cache-Control': 'private, no-store' } },
    )
  } catch (error) {
    console.error('[the-sideline] market request failed', error)
    return NextResponse.json({ error: 'Market data temporarily unavailable. Retry shortly.' }, { status: 503 })
  }
}
