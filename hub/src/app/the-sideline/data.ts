import { applyNflQuoteScopes, type NflQuoteScope } from '@/lib/nflQuoteScopes'
import 'server-only'

import { unstable_cache } from 'next/cache'
import { createAdminClient } from '@/lib/supabase/admin'
import { withBestBookNfl } from '@/lib/bestbookResearch'
import { nbaSharedCache } from '@/lib/nbaSharedCache'
import { attachNflTdBaselines, type NflTdBaselineRow } from '@/lib/nflMarketArchive'
import { EMPTY_SIDELINE_ODDS, type SidelineOddsBoard } from '@/lib/nflOddsTypes'
import { attachNflPikkitSnapshot, type NflPikkitSnapshot } from '@/lib/nflPikkit'
import { sidelinePublicBoard } from '@/lib/sidelinePublicBoard'
import { attachNflFanduel, loadNflFanduel } from '@/lib/nflFanduel'
import { consistentNflYardageBoard } from '@/lib/nflYardageContracts'
import { BROWSERBASE_SPENDING_PAUSED, NFL_PAUSED_PROJECTION_WRITES_ENABLED, NFL_PAUSED_PROJECTION_ENFORCE_ENABLED, nflLegacyPauseNeedsLastSeen } from '@/lib/browserbaseSpendingPause'
import { createNflPausedProjection, packNflPausedProjection, separateNflOpenings, visibleNflObservedOdds, type NflObservedOdds } from '@/lib/nflPausedProjection'
import { getSidelineLens } from './analysis'
import { getSidelineBoardLens } from './boardAnalysis'
import { defaultNflSample, type NflSample } from '@/lib/nflSample'
import { nflPregameResearch, readNflPregameResearch, NflPregameResearchUnavailable, nflPregameOpen } from '@/lib/nflPregameResearchData'
import { unavailableNflBoardLens, unavailableNflFilmLens } from '@/lib/nflResearchUnavailable'
import { getNflWeather } from '@/lib/nflWeatherServer'
import { enrichSidelineOddsBoards } from './playerIdentity'
import { normalizeNflPlayerName } from '@/lib/nflPlayerName'
import { nflMatchupBoard, nflMatchupTeam } from '@/lib/nflMatchupBoard'
import { filterNflMarkets, nflAvailabilityIsFresh, nflAvailabilityWindowOpen, nflMarketExclusions, withoutNflCurrentMarkets } from '@/lib/nflAvailability'
import { attachNflDesignations } from '@/lib/nflDesignations'
import type { SidelineGame, SidelineRosterPlayer } from './types'
import { scheduledDate, type SidelineScheduleDay } from './scheduleNavigation'
import { getNflBdlDesignations, getNflBdlGame, type NflBdlDesignation } from '@/lib/nflOdds'
import { nflKickoffAt, sidelinePregameCutoff } from './kickoff'
import type { SidelineGameState } from './types'

// Cache current and selected boards separately; never serialize the full archive.
const WEEK_SECONDS = 60 * 60 * 24 * 7

function isPastSlate(date: string) {
  return date < new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' })
}

const resolveGameDate = unstable_cache(async (gameId: string) => {
  const { data } = await createAdminClient().from('nfl_schedule').select('gameday').eq('game_id', gameId).abortSignal(AbortSignal.timeout(10000)).maybeSingle()
  return data?.gameday as string | undefined
}, ['sideline-game-date-v1'], { revalidate: 3600, tags: ['sideline:nfl-schedule'] })

const resolveNextGameDate = unstable_cache(async (today: string) => {
  const { data } = await createAdminClient().from('nfl_schedule').select('gameday').gte('gameday', today).order('gameday').limit(1).abortSignal(AbortSignal.timeout(10000)).maybeSingle()
  return data?.gameday as string | undefined
}, ['sideline-next-game-date-v1'], { revalidate: 300, tags: ['sideline:nfl-schedule'] })

