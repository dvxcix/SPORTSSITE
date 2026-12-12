'use client'

import { Pressable } from '@/components/ui/Pressable'
import { SPORTSBOOKS } from '@/lib/sportsbooks'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams, useRouter, usePathname } from 'next/navigation'
import { ChevronDown } from 'lucide-react'
import { PlayerLink } from '@/components/players/PlayerPageClient'
import { TeamLogo } from '@/components/sports/PlayerAvatar'
import { PickBadge, BookBadges, oStr } from '@/components/shared/OddsBadges'
import { BookLogo } from '@/components/BookLogo'
import { WatchlistStarButton } from '@/components/shared/WatchlistStarButton'
import { normName, resolveNameEntry } from '@slipsurge/core/nameNorm'
import { getTeamLogoUrl } from '@slipsurge/core/mlbTeamColors'
import { PageState } from '@/components/layout/PageState'
import controls from '@/components/product/ResearchControls.module.css'
import { compareMlbPublicRows, type MlbPublicMovement, type MlbPublicSort } from '@/lib/mlbPublicMovement'

// Every book we actually store odds under (see BookLogo.tsx) — every
// category shows whichever of these actually have a real price for that
// specific player/line rather than being artificially capped to FanDuel;
// confirmed live that most markets here (TB, RBI, Hits, etc.) commonly
// carry 4-5 real books, not just one.
const ALL_BOOKS = SPORTSBOOKS.map(book=>book.key)

// Every prop category we track odds AND community Pikkit picks for —
// anything else (walks, strikeouts, runs) has one or the other but not
// both, so it's left out rather than showing a leaderboard with no real
// odds attached to it. `propsKey` indexes into each lineup player's `.props`
// BDLPropMap object (see balldontlie.ts); `communityProp` is the exact
// prop_type string api/admin/pikkit-import/route.ts's MARKET_MAP writes.
// `books` mirrors BatterCostClient's own MARKET_BOOKS — fhr/sa are the only
// two markets BDL gives multiple books for, everything else is FanDuel-only.
type CategoryKey = 'hr' | 'hits' | 'singles' | 'doubles' | 'triples' | 'stolen_bases' | 'tb' | 'rbi' | 'hrr'
// A graduated line — TB and RBI each have multiple real pregame lines
// (2+/3+/4+/5+ TB, 1+/2+/3+ RBI, see BDLPropMap in balldontlie.ts) beyond
// the single base propsKey this card's primary badge already shows.
// `threshold` is the real stat count needed to clear it, matched against
// the game's real outcome (fetchBoxscoreOutcomes) — not just whichever one
// line Pikkit happens to track picks for.
type LadderRung = { propsKey: string; threshold: number; label: string }
// outcomeKey indexes into each game's real per-player outcome object (see
// fetchBoxscoreOutcomes in dugout/data/route.ts: h/hr/doubles/triples/
// singles/sb/tb/rbi/hrr). gradeType 'binary' just checks >=1 (did they
// record it at all); 'count' heatmaps the real quantity — rbi/tb/hrr are
// all genuinely accumulative stats, not yes/no. `ladder` is only set for
// TB/RBI (multiple distinct pregame lines); `dynamicLine` is only set for
// HRR, which only ever has ONE real line per player/book — its actual
// numeric threshold lives in props.hrr_line, not a fixed ladder.
type CategoryDef = {
  key: CategoryKey; label: string; short: string; communityProp: string; propsKey: string; books: string[]
  outcomeKey: string; gradeType: 'binary' | 'count'; ladder?: LadderRung[]; dynamicLine?: boolean
}
const CATEGORIES: CategoryDef[] = [
  { key: 'hr', label: 'Home Run', short: 'HR', communityProp: 'home_runs', propsKey: 'sa', books: ALL_BOOKS, outcomeKey: 'hr', gradeType: 'binary' },
  { key: 'hits', label: 'To Record a Hit', short: 'Hits', communityProp: 'hits', propsKey: 'hits', books: ALL_BOOKS, outcomeKey: 'h', gradeType: 'binary' },
  { key: 'singles', label: 'Singles', short: '1B', communityProp: 'singles', propsKey: 'singles', books: ALL_BOOKS, outcomeKey: 'singles', gradeType: 'binary' },
  { key: 'doubles', label: 'Doubles', short: '2B', communityProp: 'doubles', propsKey: 'doubles', books: ALL_BOOKS, outcomeKey: 'doubles', gradeType: 'binary' },
  { key: 'triples', label: 'Triples', short: '3B', communityProp: 'triples', propsKey: 'triples', books: ALL_BOOKS, outcomeKey: 'triples', gradeType: 'binary' },
  { key: 'stolen_bases', label: 'Stolen Base', short: 'SB', communityProp: 'stolen_bases', propsKey: 'stolen_bases', books: ALL_BOOKS, outcomeKey: 'sb', gradeType: 'binary' },
  {
    key: 'tb', label: 'Total Bases', short: 'TB', communityProp: 'bases', propsKey: 'tb', books: ALL_BOOKS, outcomeKey: 'tb', gradeType: 'count',
    ladder: [
      { propsKey: 'tb', threshold: 2, label: '2+' },
      { propsKey: 'tb3', threshold: 3, label: '3+' },
      { propsKey: 'tb4', threshold: 4, label: '4+' },
      { propsKey: 'tb5', threshold: 5, label: '5+' },
    ],
  },
  {
    key: 'rbi', label: 'RBI', short: 'RBI', communityProp: 'rbi', propsKey: 'rbi', books: ALL_BOOKS, outcomeKey: 'rbi', gradeType: 'count',
    ladder: [
      { propsKey: 'rbi', threshold: 1, label: '1+' },
      { propsKey: 'rbi2', threshold: 2, label: '2+' },
      { propsKey: 'rbi3', threshold: 3, label: '3+' },
    ],
  },
  { key: 'hrr', label: 'Hits + Runs + RBIs', short: 'HRR', communityProp: 'hits_runs_rbi', propsKey: 'hrr', books: ALL_BOOKS, outcomeKey: 'hrr', gradeType: 'count', dynamicLine: true },
]

