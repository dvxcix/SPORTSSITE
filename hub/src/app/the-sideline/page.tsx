import type { Metadata } from 'next'
import { Suspense } from 'react'
import { DataRouteLoading } from '@/components/layout/DataRouteState'
import { packSidelineBoard } from '@/lib/sidelineWire'
import { notFound } from 'next/navigation'
import { defaultNflSample, parseNflSample, nflSampleReference } from '@/lib/nflSample'
import { requireNflAccess } from '@/lib/nflAccess'
import { AuthTemporarilyUnavailableError } from '@/lib/supabase/authErrors'
import { SidelineBoardClient } from './SidelineBoardClient'
import { SidelineResearchClient } from './SidelineResearchClient'
import { SidelineNavigation } from './SidelineNavigation'
import { SidelineMatchupLab } from './SidelineMatchupLab'
import { SidelineCheatsheets } from './SidelineCheatsheets'
import { getCachedSidelineBoardLens, getCachedSidelineCheatsheetLens, getSidelineGames, getSidelineOddsBundle, getSidelinePregameWeather } from './data'
import { CalendarOff } from 'lucide-react'
import { PageState } from '@/components/layout/PageState'
import { ProductHero, ProductPageShell } from '@/components/product/ProductPage'
import { getNflTouchdownFeed } from '@/lib/nflTouchdownFeed'
import { getNflPublicResults } from '@/lib/nflPublicResultsServer'
import { nflPregameOpen } from '@/lib/nflPregameResearchData'
import { NflPregameBoundary } from './NflPregameBoundary'
import { LiveNflScorerProvider } from '@/components/sideline/NflScorerBadges'
import { readPreviewContext } from '@/lib/publicResearchPreview'
import { NflLastSeen } from './NflLastSeen'
import { readResearchPreferences } from '@/lib/researchPreferencesServer'
import { DEFAULT_RESEARCH_PREFERENCES } from '@/lib/researchPreferences'
import { publicWorkspaceGames, publicWorkspaceScope } from '@/lib/publicWorkspaceScope'
import { readNflVerifiedPlayerResults } from '@/lib/nflSidelineFinalsServer'
import { NflOddsBoardWorkspace } from './NflOddsBoardWorkspace'
import { NflGameSummary } from './NflGameSummary'
import type { SidelineGame } from './types'
import type { ResearchPreferences } from '@/lib/researchPreferences'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'The Sideline - SlipSurge',
  description: 'Private NFL market, matchup, tracking and historical-play intelligence suite.',
  robots: { index: false, follow: false, nocache: true },
}

function PregameResearchNotice({ lens }: { lens: { status: string; headline: string; headlineDetail: string } }) {
  if (lens.status !== 'awaiting-data' || lens.headline !== 'Pregame research unavailable') return null
  return <section role="status" className="mx-3 my-3 rounded-xl border border-[color-mix(in_srgb,var(--gold)_30%,transparent)] bg-[color-mix(in_srgb,var(--gold)_10%,transparent)] px-4 py-3 text-sm">
    <strong>{lens.headline}</strong>
    <p className="mt-1 text-[var(--text-2)]">{lens.headlineDetail}</p>
  </section>
}

async function OddsBoardGameSummary({ game, preferences }: { game: SidelineGame; preferences: ResearchPreferences }) {
  const bundle = await getSidelineOddsBundle(game).catch(() => null)
  return bundle ? <NflGameSummary game={game} board={{ gameLines: bundle.odds.gameLines }} preferredBooks={preferences.books} />
    : <p role="status">Game markets are temporarily unavailable.</p>
}