const loadGamesForDate = unstable_cache(async (date: string): Promise<SidelineGame[]> => {
  const admin = createAdminClient()
  const { data: schedule, error } = await admin
    .from('nfl_schedule')
    .select('game_id, season, game_type, week, gameday, gametime, away_team, away_score, home_team, home_score, stadium, roof, surface, temp, wind')
    .eq('gameday', date)
    .order('gametime', { ascending: true })
    .limit(24).abortSignal(AbortSignal.timeout(10000))
  if (error) throw new Error(`NFL schedule unavailable: ${error.message}`)
  if (!schedule?.length) return []

  const abbreviations = Array.from(new Set(schedule.flatMap(game => [game.away_team, game.home_team]).filter(Boolean)))
  const { data: teams, error: teamsError } = await admin
    .from('nfl_teams')
    .select('team_abbr, team_name, team_color, team_color2, team_logo_espn')
    .in('team_abbr', abbreviations).abortSignal(AbortSignal.timeout(10000))
  if (teamsError) throw new Error(`NFL teams unavailable: ${teamsError.message}`)
  const teamByAbbr = new Map((teams ?? []).map(team => [team.team_abbr, team]))
  const team = (abbr: string) => {
    const found = teamByAbbr.get(abbr)
    return { abbr, name: found?.team_name ?? abbr, color: found?.team_color ?? '#1b2430', color2: found?.team_color2 ?? null, logo: found?.team_logo_espn ?? null }
  }
  return schedule.map(game => ({
    id: game.game_id,
    season: game.season,
    week: game.week,
    gameType: game.game_type,
    gameday: game.gameday,
    gametime: game.gametime,
    stadium: game.stadium,
    roof: game.roof,
    surface: game.surface,
    temp: game.temp,
    wind: game.wind,
    awayScore: game.away_score,
    homeScore: game.home_score,
    away: team(game.away_team),
    home: team(game.home_team),
  }))
}, ['sideline-games-date-v2'], { revalidate: 300, tags: ['sideline:nfl-schedule'] })

const loadScheduleDays = unstable_cache(async (year: number): Promise<SidelineScheduleDay[]> => {
  const { data, error } = await createAdminClient().from('nfl_schedule')
    .select('gameday,season,week,game_type').gte('season', year - 1).lte('season', year)
    .order('gameday').limit(1000).abortSignal(AbortSignal.timeout(10000))
  if (error) throw new Error(`NFL calendar unavailable: ${error.message}`)
  return [...new Map((data ?? []).filter(row => row.gameday).map(row => [row.gameday, {
    date: row.gameday, season: row.season, week: row.week, gameType: row.game_type,
  }])).values()]
}, ['sideline-calendar-v1'], { revalidate: 300, tags: ['sideline:nfl-schedule'] })

export async function getSidelineGames(requestedDate?: string, requestedGame?: string) {
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' })
  const requested = (requestedGame ? await resolveGameDate(requestedGame) : undefined)
    ?? (requestedDate && /^\d{4}-\d{2}-\d{2}$/.test(requestedDate) && Number.isFinite(Date.parse(requestedDate)) ? requestedDate : undefined)
    ?? await resolveNextGameDate(today)
    ?? today
  const days = await loadScheduleDays(Number(requested.slice(0, 4)))
  const date = scheduledDate(days, requested) ?? requested
  return { games: await loadGamesForDate(date), date, days }
}

async function loadCurrentBoardRaw(gameId: string): Promise<SidelineOddsBoard> {
  const { data, error } = await createAdminClient().from('nfl_odds_current').select('board,captured_at').eq('game_id', gameId).abortSignal(AbortSignal.timeout(10000)).maybeSingle()
  if (error) throw new Error(`NFL current odds unavailable: ${error.message}`)
  return data?.board
    ? { ...(data.board as SidelineOddsBoard), capturedAt: data.captured_at, source: 'snapshot' }
    : EMPTY_SIDELINE_ODDS
}
const loadCurrentBoardRecent = unstable_cache(loadCurrentBoardRaw, ['sideline-current-odds-recent-v3'], { revalidate: 20, tags: ['sideline:nfl-odds'] })
const loadCurrentBoardHistorical = unstable_cache(loadCurrentBoardRaw, ['sideline-current-odds-historical-v3'], { revalidate: WEEK_SECONDS, tags: ['sideline:nfl-odds'] })

