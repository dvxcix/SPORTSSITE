import { NextResponse } from 'next/server'
import { GET as loadPickGames } from '@/app/api/mobile/picks/games/route'
import { generateSportsbookSlip, parseSlipSelections, verifySlipSelection } from '@/lib/nativeSportsbookSlip'
import { nbaComposerGame } from '@/lib/nbaComposer'
import { getNbaOddsGame } from '@/lib/nbaOddsClockData'
import { nbaPickGameOpen } from '@/lib/nbaOddsMode'
import { getPaintPrices, getPaintRoster, getPaintSchedule } from '@/lib/nbaPaintData'
import { consumeServerRateLimit } from '@/lib/serverRateLimit'
import { requireNativeAccount } from '@/lib/supabase/nativeAccount'

export const maxDuration = 60
const headers = { 'Cache-Control': 'private, no-store' }
const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i

function providerKey() {
  return process.env.SLIPSURGE_SPORTSBOOK_LINKS_ENABLED === 'true' ? process.env.UNABATED_API_KEY?.trim() : undefined
}

export function GET() {
  return NextResponse.json({ available: Boolean(providerKey()) }, { headers })
}

function unavailable(status = 200) {
  return NextResponse.json({ url: null }, { status, headers })
}

async function publicNbaPickGames(date: string, ids: Set<string>) {
  const schedule = await getPaintSchedule(date)
  if (schedule.date !== date) return []
  return (await Promise.all(schedule.games.filter(game => ids.has(String(game.id))).map(async scheduled => {
    const game = await getNbaOddsGame(scheduled)
    if (!nbaPickGameOpen(game)) return null
    const [roster, prices] = await Promise.all([getPaintRoster(game), getPaintPrices(game, 'pregame')])
    return nbaComposerGame(game, roster, prices.props)
  }))).filter(game => game !== null)
}

export async function POST(request: Request) {
  const apiKey = providerKey()
  if (!apiKey) return unavailable()
  const account = await requireNativeAccount(request)
  if (account.error) return account.error

  let input: unknown
  try {
    const text = await request.text()
    if (text.length > 16_384) return unavailable(413)
    input = JSON.parse(text)
  } catch { return unavailable(400) }
  if (!input || typeof input !== 'object' || Array.isArray(input)) return unavailable(400)

  try {
    const { postId, legs } = input as { postId?: unknown; legs?: unknown }
    let submitted: unknown = legs
    if (postId !== undefined) {
      if (typeof postId !== 'string' || !uuid.test(postId) || legs !== undefined) return unavailable(400)
      const { data: post, error } = await account.supabase.from('posts')
        .select('pick_data')
        .eq('id', postId)
        .eq('visibility', 'public')
        .eq('is_premium', false)
        .is('group_id', null)
        .is('page_id', null)
        .in('post_type', ['pick', 'parlay'])
        .maybeSingle()
      if (error) return unavailable(503)
      if (!post?.pick_data) return unavailable()
      const pick = post.pick_data
      submitted = Array.isArray(pick.legs) && pick.legs.length ? pick.legs : [pick]
    }

    const selections = parseSlipSelections(submitted)
    if (!selections) return unavailable()
    const dayFor = (leg: typeof selections[number]) => `${leg.sport}:${leg.game_date}`
    const days = new Map(selections.map(leg => [dayFor(leg), leg]))
    if (days.size > 4) return unavailable()
    const rate = await consumeServerRateLimit(account.userId, 'native_sportsbook_slip', 8, 300)
    if (!rate.available) return unavailable(503)
    if (!rate.allowed) return unavailable(429)

    const slates = await Promise.all([...days].map(async ([key, { sport, game_date }]) => {
      // A shared public pick can be copied without access to the full NBA board.
      // Only verify games contained in this viewer-visible post and return the link.
      if (postId !== undefined && sport === 'NBA') {
        const gameIds = new Set(selections.filter(leg => dayFor(leg) === key).map(leg => leg.game_pk))
        return [key, await publicNbaPickGames(game_date, gameIds)] as const
      }
      const url = new URL('/api/mobile/picks/games', request.url)
      url.searchParams.set('sport', sport)
      url.searchParams.set('date', game_date)
      const response = await loadPickGames(new Request(url, { headers: request.headers, signal: request.signal }))
      const data = response.ok ? await response.json() : null
      return [key, data?.sport === sport && data.date === game_date && !data.paused && Array.isArray(data.games) ? data.games : []] as const
    }))
    const games = new Map(slates)
    const verified = selections.map(leg => verifySlipSelection(leg, games.get(dayFor(leg)) ?? []))
    if (verified.some(leg => leg === null)) return unavailable()
    const url = await generateSportsbookSlip(apiKey, verified.filter(leg => leg !== null), request.signal)
    return NextResponse.json({ url }, { headers })
  } catch {
    return unavailable(503)
  }
}