// TB/RBI: every offered rung the real outcome actually cleared, each with
// every book's own real odds for that specific rung. HRR: only ever has
// ONE line per book (its numeric threshold varies by player AND by book —
// FanDuel might post "2+" while DraftKings posts "3+" for the same guy),
// so books are grouped by their actual threshold first, and each distinct
// cleared threshold becomes its own line with just the books that posted it.
type HitLine = { label: string; prices: any }
function computeHitLines(cat: CategoryDef, props: any, outcome: any | null): HitLine[] {
  if (!outcome) return []
  const value: number = outcome[cat.outcomeKey] ?? 0
  if (cat.ladder) {
    return cat.ladder
      .filter(rung => value >= rung.threshold && cat.books.some(b => props?.[rung.propsKey]?.[b] != null))
      .map(rung => ({ label: rung.label, prices: props?.[rung.propsKey] }))
  }
  if (cat.dynamicLine) {
    // A real line always sits at X.5 (no pushes) — line=1.5 means "2+",
    // line=2.5 means "3+", so the label the user actually bet on is the
    // next whole number up, and clearing it means the outcome reached that.
    const byThreshold: Record<number, Record<string, number>> = {}
    for (const book of cat.books) {
      const price = props?.[cat.propsKey]?.[book]
      if (price == null) continue
      const line = props?.hrr_line?.[book]
      const threshold = typeof line === 'number' ? Math.ceil(line) : 1
      ;(byThreshold[threshold] ??= {})[book] = price
    }
    return Object.entries(byThreshold)
      .map(([threshold, prices]) => [Number(threshold), prices] as const)
      .filter(([threshold]) => value >= threshold)
      .sort((a, b) => a[0] - b[0])
      .map(([threshold, prices]) => ({ label: `${threshold}+`, prices }))
  }
  return []
}