async function loadTdBaselinesRaw(date: string): Promise<NflTdBaselineRow[]> {
  const rows: NflTdBaselineRow[] = []
  // Bound the whole paginated load below the shared 55-second refresh lease.
  const deadline = Date.now() + 40_000
  for (let offset = 0; offset < 50000; offset += 500) {
    const remaining = deadline - Date.now()
    if (remaining <= 0) throw new Error('NFL TD baseline paging timed out')
    const { data, error } = await createAdminClient()
      .from('nfl_td_baseline_daily')
      .select('slate_date,player_id,player_name,team_abbr,vendor,prop_type,average_odds,average_implied_probability,sample_games,first_sample_date,through_date')
      .eq('slate_date', date).order('player_id').order('vendor').order('prop_type')
      .range(offset, offset + 499).abortSignal(AbortSignal.timeout(Math.min(10000, remaining)))
    if (error) throw new Error(`NFL TD baselines unavailable: ${error.message}`)
    if (Date.now() >= deadline) throw new Error('NFL TD baseline paging timed out')
    rows.push(...((data ?? []) as NflTdBaselineRow[]))
    if ((data?.length ?? 0) < 500) return rows
  }
  throw new Error('NFL TD baseline paging bound exceeded')
}
async function loadSharedTdBaselines(date: string, ttl: number) {
  // Next bypasses nested unstable_cache reads. Use the existing service-only
  // shared lease so every matchup/instance uses one complete date observation.
  // Failed pages never replace the payload; a stale fallback keeps its original
  // fetched_at and is bounded to five minutes beyond the requested TTL.
  return (await nbaSharedCache(`nfl:td-baselines:v1:${date}`, ttl, 300, () => loadTdBaselinesRaw(date))).value
}
const loadTdBaselinesRecent = (date: string) => loadSharedTdBaselines(date, 300)
const loadTdBaselinesHistorical = (date: string) => loadSharedTdBaselines(date, WEEK_SECONDS)

async function loadPikkitCurrentRaw(gameId: string): Promise<NflPikkitSnapshot | null> {
  const { data, error } = await createAdminClient().from('nfl_pikkit_picks_current').select('snapshot').eq('game_id', gameId).abortSignal(AbortSignal.timeout(10000)).maybeSingle()
  if (error) {
    if (error.code === '42P01') return null
    throw new Error(`NFL public picks unavailable: ${error.message}`)
  }
  return data?.snapshot as NflPikkitSnapshot | null
}
const loadPikkitCurrentRecent = unstable_cache(loadPikkitCurrentRaw, ['sideline-pikkit-current-recent-v1'], { revalidate: 30, tags: ['sideline:nfl-picks'] })
const loadPikkitCurrentHistorical = unstable_cache(loadPikkitCurrentRaw, ['sideline-pikkit-current-historical-v1'], { revalidate: WEEK_SECONDS, tags: ['sideline:nfl-picks'] })

// The timeline includes pick-only changes, not just odds changes.
export const getSidelineTimeline = unstable_cache(async (game: SidelineGame): Promise<string[]> => {
  const admin = createAdminClient()
  const times = new Set<string>()
  const cutoff = sidelinePregameCutoff(game)
  for (const table of ['nfl_odds_snapshot_history', 'nfl_pikkit_picks_snapshot_history', 'nfl_fanduel_capture_history']) {
    for (let offset = 0; ; offset += 1000) {
      let query = admin.from(table).select('captured_at').eq('game_id', game.id)
      if (cutoff) query = query.lt('captured_at', cutoff)
      const { data, error } = await query.order('captured_at').range(offset, offset + 999)
        .abortSignal(AbortSignal.timeout(10000))
      if (error) throw new Error('NFL timeline unavailable')
      for (const row of data ?? []) times.add(new Date(row.captured_at).toISOString())
      if ((data?.length ?? 0) < 1000) break
    }
  }
  return [...times].sort()
}, ['sideline-timeline-index-v2-pregame'], { revalidate: 20, tags: ['sideline:nfl-odds', 'sideline:nfl-picks'] })