export default async function SidelinePage({ searchParams }: {
  searchParams: Promise<{ game?: string | string[]; date?: string | string[]; mode?: string | string[]; view?: string | string[]; sample?: string | string[]; at?: string | string[]; preview?: string | string[]; player?: string | string[]; line?: string | string[]; book?: string | string[] }>
}) {
  const gate = await requireNflAccess()
  if (gate.error?.status === 503) throw new AuthTemporarilyUnavailableError()
  if (gate.error) notFound()

  const scope = publicWorkspaceScope('nfl')
  const preferencesPromise = scope ? Promise.resolve({ preferences: DEFAULT_RESEARCH_PREFERENCES }) : readResearchPreferences(gate.userId)
  const params = await searchParams
  const requestedSample = Array.isArray(params.sample) ? params.sample[0] : params.sample
  const requestedGame = Array.isArray(params.game) ? params.game[0] : params.game
  const requestedDate = Array.isArray(params.date) ? params.date[0] : params.date
  const requestedMode = Array.isArray(params.mode) ? params.mode[0] : params.mode
  const mode = ['cheatsheets', 'public', 'markets', 'research'].includes(requestedMode ?? '') ? requestedMode ?? '' : ''
  const requestedCaptureValue = Array.isArray(params.at) ? params.at[0] : params.at
  const requestedCapture = requestedCaptureValue && Number.isFinite(Date.parse(requestedCaptureValue)) ? new Date(requestedCaptureValue).toISOString() : null
  const schedule = await getSidelineGames(requestedDate, requestedGame)
  const { date } = schedule
  const games = publicWorkspaceGames(schedule.games, 'nfl')
  const days = scope ? schedule.days.filter(day => day.date === scope.date) : schedule.days
  if (!games.length) {
    return <ProductPageShell narrow><ProductHero icon={<CalendarOff size={23} />} eyebrow="NFL schedule" title="The Sideline" description="Game-day research boards are organized around scheduled NFL slates." status={date} /><PageState kind="empty" title="No games on this date" message={`There are no NFL games scheduled for ${date}.`} actionLabel="Return to the current NFL slate" actionHref="/the-sideline" /></ProductPageShell>
  }

  const selected = games.find(game => game.id === requestedGame) ?? games[0]
  const context = readPreviewContext(params)
  const preview = context?.sport === 'nfl' && context.game === selected.id && context.date === selected.gameday && (context.player != null || context.line != null) ? context : null
  const beganOpen = nflPregameOpen(selected)
  const sample = requestedSample
    ? parseNflSample(requestedSample)
    : defaultNflSample(selected)
  const navigation = <><NflPregameBoundary game={selected} wasOpen={beganOpen} /><SidelineNavigation games={games} days={days} selected={selected} sample={sample} mode={mode} /></>

  // Start slate quotes without waiting for one matchup's statistics, weather,
  // touchdown feed or full all-book bundle. The existing game summary streams
  // independently; each reader retains its kickoff and access checks.
  if (mode === '' && params.view === 'odds-board' && !preview) {
    const { preferences } = await preferencesPromise
    return <>{navigation}<NflOddsBoardWorkspace key={selected.id} game={selected} preferences={preferences} initialBook={typeof params.book === 'string' ? params.book : undefined}>
      <Suspense fallback={<p role="status">Loading game markets…</p>}><OddsBoardGameSummary game={selected} preferences={preferences} /></Suspense>
    </NflOddsBoardWorkspace></>
  }

  // Stream the authenticated, scoped schedule first. Each board retains its
  // kickoff recheck while its independent data loads behind the boundary.
  return <>{navigation}<Suspense key={[selected.id, sample, mode, params.view, params.book].join(':')}
    fallback={<DataRouteLoading label="game markets" />}>{loadWorkspace()}</Suspense></>

  async function loadWorkspace() {
    // Only the board needs Market Story. Its lightweight timestamp index is
    // fetched by the client after the useful first screen has rendered. The
    // Public, Sportsbooks and Matchup Lab tabs should never wait on an archive.
    const marketPromise = getSidelineOddsBundle(selected)
    const shared = Promise.all([
      marketPromise,
      mode === '' || mode === 'cheatsheets' ? getNflTouchdownFeed(date).then(rows => scope ? rows.filter(row => row.gameId === scope.game) : rows).catch(() => {
        console.error('[the-sideline] initial touchdown feed unavailable')
        return null
      }) : Promise.resolve(null),
      preferencesPromise,
    ])
    if (mode === 'cheatsheets') {
      const [[initialMarket, touchdownFeed], initialLens] = await Promise.all([
        shared,
        getCachedSidelineCheatsheetLens(selected, sample),
      ])
      let market = initialMarket
      let lens = initialLens
      if (beganOpen && !nflPregameOpen(selected)) [market, lens] = await Promise.all([getSidelineOddsBundle(selected), getCachedSidelineCheatsheetLens(selected, sample)])
      return <><NflLastSeen board={market.odds} /><PregameResearchNotice lens={lens} /><LiveNflScorerProvider key={selected.id + sample} gameId={selected.id} events={touchdownFeed?.filter(event => event.gameId === selected.id) ?? null}><SidelineCheatsheets gameId={selected.id} lens={lens} board={market.odds} sampleLabel={nflSampleReference(selected.season, sample).label} isAdmin={gate.isAdmin} /></LiveNflScorerProvider></>
    }
    if (mode === 'public' || mode === 'markets') {
      const [initialMarket, , { preferences }] = await shared
      let market = initialMarket
      const results = mode === 'public' ? await getNflPublicResults(selected, market.odds.bdlGameId).catch(() => null) : null
      if (beganOpen && !nflPregameOpen(selected)) market = await getSidelineOddsBundle(selected)
      return <><SidelineResearchClient
        initialPreferences={preferences} initialBook={typeof params.book==='string'?params.book:undefined} key={selected.id + mode} mode={mode} board={market.odds} teams={[selected.away, selected.home]}
        gameId={selected.id} initialResults={results}
        title={`${selected.away.abbr} @ ${selected.home.abbr} · ${date}`}
        boardHref={`/the-sideline?date=${date}&game=${encodeURIComponent(selected.id)}&sample=${sample}`} /></>
    }
    // Start the board analysis as soon as the roster arrives, even if the
    // weather or touchdown feed is still loading.
    const [[initialMarket, touchdownFeed, { preferences }], { roster, initialLens }, initialWeather, finalResults] = await Promise.all([
      shared,
      marketPromise.then(async ({ odds }) => {
        const roster = [...odds.players, ...(odds.availabilityPlayers ?? [])].map(player => ({
          id: player.gsisId ?? `bdl-${player.id}`,
          bdlId: player.id,
          teamId: player.teamId ?? null,
          team: player.team,
          name: player.name,
          position: player.position,
        }))
        return { roster, initialLens: await getCachedSidelineBoardLens(selected, roster, sample) }
      }),
      mode === '' ? getSidelinePregameWeather(selected) : undefined,
      mode === '' ? readNflVerifiedPlayerResults(selected).catch(() => null) : null,
    ])
    let market = initialMarket
    let lens = initialLens
    let weatherSummary = initialWeather
    if (beganOpen && !nflPregameOpen(selected)) [market, lens, weatherSummary] = await Promise.all([
      getSidelineOddsBundle(selected), getCachedSidelineBoardLens(selected, roster, sample), mode === '' ? getSidelinePregameWeather(selected) : Promise.resolve(undefined),
    ])
    if (mode === 'research') return <><NflLastSeen board={market.odds} /><PregameResearchNotice lens={lens} /><SidelineMatchupLab gameId={selected.id} key={selected.id + sample} lens={lens} board={market.odds} /></>
    return <><PregameResearchNotice lens={lens} /><SidelineBoardClient initialFinalResults={finalResults} initialPreferences={preferences} initialBook={typeof params.book==='string'?params.book:undefined} key={selected.id + sample + (preview ? ':preview:' + (preview.player ?? '') + ':' + (preview.line ?? '') : '') + ':' + (typeof params.view==='string'?params.view:'core')+':'+(typeof params.book==='string'?params.book:'default')} games={games.map(game => game.id === selected.id ? { ...game, weatherSummary } : game)} selectedId={selected.id} sample={sample} lens={lens} odds={packSidelineBoard(market.odds)} gameState={market.gameState} touchdowns={touchdownFeed} timeline={[]} initialView={typeof params.view==='string'?params.view:'core'} initialCapture={requestedCapture} initialPreview={preview} /></>
  }
}
