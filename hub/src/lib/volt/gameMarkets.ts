import 'server-only'
import { getPaintGame } from '@/lib/nbaPaintData'
import { getNbaOddsGame } from '@/lib/nbaOddsClockData'
import { getNbaGameOverview, getNbaHeaderPrices } from '@/lib/nbaGameOverviewData'
import { nbaGameStart } from '@/lib/nbaOddsMode'
import { getSidelineGames, getSidelineOddsBundle } from '@/app/the-sideline/data'
import { getNflGameOverview } from '@/lib/nflGameOverviewData'
import { sharedNflOddsBoardClocks } from '@/lib/nflOddsBoardClock'
import type { NbaGameMarket } from '@/lib/nbaGameOverview'
import type { VoltArtifact, VoltSource } from './types'

/** Same guarded source readers as the Court/Sideline headers. The artifact is
 * server-built, never model-generated HTML or model-supplied prices. */
export async function voltGameMarkets(input: Record<string, unknown>): Promise<{ data: unknown; source: VoltSource }> {
  const sport = input.sport as 'nba' | 'nfl', day = String(input.date), id = String(input.gameId)
  const market = (input.market ?? 'moneyline') as NbaGameMarket
  if (!['moneyline', 'spread', 'total'].includes(market) || !/^[\w-]{1,64}$/.test(id) || input.book != null && !/^[a-z0-9_]{1,40}$/.test(String(input.book))) throw new Error('Invalid game market scope')
  let artifact: VoltArtifact, cutoff: number, label: string
  const warnings: string[] = []
  if (sport === 'nba') {
    if (!/^\d{1,12}$/.test(id)) throw new Error('Invalid NBA game')
    const game = await getNbaOddsGame(await getPaintGame(Number(id)))
    const start = nbaGameStart(game)
    if (game.date.slice(0, 10) !== day || start == null) throw new Error('Unverified game date/start')
    cutoff = start; label = `${game.visitor_team.abbreviation} at ${game.home_team.abbreviation}`
    const [prices, publicData] = await Promise.allSettled([getNbaHeaderPrices(game.id, 'pregame'), getNbaGameOverview(game.id)])
    if (prices.status === 'rejected') warnings.push('Game prices unavailable')
    if (publicData.status === 'rejected') warnings.push('Public activity unavailable')
    const quotes = (prices.status === 'fulfilled' ? prices.value : []).filter(q => Date.parse(q.updated_at) < cutoff && (!input.book || q.vendor === input.book)).slice(0, 32)
    const raw = publicData.status === 'fulfilled' ? publicData.value : null
    const overview = raw && raw.gameId === game.id && Date.parse(raw.observedAt) < cutoff ? raw : null
    artifact = { kind: 'nba-game', game, quotes, overview, market }
  } else {
    const slate = await getSidelineGames(day, id), game = slate.games.find(g => g.id === id && g.gameday === day)
    if (!game) throw new Error('Exact NFL game not found')
    const clocks = await sharedNflOddsBoardClocks(day, slate.games), stop = clocks.clocks.find(c => c.id === id)?.cutoff
    if (!stop) throw new Error('Unverified kickoff')
    cutoff = Date.parse(stop); label = `${game.away.abbr} at ${game.home.abbr}`
    const [prices, publicData] = await Promise.allSettled([getSidelineOddsBundle(game, { market: 'game_lines', book: String(input.book ?? 'all'), full: true }), getNflGameOverview(game)])
    if (prices.status === 'rejected') warnings.push('Game prices unavailable')
    if (publicData.status === 'rejected') warnings.push('Public activity unavailable')
    const quotes = (prices.status === 'fulfilled' ? prices.value.odds.gameLines : []).filter(q => !q.isOpeningOnly && q.updatedAt && Date.parse(q.updatedAt) < cutoff && (!input.book || q.vendor === input.book)).slice(0, 32)
    const raw = publicData.status === 'fulfilled' ? publicData.value : null
    const overview = raw && raw.gameId === game.id && Date.parse(raw.observedAt) < cutoff ? raw : null
    artifact = { kind: 'nfl-game', game, quotes, overview, market }
  }
  const times = [artifact.overview?.observedAt, ...artifact.quotes.map(q => 'updated_at' in q ? q.updated_at : q.updatedAt)].filter((at): at is string => !!at && Number.isFinite(Date.parse(at))).sort()
  return {
    data: { mode: 'pregame', cutoff: new Date(cutoff).toISOString(), market, game: label, quotes: artifact.quotes, publicActivity: artifact.overview, warnings, note: 'Public bets/money shares are separate observations, not sportsbook-specific wagers. Side counts are not inferred. The interactive card is attached to this answer.' },
    source: { id: crypto.randomUUID(), title: `${label} · ${market}`, sport, href: `${sport === 'nba' ? '/the-paint' : '/the-sideline'}?date=${day}&game=${id}&mode=pregame`, observedAt: times.at(-1) ?? null, note: 'Captured pregame card · public activity and prices have separate source clocks', artifact },
  }
}