// Only graded once a game is actually underway — a game still in Preview
// has no real outcome yet, so every card stays neutral rather than red.
// Live games grade exactly like Final ones (the box score just keeps
// updating), which is what makes this update in real time as it happens.
// A postponed/cancelled game reports abstractGameState 'Final' from MLB
// with no distinction from a real completed game (confirmed live) — void
// takes priority over everything else so those players show a neutral
// "did not play" marker instead of red/0 against a game that never happened.
type Grade = { bg: string; border: string; text: string; checkmark: boolean; value: number; isVoid?: boolean; pending?: boolean }
// A live game's real outcome only ever grows — "0 so far" while it's still
// in progress means "hasn't happened YET", not "didn't happen", since the
// player can still come up again. Reported live: cards were showing solid
// red the moment a game went Live for anyone who simply hadn't had their
// at-bat yet, indistinguishable from a real, final 0 — misleadingly making
// it look like the miss was already locked in mid-game. Red now only
// applies once the game is actually Final; a live game with no result yet
// gets a neutral "still live" tone instead. A real positive result (green,
// or the count heatmap's yellow/green) still applies immediately and stays
// as soon as it happens, live or final — only the negative/zero case needed
// to wait for the final verdict.
function gradeRow(cat: CategoryDef, gameStatus: string, outcome: any | null, isVoid?: boolean): Grade | null {
  if (isVoid) return { bg: 'rgba(120,130,140,0.10)', border: 'var(--border-3)', text: 'var(--text-3)', checkmark: false, value: 0, isVoid: true }
  if (gameStatus !== 'Live' && gameStatus !== 'Final') return null
  if (!outcome) return null
  const value: number = outcome[cat.outcomeKey] ?? 0
  const pendingGrade: Grade = { bg: 'rgba(148,163,184,0.08)', border: 'rgba(148,163,184,0.3)', text: 'var(--text-3)', checkmark: false, value, pending: true }

  if (cat.gradeType === 'binary') {
    if (value >= 1) return { bg: 'rgba(180,255,77,0.16)', border: 'rgba(180,255,77,0.55)', text: 'var(--accent)', checkmark: true, value }
    if (gameStatus !== 'Final') return pendingGrade
    return { bg: 'rgba(239,68,68,0.10)', border: 'rgba(239,68,68,0.35)', text: '#ef4444', checkmark: false, value }
  }
  // Count heatmap: 0 red, 1 yellow, 2+ green — brighter/greener the higher
  // it goes, brightest at 4+.
  if (value <= 0) return gameStatus === 'Final'
    ? { bg: 'rgba(239,68,68,0.10)', border: 'rgba(239,68,68,0.35)', text: '#ef4444', checkmark: false, value }
    : pendingGrade
  if (value === 1) return { bg: 'rgba(234,179,8,0.14)', border: 'rgba(234,179,8,0.45)', text: '#eab308', checkmark: false, value }
  if (value === 2) return { bg: 'rgba(163,230,53,0.14)', border: 'rgba(163,230,53,0.4)', text: '#a3e635', checkmark: false, value }
  if (value === 3) return { bg: 'rgba(180,255,77,0.20)', border: 'rgba(180,255,77,0.5)', text: 'var(--accent)', checkmark: false, value }
  return { bg: 'rgba(180,255,77,0.30)', border: 'var(--accent)', text: 'var(--accent)', checkmark: false, value }
}

type GameOption = { gameKey: string; awayAbbr: string; homeAbbr: string; gameDate: string | null }
type PublicRow = {
  mlb_id: number; name: string; team: string; position: string | null; bats: string | null
  gameKey: string; gamePk: string | null; gameDate: string | null
  picks: number; movement: MlbPublicMovement | null; prices: any; gameStatus: string; isVoid: boolean; outcome: any | null; hitLines: HitLine[]
}

// One cleared threshold's real odds — "2+ +150", "4+ +500", etc. Multiple
// of these render side by side when a player cleared more than one offered
// line (e.g. 6 total bases clears the 2+, 3+, 4+, AND 5+ lines at once).
function HitLineChip({ hl, books }: { hl: HitLine; books: string[] }) {
  const entries = books.map(b => [b, hl.prices?.[b]] as const).filter((e): e is [string, number] => e[1] != null)
  if (!entries.length) return null
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 6, padding: '3px 8px', borderRadius: 6,
      background: 'rgba(180,255,77,0.12)', border: '1px solid rgba(180,255,77,0.35)', fontSize: 12, fontWeight: 700,
    }}>
      <span style={{ color: 'var(--accent)' }}>{hl.label}</span>
      <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
        {entries.map(([book, v]) => (
          <span key={book} style={{ display: 'inline-flex', alignItems: 'center', gap: 3, color: 'var(--text-2)' }}>
            <BookLogo vendor={book} size={12} />{oStr(v)}
          </span>
        ))}
      </div>
    </div>
  )
}

