/** Local UI fixtures only. This module is never imported by a production route. */
import { NextRequest, NextResponse } from 'next/server'
import { REVIEW_USER_ID, type ReviewRole } from './database'
import { parseSpark, type Spark, type VoltChat, type VoltRun, type VoltSource } from '../src/lib/volt/types'
import { VOLT_OFFERS } from '../src/lib/volt/member'
import { makeBoard, observedAt } from './nba'
import { reviewPickTotals, reviewPublicShares } from './public-shares'
const sparks: Spark[] = [{ id: REVIEW_USER_ID, name: 'VOLT', color: '#b4f64a', jersey: 'nba', number: 7 }]
let preferences={activeSparkId:REVIEW_USER_ID,animated:true}
const memberUsage={status:'active',available:4650,extra:1000,included:{total:1667,remaining:1400,endsAt:'2030-12-20T00:00:00Z',renews:true,retailCents:1000},monthly:{total:2500,remaining:2250,endsAt:'2030-12-20T00:00:00Z',renews:true,name:'VOLT Plus'},checkoutEnabled:false,offers:VOLT_OFFERS}
const chatId = '00000000-0000-4000-8000-000000000701'
const board = makeBoard(), gameId = String(board.game.id)
const identities = board.players.map(player => ({ key: String(player.id), team: String(player.team.id) }))
const shares = reviewPublicShares(gameId, identities, ['rebounds'], observedAt).rebounds
const totals = reviewPickTotals(gameId, identities, ['rebounds'], observedAt, true)
const source: VoltSource = { id: 'review-source', title: 'NYK at BOS · Rebounds', sport: 'nba', href: '/the-paint?date=2030-11-20&game=900001', observedAt, note: 'Local illustrative data', artifact: { kind: 'players', market: 'rebounds', players: board.players.filter(player => ['Jayson', 'Jalen'].includes(player.first_name)).map(player => ({ id: String(player.id), name: `${player.first_name} ${player.last_name}`, team: player.team.abbreviation, image: player.headshot, teamLogo: `/review-assets/team-${player.team.abbreviation}.png`, shares: shares[String(player.id)] ?? null, picks: totals[String(player.id)]?.find(row => row.market === 'rebounds') ?? null, otherMarkets: totals[String(player.id)]?.filter(row => row.market !== 'rebounds') ?? [], quotes: player.props.filter(prop => prop.prop_type === 'rebounds' && prop.vendor === 'fanduel').slice(1, 2).map(prop => ({ book: prop.vendor, line: prop.line_value, type: prop.market.type, current: prop.market, opening: prop.opening, at: prop.updated_at })) })) } }
const gameSource: VoltSource = { id: 'review-game', title: 'NYK at BOS', sport: 'nba', href: source.href, observedAt, note: 'Local illustrative data', artifact: { kind: 'nba-game', game: board.game, market: 'moneyline', quotes: board.gameOdds ?? [], overview: { gameId: board.game.id, observedAt, totalBets: 18782, totalHandleDollars: 75_400, splits: [{ market: 'moneyline', side: 'away', betShare: .72, moneyShare: .81 }, { market: 'moneyline', side: 'home', betShare: .28, moneyShare: .19 }] } } }
const chats: VoltChat[] = [{ id: chatId, title: 'Where did the rebound interest move?', spark_id: REVIEW_USER_ID, updated_at: '2030-11-20T16:00:00Z' }]
const runs: VoltRun[] = [{ id: '00000000-0000-4000-8000-000000000702', chat_id: chatId, prompt: 'Where did the rebound interest move?', answer: 'Compare the rebound picks and share changes below. Team share tracks interest against teammates; category share tracks this market against the player’s other markets.', sources: [source], status: 'complete', error_message: null, created_at: '2030-11-20T16:00:00Z', input_tokens: 1420, output_tokens: 230, cost_usd: .00514, tool_calls: 2 }]
export async function voltReview(request: NextRequest, role: ReviewRole) {
  if (!request.nextUrl.pathname.startsWith('/api/volt') && request.nextUrl.pathname!=='/api/admin/volt') return null
  const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store', 'X-SlipSurge-Review': 'local-fixtures-only' } })
  if (role !== 'admin') return json({ error: 'Private pilot' }, role === 'guest' ? 401 : 403)
  if(request.nextUrl.pathname==='/api/admin/volt')return request.method==='GET'?json({members:[{user_id:REVIEW_USER_ID,requests:34,cost:.42,input:92000,output:8100,uncertain:0,remaining:3250,purchased:3500,today_requests:12,today_spend:.12,billing_hold:false,provider_status:'ready',provider_profile_id:'uprof_illustrative',topup_credits:1000,topup_purchases:1,user:{username:'review-member',display_name:'Your account',avatar_url:'/review-assets/tatum.png'}}],totals:{members:1,requests:34,cost:.42,uncertain:0},catalog:VOLT_OFFERS.map(o=>({offer_key:o.key,title:o.name,kind:o.kind,credits:o.credits,price_cents:o.priceCents,whop_variant_id:null,enabled:false})),paidCredits:false}):json({error:'External billing is disabled in this local review.'},403)
  if(request.nextUrl.pathname==='/api/volt/reconcile')return json({checked:true,complete:true,matched:true})
  if(request.nextUrl.pathname==='/api/volt/checkout')return request.method==='GET'?json({status:'fulfilled'}):json({error:'External billing is disabled in this local review.'},403)
  if(request.nextUrl.pathname==='/api/volt/plan'){
    if(request.method==='GET')return json({status:'active',renews:memberUsage.monthly.renews,endsAt:memberUsage.monthly.endsAt,manageUrl:null})
    const body=await request.json();if(body.action!=='stop_renewal')return json({error:'Invalid action'},400);memberUsage.monthly.renews=false;return json({saved:true})
  }
  if (request.method === 'GET') {
    if(request.nextUrl.pathname==='/api/volt/preferences')return json({spark:sparks.find(s=>s.id===preferences.activeSparkId)??sparks[0],animated:preferences.animated})
    const id = request.nextUrl.searchParams.get('chat')
    return json(id ? { runs: runs.filter(r => r.chat_id === id) } : { sparks, chats, memberUsage, preferences, paidCredits: false, providerReady: true })
  }
  const body = await request.json()
  if(request.nextUrl.pathname==='/api/volt/preferences'){
    if(!sparks.some(s=>s.id===body.sparkId)||typeof body.animated!=='boolean')return json({error:'Spark unavailable'},404)
    preferences={activeSparkId:body.sparkId,animated:body.animated};return json({saved:true})
  }
  if (request.nextUrl.pathname === '/api/volt/run') {
    const run: VoltRun = { id: body.id, chat_id: body.chatId, prompt: body.prompt, answer: '', sources: [], status: 'running', error_message: null, created_at: new Date().toISOString(), input_tokens: 1200, output_tokens: 180, cost_usd: .0042, tool_calls: 1 }
    const chat = chats.find(c => c.id === body.chatId); if (chat) { chat.title = body.prompt.slice(0, 80); chat.updated_at = run.created_at }; runs.push(run)
    let timer: ReturnType<typeof setTimeout>, canceled = false
    return new Response(new ReadableStream({ start(controller) {
      const emit = (e: unknown) => { if (!canceled) try { controller.enqueue(new TextEncoder().encode(JSON.stringify(e) + '\n')) } catch { canceled = true; run.status = 'interrupted' } }
      emit({ type: 'run', id: run.id }); emit({ type: 'activity', label: 'Checking SlipSurge research · local fixture' })
      timer = setTimeout(async () => {
        if (canceled) return
        const gameQuestion = /money|lines|spread|total/i.test(body.prompt)
        run.sources = [{ ...(gameQuestion ? gameSource : source), id: crypto.randomUUID() }]; emit({ type: 'source', source: run.sources[0] })
        const answer = gameQuestion ? 'New York leads both bets and money on the moneyline.' : 'Compare the rebound picks and share changes below. Team share tracks interest against teammates; category share tracks this market against the player’s other markets.'
        for (const word of answer.match(/[\s\S]{1,24}/g) ?? []) { if (canceled) break; run.answer += word; emit({ type: 'text', text: word }); await new Promise(resolve => setTimeout(resolve, 40)) }
        if (!canceled) { run.status = 'complete'; emit({ type: 'done' }); controller.close() }
      }, 700)
    }, cancel() { canceled = true; clearTimeout(timer); run.status = 'interrupted'; run.error_message = 'Research stopped. Your conversation is saved.' } }), { headers: { 'Content-Type': 'application/x-ndjson' } })
  }
  if (body.action === 'create_chat') { const chat = { id: body.id, title: 'New research', spark_id: body.sparkId, updated_at: new Date().toISOString() }; chats.unshift(chat); return json({ chat }) }
  if (body.action === 'save_spark' || body.action === 'create_spark') {
    const parsed = parseSpark(body.spark); if (!parsed) return json({ error: 'Invalid Spark' }, 400)
    const value = { ...parsed, id: body.id }, previous = sparks.findIndex(s => s.id === body.id)
    if (previous >= 0) sparks[previous] = value; else sparks.push(value)
    return json({ spark: value })
  }
  return json({ error: 'Unsupported local action' }, 400)
}