const loadGameState = unstable_cache(async (bdlGameId: number): Promise<SidelineGameState | null> => {
  try {
    const game = await getNflBdlGame(bdlGameId)
    return {
      status: game.status ?? 'Scheduled',
      statusState: game.status_state ?? 'unknown',
      awayScore: game.visitor_team_score ?? null,
      homeScore: game.home_team_score ?? null,
      awayByPeriod: [game.visitor_team_q1, game.visitor_team_q2, game.visitor_team_q3, game.visitor_team_q4, game.visitor_team_ot].map(value => value ?? null),
      homeByPeriod: [game.home_team_q1, game.home_team_q2, game.home_team_q3, game.home_team_q4, game.home_team_ot].map(value => value ?? null),
      summary: game.summary ?? null,
    }
  } catch {
    return null
  }
}, ['sideline-bdl-game-state-v1'], { revalidate: 15, tags: ['sideline:nfl-live'] })

const loadDesignations = unstable_cache(async (season: number, week: number, gameType: string, bdlGameId: number, teamIds: number[]) => {
  const phase = gameType === 'PRE' ? 1 : gameType === 'REG' ? 2 : 3
  try {
    const rows = (await getNflBdlDesignations(season, week, teamIds, phase)).filter(row => row.game_id === bdlGameId)
    if (!rows.length) throw new NflPregameResearchUnavailable()
    return { rows, observedAt: new Date().toISOString() }
  } catch {
    // Keep the last verified board through a designation outage. Saving a new
    // board without that evidence could restore previously withdrawn odds.
    throw new NflPregameResearchUnavailable()
  }
}, ['sideline-bdl-designations-v4'], { revalidate: 15, tags: ['sideline:nfl-live'] })

// Observed on the Chargers' game-specific report while the provider still
// listed Thompson as Doubtful: https://www.chargers.com/team/injury-report/
const thompsonOutObservedAt = '2026-11-16T15:32:30.394Z'

function attachDesignations(board: SidelineOddsBoard, rows: NflBdlDesignation[], gameId: string, observedAt?: string) {
  board = { ...attachNflDesignations(board, rows), availabilityObservedAt: observedAt }
  const hasClubReport = gameId === '2026_10_LAC_BAL' && Date.now() >= Date.parse(thompsonOutObservedAt)
  if (!rows.length && !hasClubReport) return board
  const byPlayer = new Map(rows.map(row => [row.player.id, row]))
  return {
    ...board,
    players: board.players.map(player => {
      const exact = byPlayer.get(player.id)
      const team = nflMatchupTeam(player.team)
      const matches = rows.filter(row => nflMatchupTeam(row.team.abbreviation) === team
        && normalizeNflPlayerName(row.player.first_name + ' ' + row.player.last_name) === normalizeNflPlayerName(player.name))
      const row = exact && nflMatchupTeam(exact.team.abbreviation) === team ? exact : matches.length === 1 ? matches[0] : null
      if (hasClubReport && team === 'LAC' && player.id === 33934684 && player.gsisId === '00-0041550' && row?.active !== true) {
        return { ...player, availability: {
          gameStatus: 'out', injury: 'Hamstring', active: null, starter: null, didNotPlay: null, updatedAt: thompsonOutObservedAt,
        } }
      }
      if (!row) return player
      return { ...player, availability: {
        gameStatus: row.game_status ?? null,
        injury: row.injury ?? null,
        active: row.active ?? null,
        starter: row.starter ?? null,
        didNotPlay: row.did_not_play ?? null,
        updatedAt: row.updated_at ?? null,
      } }
    }),
  }
}