function GameSelector({ games, value, onChange }: { games: GameOption[]; value: string; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [])

  const selected = games.find(g => g.gameKey === value)
  const timeStr = (iso: string | null) => iso ? new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : ''

  return (
    <div ref={ref} className={controls.selectWrap}>
      <Pressable
        type="button"
        onClick={() => setOpen(o => !o)}
        className={controls.selectButton}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label="Choose a game"
      >
        {selected ? (
          <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <TeamLogo logo={getTeamLogoUrl(selected.awayAbbr)} name={selected.awayAbbr} size={22} />
            <span style={{ color: 'var(--text-3)', fontSize: 12, fontWeight: 700 }}>@</span>
            <TeamLogo logo={getTeamLogoUrl(selected.homeAbbr)} name={selected.homeAbbr} size={22} />
            <span style={{ marginLeft: 4, color: 'var(--text-3)', fontSize: 12, fontWeight: 700 }}>{timeStr(selected.gameDate)}</span>
          </span>
        ) : (
          <span>All Games</span>
        )}
        <ChevronDown size={14} style={{ marginLeft: 'auto', color: 'var(--text-3)' }} />
      </Pressable>
      {open && (
        <div className={controls.menu} role="listbox">
          <Pressable
            type="button"
            onClick={() => { onChange('all'); setOpen(false) }}
            className={`${controls.menuItem} ${value === 'all' ? controls.menuItemActive : ''}`}
            role="option"
            aria-selected={value === 'all'}
          >
            All Games
          </Pressable>
          {games.map(g => (
            <Pressable
              type="button"
              key={g.gameKey}
              onClick={() => { onChange(g.gameKey); setOpen(false) }}
              className={`${controls.menuItem} ${value === g.gameKey ? controls.menuItemActive : ''}`}
              role="option"
              aria-selected={value === g.gameKey}
            >
              <TeamLogo logo={getTeamLogoUrl(g.awayAbbr)} name={g.awayAbbr} size={22} />
              <span style={{ color: 'var(--text-3)', fontSize: 12, fontWeight: 700 }}>@</span>
              <TeamLogo logo={getTeamLogoUrl(g.homeAbbr)} name={g.homeAbbr} size={22} />
              <span style={{ marginLeft: 4, color: 'var(--text-2)', fontSize: 12, fontWeight: 700 }}>{timeStr(g.gameDate)}</span>
            </Pressable>
          ))}
        </div>
      )}
    </div>
  )
}

