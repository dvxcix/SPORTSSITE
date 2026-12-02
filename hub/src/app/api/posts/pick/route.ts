import { NextResponse } from 'next/server'
import { createHash } from 'node:crypto'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireNativeAccount } from '@/lib/supabase/nativeAccount'
import { isNativeSocialGif, isOwnedNativeMedia } from '@/lib/nativeMedia'
import { isAccountId } from '@/lib/blocks'
import { getTodaysMatchups, type TodayGame } from '@slipsurge/core/mlbSchedule'
import { combineOdds, calcPayout } from '@slipsurge/core/parlayCalc'
import { PROP_META } from '@/lib/watchlist'
import { notifyMentions } from '@/lib/mentions'
import { notifyFollowers } from '@/lib/notify'
import { getSidelineGames, getSidelineOddsBundle } from '@/app/the-sideline/data'
import { nflKickoffAt } from '@/app/the-sideline/kickoff'
import type { NflMarketOffer } from '@/lib/nflOddsTypes'
import { findNflPickOffer } from '@/lib/nflPickOffer'
import { validatePaintPickLegs } from '@/lib/nbaPickValidation'
import { requirePaintAccess } from '@/lib/paintAccess'
import { supportsMlbPick } from '@/lib/pickGrading'
import { supportsNflPick } from '@/lib/nflPickGrading'
import { mlbCaptureOpen } from '@/lib/mlbCaptureWindow'
import { MLB_HIBERNATING } from '@/lib/mlbOffseason'
import { findNativeMlbPick, nativeMlbPickSlate } from '@/lib/nativeMlbPickMarkets'
import { nativeCommunityPublishing } from '@/lib/nativeCommunityPublishing'
import { nativePagePublishing } from '@/lib/nativePagePublishing'

export const revalidate = 0

type Leg = {
  sport?: 'MLB' | 'NFL' | 'NBA'
  player_id?: string | null
  mlb_id: number | null; player_name: string; team: string | null; headshot_url: string | null
  game_pk: string | null; game_date: string | null
  prop_key: string; prop_label: string; line: string; numeric_line?: number | null
  market_side?: 'milestone' | 'over' | 'under'; book: string | null; odds: number | null
}

function currentOfferOdds(offer: NflMarketOffer, side: Leg['market_side']) {
  if (side === 'under') return offer.current?.under ?? null
  if (side === 'over') return offer.current?.over ?? null
  return offer.current?.odds ?? null
}