export function storedGameState(game: SidelineGame): SidelineGameState | null {
  if (game.awayScore == null || game.homeScore == null) return null
  return { status: 'Final', statusState: 'final', awayScore: game.awayScore, homeScore: game.homeScore, awayByPeriod: [], homeByPeriod: [], summary: null }
}

const loadEnrichedPregameOdds = unstable_cache(async (game: SidelineGame) => {
  if (NFL_PAUSED_PROJECTION_WRITES_ENABLED !== NFL_PAUSED_PROJECTION_ENFORCE_ENABLED) throw new Error('NFL projection rollout configuration mismatch')
  const historical = isPastSlate(game.gameday)
  const [current, baselines, picks, supplement] = await Promise.all([
    (historical ? loadCurrentBoardHistorical : loadCurrentBoardRecent)(game.id),
    (historical ? loadTdBaselinesHistorical : loadTdBaselinesRecent)(game.gameday),
    (historical ? loadPikkitCurrentHistorical : loadPikkitCurrentRecent)(game.id),
    loadNflFanduel(game.id),
  ])
  // Save the complete original observation. When the direct browser source is
  // paused, capture a compact projection of the current feed alongside it.
  // Both boards share the same batched identity lookup and designation read.
  const paused = BROWSERBASE_SPENDING_PAUSED
  const merged = attachNflFanduel(current, supplement)
  const selected = NFL_PAUSED_PROJECTION_WRITES_ENABLED ? separateNflOpenings(paused && supplement ? attachNflFanduel(current, null) : merged) : null
  const inputs = [attachNflTdBaselines(merged, baselines)]
  if (selected && (paused && supplement || selected.openingOnly)) inputs.push(attachNflTdBaselines(selected, baselines))
  const [identified, identifiedCurrent] = await enrichSidelineOddsBoards(game, inputs)
  const liveBoard = sidelinePublicBoard(nflMatchupBoard(attachNflPikkitSnapshot(identified, picks), game.away.abbr, game.home.abbr))
  const report = liveBoard.bdlGameId ? await loadDesignations(game.season, game.week, game.gameType, liveBoard.bdlGameId, liveBoard.players.flatMap(player => player.teamId ? [player.teamId] : [])) : null
  const original = sidelinePublicBoard(attachDesignations(liveBoard, report?.rows ?? [], game.id, report?.observedAt))
  const currentBoard = identifiedCurrent ? sidelinePublicBoard(attachDesignations(nflMatchupBoard(attachNflPikkitSnapshot(identifiedCurrent, picks), game.away.abbr, game.home.abbr), report?.rows ?? [], game.id, report?.observedAt)) : original
  // An empty marker when unpaused also records that decision at capture time.
  const value: NflObservedOdds = NFL_PAUSED_PROJECTION_WRITES_ENABLED
    ? { ...original, pausedProjection: packNflPausedProjection(createNflPausedProjection(original, currentBoard, game.id)) }
    : original
  if (value.status !== 'ready' || !value.players.length) throw new NflPregameResearchUnavailable()
  return { value, observedAt: new Date().toISOString() }
}, [`sideline-enriched-pregame-v7-paused-${NFL_PAUSED_PROJECTION_WRITES_ENABLED ? 'writer' : 'reader'}`], { revalidate: 15, tags: ['sideline:nfl-odds', 'sideline:nfl-picks', 'sideline:nfl-live'] })