export function ThePublicClient({ date }: { date: string }) {
  const [data, setData] = useState<any>(null)
  const [error, setError] = useState<string | null>(null)

  // Reported live (same fix as Dugout/Slate Breakdown/Synergy): refreshing
  // always lost whichever category/game tab you'd picked, landing back on
  // HR/All Games. Restored from the URL on mount, kept in sync on every
  // change so a refresh (or a copied link) lands back exactly here.
  const searchParams = useSearchParams()
  const router = useRouter()
  const pathname = usePathname()
  const [activeCategory, setActiveCategoryState] = useState<CategoryKey>(() => {
    const v = searchParams.get('cat')
    return (CATEGORIES.some(c => c.key === v) ? v : 'hr') as CategoryKey
  })
  const [activeGame, setActiveGameState] = useState<string>(() => searchParams.get('game') ?? 'all')
  const [sort, setSort] = useState<MlbPublicSort>(() => {
    const value = searchParams.get('sort')
    return value === 'increase' || value === 'decrease' ? value : 'picks'
  })

  const updateParams = useCallback((next: { cat?: CategoryKey; game?: string; sort?: MlbPublicSort }) => {
    const params = new URLSearchParams(searchParams.toString())
    if (next.cat !== undefined) { if (next.cat === 'hr') params.delete('cat'); else params.set('cat', next.cat) }
    if (next.game !== undefined) { if (next.game === 'all') params.delete('game'); else params.set('game', next.game) }
    if (next.sort !== undefined) { if (next.sort === 'picks') params.delete('sort'); else params.set('sort', next.sort) }
    router.replace(`${pathname}?${params.toString()}`, { scroll: false })
  }, [pathname, router, searchParams])

  const setActiveCategory = useCallback((cat: CategoryKey) => {
    setActiveCategoryState(cat)
    updateParams({ cat })
  }, [updateParams])

  const setActiveGame = useCallback((gameKey: string) => {
    setActiveGameState(gameKey)
    updateParams({ game: gameKey })
  }, [updateParams])

  useEffect(() => {
    let cancelled = false
    setData(null); setError(null)
    fetch(`/api/dugout/data?date=${date}`, { cache: 'no-store' })
      .then(r => r.json())
      .then(d => { if (!cancelled) setData(d) })
      .catch(() => { if (!cancelled) setError('Failed to load today\'s picks') })
    return () => { cancelled = true }
  }, [date])

  // A tab opened before first pitch must acquire the final archived input,
  // including when a slow response hydrates after the boundary.
  const boundaryRefreshes = useRef(new Set<string>())
  const [boundaryError, setBoundaryError] = useState('')
  useEffect(() => {
    const pending = (data?.games ?? []).filter((game: any) => game.researchSnapshot?.frozen === false && Number.isFinite(Date.parse(game.researchSnapshot?.startAt ?? game.gameDate)) && !boundaryRefreshes.current.has(date + ':' + game.gamePk))
    if (!pending.length) return
    const next = Math.min(...pending.map((game: any) => Date.parse(game.researchSnapshot?.startAt ?? game.gameDate)))
    let cancelled = false, attempts = 0
    const controller = new AbortController()
    let timer: ReturnType<typeof setTimeout>
    const refresh = async () => {
      attempts++
      try {
        const response = await fetch(`/api/dugout/data?date=${date}`, { cache: 'no-store', signal: controller.signal })
        if (!response.ok) throw new Error('Snapshot unavailable')
        const value = await response.json()
        if (!Array.isArray(value.games)) throw new Error('Snapshot unavailable')
        if (cancelled) return
        for (const game of pending) if (Date.parse(game.researchSnapshot?.startAt ?? game.gameDate) <= Date.now()) boundaryRefreshes.current.add(date + ':' + game.gamePk)
        setBoundaryError(''); setData(value)
      } catch {
        if (cancelled) return
        setBoundaryError(attempts < 3 ? 'Refreshing the final pregame snapshot…' : 'Final pregame snapshot could not refresh. Reload to retry.')
        if (attempts < 3) timer = setTimeout(refresh, 1000 * attempts)
      }
    }
    timer = setTimeout(refresh, Math.min(2_147_483_647, Math.max(0, next - Date.now() + 100)))
    return () => { cancelled = true; controller.abort(); clearTimeout(timer) }
  }, [data, date])

  // Re-poll while any game on this date is actually in progress, so the
  // outcome heatmap updates in real time as hits/runs/RBIs happen — a
  // Preview/Final-only slate never re-fetches at all.
  const anyLive = (data?.games ?? []).some((g: any) => g.status === 'Live')
  useEffect(() => {
    if (!anyLive) return
    const id = setInterval(() => {
      fetch(`/api/dugout/data?date=${date}`, { cache: 'no-store' })
        .then(r => r.json())
        .then(d => setData(d))
        .catch(() => {})
    }, 60_000)
    return () => clearInterval(id)
  }, [anyLive, date])

  const games: GameOption[] = useMemo(() => (data?.games ?? []).map((g: any) => ({
    gameKey: g.gameKey, awayAbbr: g.awayAbbr, homeAbbr: g.homeAbbr, gameDate: g.gameDate ?? null,
  })), [data?.games])

  // A game restored from a stale URL (yesterday's slate, or a date-strip
  // switch away from the day it was picked on) that no longer exists today
  // would otherwise silently filter every row out with no visible games
  // selected in the dropdown either.
  useEffect(() => {
    if (!data?.games) return
    setActiveGameState(prev => prev === 'all' || games.some(g => g.gameKey === prev) ? prev : 'all')
  }, [data?.games, games])

  const rowsByCategory = useMemo(() => {
    const out: Record<CategoryKey, PublicRow[]> = {
      hr: [], hits: [], singles: [], doubles: [], triples: [], stolen_bases: [], tb: [], rbi: [], hrr: [],
    }
    if (!data?.games) return out
    const addSide = (lineup: any[], gameKey: string, gamePk: string | null, gameDate: string | null, gameStatus: string, isVoid: boolean, outcomes: Record<string, any>, communityPicksMap: Record<string, Record<string, Record<string, any>>>) => {
      for (const p of lineup ?? []) {
        const nn = p.name_norm || normName(p.name || '')
        const entry = resolveNameEntry(communityPicksMap, nn)
        const outcome = outcomes?.[p.mlb_id] ?? null
        for (const cat of CATEGORIES) {
          const hasOdds = cat.books.some(b => p.props?.[cat.propsKey]?.[b] != null)
          if (!hasOdds) continue
          const byGame = entry?.[cat.communityProp]
          const row = byGame?.[gameKey] ?? byGame?.[''] ?? null
          const picks: number | null = row?.picks ?? null
          if (picks == null || (picks <= 0 && !(row?.movement?.previous > 0))) continue
          const graded = (gameStatus === 'Live' || gameStatus === 'Final') && !isVoid
          const hitLines = graded ? computeHitLines(cat, p.props, outcome) : []
          out[cat.key].push({
            mlb_id: p.mlb_id, name: p.name, team: p.team, position: p.position ?? null, bats: p.bats ?? null,
            gameKey, gamePk, gameDate, picks, movement: row?.movement ?? null, prices: p.props?.[cat.propsKey], gameStatus, isVoid, outcome, hitLines,
          })
        }
      }
    }
    for (const g of data.games) {
      // Untagged legacy counts may only fall back within their own saved
      // game, never across a doubleheader or a later refresh of this slate.
      const communityPicksMap: Record<string, Record<string, Record<string, any>>> = {}
      for (const row of g.pregameInputs?.communityPicks ?? []) {
        if (row.game_key && row.game_key !== g.gameKey) continue
        const name = normName(row.player_name || '')
        const market = row.prop_type || row.market
        if (!name || !market) continue
        const byName = (communityPicksMap[name] ??= {})
        ;(byName[market] ??= {})[row.game_key || ''] = row
      }
      const gamePk = g.gamePk != null ? String(g.gamePk) : null
      const isVoid = !!g.isVoid
      addSide(g.homeLineup, g.gameKey, gamePk, g.gameDate ?? null, g.status, isVoid, g.outcomes ?? {}, communityPicksMap)
      addSide(g.awayLineup, g.gameKey, gamePk, g.gameDate ?? null, g.status, isVoid, g.outcomes ?? {}, communityPicksMap)
    }
    for (const cat of CATEGORIES) out[cat.key].sort((a, b) => b.picks - a.picks)
    return out
  }, [data])

  const activeCat = CATEGORIES.find(c => c.key === activeCategory)!
  const rows = (rowsByCategory[activeCategory] ?? []).filter(r => activeGame === 'all' || r.gameKey === activeGame).sort((a, b) => compareMlbPublicRows(a, b, sort))

  if (error) return <PageState kind="error" title="Public board unavailable" message={error} />
  if (!data) return <PageState kind="loading" title="Loading public board" message="Matching community activity to today's markets." />

  return (
    <div>
      {boundaryError && <p role="status" style={{ color: 'var(--text-2)', fontSize: 12 }}>{boundaryError}</p>}
      <div className={controls.toolbar}>
        <GameSelector games={games} value={activeGame} onChange={setActiveGame} />
        <span className={controls.count}>{rows.length} players</span>
      </div>

      {(data.games ?? []).some((game: any) => (activeGame === 'all' || game.gameKey === activeGame) && game.researchSnapshot?.unavailable) && (
        <p role="status" style={{ color: 'var(--text-2)', fontSize: 12 }}>Pregame public-picks snapshot unavailable for some selected games.</p>
      )}

      <div className={controls.scrollRail} aria-label="Choose a market">
        {CATEGORIES.map(c => (
          <Pressable
            type="button"
            key={c.key}
            onClick={() => setActiveCategory(c.key)}
            aria-pressed={activeCategory === c.key}
            className={`${controls.pill} ${activeCategory === c.key ? controls.pillActive : ''}`}
          >
            {c.label}
          </Pressable>
        ))}
      </div>

      <div className={controls.scrollRail} style={{ marginBottom: 12 }} aria-label="Sort public picks">
        {([['picks', 'Most picks'], ['increase', 'Biggest increase'], ['decrease', 'Biggest decrease']] as const).map(([value, label]) => (
          <Pressable key={value} type="button" className={`${controls.pill} ${sort === value ? controls.pillActive : ''}`} aria-pressed={sort === value} onClick={() => { setSort(value); updateParams({ sort: value }) }}>{label}</Pressable>
        ))}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {rows.map((r, i) => {
          const grade = gradeRow(activeCat, r.gameStatus, r.outcome, r.isVoid)
          // Same book-preference order the star already assumes elsewhere
          // (Dugout/Batter Cost) — FanDuel if it's priced, else whichever
          // book actually has this exact line.
          const starBook = r.prices?.fanduel != null ? 'fanduel' : Object.keys(r.prices ?? {})[0]
          const starOdds = starBook ? r.prices?.[starBook] ?? null : null
          return (
          <div
            key={`${r.mlb_id}_${r.gameKey}`}
            className="ss-card"
            style={{
              display: 'flex', flexDirection: 'column', gap: 8, padding: '12px 16px', borderRadius: 12,
              background: grade ? grade.bg : undefined,
              border: grade ? `1px solid ${grade.border}` : undefined,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <div style={{ width: 26, textAlign: 'center', fontSize: 16, fontWeight: 700, color: i < 3 ? 'var(--accent)' : 'var(--text-3)', flexShrink: 0 }}>
                {i + 1}
              </div>
              <div style={{ flex: 1, minWidth: 0, overflow: 'hidden' }}>
                <PlayerLink mlbId={r.mlb_id} name={r.name} teamAbbr={r.team} size={36} />
              </div>
              {grade && (
                <div style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
                  minWidth: grade.isVoid ? 'auto' : 30, height: 30, padding: grade.isVoid ? '0 10px' : undefined,
                  borderRadius: 8, fontSize: grade.isVoid ? 11 : 14, fontWeight: 700,
                  color: grade.text, background: 'rgba(var(--contrast-rgb),0.2)', border: `1px solid ${grade.border}`,
                  whiteSpace: 'nowrap',
                }}>
                  {grade.isVoid ? '⚠️ VOID' : grade.checkmark ? '✅' : grade.pending ? '·' : grade.value}
                </div>
              )}
              <div style={{ flexShrink: 0 }}>
                <PickBadge picks={r.picks} movement={r.movement} label={activeCat.short} />
              </div>
              <div style={{ flexShrink: 0 }}>
                <WatchlistStarButton
                  mlbId={r.mlb_id} name={r.name} team={r.team} position={r.position} bats={r.bats}
                  gameInfo={{ sport: 'MLB', game_pk: r.gamePk, game_date: date }}
                  odds={starOdds}
                  oddsByBook={r.prices}
                  propKey={activeCat.propsKey}
                  book={starBook ?? 'fanduel'}
                  size={16}
                />
              </div>
            </div>
            {/* Every book's real price for the base line, plus every
                graduated line the real outcome actually cleared — a
                separate full-width row so a player with several books and/or
                several cleared lines never squeezes the name column above
                (a real bug when this used to share the header row: covering
                5-6 books per line made that column wide enough to overlap
                the name on mobile). */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, paddingLeft: 40, alignItems: 'center' }}>
              <BookBadges prices={r.prices} books={activeCat.books} />
              {r.hitLines.map(hl => <HitLineChip key={hl.label} hl={hl} books={activeCat.books} />)}
            </div>
          </div>
          )
        })}
        {rows.length === 0 && (
          <div style={{ padding: 32, textAlign: 'center', color: 'var(--text-3)', fontSize: 13, border: '1px solid var(--border)', borderRadius: 12 }}>
            No {activeCat.label} picks with real book odds yet {activeGame === 'all' ? 'today' : 'for this game'}.
          </div>
        )}
      </div>
    </div>
  )
}
