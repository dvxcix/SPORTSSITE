import 'server-only'
import { artwork, getPaintGame, getPaintSchedule, getPaintPrices, getPaintResearchRoster, paintTeamLogo } from '@/lib/nbaPaintData'
import { nbaRosterPortraits } from '@/lib/nbaPlayerPortraits'
import { nbaMarketUnavailable } from '@/lib/nbaMarketAvailability'
import { getNbaOddsGame } from '@/lib/nbaOddsClockData'
import { getNbaQuoteOpenings } from '@/lib/nbaOddsHistoryData'
import { nbaAttachOpenings } from '@/lib/nbaOddsHistory'
import { readNbaPregameResearch } from '@/lib/nbaPregameResearchData'
import { nbaGameStart, nbaPregameOpen } from '@/lib/nbaOddsMode'
import type { PaintBoard } from '@/lib/nbaPaint'
import { getNbaBoardPublicCaptures } from '@/lib/nbaBoardPublicData'
import { nbaBoardPublicShares, nbaBoardPublicPickTotals } from '@/lib/nbaBoardPublicShares'
import { getSidelineGames, getSidelineOddsBundle } from '@/app/the-sideline/data'
import { sharedNflOddsBoardClocks } from '@/lib/nflOddsBoardClock'
import { getNflBoardPublicResearch } from '@/lib/nflBoardPublicSharesData'
import { nflPublicSharePlayer } from '@/lib/nflBoardPublicShares'
import { publicMarketActivityChange, publicShareChange, type PublicShareSeries } from '@/lib/publicPickShares'
import type { PublicPickTotal } from '@/lib/publicPickTotals'
import type { VoltSource } from './types'
import { voltGameMarkets } from './gameMarkets'