// The boundary check must run outside Next's cache: a cached pregame response
// cannot substitute for another process's final snapshot after kickoff.
export async function getSidelineOddsBundle(game: SidelineGame, bestbookScope?:NflQuoteScope|NflQuoteScope[], purpose: 'matchup' | 'odds-board' = 'matchup') {
  const beganOpen = nflPregameOpen(game)
  let odds: NflObservedOdds, cutoff = nflKickoffAt(game)?.getTime() ?? NaN
  try { const result = await nflPregameResearch(game, 'odds:v1', () => loadEnrichedPregameOdds(game)); odds = result.value; cutoff = Date.parse(result.cutoffAt) }
  catch (error) {
    if (!(error instanceof NflPregameResearchUnavailable)) throw error
    const cutoff = sidelinePregameCutoff(game)
    const original = cutoff ? await getSidelineCapture(game, cutoff) : null
    odds = original?.board ?? { ...EMPTY_SIDELINE_ODDS, status: nflPregameOpen(game) ? 'not-posted' : 'unavailable' }
  }
  // Score/results are intentionally live and are never research rank inputs.
  // The date-wide Odds Board verifies results and kickoff independently.
  // Never wait on a separate live score request just for its player roster.
  const gameState = storedGameState(game) ?? (purpose === 'matchup' && odds.bdlGameId ? await loadGameState(odds.bdlGameId) : null)
  if (beganOpen && !nflPregameOpen(game)) {
    const final = await readNflPregameResearch<SidelineOddsBoard>(game, 'odds:v1')
    const original = final ? null : await getSidelineCapture(game, sidelinePregameCutoff(game)!)
    odds = final?.value ?? original?.board ?? { ...EMPTY_SIDELINE_ODDS, status: 'unavailable' }
    if (final) cutoff = Date.parse(final.cutoffAt)
  }
  // A legacy snapshot's interpretation must not change at kickoff or when
  // browser access is later resumed. Unknown cutoffs fail closed.
  // Reader-first deployment understands already marked archives, but keeps
  // unmarked behavior unchanged until old workers have drained.
  const visible = !NFL_PAUSED_PROJECTION_ENFORCE_ENABLED && !odds.pausedProjection
    ? odds : visibleNflObservedOdds(odds, game.id, nflLegacyPauseNeedsLastSeen(cutoff))
  const started = gameState?.statusState === 'in_progress' || gameState?.statusState === 'final'
  const availabilityNow = Date.now()
  const availabilityOpen = nflAvailabilityWindowOpen({ scheduledOpen: nflPregameOpen(game), cutoffAt: cutoff, started }, availabilityNow)
  // The roster-only path cannot grant an actionable pick window.
  const pickCutoff = purpose === 'matchup' && availabilityOpen && Number.isFinite(cutoff) ? cutoff : null
  const additional=Number.isFinite(cutoff)?await applyNflQuoteScopes(visible,bestbookScope,(base,scope)=>withBestBookNfl(game,base,new Date(cutoff).toISOString(),scope)):visible
  const eligible = { ...filterNflMarkets(consistentNflYardageBoard(additional), nflMarketExclusions([...(odds.availabilityPlayers??[]),...odds.players], game.season)),
    ...(Number.isFinite(cutoff) ? { availabilityCutoffAt: new Date(cutoff).toISOString() } : {}) }
  const stale = availabilityOpen && !nflAvailabilityIsFresh(odds, availabilityNow)
  return { odds: stale ? withoutNflCurrentMarkets(eligible) : eligible, gameState, pickCutoff: stale ? null : pickCutoff }
}