// Every other pick-creation path (FeedComposer) used to insert straight from
// the browser via the Supabase client — a client-side "has this game
// started" check is trivially bypassable (devtools, or just a stale tab left
// open past first pitch), and the whole point of "real graded records" falls
// apart if someone can post a pick after already knowing the outcome. This
// route re-validates every leg's game state live against MLB (same
// getTodaysMatchups/isPregame already used to decide when the Browserbase
// scrapers stop bothering with a game) and is now the ONLY way a pick or
// parlay post gets created — plain text/poll posts still go straight from
// the client since there's no time-sensitive integrity concern there.
export async function POST(req: Request) {
  const native = req.headers.has('authorization') ? await requireNativeAccount(req) : null
  if (native?.error) return native.error
  const supabase = native?.supabase ?? await createClient()
  const user = native ? { id: native.userId } : (await supabase.auth.getUser()).data.user
  if (!user) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })

  const body = await req.json().catch(() => null)
  const legs: Leg[] = Array.isArray(body?.legs) ? body.legs : []
  const content: string = typeof body?.content === 'string' ? body.content : ''
  const wager: number | null = typeof body?.wager === 'number' && body.wager > 0 ? body.wager : null
  const imageUrl: string | null = typeof body?.imageUrl === 'string' && body.imageUrl ? body.imageUrl : null
  let visibility: string = body?.visibility === 'private' ? 'private' : body?.visibility === 'followers' ? 'followers' : 'public'
  const isSpoiler = body?.isSpoiler === true
  const groupId: string | null = typeof body?.groupId === 'string' ? body.groupId : null
  const pageId: string | null = typeof body?.pageId === 'string' ? body.pageId : null
  const sport = body?.sport === 'NBA' ? 'NBA' : body?.sport === 'NFL' ? 'NFL' : 'MLB'
  if (MLB_HIBERNATING && sport === 'MLB') return NextResponse.json({ error: 'MLB picks are paused for the off-season.' }, { status: 503 })
  if (sport === 'NBA') { const gate = await requirePaintAccess(); if (gate.error) return gate.error }
  if (visibility === 'private' && sport !== 'NBA') return NextResponse.json({ error: 'Only-me picks are currently available in The Court.' }, { status: 403 })
  if (visibility === 'private' && (groupId || pageId)) return NextResponse.json({ error: 'Only-me picks belong in your personal picks.' }, { status: 400 })
  if (native && groupId && pageId) return NextResponse.json({ error: 'Choose one destination for this pick.' }, { status: 400 })
  if (native && groupId) {
    const access = await nativeCommunityPublishing(supabase, user.id, groupId)
    if (access.error) return NextResponse.json({ error: access.error }, { status: access.status })
    if (!access.public) visibility = 'public' // The database binds paid and private group access to the destination.
  }

  if (pageId) {
    if (native) {
      const access = await nativePagePublishing(supabase, user.id, pageId)
      if (access.error) return NextResponse.json({ error: access.error }, { status: access.status })
    } else {
      const { data: ownedPage } = await supabase.from('pages').select('id').eq('id', pageId).eq('owner_id', user.id).maybeSingle()
      if (!ownedPage) return NextResponse.json({ error: 'You cannot publish to this page.' }, { status: 403 })
    }
  }

  if (!legs.length) return NextResponse.json({ error: 'No pick legs provided' }, { status: 400 })
  if (legs.length > 30) return NextResponse.json({ error: 'Choose up to 30 legs.' }, { status: 400 })
  for (const l of legs) {
    if (!l || !l.game_pk || !l.prop_key || l.odds == null || (sport === 'MLB' ? !l.mlb_id : !l.player_id)) {
      return NextResponse.json({ error: 'Malformed pick leg' }, { status: 400 })
    }
    if (l.sport && l.sport !== sport) return NextResponse.json({ error: 'A parlay cannot mix sports.' }, { status: 400 })
    if (native && sport === 'MLB' && (typeof l.game_date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(l.game_date) ||
      !Number.isFinite(Date.parse(l.game_date)) || new Date(l.game_date).toISOString().slice(0, 10) !== l.game_date)) {
      return NextResponse.json({ error: 'Choose a valid MLB slate date.' }, { status: 400 })
    }
    const contract = { pick_type: sport === 'MLB' ? (PROP_META[l.prop_key]?.pickType ?? l.prop_key) : l.prop_key, numeric_line: l.numeric_line, market_side: l.market_side ?? 'milestone' }
    if ((sport === 'MLB' && !supportsMlbPick(contract)) || (sport === 'NFL' && !supportsNflPick({ ...contract, numeric_line: contract.numeric_line ?? null }))) {
      return NextResponse.json({ error: 'This market needs a supported exact line before it can be tracked.' }, { status: 400 })
    }
  }

  const draftId = native && typeof body?.draftId === 'string' && isAccountId(body.draftId) ? body.draftId : null
  if (native && (!draftId || body.sport !== sport || content.length > 500 || (imageUrl && !isOwnedNativeMedia(imageUrl, user.id, 'posts') && !isNativeSocialGif(imageUrl)) ||
    legs.some(leg => typeof leg.player_id !== 'string' || typeof leg.player_name !== 'string' || typeof leg.line !== 'string' ||
      typeof leg.prop_label !== 'string' || typeof leg.game_pk !== 'string' || typeof leg.game_date !== 'string' ||
      !Number.isInteger(leg.odds) || !['over', 'under', 'milestone'].includes(leg.market_side ?? '') || leg.book !== legs[0].book))) {
    return NextResponse.json({ error: 'Invalid pick draft' }, { status: 400 })
  }
  const fingerprint = draftId ? createHash('sha256').update(JSON.stringify([sport, content.trim(), wager, imageUrl, visibility,
    isSpoiler, groupId, pageId, legs.map(leg => [leg.player_id, leg.mlb_id ?? null, leg.player_name, leg.team ?? null, leg.headshot_url ?? null,
      leg.game_pk, leg.game_date, leg.prop_key, leg.prop_label, leg.line, leg.numeric_line ?? null, leg.market_side, leg.book, leg.odds])])).digest('hex') : null
  const nativeAdmin = draftId ? createAdminClient() : null
  if (nativeAdmin && draftId && fingerprint) {
    const previous = await nativeAdmin.from('native_tracked_pick_requests').select('fingerprint,post_id,result').eq('user_id', user.id).eq('draft_id', draftId).maybeSingle()
    if (previous.error) return NextResponse.json({ error: 'Pick submission could not be verified' }, { status: 503 })
    if (previous.data) {
      return previous.data.post_id && previous.data.fingerprint === fingerprint ? NextResponse.json(previous.data.result)
        : NextResponse.json({ error: 'This draft has already been used' }, { status: 409 })
    }
  }

  // A leg's stored game_date is only ever a hint, not authoritative — pre-fix
  // watchlist rows (and any future source of the same mistake) can carry a
  // game_date that's off by one calendar day from whichever day MLB's own
  // schedule actually files that gamePk under (confirmed live, 2026-07-21:
  // a West Coast night game's UTC-sliced date landed one day ahead of its
  // real ET schedule day). A gamePk is a stable MLB identifier regardless of
  // which day it's nominally filed under, so search the stated date plus
  // its immediate neighbors instead of trusting game_date outright — this
  // fixes both already-poisoned rows and any future date-derivation bug
  // elsewhere, without weakening the real "already started" check at all.
  const shiftDate = (d: string, deltaDays: number) => {
    const dt = new Date(`${d}T12:00:00Z`)
    dt.setUTCDate(dt.getUTCDate() + deltaDays)
    return dt.toISOString().slice(0, 10)
  }
  const candidateDatesFor = (gameDate: string | null) =>
    gameDate ? [gameDate, shiftDate(gameDate, -1), shiftDate(gameDate, 1)] : []

  let pickCutoff = Infinity
  if (sport === 'MLB') {
    const dates = Array.from(new Set(legs.flatMap(l => candidateDatesFor(l.game_date))))
    const gamesByDate = new Map(await Promise.all(dates.map(async d => [d, await getTodaysMatchups(d)] as const)))

    for (const l of legs) {
      const candidateDates = candidateDatesFor(l.game_date)
      let game: TodayGame | undefined
      let gamesSearched = 0
      for (const d of candidateDates) {
        const games = gamesByDate.get(d) ?? []
        gamesSearched += games.length
        game = games.find(g => String(g.gamePk) === String(l.game_pk))
        if (game) break
      }
    // A game that's vanished from the schedule entirely (postponed and
    // pulled, or a bad game_pk) is treated the same as "already started" —
    // fail closed, not open, when we can't positively confirm it's pregame.
      if (!mlbCaptureOpen(game)) {
        console.error('[posts/pick] blocked as already-started', {
          sport, player: l.player_name, game_pk: l.game_pk, game_date: l.game_date,
          candidateDates, gamesSearched, foundGame: !!game, gameStatus: game?.status ?? null,
        })
        return NextResponse.json({ error: `${l.player_name}'s game has already started or is no longer available — pick not posted.` }, { status: 409 })
      }
    }
    if (native) {
      const selectedDates = [...new Set(legs.map(leg => leg.game_date).filter((day): day is string => Boolean(day)))]
      const openSlates = new Map(await Promise.all(selectedDates.map(async day => [day, await nativeMlbPickSlate(day)] as const)))
      for (const leg of legs) {
        const verified = findNativeMlbPick(openSlates.get(leg.game_date ?? '') ?? [], leg)
        if (!verified) return NextResponse.json({ error: 'That MLB price or line changed. Refresh the market and try again.' }, { status: 409 })
        pickCutoff = Math.min(pickCutoff, Date.parse(verified.game.gameTime))
      }
    }
  } else if (sport === 'NBA') {
    const validation = await validatePaintPickLegs(legs)
    if ('error' in validation) return NextResponse.json({ error: validation.error }, { status: 409 })
    pickCutoff = validation.cutoff
  } else {
    const bundles = new Map<string, Awaited<ReturnType<typeof getSidelineOddsBundle>>>()
    for (const l of legs) {
      const resolved = await getSidelineGames(l.game_date ?? undefined, l.game_pk ?? undefined)
      const game = resolved.games.find(candidate => candidate.id === l.game_pk)
      const kickoff = game ? nflKickoffAt(game) : null
      if (!game || !kickoff || kickoff.getTime() <= Date.now()) {
        return NextResponse.json({ error: `${l.player_name}'s game has already started or is no longer available — pick not posted.` }, { status: 409 })
      }
      let bundle = bundles.get(game.id)
      if (!bundle) {
        bundle = await getSidelineOddsBundle(game,{players:legs.filter(leg=>leg.game_pk===game.id).map(leg=>leg.player_id??'').filter(Boolean),full:true})
        bundles.set(game.id, bundle)
      }
      if (bundle.pickCutoff == null || bundle.pickCutoff <= Date.now()) {
        return NextResponse.json({ error: `${l.player_name}'s game has already started or is no longer available — pick not posted.` }, { status: 409 })
      }
      pickCutoff = Math.min(pickCutoff, bundle.pickCutoff)
      const player = bundle.odds.players.find(candidate =>
        candidate.gsisId === l.player_id || `bdl:${candidate.id}` === l.player_id)
      if (!player) {
        return NextResponse.json({ error: `${l.player_name}'s market is unavailable for this game. Refresh the board and choose another player.` }, { status: 409 })
      }
      const { market, offer } = findNflPickOffer(player, l, game.season) ?? {}
      if (!market || !offer || currentOfferOdds(offer, l.market_side ?? 'milestone') !== l.odds) {
        return NextResponse.json({ error: `${l.player_name}'s selected price changed. Refresh the market and try again.` }, { status: 409 })
      }
      l.player_name = player.name
      l.team = player.team
      l.game_date = game.gameday
      l.headshot_url = player.headshot ?? null
    }
  }

  const isParlay = legs.length > 1
  const combined = isParlay ? combineOdds(legs.map(l => l.odds ?? 0)) : (legs[0].odds ?? null)
  const payout = combined != null && wager != null ? calcPayout(wager, combined).payout : null

  const legsSummary = legs.map(l => ({
    sport, player_id: l.player_id ?? null, player_name: l.player_name, team: l.team, mlb_id: l.mlb_id, headshot_url: l.headshot_url,
    game_pk: l.game_pk, game_date: l.game_date,
    prop_key: l.prop_key, prop_label: l.prop_label, line: l.line, numeric_line: l.numeric_line ?? null,
    market_side: l.market_side ?? 'milestone', book: l.book, odds: l.odds, result: 'pending',
  }))

  const pickData = isParlay
    ? { legs: legsSummary, book: legs[0].book, combined_odds: combined, wager_amount: wager, potential_payout: payout, result: 'pending' }
    : { ...legsSummary[0], book: legs[0].book, wager_amount: wager, potential_payout: payout, sport }

  const postPayload = {
    author_id: user.id,
    content: content.trim(),
    post_type: isParlay ? 'parlay' : 'pick',
    sport,
    game_pk: isParlay ? null : legs[0].game_pk,
    book: legs[0].book,
    combined_odds: combined,
    wager_amount: wager,
    potential_payout: payout,
    pick_data: pickData,
    media_urls: imageUrl ? [imageUrl] : [],
    visibility,
    is_spoiler: isSpoiler,
    group_id: groupId,
    page_id: pageId,
  }
  const pickRows = legs.map(l => ({
    user_id: user.id,
    sport,
    game_pk: l.game_pk,
    game_date: l.game_date,
    mlb_id: l.mlb_id,
    player_id: l.player_id ?? null,
    pick_type: sport === 'MLB' ? (PROP_META[l.prop_key]?.pickType ?? l.prop_key) : l.prop_key,
    market_side: l.market_side ?? 'milestone',
    numeric_line: l.numeric_line ?? null,
    team: l.team,
    player_name: l.player_name,
    line: l.line,
    odds: l.odds,
    book: l.book,
    result: 'pending',
  }))

  if (pickCutoff <= Date.now()) {
    return NextResponse.json({ error: 'A game has already started — pick not posted.' }, { status: 409 })
  }
  const admin = nativeAdmin ?? createAdminClient()
  const { data: saved, error: postErr } = draftId && fingerprint
    ? await admin.rpc('create_native_tracked_pick_post', { p_user_id: user.id, p_draft_id: draftId, p_fingerprint: fingerprint, p_post: postPayload, p_picks: pickRows })
    : await admin.rpc('create_tracked_pick_post', { p_post: postPayload, p_picks: pickRows })
  if (draftId && saved?.conflict) return NextResponse.json({ error: 'This draft has already been used' }, { status: 409 })
  const post = draftId ? saved?.post : saved
  if (postErr || !post?.id || !post.picksTracked) {
    console.error('[posts/pick] transaction failed', { code: postErr?.code, message: postErr?.message })
    if (postErr?.message?.includes('Please wait before posting again')) return NextResponse.json({ error: 'Please wait a few minutes before posting again.' }, { status: 429 })
    return NextResponse.json({ error: 'Your pick was not posted. Please try again.' }, { status: 503 })
  }
  // A notification error must not turn a committed post into a retry/duplicate.
  if (visibility !== 'private' && (!native || !groupId) && (!draftId || saved?.created === true)) {
    try {
      await notifyMentions(admin, user.id, content, `/posts/${post.id}`, post.id, 'a post')
      await notifyFollowers(admin, {
        actorId: user.id, type: 'new_pick', message: `posted a new ${isParlay ? 'parlay' : 'pick'}`,
        link: `/posts/${post.id}`, targetId: post.id, targetType: 'post',
      })
    } catch (error) { console.error('[posts/pick] notification failed', error) }
  }

  return NextResponse.json(post)
}