const schema = (properties: Record<string, unknown>, required: string[]) => ({ type: 'object', properties, required, additionalProperties: false })
const sport = { type: 'string', enum: ['nba', 'nfl'] }, date = { type: 'string', description: 'Exact Eastern slate date, YYYY-MM-DD. Always preserve the returned date.' }
export const VOLT_TOOLS = [
  { name: 'get_slate', description: 'Find the actual NBA or NFL schedule for an exact date. Returns game IDs and links. Read-only; never imports or refreshes collectors.', input_schema: schema({ sport, date }, ['sport', 'date']) },
  { name: 'game_markets', description: 'Show the REAL Court/Sideline interactive moneyline, spread or total card inside chat, with team logos, sportsbook opening/current prices and observed game-level public bet/money splits. Use for questions such as where is the money on NYK at CHA. Pregame/archive safe; unavailable values are not invented.', input_schema: schema({ sport, date, gameId: { type: 'string' }, market: { type: 'string', enum: ['moneyline', 'spread', 'total'] }, book: { type: 'string' } }, ['sport', 'date', 'gameId']) },
  { name: 'research_game', description: 'Read one NBA/NFL game and exact market from SlipSurge guarded pregame sources. Actual supported prices with source clocks, recorded public picks, separate team/category shares and other market counts. Always read before making data claims. Paginated after deterministic filtering/ranking; continue pages when asked for everyone. Missing is unavailable, never zero. No predictions or transactions.', input_schema: schema({ sport, date, gameId: { type: 'string' }, market: { type: 'string', description: 'Exact market key, e.g. points, threes, anytime_td, receiving_yards, receptions. Rush/receive combo is rushing_receiving_yards.' }, player: { type: 'string', description: 'Optional player name substring' }, book: { type: 'string', description: 'Optional exact vendor key' }, team: { type: 'string', enum: ['any', 'gain', 'loss'] }, category: { type: 'string', enum: ['any', 'gain', 'loss'] }, sort: { type: 'string', enum: ['name', 'team_gain', 'team_loss', 'category_gain', 'category_loss'] }, offset: { type: 'integer', minimum: 0, maximum: 200 } }, ['sport', 'date', 'gameId', 'market']) },
]
type Quote = { book: string; line: number | string | null; openingLine?: number | null; type: string; current: unknown; opening: unknown; at: string | null }
export type ResearchRow = { id: string; name: string; team: string; image: string | null; status: unknown; shares: PublicShareSeries | null; picks: PublicPickTotal | null; otherMarkets: PublicPickTotal[]; quotes: Quote[] }
export function crossedAhead(player: ResearchRow, peers: ResearchRow[]) {
  const before = player.shares?.opening?.team, now = player.shares?.current.team
  if (!before || !now || Date.parse(before.at) >= Date.parse(now.at)) return []
  return peers.flatMap(peer => {
    const first = peer.shares?.opening?.team, latest = peer.shares?.current.team
    return peer.id !== player.id && peer.team === player.team && first && latest && first.at === before.at && latest.at === now.at && first.total === before.total && latest.total === now.total && before.value > first.value && now.value < latest.value
      ? [{ player: peer.name, teamShareOpenPct: first.value * 100, teamShareNowPct: latest.value * 100, openingAt: first.at, latestAt: latest.at }] : []
  }).sort((a, b) => b.teamShareNowPct - a.teamShareNowPct)
}
function direction(value: number | null, kind: unknown) { return !kind || kind === 'any' || value != null && (kind === 'gain' ? value > 0.000001 : value < -0.000001) }
function quoteDistance(quote: Quote) {
  const value = quote.current as Record<string, unknown> | null
  const odds = value?.odds ?? value?.over_odds ?? value?.over
  return typeof odds === 'number' && Number.isFinite(odds) && Math.abs(odds) >= 100 ? Math.abs((odds > 0 ? 100 / (odds + 100) : -odds / (-odds + 100)) - .5) : Infinity
}
export function selectResearchRows(rows: ResearchRow[], input: Record<string, unknown>) {
  const selected = rows.filter(r => (!input.player || r.name.toLowerCase().includes(String(input.player).toLowerCase())) && direction(r.shares ? publicShareChange(r.shares, 'team', 'opening') : null, input.team) && direction(r.shares ? publicShareChange(r.shares, 'category', 'opening') : null, input.category))
  const kind = String(input.sort).startsWith('team') ? 'team' : 'category', sign = String(input.sort).endsWith('loss') ? 1 : -1
  selected.sort((a, b) => {
    if (!input.sort || input.sort === 'name') return a.name.localeCompare(b.name)
    const av = a.shares ? publicShareChange(a.shares, kind, 'opening') : null, bv = b.shares ? publicShareChange(b.shares, kind, 'opening') : null
    return av == null ? bv == null ? a.name.localeCompare(b.name) : 1 : bv == null ? -1 : (av - bv) * sign || a.name.localeCompare(b.name)
  })
  return selected
}
function valid(input: Record<string, unknown>) {
  if (!['nba', 'nfl'].includes(String(input.sport)) || typeof input.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(input.date) || !Number.isFinite(Date.parse(input.date)) || new Date(input.date).toISOString().slice(0, 10) !== input.date) throw new Error('Choose a sport and exact date')
}
export async function executeVoltTool(name: string, value: unknown): Promise<{ data: unknown; source: VoltSource }> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid tool arguments')
  const input = value as Record<string, unknown>; valid(input)
  const league = input.sport as 'nba' | 'nfl', day = input.date as string
  const base = league === 'nba' ? '/the-paint' : '/the-sideline'
  if (name === 'game_markets') return voltGameMarkets(input)
  if (name === 'get_slate') {
    const slate = league === 'nba' ? await getPaintSchedule(day, true) : await getSidelineGames(day)
    const exact = slate.date === day
    const games = !exact ? [] : league === 'nba' ? (slate as Awaited<ReturnType<typeof getPaintSchedule>>).games.map(g => ({ id: String(g.id), away: g.visitor_team.abbreviation, home: g.home_team.abbreviation, at: g.datetime, logo: paintTeamLogo(g.home_team.abbreviation) })) : (slate as Awaited<ReturnType<typeof getSidelineGames>>).games.map(g => ({ id: g.id, away: g.away.abbr, home: g.home.abbr, at: g.gametime, logo: g.home.logo }))
    return { data: { date: day, games, exact, retrievedAt: new Date().toISOString() }, source: { id: crypto.randomUUID(), title: `${league.toUpperCase()} slate · ${day}`, sport: league, href: `${base}?date=${day}`, observedAt: null, note: exact ? `${games.length} scheduled games` : 'No exact-date schedule available', rows: games.slice(0, 4).map(g => ({ name: `${g.away} at ${g.home}`, detail: g.at ?? 'Start time unavailable', image: g.logo })) } }
  }
  if (name !== 'research_game' || !/^[\w-]{1,64}$/.test(String(input.gameId)) || !/^[a-z0-9_]{1,64}$/.test(String(input.market)) || input.book != null && !/^[a-z0-9_]{1,40}$/.test(String(input.book)) || input.player != null && (typeof input.player !== 'string' || input.player.length > 80) || input.offset != null && (!Number.isInteger(input.offset) || Number(input.offset) < 0 || Number(input.offset) > 200)) throw new Error('Invalid research scope')
  if (![undefined, 'any', 'gain', 'loss'].includes(input.team as undefined) || ![undefined, 'any', 'gain', 'loss'].includes(input.category as undefined) || ![undefined, 'name', 'team_gain', 'team_loss', 'category_gain', 'category_loss'].includes(input.sort as undefined)) throw new Error('Invalid research filters')
  const market = String(input.market), gameId = String(input.gameId)
  let rows: ResearchRow[], cutoff: string, label: string
  const warnings: string[] = []
  const teamLogos = new Map<string, string | null>()
  const publicMarket = league === 'nba' && ['first_score', 'first_basket_including_ft'].includes(market) ? 'first_basket_including_ft' : market
  const quoteMarket = league === 'nba' && market === 'first_basket_including_ft' ? 'first_score' : market
  if (league === 'nba') {
    if (!/^\d{1,12}$/.test(gameId)) throw new Error('Invalid NBA game')
    const game = await getNbaOddsGame(await getPaintGame(Number(gameId))), tip = nbaGameStart(game)
    if (game.date.slice(0, 10) !== day || tip == null) throw new Error('Game date or start time is unverified')
    cutoff = new Date(tip).toISOString(); label = `${game.visitor_team.abbreviation} at ${game.home_team.abbreviation}`
    for (const team of [game.visitor_team, game.home_team]) teamLogos.set(team.abbreviation, paintTeamLogo(team.abbreviation))
    const beganOpen = nbaPregameOpen(game)
    const [prices, captures, roster, openings] = await Promise.all([getPaintPrices(game, 'pregame'), getNbaBoardPublicCaptures(game, 'pregame'), beganOpen ? getPaintResearchRoster(game) : readNbaPregameResearch<PaintBoard>(game, 'board:v1').then(frame => { if (!frame) throw new Error('Saved roster unavailable'); return frame.value.players }), getNbaQuoteOpenings(game.id, 'pregame').catch(() => { warnings.push('Opening prices unavailable'); return [] })])
    if (beganOpen && !nbaPregameOpen(game)) throw new Error('Game just started; retry for the archived observation')
    const shares = nbaBoardPublicShares(captures, roster, game.id, publicMarket, 'pregame', tip), totals = nbaBoardPublicPickTotals(captures, roster, game.id, 'pregame', tip, Date.now(), true)
    const art = await Promise.all([game.home_team, game.visitor_team].map(async team => { try { const images = await artwork(team.abbreviation); return nbaRosterPortraits(roster.filter(p => p.team.id === team.id), images.headshots) } catch { return new Map<number, string | null>() } }))
    const portraits = new Map(art.flatMap(map => [...map]))
    const props = nbaAttachOpenings(game.id, [...prices.props, ...prices.firstBasket], [], openings).props
    warnings.push(...prices.issues)
    rows = roster.map(p => ({ id: String(p.id), name: `${p.first_name} ${p.last_name}`, team: p.team.abbreviation, image: 'headshot' in p ? p.headshot as string | null : portraits.get(p.id) ?? null, status: p.injury, shares: shares.get(String(p.id)) ?? null, picks: totals[String(p.id)]?.find(t => t.market === publicMarket) ?? null, otherMarkets: totals[String(p.id)] ?? [], quotes: props.filter(q => q.player_id === p.id && q.prop_type === quoteMarket && (!input.book || q.vendor === input.book)).map(q => ({ book: q.vendor, line: q.line_value, type: q.market.type, current: q.market, opening: q.opening ?? null, at: q.updated_at })) }))
  } else {
    const slate = await getSidelineGames(day, gameId), game = slate.games.find(g => g.id === gameId && g.gameday === day)
    if (!game) throw new Error('Exact game not found')
    const proof = await sharedNflOddsBoardClocks(day, slate.games), stop = proof.clocks.find(c => c.id === gameId)?.cutoff
    if (!stop) throw new Error('Game cutoff is unverified')
    cutoff = stop; label = `${game.away.abbr} at ${game.home.abbr}`
    for (const team of [game.away, game.home]) teamLogos.set(team.abbr, team.logo ?? null)
    const [bundle, publicData] = await Promise.all([getSidelineOddsBundle(game, { market, book: String(input.book ?? 'all'), full: true }), getNflBoardPublicResearch(game, [market], cutoff)])
    if (bundle.odds.status !== 'ready') warnings.push('Some sportsbook prices unavailable')
    rows = bundle.odds.players.map(p => { const key = nflPublicSharePlayer(p.name, p.team); return { id: String(p.id), name: p.name, team: p.team, image: p.headshot ?? null, status: p.availability ?? null, shares: publicData.series[market]?.[key] ?? null, picks: publicData.pickTotals[key]?.find(t => t.market === market) ?? null, otherMarkets: publicData.pickTotals[key] ?? [], quotes: p.markets.filter(m => m.propType === market).flatMap(m => m.offers.filter(o => !o.isOpeningOnly && (!input.book || o.vendor === input.book)).map(o => ({ book: o.vendor, line: o.line, openingLine: o.openingLine, type: o.type, current: o.current, opening: o.opening, at: o.updatedAt }))) } })
  }
  const unavailable = (r: ResearchRow) => { const s = r.status as { status?: string; gameStatus?: string; active?: boolean | null; didNotPlay?: boolean | null } | null; return !!s && (nbaMarketUnavailable(s.status ?? s.gameStatus ?? '') || s.active === false || s.didNotPlay === true) }
  const unavailablePlayers = rows.filter(unavailable).map(r => ({ name: r.name, team: r.team, status: r.status }))
  const relevant = rows.filter(r => !unavailable(r) && (r.picks != null || r.quotes.length > 0)), selected = selectResearchRows(relevant, input), offset = Number(input.offset ?? 0)
  for (const row of selected) row.quotes.sort((a, b) => quoteDistance(a) - quoteDistance(b) || a.book.localeCompare(b.book) || Number(a.line) - Number(b.line))
  const quoteLimit = input.player || input.book ? 32 : 4
  const page = selected.slice(offset, offset + 8).map(r => ({ ...r, crossedAhead: crossedAhead(r, relevant), otherMarkets: r.otherMarkets.map(t => ({ market: t.market, picksNow: t.current.count, picksOpen: t.opening?.count ?? null, pickChange: t.opening ? t.current.count - t.opening.count : null, at: t.current.at, openingAt: t.opening?.at ?? null, ...(t.activity ? { categoryShare: { nowPct: t.activity[2] == null ? null : t.activity[2] * 100, openPct: t.activity[3] == null ? null : t.activity[3] * 100, changePp: publicMarketActivityChange(t.activity, 'opening', 'category') }, teamShare: { nowPct: t.activity[9]?.[0] == null ? null : t.activity[9][0] * 100, openPct: t.activity[9]?.[1] == null ? null : t.activity[9][1] * 100, changePp: publicMarketActivityChange(t.activity, 'opening', 'team') } } : {}) })), quotes: r.quotes.slice(0, quoteLimit), quoteCount: r.quotes.length }))
  const latest = rows.flatMap(r => [r.picks?.current.at, ...r.quotes.map(q => q.at)]).filter((x): x is string => !!x && Number.isFinite(Date.parse(x))).sort().at(-1) ?? null
  return { data: { mode: 'pregame', cutoff, market, totalPlayers: selected.length, offset, nextOffset: offset + 8 < selected.length ? offset + 8 : null, rows: page, unavailablePlayers, warnings, quoteLimit, note: 'Original observations only. The shares.value fields are fractions, not percents. Other market share fields explicitly use percent / percentage points. Quotes are a bounded sample; use player/book filters for deeper prices. Shares describe recorded public picks, not scoring likelihood. No unsupported rungs are synthesized.' }, source: { id: crypto.randomUUID(), title: `${label} · ${market.replaceAll('_', ' ')}`, sport: league, href: `${base}?date=${day}&game=${encodeURIComponent(gameId)}&market=${market}&mode=pregame`, observedAt: latest, note: `Pregame research · ${selected.length} matching players${warnings.length ? ' · partial coverage' : ''}`, artifact: { kind: 'players', market, players: selected.slice(offset, offset + 8).map(r => ({ id: r.id, name: r.name, team: r.team, image: r.image, teamLogo: teamLogos.get(r.team) ?? null, shares: r.shares, picks: r.picks, otherMarkets: r.otherMarkets.slice(0, 16), quotes: r.quotes.slice(0, quoteLimit) })) } } }
}