export const getSidelineCapture = unstable_cache(async (game: SidelineGame, requestedCapture: string) => {
  const admin = createAdminClient()
  const kickoff = nflKickoffAt(game)?.toISOString()
  const capturedAt = kickoff && Date.parse(requestedCapture) >= Date.parse(kickoff) ? new Date(Date.parse(kickoff) - 1).toISOString() : requestedCapture
  const [oddsResult, picksResult, supplement] = await Promise.all([
    admin.from('nfl_odds_snapshot_history').select('board,captured_at')
      .eq('game_id', game.id).lte('captured_at', capturedAt).order('captured_at', { ascending: false })
      .limit(1).abortSignal(AbortSignal.timeout(10000)).maybeSingle(),
    admin.from('nfl_pikkit_picks_snapshot_history').select('snapshot,captured_at')
      .eq('game_id', game.id).lte('captured_at', capturedAt).order('captured_at', { ascending: false })
      .limit(1).abortSignal(AbortSignal.timeout(10000)).maybeSingle(),
    loadNflFanduel(game.id, capturedAt),
  ])
  if (oddsResult.error || picksResult.error) throw new Error('NFL capture unavailable')
  if (!oddsResult.data) return null
  const raw = { ...(oddsResult.data.board as SidelineOddsBoard), capturedAt: oddsResult.data.captured_at, source: 'snapshot' as const }
  // Older frames carry only the identity observed at capture. The matchup
  // filter quarantines unrelated teams without assigning a later roster.
  const original = attachNflFanduel(raw, supplement)
  const picks = picksResult.data ? { ...(picksResult.data.snapshot as NflPikkitSnapshot), capturedAt: picksResult.data.captured_at } : null
  const historical = sidelinePublicBoard(nflMatchupBoard(attachNflPikkitSnapshot(original, picks), game.away.abbr, game.home.abbr))
  return { capturedAt, board: NFL_PAUSED_PROJECTION_ENFORCE_ENABLED ? { ...historical, legacyUnverified: true } : historical }
}, ['sideline-selected-capture-v8-original-research'], { revalidate: 3600, tags: ['sideline:nfl-odds', 'sideline:nfl-picks'] })

export async function getSidelineMarketCapture(game: SidelineGame, requestedCapture: string) {
  const [frame, research] = await Promise.all([
    getSidelineCapture(game, requestedCapture),
    readNflPregameResearch<SidelineOddsBoard>(game, 'odds:v1'),
  ])
  if (!frame) return null
  const evidence = research?.value ?? frame.board
  return { ...frame, board: filterNflMarkets(consistentNflYardageBoard(frame.board), nflMarketExclusions(evidence.players, game.season)) }
}

const loadPregameBoardLens = unstable_cache(
  async (game: SidelineGame, roster: SidelineRosterPlayer[], sample: NflSample) => {
    const value = await getSidelineBoardLens(game, roster, sample)
    if (value.status !== 'calculated') throw new NflPregameResearchUnavailable()
    return { value, observedAt: new Date().toISOString() }
  },
  ['sideline-board-lens-v12-original-observation'],
  { revalidate: 3600, tags: ['sideline:nfl-data'] },
)

const loadPregameFilmLens = unstable_cache(
  async (game: SidelineGame, sample: NflSample, history: boolean) => {
    const value = await getSidelineLens(game, history, sample)
    if (value.status !== 'calculated') throw new NflPregameResearchUnavailable()
    return { value, observedAt: new Date().toISOString() }
  },
  ['sideline-film-lens-v6-original-observation'],
  { revalidate: 3600, tags: ['sideline:nfl-data'] },
)

export async function getCachedSidelineBoardLens(game: SidelineGame, roster: SidelineRosterPlayer[], sample: NflSample = 'previous') {
  try { return (await nflPregameResearch(game, `board-lens:${sample}`, () => loadPregameBoardLens(game, roster, sample))).value }
  catch (error) { if (error instanceof NflPregameResearchUnavailable) return unavailableNflBoardLens(game, sample); throw error }
}
export async function getCachedSidelineLens(game: SidelineGame) {
  return getFrozenFilmLens(game, defaultNflSample(game), true)
}
export async function getCachedSidelineCheatsheetLens(game: SidelineGame, sample: NflSample) {
  return getFrozenFilmLens(game, sample, false)
}
async function getFrozenFilmLens(game: SidelineGame, sample: NflSample, history: boolean) {
  try { return (await nflPregameResearch(game, `${history ? 'film' : 'cheatsheet'}-lens:${sample}`, () => loadPregameFilmLens(game, sample, history))).value }
  catch (error) { if (error instanceof NflPregameResearchUnavailable) return unavailableNflFilmLens(game, sample); throw error }
}

export async function getSidelinePregameWeather(game: SidelineGame) {
  try { return (await nflPregameResearch(game, 'weather:v1', async () => ({ value: { summary: await getNflWeather(game) }, observedAt: new Date().toISOString() }))).value.summary }
  catch (error) { if (error instanceof NflPregameResearchUnavailable) return undefined; throw error }
}
