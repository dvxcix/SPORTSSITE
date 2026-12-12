'use client'
import { Pressable } from '@/components/ui/Pressable'
import { SelectField } from '@/components/ui/SelectField'
import { LiveOdds } from '@/components/research/LiveOdds'
import { SlipSurgeLogo } from '@/components/brand/SlipSurgeLogo'
import { SPORTSBOOKS } from '@/lib/sportsbooks'
import { publicWorkspaceFetch as fetch, publicWorkspaceHref, currentPublicWorkspace, publicWorkspaceAccessOr } from '@/lib/publicWorkspaceClient'

import { ResearchBookFilter, useResearchBooks } from '@/components/research/ResearchBookFilter'
import { DEFAULT_RESEARCH_PREFERENCES, initialResearchBook, type ResearchPreferences } from '@/lib/researchPreferences'
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import dynamic from 'next/dynamic'
import { useRouter } from 'next/navigation'
import { unpackSidelineBoard, type PackedOdds } from '@/lib/sidelineWire'
const LadderBoard = dynamic(() => import('./LadderBoard').then(module => module.LadderBoard))
const NflOddsBoard = dynamic(() => import('./NflOddsBoard').then(module => module.NflOddsBoard))
import { buildBoardHeat } from './boardHeat'
import { teamMmHighlights } from './teamHighlights'
import { nflAvailability, nflHasCurrentMarket, nflMarketExclusion, nflMarketPlayerKey } from '@/lib/nflAvailability'
import { normalizeNflPlayerName as normalizedName } from '@/lib/nflPlayerName'
import { ArrowUpRight, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Columns3, Crosshair, Eraser, Eye, Highlighter, Layers3, Minus, MoveDown, MoveUp, Plus, RotateCcw, Sparkles, Star, X } from 'lucide-react'
import { BookLogo, bookName, normalizeVendor } from '@/components/BookLogo'
import { nflPrimaryMarket } from '@/lib/nflPrimaryMarket'
import { ModalSurface } from '@/components/ui/ModalSurface'
import { ResearchPlayerIdentity } from '@/components/research/ResearchPlayerIdentity'
import { Activity, BookOpen } from 'lucide-react'
import { ResearchSectionNav } from '@/components/research/ResearchSectionNav'
import { NflPlayerPrices } from './NflPlayerPrices'
import { NflQuote, priceMarketName, type NflQuoteSide } from '@/components/sideline/NflQuote'
import { PickCount, PicksMark } from '@/components/research/ResearchMetrics'
import { useSidelineMarket } from './useSidelineMarket'
import { NflTouchdownTracker } from './NflTouchdownTracker'
import { NflLastSeen } from './NflLastSeen'
import { SidelinePlayerAvatar as PlayerAvatar } from './SidelinePlayerAvatar'
import { useWatchlist } from '@/context/WatchlistContext'
import { nflWatchlistSelection } from '@/lib/nflWatchlist'
import { americanImpliedProbability, impliedProbabilityRatio } from '@/lib/nflMarketMath'
import { contextualNflScore, nflContextVolume } from '@/lib/nflContextScore'
import { nflUnverifiedScoreInputs } from '@/lib/nflScoreIntegrity'
import { addNflMmRanks } from '@/lib/nflMmRanks'
import type { NflMatrix } from '@/lib/nflMatrix'
import { baselineMove, findMarketPlayer, nflMatrixMatches } from '@/lib/nflMatrixMatches'
import type { NflMarketOffer, NflOddsPlayer, NflPlayerMarket, SidelineOddsBoard } from '@/lib/nflOddsTypes'
import type { NflTouchdownEvent } from '@/lib/nflTouchdownFeed'
import { NflScorerBadges, NflScorerProvider } from '@/components/sideline/NflScorerBadges'
import type { SidelineGame, SidelineGameState, SidelineLens, SidelinePlayer, SidelineTeam, SidelineTeamProfile, SidelineWindow } from './types'
import styles from './sidelineBoard.module.css'
import type { NflPublicResult } from '@/lib/nflPublicResults'
import { SidelineDesignation } from './SidelineDesignation'
import { SidelineFinalLine } from './SidelineFinalLine'
import { useSidelineFinals } from './useSidelineFinals'
import { MATCHUP_METRICS, TRACKING_METRICS, playerMetricValue } from './playerMetrics'
import { NflGameSummary } from './NflGameSummary'
import { PublicShareCell } from '@/components/research/PublicShareCell'
import { PlayerMarketPickTotals } from '@/components/research/PlayerMarketPickTotals'
import { useBoardPublicShares } from '@/components/research/useBoardPublicShares'
import { publicShareChange,type PublicShareKind } from '@/lib/publicPickShares'
import { nflPublicSharePlayer } from '@/lib/nflBoardPublicShares'
import type { MainBoardPublicShares } from '@/lib/mainBoardPublicShares'
import shareStyles from '@/components/research/PublicShareCell.module.css'

const NflSlateEdgeOverlay = dynamic(() => import('./NflSlateEdgeOverlay').then(module => module.NflSlateEdgeOverlay), { ssr: false })

type BoardView = 'core' | 'touchdowns' | 'props' | 'odds-board' | 'public-share' | 'usage' | 'tracking' | 'team' | 'all' | 'custom'
type RoleFilter = 'all' | 'passing' | 'receiving' | 'rushing' | 'kicking' | 'defense'
type ColumnGroup = Exclude<BoardView, 'all' | 'custom' | 'odds-board'>
type SortEntry = { id: string; direction: 'asc' | 'desc' }
type HighlightColor = 'lime' | 'cyan' | 'amber' | 'rose'
type PlayerRow = SidelinePlayer & {
  eligible?: boolean
  availabilityEligible?: boolean
  marketAvailable?: boolean
  statusLabel?: string | null
  market: NflOddsPlayer | null
  hasTracking: boolean
  teamProfile: SidelineTeamProfile | null
  opponentProfile: SidelineTeamProfile | null
  sportsbookRank: number | null
  performanceRank: number | null
  mm: number | null
  baseIndex?: number
  contextLabel?: string
  contextProp?: string
}
type MarketSpec = {
  key: string
  propType: string
  label: string
  title: string
  group: 'touchdowns' | 'props'
  width: number
  line: number | null
  category: NflPlayerMarket['category']
  vendors: string[]
}
type PublicPickSpec = {
  propType: string
  label: string
  group: 'touchdowns' | 'props'
  width: number
}
type BookSpec = { id: string; short: string }

type ColumnDefinition = {
  id: string
  label: string
  title: string
  group: ColumnGroup
  width: number
  sticky?: boolean
  vendor?: string
  propType?: string
  publicShareKind?: PublicShareKind
  available?: (row: PlayerRow) => boolean
  brand?: boolean
  aggregate?: boolean
  heat?: 'high' | 'low' | 'none'
  heatValue?: (row: PlayerRow) => number | null
  roleHeat?: boolean
  value: (row: PlayerRow) => number | string | null
  render: (row: PlayerRow) => ReactNode
}

const WINDOW_OPTIONS: { id: SidelineWindow; label: string }[] = [
  { id: 'season', label: 'Season' },
  { id: 'l1', label: 'Last 1' },
  { id: 'l3', label: 'Last 3' },
  { id: 'l5', label: 'Last 5' },
  { id: 'l10', label: 'Last 10' },
]
const VIEW_OPTIONS: { id: BoardView; label: string }[] = [
  { id: 'core', label: 'Game Day' },
  { id: 'touchdowns', label: 'TDs' },
  { id: 'public-share', label: 'Public Share' },
  { id: 'props', label: 'Props' },
  { id: 'odds-board', label: 'Odds Board' },
  { id: 'usage', label: 'Usage' },
  { id: 'tracking', label: 'Tracking' },
  { id: 'team', label: 'Team' },
  { id: 'all', label: 'All' },
  { id: 'custom', label: 'Custom' },
]
const ROLE_OPTIONS: { id: RoleFilter; label: string; positions: string[] }[] = [
  { id: 'all', label: 'All roles', positions: [] },
  { id: 'passing', label: 'QB', positions: ['QB'] },
  { id: 'receiving', label: 'Receivers', positions: ['WR', 'TE'] },
  { id: 'rushing', label: 'Backfield', positions: ['RB', 'FB'] },
  { id: 'kicking', label: 'Kickers', positions: ['K', 'PK'] },
  {
    id: 'defense',
    label: 'Defense',
    positions: ['DEF', 'DST', 'CB', 'DB', 'FS', 'SS', 'LB', 'OLB', 'ILB', 'MLB', 'DE', 'DT', 'NT'],
  },
]
const PREFERRED_BOOKS: BookSpec[] = SPORTSBOOKS.map(book=>({id:book.key,short:book.label}))
const FEATURED_MARKETS = [
  {
    prop: 'first_td',
    label: 'FTD',
    title: 'First touchdown scorer',
    group: 'touchdowns' as const,
    width: 88,
  },
  {
    prop: 'anytime_td',
    label: 'ATD',
    title: 'Anytime touchdown scorer',
    group: 'touchdowns' as const,
    width: 88,
  },
  {
    prop: 'anytime_td_1h',
    label: '1H TD',
    title: 'Anytime touchdown in the first half',
    group: 'touchdowns' as const,
    width: 88,
  },
  {
    prop: 'receptions',
    label: 'REC',
    title: 'Receptions',
    group: 'props' as const,
    width: 104,
  },
  {
    prop: 'receiving_yards',
    label: 'REC YDS',
    title: 'Receiving yards',
    group: 'props' as const,
    width: 108,
  },
  {
    prop: 'rushing_yards',
    label: 'RUSH YDS',
    title: 'Rushing yards',
    group: 'props' as const,
    width: 108,
  },
  {
    prop: 'rushing_attempts',
    label: 'RUSH ATT',
    title: 'Rushing attempts',
    group: 'props' as const,
    width: 104,
  },
  {
    prop: 'rushing_receiving_yards',
    label: 'R+R YDS',
    title: 'Rushing plus receiving yards',
    group: 'props' as const,
    width: 110,
  },
  {
    prop: 'passing_yards',
    label: 'PASS YDS',
    title: 'Passing yards',
    group: 'props' as const,
    width: 108,
  },
  {
    prop: 'passing_tds',
    label: 'PASS TD',
    title: 'Passing touchdowns',
    group: 'props' as const,
    width: 104,
  },
  {
    prop: 'passing_attempts',
    label: 'ATT',
    title: 'Passing attempts',
    group: 'props' as const,
    width: 100,
  },
  {
    prop: 'passing_completions',
    label: 'COMP',
    title: 'Passing completions',
    group: 'props' as const,
    width: 100,
  },
  {
    prop: 'longest_reception',
    label: 'LONG REC',
    title: 'Longest reception',
    group: 'props' as const,
    width: 106,
  },
  {
    prop: 'longest_rush',
    label: 'LONG RUSH',
    title: 'Longest rush',
    group: 'props' as const,
    width: 106,
  },
]
const GAME_DAY_PROP_TYPES = new Set(['first_td', 'anytime_td', 'receptions', 'receiving_yards', 'rushing_yards', 'rushing_receiving_yards', 'passing_yards', 'passing_tds'])
const FIXED_PICK_MARKETS: PublicPickSpec[] = FEATURED_MARKETS.filter(market => GAME_DAY_PROP_TYPES.has(market.prop)).map(market => ({
  propType: market.prop,
  label: market.label,
  group: market.group,
  width: Math.max(96, market.width),
}))
const GAME_DAY_FOUNDATIONS = new Set(['player', 'index', 'mm'])
const GAME_DAY_SHARE_COLUMNS = new Set(['share:first_td:team','share:first_td:category','share:anytime_td:team','share:anytime_td:category'])
const COMPACT_GAME_DAY = new Set(['player', 'index', 'mm', 'picks:first_td', 'fanduel:primary:first_td', 'ftdPct', 'picks:anytime_td', 'fanduel:primary:anytime_td', 'atdPct', 'ftdAtdRatio', 'atdTeamMlRatio', 'roleMarket', 'atdRoleRatio', 'roleOpps', 'roleShare', 'roleYards', 'touchdowns', 'redZoneLooks', 'breakaway',...GAME_DAY_SHARE_COLUMNS])
const GAME_DAY_ALWAYS_VISIBLE = new Set([
  ...GAME_DAY_FOUNDATIONS,
  ...GAME_DAY_SHARE_COLUMNS,
  'ftdPct',
  'atdPct',
  'ftdAtdRatio',
  'atdTeamMlRatio',
  'atdRecRatio',
  'atdRecYdsRatio',
  'atdRushYdsRatio',
  'atdScrimYdsRatio',
  'roleOpps',
  'redZoneLooks',
  // FTD and ATD are the permanent TD anchors. Other PublicPicks columns appear as
  // soon as that market has captures, avoiding empty game-day table sections.
  'picks:first_td',
  'picks:anytime_td',
])
const POSITION_ORDER: Record<string, number> = {
  QB: 0,
  RB: 1,
  FB: 2,
  WR: 3,
  TE: 4,
  K: 5,
  DEF: 6,
  DST: 6,
}
const PREFS_KEY = 'slipsurge:sideline:columns:v2'

function normalizedTeam(value: string) {
  const upper = value.toUpperCase()
  return (
    (
      {
        LA: 'LAR',
        JAC: 'JAX',
        OAK: 'LV',
        SD: 'LAC',
        STL: 'LAR',
        WAS: 'WSH',
      } as Record<string, string>
    )[upper] ?? upper
  )
}

function oddsLabel(value: number | null | undefined) {
  if (value == null) return '-'
  return value > 0 ? `+${value}` : String(value)
}

function findMarket(player: NflOddsPlayer | null, propType: string) {
  if (!player) return null
  return nflPrimaryMarket(player, propType)
}

function findMarketByKey(player: NflOddsPlayer | null, marketKey: string, vendor?: string) {
  if (marketKey.startsWith('primary:')) return nflPrimaryMarket(player, marketKey.slice(8), vendor)
  return player?.markets.find(market => market.key === marketKey) ?? null
}

function marketCatalog(boards: SidelineOddsBoard[]): MarketSpec[] {
  const seen = new Map<string, MarketSpec>()
  const featured = new Map(FEATURED_MARKETS.map((market, index) => [market.prop, { ...market, index }]))
  for (const board of boards) {
    for (const player of board.players) {
      for (const market of player.markets) {
        const presentVendors = market.offers.map(offer => offer.vendor)
        const columnKey = `primary:${market.propType}`
        const existing = seen.get(columnKey)
        if (existing) {
          existing.vendors = Array.from(new Set([...existing.vendors, ...presentVendors]))
          continue
        }
        const known = featured.get(market.propType)
        seen.set(columnKey, {
          key: columnKey,
          propType: market.propType,
          label: known?.label ?? market.label,
          title: market.label,
          group: market.category === 'touchdowns' ? 'touchdowns' : 'props',
          width: known?.width ?? 108,
          line: market.line,
          category: market.category,
          vendors: presentVendors,
        })
      }
    }
  }
  const categoryRank: Record<NflPlayerMarket['category'], number> = {
    touchdowns: 0,
    passing: 1,
    receiving: 2,
    rushing: 3,
    kicking: 4,
    defense: 5,
    other: 6,
  }
  return Array.from(seen.values()).sort((a, b) => {
    const aFeatured = featured.get(a.propType)?.index ?? 999
    const bFeatured = featured.get(b.propType)?.index ?? 999
    return categoryRank[a.category] - categoryRank[b.category] || aFeatured - bFeatured || a.label.localeCompare(b.label) || (a.line ?? -Infinity) - (b.line ?? -Infinity)
  })
}

function publicPickCatalog(boards: SidelineOddsBoard[]): PublicPickSpec[] {
  // Keep the core PublicPicks columns stable before the first capture lands. This
  // prevents the game-day board from changing shape while markets populate.
  const seen = new Map(FIXED_PICK_MARKETS.map(market => [market.propType, market]))
  const featured = new Map(FEATURED_MARKETS.map((market, index) => [market.prop, { ...market, index }]))
  for (const board of boards) {
    for (const player of board.players) {
      for (const market of player.publicPicks ?? []) {
        if (seen.has(market.propType)) continue
        const known = featured.get(market.propType)
        seen.set(market.propType, {
          propType: market.propType,
          label: known?.label ?? market.label,
          group: known?.group ?? (market.propType.includes('td') ? 'touchdowns' : 'props'),
          width: Math.max(94, known?.width ?? 104),
        })
      }
    }
  }
  return Array.from(seen.values()).sort((a, b) => {
    const aFeatured = featured.get(a.propType)?.index ?? 999
    const bFeatured = featured.get(b.propType)?.index ?? 999
    return aFeatured - bFeatured || a.label.localeCompare(b.label)
  })
}

function publicPickCount(player: NflOddsPlayer | null, propType: string) {
  const counts = (player?.publicPicks ?? []).filter(item => item.propType === propType).map(item => item.picks)
  return counts.length ? Math.max(...counts) : null
}

function sportsbookCatalog(boards: SidelineOddsBoard[]): BookSpec[] {
  const ids = new Set(PREFERRED_BOOKS.map(book => book.id))
  boards.forEach(board => {
    board.gameLines.forEach(line => ids.add(line.vendor))
    board.players.forEach(player => player.markets.forEach(market => market.offers.forEach(offer => ids.add(offer.vendor))))
  })
  const preferred = new Map(PREFERRED_BOOKS.map((book, index) => [book.id, { ...book, index }]))
  return Array.from(ids)
    .map(id => ({
      id,
      short:
        preferred.get(id)?.short ??
        id
          .replace(/bet|sportsbook/gi, '')
          .slice(0, 4)
          .toUpperCase(),
    }))
    .sort((a, b) => (preferred.get(a.id)?.index ?? 999) - (preferred.get(b.id)?.index ?? 999) || a.id.localeCompare(b.id))
}

function findOffer(market: NflPlayerMarket | null, vendor: string) {
  return market?.offers.find(offer => normalizedName(offer.vendor) === normalizedName(vendor)) ?? null
}

function offerCurrent(offer: NflMarketOffer | null) {
  if (!offer) return null
  return offer.type === 'milestone' ? (offer.current.odds ?? null) : (offer.current.over ?? null)
}

function offerOpening(offer: NflMarketOffer | null) {
  if (!offer?.opening) return null
  return offer.type === 'milestone' ? (offer.opening.odds ?? null) : (offer.opening.over ?? null)
}

function primaryMarketOffer(player: NflOddsPlayer | null, propType: string, vendor = 'fanduel') {
  const market = nflPrimaryMarket(player, propType, vendor)
  const offer = findOffer(market, vendor)
  const odds = offerCurrent(offer)
  return market && offer && odds != null ? { market, offer, odds } : null
}

function RatioCell({ numerator, denominator, detail }: { numerator: number | null; denominator: number | null; detail: string }) {
  const ratio = impliedProbabilityRatio(numerator, denominator)
  if (ratio == null) return <span className={styles.empty}>-</span>
  return (
    <span className={styles.ratioValue} aria-label={`${detail}: ${ratio.toFixed(2)}`}>
      <b>{ratio.toFixed(2)}</b>
      <small>IMPLIED P</small>
    </span>
  )
}

function bestOffer(market: NflPlayerMarket | null) {
  if (!market) return null
  return (
    market.offers
      .map(offer => ({ offer, current: offerCurrent(offer) }))
      .filter((entry): entry is { offer: NflMarketOffer; current: number } => entry.current != null)
      .sort((a, b) => b.current - a.current)[0] ?? null
  )
}

function BestMarketCell({ player, propType }: { player: PlayerRow; propType: string }) {
  const market = findMarket(player.market, propType)
  const best = bestOffer(market)
  if (!market || !best) return <span className={styles.empty}>-</span>
  const opening = offerOpening(best.offer)
  const moved = opening == null ? 0 : best.current - opening
  return (
    <span className={styles.bestMarketValue}>
      <BookLogo vendor={best.offer.vendor} size={15} />
      <b><LiveOdds value={best.current} identity={[best.offer.vendor,market.key].join(':')}/></b>
      <small>{opening == null ? 'OPEN -' : `OPEN ${oddsLabel(opening)}`}</small>
      {moved ? <em className={moved < 0 ? styles.moveUp : styles.moveDown}>{moved < 0 ? <ChevronDown size={9} /> : <ChevronUp size={9} />}</em> : null}
    </span>
  )
}

function roleOpportunity(row: PlayerRow) {
  if (row.position === 'QB') return row.passAttempts
  if (['RB', 'FB'].includes(row.position)) return row.carries + row.targets
  if (['WR', 'TE'].includes(row.position)) return row.targets
  return row.games
}

function roleShare(row: PlayerRow) {
  if (['RB', 'FB'].includes(row.position)) return row.carryShare
  if (['WR', 'TE'].includes(row.position)) return row.targetShare
  if (row.position === 'QB') return row.completionRate
  return row.evidence
}

function roleYards(row: PlayerRow) {
  if (row.position === 'QB') return row.passingYards
  if (['RB', 'FB'].includes(row.position)) return row.rushingYards + row.receivingYards
  if (['WR', 'TE'].includes(row.position)) return row.receivingYards
  return row.explosivePlays
}

function BaselineCell({ player, propType }: { player: NflOddsPlayer | null; propType: 'first_td' | 'anytime_td' }) {
  const baseline = baselineMove(player, propType)
  if (baseline?.deltaPct == null || baseline.sampleGames < 2) return <span className={styles.empty}>-</span>
  const value = baseline.deltaPct * 100
  const tone = value <= -5 ? styles.baselineAdvertised : value >= 5 ? styles.baselineHidden : styles.baselineFlat
  return (
    <span className={`${styles.baselineValue} ${tone}`} aria-label={`Current FanDuel price versus this player's ${baseline.sampleGames}-game average: ${value.toFixed(1)} percent`}>
      <b>
        {value > 0 ? '+' : ''}
        {value.toFixed(1)}%
      </b>
      <small>
        {baseline.sampleGames}G AVG {oddsLabel(Math.round(baseline.averageOdds))}
      </small>
    </span>
  )
}

function scoreTone(value: number) {
  if (value >= 72) return styles.strong
  if (value >= 55) return styles.good
  if (value >= 42) return styles.neutral
  return styles.weak
}

function heatStyle(value: number | undefined): CSSProperties | undefined {
  if (value == null) return undefined
  const distance = Math.abs(value - 0.5) * 2
  return {
    '--cell-heat': value,
    '--heat-rgb': value >= 0.5 ? '80, 220, 142' : '245, 91, 113',
    '--heat-alpha': 0.04 + distance * 0.24,
  } as CSSProperties
}

function roleProp(row: PlayerRow) {
  return row.position === 'QB' ? 'passing_yards' : ['RB', 'FB'].includes(row.position) ? 'rushing_yards' : 'receiving_yards'
}

function metricDisplay(value: number, suffix = '', decimals = 0) {
  if (!Number.isFinite(value)) return '—'
  return `${value.toFixed(decimals)}${suffix}`
}

function TeamLogo({ team, size = 28 }: { team: SidelineTeam; size?: number }) {
  const [failedSource, setFailedSource] = useState<string | null>(null)
  if (team.logo && team.logo !== failedSource) return <Image unoptimized className={styles.teamLogo} src={team.logo} alt={`${team.name} logo`} width={size} height={size} onError={() => setFailedSource(team.logo)} />
  return (
    <span className={styles.teamFallback} style={{ width: size, height: size, background: team.color }}>
      {team.abbr.slice(0, 2)}
    </span>
  )
}

function MarketCell({ player, marketKey, vendor, saved, onToggleSaved }: { player: PlayerRow; marketKey: string; vendor: string; saved: boolean; onToggleSaved: (player: PlayerRow, marketKey: string, vendor: string) => void }) {
  const market = findMarketByKey(player.market, marketKey, vendor)
  const offer = findOffer(market, vendor)
  if (!market || !offer) return <span className={styles.empty}>—</span>
  const current = offerCurrent(offer)
  const opening = offerOpening(offer)
  const moved = current != null && opening != null ? current - opening : 0
  return (
    <span className={styles.marketValue}>
      <b>
        {market.line != null && !['anytime_td', 'first_td', 'last_td'].includes(market.propType) ? <i>{market.line}</i> : null}
        <LiveOdds value={current} identity={[player.id,marketKey,vendor,offer.line].join(':')}/>
        {moved !== 0 ? <em className={moved < 0 ? styles.moveUp : styles.moveDown}>{moved < 0 ? <ChevronDown size={9} /> : <ChevronUp size={9} />}</em> : null}
      </b>
      <small>{opening != null ? `OPEN ${oddsLabel(opening)}` : 'OPEN -'}</small>
      <Pressable
        type="button"
        className={saved ? styles.marketSaved : styles.marketSave}
        aria-pressed={saved}
        aria-label={`${saved ? 'Remove' : 'Add'} ${player.name} ${market.label} ${vendor} ${saved ? 'from' : 'to'} watchlist`}
        onClick={event => {
          event.stopPropagation()
          onToggleSaved(player, market.key, vendor)
        }}
      >
        <Star size={14} fill={saved ? 'currentColor' : 'none'} />
      </Pressable>
    </span>
  )
}

function buildEmptyPlayer(market: NflOddsPlayer): SidelinePlayer {
  return {
    id: market.gsisId ?? `bdl-${market.id}`,
    name: market.name,
    team: normalizedTeam(market.team),
    position: market.position || '-',
    headshot: market.headshot ?? null,
    headshotFallbacks: market.headshotFallbacks ?? [],
    jersey: market.jersey ?? null,
    rookieSeason: market.rookieSeason ?? null,
    latestTeam: market.latestTeam ?? null,
    rosterStatus: market.rosterStatus ?? null,
    sampleTeam: null,
    games: 0,
    index: 0,
    volume: 0,
    geometry: 0,
    redZone: 0,
    breakaway: 0,
    evidence: 0,
    targets: 0,
    receptions: 0,
    receivingYards: 0,
    carries: 0,
    rushingYards: 0,
    passAttempts: 0,
    completions: 0,
    passingYards: 0,
    passingTouchdowns: 0,
    touchdowns: 0,
    targetShare: 0,
    carryShare: 0,
    airYards: 0,
    airYardsShare: 0,
    separation: 0,
    yacAboveExpected: 0,
    rushOverExpected: 0,
    catchRate: 0,
    completionRate: 0,
    cpoe: 0,
    timeToThrow: 0,
    redZoneLooks: 0,
    goalLineLooks: 0,
    explosivePlays: 0,
    lane: market.rookieSeason && market.rookieSeason >= 2026 ? 'Rookie · market posted' : 'Market posted · tracking pending',
  }
}

function mergePlayerIdentity(player: SidelinePlayer, market: NflOddsPlayer | null): SidelinePlayer {
  if (!market) return player
  const fallbacks = Array.from(new Set([...(player.headshotFallbacks ?? []), ...(market.headshotFallbacks ?? []), market.headshot].filter((source): source is string => Boolean(source && source !== player.headshot))))
  return {
    ...player,
    name: market.name || player.name,
    team: normalizedTeam(market.team || player.latestTeam || player.team),
    position: market.position || player.position,
    headshot: player.headshot ?? market.headshot ?? fallbacks[0] ?? null,
    headshotFallbacks: fallbacks,
    jersey: player.jersey ?? market.jersey ?? null,
    rookieSeason: player.rookieSeason ?? market.rookieSeason ?? null,
    latestTeam: market.latestTeam ?? player.latestTeam ?? null,
    rosterStatus: market.rosterStatus ?? player.rosterStatus ?? null,
  }
}

function useColumnDefinitions({ markets, pickMarkets, books, board, game, savedKeys, onToggleSaved,publicShares,shareLoading,publicShareView }: { markets: MarketSpec[]; pickMarkets: PublicPickSpec[]; books: BookSpec[]; board: SidelineOddsBoard; game: SidelineGame; savedKeys: Set<string>; onToggleSaved: (player: PlayerRow, marketKey: string, vendor: string) => void; publicShares:MainBoardPublicShares;shareLoading:boolean;publicShareView:boolean }) {
  return useMemo<ColumnDefinition[]>(() => {
    const metric = (id: string, label: string, title: string, group: ColumnGroup, width: number, get: (row: PlayerRow) => number | null, suffix = '', decimals = 0): ColumnDefinition => ({
      id,
      label,
      title,
      group,
      width,
      heat: 'high',
      roleHeat: !['index', 'volume', 'geometry', 'redZone', 'breakaway'].includes(id),
      value: row => (row.hasTracking && !row.unavailableMetrics?.includes(id) ? get(row) : null),
      render: row =>
        row.hasTracking && !row.unavailableMetrics?.includes(id) && get(row) != null ? (
          <b className={id === 'index' ? scoreTone(get(row)!) : undefined}>{metricDisplay(get(row)!, suffix, decimals)}</b>
        ) : (
          <span className={styles.empty} aria-label="Not available in this statistical sample">
            -
          </span>
        ),
    })
    const teamMetric = (id: string, label: string, title: string, get: (row: PlayerRow) => number | null, inverse = false): ColumnDefinition => ({
      id,
      label,
      title,
      group: 'team',
      width: 92,
      heat: inverse ? 'low' : 'high',
      value: get,
      render: row => {
        const value = get(row)
        if (value == null) return <span className={styles.empty}>-</span>
        const toneValue = inverse ? 100 - value : value
        return <b className={scoreTone(toneValue)}>{metricDisplay(value, '%', 1)}</b>
      },
    })
    const columns: ColumnDefinition[] = [
      {
        id: 'player',
        label: 'Player / role',
        title: 'Player, team and position',
        group: 'core',
        width: 250,
        sticky: true,
        value: row => row.name,
        render: () => null,
      },
      {
        ...metric('index', 'Score', 'SlipSurge Score for the selected NFL window', 'core', 118, row => row.index),
        brand: true,
      },
      {
        id: 'mm', label: 'MM',
        title: 'Sportsbook ATD rank minus selected-window performance rank across both teams',
        group: 'core',
        width: 62,
        heat: 'high',
        value: row => row.mm,
        render: row =>
          row.mm == null ? (
            <span className={styles.empty}>-</span>
          ) : (
            <b className={row.mm > 0 ? styles.mmPositive : row.mm < 0 ? styles.mmNegative : styles.mmFlat}>
              {row.mm > 0 ? '+' : ''}
              {row.mm}
            </b>
          ),
      },
      {
        id: 'lane',
        label: 'Role',
        title: 'Primary usage role in the selected window',
        group: 'core',
        width: 116,
        value: row => row.lane,
        render: row => <span className={styles.lane}>{row.lane}</span>,
      },
      {
        id: 'bestFtd',
        label: 'Best FTD',
        title: 'Best currently available first-touchdown price',
        group: 'core',
        width: 106,
        aggregate: true,
        heat: 'high',
        propType: 'first_td',
        value: row => americanImpliedProbability(bestOffer(findMarket(row.market, 'first_td'))?.current ?? null),
        render: row => <BestMarketCell player={row} propType="first_td" />,
      },
      {
        id: 'bestAtd',
        label: 'Best ATD',
        title: 'Best currently available anytime-touchdown price',
        group: 'core',
        width: 106,
        aggregate: true,
        heat: 'high',
        propType: 'anytime_td',
        value: row => americanImpliedProbability(bestOffer(findMarket(row.market, 'anytime_td'))?.current ?? null),
        render: row => <BestMarketCell player={row} propType="anytime_td" />,
      },
      {
        id: 'ftdPct',
        label: 'FTD vs avg',
        title: "FanDuel first-touchdown profit payout change versus this player's historical average; not touchdown probability",
        group: 'touchdowns',
        width: 116,
        value: row => baselineMove(row.market, 'first_td')?.deltaPct ?? null,
        render: row => <BaselineCell player={row.market} propType="first_td" />,
      },
      {
        id: 'atdPct',
        label: 'ATD vs avg',
        title: "FanDuel anytime-touchdown profit payout change versus this player's historical average; not touchdown probability",
        group: 'touchdowns',
        width: 116,
        value: row => baselineMove(row.market, 'anytime_td')?.deltaPct ?? null,
        render: row => <BaselineCell player={row.market} propType="anytime_td" />,
      },
      {
        id: 'ftdAtdRatio',
        label: 'FTD:ATD',
        title: 'FanDuel first-TD implied probability divided by anytime-TD implied probability',
        group: 'core',
        width: 92,
        heat: 'high',
        value: row => impliedProbabilityRatio(primaryMarketOffer(row.market, 'first_td')?.odds ?? null, primaryMarketOffer(row.market, 'anytime_td')?.odds ?? null),
        render: row => <RatioCell numerator={primaryMarketOffer(row.market, 'first_td')?.odds ?? null} denominator={primaryMarketOffer(row.market, 'anytime_td')?.odds ?? null} detail="FanDuel FTD implied probability / ATD implied probability" />,
      },
      ...(
        [
          ['atdRecRatio', 'ATD:REC', 'receptions', 'Anytime TD / receptions'],
          ['atdRecYdsRatio', 'ATD:REC YDS', 'receiving_yards', 'Anytime TD / receiving yards'],
          ['atdRushYdsRatio', 'ATD:RUSH YDS', 'rushing_yards', 'Anytime TD / rushing yards'],
          ['atdScrimYdsRatio', 'ATD:R+R YDS', 'rushing_receiving_yards', 'Anytime TD / scrimmage yards'],
        ] as const
      ).map(([id, label, propType, title]): ColumnDefinition => ({
        id,
        label,
        title: `${title} FanDuel implied-probability ratio`,
        group: 'core',
        width: 108,
        heat: 'high',
        value: row => impliedProbabilityRatio(primaryMarketOffer(row.market, 'anytime_td')?.odds ?? null, primaryMarketOffer(row.market, propType)?.odds ?? null),
        render: row => <RatioCell numerator={primaryMarketOffer(row.market, 'anytime_td')?.odds ?? null} denominator={primaryMarketOffer(row.market, propType)?.odds ?? null} detail={`${title} using FanDuel prices`} />,
      })),
      {
        id: 'atdTeamMlRatio',
        label: 'ATD:TEAM ML',
        title: 'FanDuel anytime-TD implied probability divided by team moneyline implied probability',
        group: 'core',
        width: 108,
        heat: 'high',
        value: row => {
          const line = board.gameLines.find(item => normalizedName(item.vendor) === 'fanduel') ?? board.gameLines[0]
          const teamMl = normalizedTeam(row.team) === normalizedTeam(game.home.abbr) ? (line?.moneylineHome ?? null) : (line?.moneylineAway ?? null)
          return impliedProbabilityRatio(primaryMarketOffer(row.market, 'anytime_td')?.odds ?? null, teamMl)
        },
        render: row => {
          const line = board.gameLines.find(item => normalizedName(item.vendor) === 'fanduel') ?? board.gameLines[0]
          const teamMl = normalizedTeam(row.team) === normalizedTeam(game.home.abbr) ? (line?.moneylineHome ?? null) : (line?.moneylineAway ?? null)
          return <RatioCell numerator={primaryMarketOffer(row.market, 'anytime_td')?.odds ?? null} denominator={teamMl} detail="FanDuel ATD implied probability / team moneyline implied probability" />
        },
      },
      metric('volume', 'VOL', 'Volume score', 'core', 70, row => row.volume),
      {
        id: 'roleMarket',
        label: 'YDS LINE',
        title: 'FanDuel primary yards line: passing for QBs, rushing for backs, receiving for receivers',
        group: 'core',
        width: 78,
        heat: 'high',
        roleHeat: true,
        value: row => findMarketByKey(row.market, `primary:${roleProp(row)}`, 'fanduel')?.line ?? null,
        render: row => (
          <span className={styles.roleMarket}>
            <small>{row.position === 'QB' ? 'PASS' : ['RB', 'FB'].includes(row.position) ? 'RUSH' : 'REC'}</small>
            <MarketCell player={row} marketKey={`primary:${roleProp(row)}`} vendor="fanduel" saved={savedKeys.has(`${normalizedTeam(row.team)}:${normalizedName(row.name)}:${findMarketByKey(row.market, `primary:${roleProp(row)}`, 'fanduel')?.key}:fanduel`)} onToggleSaved={onToggleSaved} />
          </span>
        ),
      },
      {
        id: 'atdRoleRatio',
        label: 'ATD:YDS',
        title: 'FanDuel ATD / role-specific yards implied-probability ratio; see YDS LINE for the contract',
        group: 'core',
        width: 64,
        heat: 'high',
        roleHeat: true,
        value: row => impliedProbabilityRatio(primaryMarketOffer(row.market, 'anytime_td')?.odds ?? null, primaryMarketOffer(row.market, roleProp(row))?.odds ?? null),
        render: row => <RatioCell numerator={primaryMarketOffer(row.market, 'anytime_td')?.odds ?? null} denominator={primaryMarketOffer(row.market, roleProp(row))?.odds ?? null} detail={`FanDuel ATD / ${roleProp(row)}`} />,
      },
      metric('geometry', 'GEO', 'Field geometry score', 'core', 70, row => row.geometry),
      metric('redZone', 'RZ', 'Red-zone role score', 'core', 70, row => row.redZone),
      metric('breakaway', 'BURST', 'Explosive-play score', 'core', 74, row => row.breakaway),
      metric('roleOpps', 'OPPS', 'Role-aware opportunities: attempts for QBs, carries plus targets for backs, targets for receivers', 'core', 72, roleOpportunity),
      metric('roleShare', 'SHARE', 'Role-aware team share or completion rate', 'core', 76, roleShare, '%', 1),
      metric('roleYards', 'YARDS', 'Role-aware passing, scrimmage, or receiving yards', 'core', 78, roleYards),
      metric('targets', 'TGT', 'Targets in selected window', 'usage', 68, row => row.targets),
      metric('targetShare', 'TGT%', 'Share of team targets', 'usage', 74, row => row.targetShare, '%', 1),
      metric('receptions', 'REC', 'Receptions in selected window', 'usage', 68, row => row.receptions),
      metric('carries', 'CAR', 'Carries in selected window', 'usage', 68, row => row.carries),
      metric('carryShare', 'CAR%', 'Share of team carries', 'usage', 74, row => row.carryShare, '%', 1),
      metric('redZoneLooks', 'RZ LOOK', 'Red-zone opportunities', 'usage', 80, row => row.redZoneLooks),
      metric('redZoneTargets', 'RZ TGT', 'Targets inside the opponent 20; excludes nullified plays and conversions', 'usage', 78, row => row.redZoneTargets ?? null),
      metric('redZoneTargetShare', 'RZ TGT%', 'Share of team red-zone targets in the selected window', 'usage', 84, row => row.redZoneTargetShare ?? null, '%', 1),
      metric('redZoneCarries', 'RZ CAR', 'Carries inside the opponent 20', 'usage', 78, row => row.redZoneCarries ?? null),
      metric('redZoneCarryShare', 'RZ CAR%', 'Share of team red-zone carries in the selected window', 'usage', 84, row => row.redZoneCarryShare ?? null, '%', 1),
      metric('goalLineLooks', 'GL LOOK', 'Opportunities inside the five', 'usage', 80, row => row.goalLineLooks),
      metric('receivingYards', 'REC YDS', 'Receiving yards in selected window', 'usage', 84, row => row.receivingYards),
      metric('rushingYards', 'RUSH YDS', 'Rushing yards in selected window', 'usage', 88, row => row.rushingYards),
      metric('passingYards', 'PASS YDS', 'Passing yards in selected window', 'usage', 88, row => row.passingYards),
      metric('passingTouchdowns', 'PASS TD', 'Passing touchdowns in selected window', 'usage', 82, row => row.passingTouchdowns),
      metric('touchdowns', 'TD', 'Rushing and receiving touchdowns scored', 'usage', 64, row => row.touchdowns),
      metric('airYards', 'aDOT', 'Average intended air yards', 'tracking', 72, row => row.airYards, '', 1),
      metric('totalAirYards', 'AIR YDS', 'Total receiving air yards from all targets in the selected window, including negative air yards', 'tracking', 84, row => row.totalAirYards ?? null),
      metric('airYardsShare', 'AIR%', 'Share of intended team air yards', 'tracking', 74, row => row.airYardsShare, '%', 1),
      metric('separation', 'SEP', 'Average route separation', 'tracking', 70, row => row.separation, '', 1),
      metric('yacAboveExpected', 'YACOE', 'Yards after catch above expectation', 'tracking', 76, row => row.yacAboveExpected, '', 1),
      metric('rushOverExpected', 'RYOE/A', 'Rush yards over expected per attempt', 'tracking', 80, row => row.rushOverExpected, '', 1),
      metric('catchRate', 'CATCH%', 'Receptions / targets', 'tracking', 78, row => row.targets > 0 ? row.catchRate : null, '%', 1),
      metric('completionRate', 'COMP%', 'Completed passes / pass attempts', 'tracking', 78, row => row.passAttempts > 0 ? row.completionRate : null, '%', 1),
      metric('cpoe', 'CPOE', 'Completion percentage over expectation', 'tracking', 74, row => row.cpoe, '', 1),
      metric('timeToThrow', 'TTT', 'Average time to throw', 'tracking', 70, row => row.timeToThrow, 's', 2),
      metric('explosivePlays', 'EXP', 'Explosive receptions or rushes', 'tracking', 66, row => row.explosivePlays),
      teamMetric('teamPassRate', 'PASS%', 'Team pass rate in the selected window', row => row.teamProfile?.passRate ?? null),
      teamMetric('teamNeutralPassRate', 'NTRL PASS%', 'Team neutral-script pass rate', row => row.teamProfile?.neutralPassRate ?? null),
      teamMetric('teamShotgunRate', 'SHOTGUN%', 'Team shotgun rate', row => row.teamProfile?.shotgunRate ?? null),
      teamMetric('teamNoHuddleRate', 'NO HUDDLE%', 'Team no-huddle rate', row => row.teamProfile?.noHuddleRate ?? null),
      teamMetric('teamSuccessRate', 'SUCCESS%', 'Team offensive success rate', row => row.teamProfile?.successRate ?? null),
      teamMetric('teamExplosiveRate', 'EXP%', 'Team explosive-play rate', row => row.teamProfile?.explosiveRate ?? null),
      teamMetric('teamRedZoneTdRate', 'RZ TD%', 'Team red-zone touchdown rate', row => row.teamProfile?.redZoneTdRate ?? null),
      teamMetric('teamThirdDownRate', '3D%', 'Team third-down conversion rate', row => row.teamProfile?.thirdDownRate ?? null),
      teamMetric('oppSuccessAllowed', 'OPP SUCC%', 'Opponent defensive success rate allowed', row => row.opponentProfile?.defenseSuccessAllowed ?? null),
      teamMetric('oppExplosiveAllowed', 'OPP EXP%', 'Opponent defensive explosive-play rate allowed', row => row.opponentProfile?.defenseExplosiveAllowed ?? null),
    ]
    for (const market of pickMarkets) {
      for (const kind of ['team','category'] as const) {
        const series=(row:PlayerRow)=>publicShares[market.propType]?.[nflPublicSharePlayer(row.name,row.team)]
        columns.push({
          id:`share:${market.propType}:${kind}`,label:`${market.label} ${kind==='team'?'team':'category'} share`,
          title:`${market.label} public ${kind} share, first recorded to latest; sort by percentage-point change`,
          group:'public-share',width:164,propType:market.propType,publicShareKind:kind,
          available:row=>series(row)?.current[kind]!=null,
          value:row=>publicShareChange(series(row),kind),
          render:row=><PublicShareCell series={series(row)} kind={kind} loading={shareLoading} label={`${market.label} ${kind==='team'?'team':'category'} share`}/>,
        })
      }
      const countFor=(row:PlayerRow)=>publicShareView?publicShares[market.propType]?.[nflPublicSharePlayer(row.name,row.team)]?.current.picks?.count??null:publicPickCount(row.market,market.propType)
      columns.push({
        id: `picks:${market.propType}`,
        label: `${market.label} PICKS`,
        title: `Public picks for ${market.label}`,
        group: market.group,
        width: market.width,
        propType: market.propType,
        heat: 'high',
        value: countFor,
        render: row => {
          const count = countFor(row)
          return <PickCount value={count} observed/>
        },
      })
    }
    for (const market of markets) {
      if (!['first_td', 'anytime_td'].includes(market.propType)) {
        columns.push({
          id: `best:${market.key}`,
          label: market.label,
          title: `Best available ${market.title} price across sportsbooks`,
          group: market.group,
          width: Math.max(94, market.width),
          aggregate: true,
          propType: market.propType,
          heat: 'high',
          value: row => americanImpliedProbability(bestOffer(findMarketByKey(row.market, market.key))?.current ?? null),
          render: row => {
            const target = findMarketByKey(row.market, market.key)
            const best = bestOffer(target)
            if (!target || !best) return <span className={styles.empty}>-</span>
            const opening = offerOpening(best.offer)
            return (
              <span className={styles.bestMarketValue}>
                <BookLogo vendor={best.offer.vendor} size={15} />
                <b>
                  {target.line != null ? <i>{target.line}</i> : null}
                  <LiveOdds value={best.current} identity={[best.offer.vendor,target.key].join(':')}/>
                </b>
                <small>{opening == null ? 'OPEN -' : `OPEN ${oddsLabel(opening)}`}</small>
              </span>
            )
          },
        })
      }
      for (const book of books) {
        if (!market.vendors.some(vendor => normalizedName(vendor) === normalizedName(book.id))) continue
        const id = `${book.id}:${market.key}`
        columns.push({
          id,
          label: `${book.short} ${market.label}`,
          title: `${book.short} ${market.title}`,
          group: market.group,
          width: market.width,
          vendor: book.id,
          propType: market.propType,
          heat: 'high',
          value: row => americanImpliedProbability(offerCurrent(findOffer(findMarketByKey(row.market, market.key, book.id), book.id))),
          render: row => <MarketCell player={row} marketKey={market.key} vendor={book.id} saved={savedKeys.has(`${normalizedTeam(row.team)}:${normalizedName(row.name)}:${findMarketByKey(row.market, market.key, book.id)?.key}:${book.id}`)} onToggleSaved={onToggleSaved} />,
        })
      }
    }
    const propRank = new Map(FEATURED_MARKETS.map((market, index) => [market.prop, index]))
    const bookRank = new Map(PREFERRED_BOOKS.map((book, index) => [book.id, index]))
    const fixedRank = new Map([
      ['player', 0],
      ['index', 1],
      ['mm', 2],
      ['lane', 3],
      ['ftdPct', 80],
      ['atdPct', 180],
      ['share:first_td:team',81],['share:first_td:category',82],
      ['share:anytime_td:team',181],['share:anytime_td:category',182],
      ['ftdAtdRatio', 190],
      ['atdTeamMlRatio', 195],
      ['atdRecRatio', 196],
      ['atdRecYdsRatio', 197],
      ['atdRushYdsRatio', 198],
      ['atdScrimYdsRatio', 199],
      ['volume', 9000],
      ['geometry', 9001],
      ['redZone', 9002],
      ['breakaway', 9003],
      ['roleOpps', 9004],
      ['roleShare', 9005],
      ['roleYards', 9006],
      ['redZoneLooks', 9007],
      ['roleMarket', 200],
      ['atdRoleRatio', 201],
      ['touchdowns', 9008],
    ])
    const rank = (column: ColumnDefinition) => {
      const fixed = fixedRank.get(column.id)
      if (fixed != null) return fixed
      if (column.propType) {
        const section = 20 + (propRank.get(column.propType) ?? 50) * 100
        if (column.id.startsWith('picks:')) return section
        if (column.id === 'bestFtd' || column.id === 'bestAtd') return section + 10
        if (column.aggregate) return section + 11
        if (column.vendor) return section + 20 + (bookRank.get(column.vendor) ?? 20)
        if (column.publicShareKind) return section + (column.publicShareKind==='team'?80:81)
      }
      const groupRank: Record<ColumnGroup, number> = {
        core: 900,
        touchdowns: 1000,
        props: 2000,
        'public-share':2500,
        usage: 3000,
        tracking: 4000,
        team: 5000,
      }
      return groupRank[column.group] + columns.indexOf(column)
    }
    return [...columns].sort((a, b) => rank(a) - rank(b))
  }, [board, books, game.home.abbr, markets, onToggleSaved, pickMarkets, savedKeys,publicShares,shareLoading,publicShareView])
}

function TeamSummary({ team, opponent, rows, board, selectedWindow, side, savedCount, collapsed, onToggle, onSelectPlayer }: { team: SidelineTeam; opponent: SidelineTeam; rows: PlayerRow[]; board: SidelineOddsBoard; selectedWindow: SidelineWindow; side: 'away' | 'home'; savedCount: number; collapsed: boolean; onToggle: () => void; onSelectPlayer: (player: PlayerRow) => void }) {
  const topScore = [...rows].filter(row => row.hasTracking && row.eligible !== false && !row.unavailableMetrics?.includes('index')).sort((a, b) => b.index - a.index)[0]
  const contextLabels = Array.from(new Set(rows.map(row => row.contextLabel).filter(Boolean)))
  const contextLabel = contextLabels.length === 1 ? contextLabels[0]! : 'Role'
  const { advertised, hidden } = teamMmHighlights(rows)
  const fanduel = board.gameLines.find(line => normalizedName(line.vendor) === 'fanduel') ?? board.gameLines[0]
  const moneyline = side === 'home' ? fanduel?.moneylineHome : fanduel?.moneylineAway
  const signal = (label: string, item: PlayerRow | undefined, kind: 'score' | 'advertised' | 'hidden') => {
    if (!item) return <div className={styles.signalEmpty}><small>{label}</small><span>{kind === 'score' ? 'No scored player' : 'No qualifying MM'}</span></div>
    const pricedPlayer = item.market ? {...item.market,markets:item.market.markets.map(market=>({...market,offers:market.offers.filter(offer=>!offer.isOpeningOnly && americanImpliedProbability(offerCurrent(offer))!=null)}))} : null
    const primary = primaryMarketOffer(pricedPlayer, item.contextProp ?? 'anytime_td')
    const fallback = primary ? null : bestOffer(nflPrimaryMarket(pricedPlayer, item.contextProp ?? 'anytime_td'))
    const offer = primary ?? (fallback ? {offer:fallback.offer,odds:fallback.current} : null)
    const quoteLine = offer?.offer.line != null && !['anytime_td','first_td','anytime_td_1h'].includes(item.contextProp ?? 'anytime_td') ? offer.offer.type === 'milestone' ? `${offer.offer.line}+` : `Over ${offer.offer.line}` : ''
    const quoteLabel = offer ? `${bookName(offer.offer.vendor)} ${quoteLine} ${oddsLabel(offer.odds)}` : 'Price unavailable'
    return (
      <Pressable type="button" className={styles.signalCard} data-signal={kind} onClick={() => onSelectPlayer(item)} aria-label={`${label}: ${item.name}, ${contextLabel}, ${kind === 'score' ? `score ${item.index} out of 100` : `MM ${item.mm! > 0 ? '+' : ''}${item.mm}`}, ${quoteLabel}. Open player breakdown`}>
        <span className={styles.signalHeading}><small>{label}</small><ArrowUpRight size={14} aria-hidden="true" /></span>
        <span className={styles.signalPlayer}><PlayerAvatar player={item} team={team} /><span><strong>{item.name}</strong><small>{item.position}{item.jersey != null ? ` · #${item.jersey}` : ''}</small></span></span>
        <span className={styles.signalContext}>{contextLabel}</span>
        <span className={styles.signalMetrics}>
          <b>{kind === 'score' ? <>{item.index}<small>/100</small></> : <>MM {item.mm! > 0 ? '+' : ''}{item.mm}</>}</b>
          {offer ? <span className={styles.signalQuote}><BookLogo vendor={offer.offer.vendor} size={17} /><span>{quoteLine && <small>{quoteLine} </small>}<strong><LiveOdds value={offer.odds} identity={[item.id,offer.offer.vendor,item.contextProp].join(':')}/></strong></span></span> : <small>Price unavailable</small>}
        </span>
      </Pressable>
    )
  }
  return (
    <header
      className={styles.teamHeader}
      style={
        {
          '--team-color': team.color,
          '--team-color-2': team.color2 || team.color,
        } as CSSProperties
      }
    >
      <div className={styles.teamIdentity}>
        <Pressable type="button" className={`${styles.collapseTeam} ${collapsed ? styles.teamCollapsed : ''}`} onClick={onToggle} aria-label={`${collapsed ? 'Expand' : 'Collapse'} ${team.name}`}>
          <ChevronDown size={16} />
        </Pressable>
        <TeamLogo team={team} size={34} />
        <div>
          <strong>{team.name}</strong>
          <span>
            vs {opponent.abbr} · {rows.filter(row => row.marketAvailable).length} priced · {rows.filter(row => row.hasTracking).length} with production
          </span>
        </div>
      </div>
      <div className={styles.teamSummaryControls}>
        <div className={styles.teamSummaryMeta}>
          <span className={styles.sampleLabel}>{WINDOW_OPTIONS.find(option => option.id === selectedWindow)?.label}</span>
          <span className={styles.inlineMarket} aria-label={`${fanduel?.vendor ?? 'FanDuel'} team moneyline`}><BookLogo vendor={fanduel?.vendor ?? 'fanduel'} size={18} /> ML <b>{oddsLabel(moneyline)}</b></span>
          <span>Saved <b>{savedCount}</b></span>
        </div>
      </div>
      <div className={styles.teamSignals} role="region" tabIndex={0} aria-label={`${team.name} player highlights`}>
        {signal('Top score', topScore, 'score')}
        {signal('Most advertised', advertised, 'advertised')}
        {signal('Most hidden', hidden, 'hidden')}
      </div>
    </header>
  )
}

function PlayerModal({ player, players, team, lens, board, game, initialWindow, onSelect, onClose, gameSeason, finalResults=null, finished=false }: { player: PlayerRow; players: PlayerRow[]; team: SidelineTeam; lens: SidelineLens; board: SidelineOddsBoard; game: SidelineGame; initialWindow: SidelineWindow; gameSeason: number; onSelect: (player: PlayerRow) => void; onClose: () => void; finalResults?:NflPublicResult|null; finished?:boolean }) {
  const [tab, setTab] = useState<'matchup' | 'tracking' | 'markets'>('matchup')
  const bodyRef = useRef<HTMLDivElement>(null)
  const changeSection = (next: typeof tab) => {
    if(next === tab)return
    setTab(next)
    if(bodyRef.current)bodyRef.current.scrollTop=0
  }
  useEffect(()=>{if(bodyRef.current)bodyRef.current.scrollTop=0},[player.id])
  const [detailWindow, setDetailWindow] = useState<SidelineWindow>(initialWindow)
  const playerIndex = players.findIndex(candidate => candidate.id === player.id)
  const previousPlayer = playerIndex > 0 ? players[playerIndex - 1] : null
  const nextPlayer = playerIndex >= 0 && playerIndex < players.length - 1 ? players[playerIndex + 1] : null
  const activePlayer = useMemo<PlayerRow>(() => {
    const found = lens.windows[detailWindow].players.find(candidate => normalizedTeam(candidate.team) === normalizedTeam(player.team) && normalizedName(candidate.name) === normalizedName(player.name))
    if (!found) return { ...player, hasTracking:false }
    const windowData = lens.windows[detailWindow]
    const teamProfile = windowData.teams.find(profile => normalizedTeam(profile.team.abbr) === normalizedTeam(player.team)) ?? null
    const opponentProfile = windowData.teams.find(profile => normalizedTeam(profile.team.abbr) !== normalizedTeam(player.team)) ?? null
    const merged = {
      ...player,
      ...found,
      market: player.market,
      teamProfile,
      opponentProfile,
      hasTracking: true,
    }
    const gameLine = board.gameLines.find(line => normalizedName(line.vendor) === 'fanduel') ?? board.gameLines[0]
    const moneyline = normalizedTeam(player.team) === normalizedTeam(game.home.abbr) ? gameLine?.moneylineHome : gameLine?.moneylineAway
    const result = contextualNflScore(merged, player.contextProp ?? 'role', americanImpliedProbability(moneyline ?? null), gameLine?.total ?? null)
    return {
      ...merged,
      volume: nflContextVolume(merged, player.contextProp ?? 'role'),
      lane: result.context.family === 'touchdown' && merged.position === 'QB' ? 'Personal scoring role' : merged.lane,
      index: result.score,
      contextLabel: result.context.label,
      contextProp: result.context.propType,
    }
  }, [board.gameLines, detailWindow, game.home.abbr, lens.windows, player])
  const markets = player.market?.markets ?? []

  return (
    <ModalSurface open onClose={onClose} label={`${player.name} NFL breakdown`} backdropClassName={styles.modalTheme + ' ' + styles.modalBackdrop} backdropStyle={{ display: 'grid' }} panelClassName={styles.playerModal}>
        <header>
          <ResearchPlayerIdentity name={player.name} primary={team.color} secondary={team.color2} meta={<>{team.abbr} · {player.position}{player.jersey!=null?' · #'+player.jersey:''}</>} artwork={<PlayerAvatar player={player} team={team} rookie={player.rookieSeason===gameSeason}/>}>
            <SidelineFinalLine player={player} result={finalResults} finished={finished}/>{(player.statusLabel || player.market?.availability?.injury) && <div className={styles.playerGameStatus}>{player.statusLabel&&<span>{player.statusLabel}</span>}{player.market?.availability?.injury&&<span>{player.market.availability.injury}</span>}{player.market?.availability?.updatedAt&&<time dateTime={player.market.availability.updatedAt}>Reported {new Date(player.market.availability.updatedAt).toLocaleString('en-US',{timeZone:'America/New_York',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})} ET</time>}</div>}
          </ResearchPlayerIdentity>
          <div className={styles.modalHeaderActions}>
            <span className={styles.modalTeam}><TeamLogo team={team} size={22}/><span>{team.name}</span></span>
            <Pressable type="button" disabled={!previousPlayer} onClick={() => previousPlayer && onSelect(previousPlayer)} aria-label="Previous player">
              <ChevronLeft size={18} />
            </Pressable>
            <Pressable type="button" disabled={!nextPlayer} onClick={() => nextPlayer && onSelect(nextPlayer)} aria-label="Next player">
              <ChevronRight size={18} />
            </Pressable>
            {!player.id.startsWith('bdl-')&&<Link prefetch={false} href={`/nfl/players/${encodeURIComponent(player.id)}`} aria-label={`Open ${player.name} full profile`}><MoveUp size={17}/></Link>}
            <Pressable type="button" onClick={onClose} aria-label="Close player details">
              <X size={19} />
            </Pressable>
          </div>
        </header>
        <ResearchSectionNav presentation="rail" label="NFL player section" value={tab} onChange={changeSection} items={[{value:'matchup',label:'Matchup',icon:<Crosshair/>},{value:'tracking',label:'NFL Tracking',icon:<Activity/>},{value:'markets',label:'Sportsbooks',icon:<BookOpen/>}]}/>
        <div className={styles.modalBody} ref={bodyRef}>
          {tab !== 'markets' && <div className={styles.modalWindows}>
            {WINDOW_OPTIONS.map(option => (
              <Pressable type="button" key={option.id} aria-pressed={detailWindow===option.id} className={detailWindow === option.id ? styles.modalWindowActive : ''} onClick={() => setDetailWindow(option.id)}>
                {option.label}
              </Pressable>
            ))}
          </div>}
          {tab === 'matchup' ? (
            <>
              <div className={styles.modalHero}>
                <div className={styles.scoreRing}>
                  <SlipSurgeLogo variant="symbol" width={18} decorative />
                  <b>{player.eligible !== false && activePlayer.hasTracking && !activePlayer.unavailableMetrics?.includes('index') ? activePlayer.index : '—'}</b>
                  <span>{activePlayer.contextLabel ?? 'ROLE'} SCORE</span>
                </div>
                <div>
                  <small>{WINDOW_OPTIONS.find(option => option.id === detailWindow)?.label}</small>
                  <strong>{activePlayer.hasTracking?activePlayer.lane:'Sample unavailable'}</strong>
                  <div className={styles.identityBadges}>
                    {activePlayer.rookieSeason === gameSeason ? <span>Rookie</span> : null}
                    {activePlayer.sampleTeam && normalizedTeam(activePlayer.sampleTeam) !== normalizedTeam(activePlayer.team) ? <span>Prior team: {activePlayer.sampleTeam}</span> : null}
                    {player.eligible === false ? <span>{player.availabilityEligible === false ? 'Unavailable for this game' : 'No current quote for this market'}</span> : null}
                  </div>
                  {!activePlayer.hasTracking&&<p>{activePlayer.rookieSeason === gameSeason ? 'Production is unavailable until a qualifying game is recorded.' : 'No qualifying production in this window. Captured markets remain available.'}</p>}
                </div>
              </div>
              <div className={styles.metricCards}>
                {MATCHUP_METRICS.map(metric => {
                  const value=playerMetricValue(activePlayer,metric)
                  return <div key={metric.field}>
                    <small>{metric.label}</small>
                    <b className={metric.score&&value!=null?scoreTone(value):undefined}>{value?.toLocaleString('en-US',{maximumFractionDigits:1})??'—'}</b>
                    {metric.score&&value!=null&&<meter min={0} max={100} value={value} aria-label={`${metric.label} score`}/>}
                  </div>
                })}
              </div>
            </>
          ) : tab === 'tracking' ? (
            <div className={styles.metricCards}>
              {TRACKING_METRICS.map(metric => {
                const value=playerMetricValue(activePlayer,metric)
                return <div key={metric.field}><small>{metric.label}</small><b>{value!=null?value.toLocaleString('en-US',{maximumFractionDigits:1})+(metric.suffix??''):'—'}</b></div>
              })}
            </div>
          ) : (
            <NflPlayerPrices key={player.id} markets={markets} initialMarket={player.contextProp??'anytime_td'}/>
          )}
        </div>
    </ModalSurface>
  )
}

function ColumnManager({ columns, visibleIds, order, onVisible, onMove, onReset, onClose }: { columns: ColumnDefinition[]; visibleIds: Set<string>; order: string[]; onVisible: (id: string) => void; onMove: (id: string, direction: -1 | 1) => void; onReset: () => void; onClose: () => void }) {
  const ordered = order.map(id => columns.find(column => column.id === id)).filter(Boolean) as ColumnDefinition[]
  return (
    <ModalSurface open onClose={onClose} label="Customize NFL board columns" backdropClassName={styles.modalTheme + ' ' + styles.modalBackdrop} backdropStyle={{ display: 'grid' }} panelClassName={styles.columnModal}>
        <header>
          <div>
            <h2>Customize columns</h2>
            <p>Choose and arrange the statistics on your board.</p>
          </div>
          <Pressable type="button" onClick={onClose}>
            <X size={19} /> Close
          </Pressable>
        </header>
        <div className={styles.columnList}>
          {ordered.map((column, index) => (
            <article key={column.id}>
              <label>
                <input data-ss-research-field="" type="checkbox" checked={visibleIds.has(column.id)} disabled={column.id === 'player'} onChange={() => onVisible(column.id)} />
                <span>
                  <b>{column.label}</b>
                  <small>{column.title}</small>
                </span>
              </label>
              <div>
                <Pressable type="button" disabled={index === 0} onClick={() => onMove(column.id, -1)} aria-label={`Move ${column.label} left`}>
                  <MoveUp size={15} />
                </Pressable>
                <Pressable type="button" disabled={index === ordered.length - 1} onClick={() => onMove(column.id, 1)} aria-label={`Move ${column.label} right`}>
                  <MoveDown size={15} />
                </Pressable>
              </div>
            </article>
          ))}
        </div>
        <footer>
          <Pressable type="button" onClick={onReset}>
            <RotateCcw size={15} /> Reset NFL layout
          </Pressable>
          <Pressable type="button" className={styles.primaryButton} onClick={onClose}>
            Done
          </Pressable>
        </footer>
    </ModalSurface>
  )
}

function ComparisonPanel({ players, teams, window, board, gameSeason, finalResults, finished, onWindow, onOpen, onRemove, onClear }: { players: PlayerRow[]; teams: SidelineTeam[]; window: SidelineWindow; board: SidelineOddsBoard; gameSeason:number; finalResults:NflPublicResult|null; finished:boolean; onWindow:(value:SidelineWindow)=>void; onOpen:(player:PlayerRow)=>void; onRemove: (id: string) => void; onClear: () => void }) {
  const [tab,setTab]=useState<'matchup'|'tracking'|'markets'>('matchup')
  const [market,setMarket]=useState('first_td')
  const [allLines,setAllLines]=useState(false)
  const scroller=useRef<HTMLDivElement>(null)
  const resetScroll=()=>{if(scroller.current){scroller.current.scrollTop=0;scroller.current.scrollLeft=0}}
  const changeSection=(value:typeof tab)=>{setTab(value);resetScroll()}
  if (!players.length) return null
  const entries=players.map(player=>({player,marketPlayer:findMarketPlayer(board,player)}))
  const marketOptions=[...new Map(entries.flatMap(({marketPlayer})=>marketPlayer?.markets.map(item=>[item.propType,{value:item.propType,label:priceMarketName(item.propType,item.label)}] as const)??[])).values()]
  const selectedMarket=marketOptions.some(item=>item.value===market)?market:marketOptions[0]?.value??''
  const books=[...new Set(entries.flatMap(({marketPlayer})=>marketPlayer?.markets.filter(item=>item.propType===selectedMarket).flatMap(item=>item.offers.map(offer=>normalizeVendor(offer.vendor)))??[]))]
    .sort((a,b)=>(PREFERRED_BOOKS.findIndex(book=>book.id===a)+1||99)-(PREFERRED_BOOKS.findIndex(book=>book.id===b)+1||99)||a.localeCompare(b))
  const row=(label:ReactNode,values:ReactNode[],key:string)=> <tr key={key}><th scope="row">{label}</th>{values.map((value,index)=><td key={players[index].id}>{value}</td>)}</tr>
  const group=(label:ReactNode,key:string)=><tr className={styles.compareGroup} key={key}><th colSpan={players.length+1}>{label}</th></tr>
  const metrics=(tab==='tracking'?TRACKING_METRICS:MATCHUP_METRICS).map(metric=>row(metric.label,players.map(player=>{
    const value=playerMetricValue(player,metric)
    return <span key={player.id} className={styles.compareMetric}><b className={metric.score&&value!=null?scoreTone(value):undefined}>{value!=null?value.toLocaleString('en-US',{maximumFractionDigits:1})+(metric.suffix??''):'—'}</b>{metric.score&&value!=null&&<meter min={0} max={100} value={value} aria-label={`${player.name} ${metric.label} score`}/>}</span>
  }),metric.field))
  return (
    <section className={styles.comparison} aria-labelledby="sideline-comparison-title" data-player-comparison>
      <header>
        <div>
          <h2 id="sideline-comparison-title">Player comparison</h2>
          <small>{players.length} of 4 players</small>
        </div>
        <Pressable type="button" onClick={onClear}>Clear</Pressable>
      </header>
      <div className={styles.compareControls}>
        <ResearchSectionNav label="Comparison section" value={tab} onChange={changeSection} items={[{value:'matchup',label:'Matchup'},{value:'tracking',label:'NFL Tracking'},{value:'markets',label:'Sportsbooks'}]}/>
        {tab==='markets'&&<Pressable type="button" className={styles.compareAllLines} aria-pressed={allLines} onClick={()=>{setAllLines(value=>!value);resetScroll()}}>All lines</Pressable>}
        {tab==='markets'?<label>Market<SelectField aria-label="Comparison market" value={selectedMarket} onChange={event=>{setMarket(event.target.value);resetScroll()}} disabled={!marketOptions.length}>{marketOptions.length?marketOptions.map(item=><option key={item.value} value={item.value}>{item.label}</option>):<option value="">No markets</option>}</SelectField></label>:<label>Sample<SelectField aria-label="Comparison sample" value={window} onChange={event=>onWindow(event.target.value as SidelineWindow)}>{WINDOW_OPTIONS.map(item=><option key={item.id} value={item.id}>{item.label}</option>)}</SelectField></label>}
      </div>
      <div ref={scroller} className={styles.compareScroller} role="region" aria-label="Player comparison table" tabIndex={0}>
        <table className={styles.compareTable} style={{'--compare-players':players.length} as CSSProperties}>
          <caption className="sr-only">{players.map(player=>player.name).join(' versus ')} · {WINDOW_OPTIONS.find(item=>item.id===window)?.label} · {tab==='matchup'?'Matchup':tab==='tracking'?'NFL Tracking':'Sportsbooks'}</caption>
          <colgroup><col className={styles.compareLabelColumn}/>{players.map(player=><col key={player.id}/>)}</colgroup>
          <thead><tr><th scope="col"><span className={styles.compareCorner}>{tab==='markets'?'Sportsbook':'Metric'}</span></th>{players.map(player=>{
            const team=teams.find(item=>normalizedTeam(item.abbr)===normalizedTeam(player.team))??teams[0]
            return <th scope="col" key={player.id}>
              <div className={styles.compareIdentity}>
                <div><PlayerAvatar player={player} team={team} rookie={player.rookieSeason===gameSeason}/><Pressable type="button" onClick={()=>onRemove(player.id)} aria-label={`Remove ${player.name} from comparison`}><X size={16}/></Pressable></div>
                <Pressable className={styles.compareName} type="button" onClick={()=>onOpen(player)} aria-label={`Open ${player.name} details from comparison`}>{player.name}</Pressable>
                <small>{player.team} · {player.position} <SidelineDesignation label={player.statusLabel??null} injury={player.market?.availability?.injury}/></small>
                <SidelineFinalLine player={player} result={finalResults} finished={finished}/>
              </div>
            </th>
          })}</tr></thead>
          <tbody>
            {tab==='matchup'&&row('SlipSurge Score',players.map(player=><span key={player.id} className={styles.compareScoreValue}><b className={scoreTone(player.index)}>{player.eligible!==false&&player.hasTracking&&!player.unavailableMetrics?.includes('index')?player.index:'—'}</b><small>{player.contextLabel??'Role'}</small></span>),'index')}
            {tab!=='markets'&&metrics}
            {tab==='matchup'&&(['first_td','anytime_td'] as const).map(propType=>{
              const offers=entries.map(({marketPlayer})=>findOffer(nflPrimaryMarket(marketPlayer,propType,'fanduel'),'fanduel'))
              const prices=offers.map(offer=>offer?.isOpeningOnly?null:offerCurrent(offer))
              return <Fragment key={propType}>
                {group(<span><BookLogo vendor="fanduel" size={17}/>{propType==='first_td'?'First touchdown':'Anytime touchdown'}</span>,propType)}
                {row('FanDuel odds',prices.map((value,index)=>americanImpliedProbability(value)!=null?<b key={players[index].id} className={styles.comparePrice}>{oddsLabel(value)}</b>:'—'),propType+'-price')}
                {row('Implied probability',prices.map((value,index)=>{const probability=americanImpliedProbability(value);return probability!=null?<b key={players[index].id}>{(probability*100).toFixed(1)}%</b>:'—'}),propType+'-probability')}
                {row(<abbr title="Relative profit payout versus the player's historical FanDuel average. This is a price change, not a touchdown probability.">Payout vs avg</abbr>,entries.map(({marketPlayer},index)=>{
                  const reference=baselineMove(marketPlayer,propType), value=reference?.deltaPct
                  if (!reference||prices[index]==null||value==null||!Number.isFinite(value)||reference.sampleGames<2) return '—'
                  return <span key={players[index].id} className={styles.compareReference}><b className={value<0?styles.weak:value>0?styles.good:undefined}>{value>0?'+':''}{(value*100).toFixed(1)}%</b><small>{reference.sampleGames}G avg {oddsLabel(Math.round(reference.averageOdds))}</small></span>
                }),propType+'-baseline')}
                {row(<span className={styles.comparePicksLabel}><PicksMark/>Observed picks</span>,entries.map(({player,marketPlayer})=><PickCount key={player.id} value={publicPickCount(marketPlayer,propType)} observed/>),propType+'-picks')}
              </Fragment>
            })}
            {tab==='matchup'&&row(<abbr title="First-touchdown implied probability divided by anytime-touchdown implied probability, at FanDuel.">FTD / ATD ratio</abbr>,entries.map(({marketPlayer})=>{
              const first=findOffer(nflPrimaryMarket(marketPlayer,'first_td','fanduel'),'fanduel'), any=findOffer(nflPrimaryMarket(marketPlayer,'anytime_td','fanduel'),'fanduel')
              const ratio=first?.isOpeningOnly||any?.isOpeningOnly?null:impliedProbabilityRatio(offerCurrent(first),offerCurrent(any))
              return ratio!=null?<b>{ratio.toFixed(2)}</b>:'—'
            }),'ratio')}
            {tab==='markets'&&row(<span className={styles.comparePicksLabel}><PicksMark/>Observed picks</span>,entries.map(({player,marketPlayer})=><PickCount key={player.id} value={publicPickCount(marketPlayer,selectedMarket)} observed/>),'market-picks')}
            {tab==='markets'&&books.map(vendor=>row(<span className={styles.compareBook}><BookLogo vendor={vendor} size={19}/>{bookName(vendor)}</span>,entries.map(({marketPlayer})=>{
              const markets=allLines?marketPlayer?.markets.filter(item=>item.propType===selectedMarket)??[]:[nflPrimaryMarket(marketPlayer,selectedMarket,vendor)].filter((item):item is NflPlayerMarket=>item!=null)
              const offers=markets.flatMap(item=>item.offers).filter(offer=>normalizeVendor(offer.vendor)===vendor)
              return offers.length?<div className={styles.compareOffers}>{offers.map((offer,index)=><span key={`${offer.type}:${offer.line}:${index}`}>{(['odds','over','under'] as NflQuoteSide[]).filter(side=>offer.current[side]!=null||offer.opening?.[side]!=null).map(side=><NflQuote key={side} offer={offer} side={side} propType={selectedMarket}/>)}</span>)}</div>:'—'
            }),vendor))}
            {tab==='markets'&&!books.length&&<tr><td colSpan={players.length+1} className={styles.noData}>No captured quotes for these players.</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function gameStatusCopy(game: SidelineGame, state: SidelineGameState | null) {
  if (!state)
    return {
      headline: game.gametime ?? 'TBD',
      detail: `${game.gameType} · Week ${game.week}`,
    }
  if (state.statusState === 'final')
    return {
      headline: `${game.away.abbr} ${state.awayScore ?? '-'} · ${game.home.abbr} ${state.homeScore ?? '-'}`,
      detail: state.summary ?? 'Final',
    }
  if (state.statusState === 'in_progress')
    return {
      headline: `${game.away.abbr} ${state.awayScore ?? 0} · ${game.home.abbr} ${state.homeScore ?? 0}`,
      detail: state.status || 'Live',
    }
  return {
    headline: state.status || game.gametime || 'TBD',
    detail: `${game.gameType} · Week ${game.week}`,
  }
}

function periodScoreCopy(state: SidelineGameState | null) {
  if (!state || state.statusState === 'scheduled') return null
  const count = Math.max(state.awayByPeriod.length, state.homeByPeriod.length)
  if (!count) return null
  return Array.from({ length: count }, (_, index) => {
    const label = index < 4 ? `Q${index + 1}` : `OT${index === 4 ? '' : index - 3}`
    return `${label} ${state.awayByPeriod[index] ?? 0}-${state.homeByPeriod[index] ?? 0}`
  }).join(' · ')
}

function availabilityLabel(player: PlayerRow) {
  if (player.statusLabel) return player.statusLabel
  const availability = player.market?.availability
  if (!availability) return null
  if (availability.active === false) return 'INACTIVE'
  if (availability.didNotPlay === true) return 'DNP'
  if (availability.gameStatus) return availability.gameStatus.toUpperCase()
  if (availability.starter === true) return 'STARTER'
  return null
}

export function SidelineBoardClient({ games, selectedId, sample, lens, odds, gameState, touchdowns, timeline, initialCapture, initialPreview, initialView = 'core', initialPreferences = DEFAULT_RESEARCH_PREFERENCES, initialBook, initialFinalResults=null }: { games: SidelineGame[]; selectedId: string; sample: string; lens: SidelineLens; odds: SidelineOddsBoard | PackedOdds; gameState: SidelineGameState | null; touchdowns: NflTouchdownEvent[] | null; timeline: string[]; initialCapture?: string | null; initialPreview?: { player?: number; line?: number } | null; initialView?: string; initialPreferences?: ResearchPreferences; initialBook?: string; initialFinalResults?:NflPublicResult|null }) {
  const router = useRouter()
  const { items: watchlistItems, add: addWatchlist, remove: removeWatchlist } = useWatchlist()
  const selected = games.find(game => game.id === selectedId) ?? games[0]
  const [windowId, setWindowId] = useState<SidelineWindow>('season')
  const [secondaryGroups, setSecondaryGroups] = useState<Set<string>>(() => new Set())
  const [view, setView] = useState<BoardView>(initialPreview ? 'props' : VIEW_OPTIONS.find(option=>option.id===initialView)?.id ?? 'core')
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all')
  const [activeProp, setActiveProp] = useState('receiving_yards')
  const [shareProp,setShareProp]=useState('anytime_td')
  const [activeBook, setActiveBook] = useState(()=>initialResearchBook(initialBook,initialPreferences,'fanduel'))
  const [expanded, setExpanded] = useState<PlayerRow | null>(null)
  const [compareIds, setCompareIds] = useState<string[]>([])
  const initialOdds = useMemo(() => unpackSidelineBoard(odds), [odds])
  const marketStory = useSidelineMarket(selectedId, initialOdds, gameState, touchdowns, timeline, initialCapture, view === 'odds-board', [...new Set([...(expanded?[expanded.id]:[]),...compareIds])].slice(0,4).sort().join(','), view==='props'?activeProp:'', activeBook)
  const finished = initialFinalResults?.status==='final' || marketStory.gameState?.statusState==='final' || !marketStory.gameState && selected.awayScore!=null && selected.homeScore!=null
  const finalResults = useSidelineFinals(selectedId, finished, initialFinalResults)
  const { index: frameIndex, select: setFrameIndex, timeline: history } = marketStory
  const [sorts, setSorts] = useState<SortEntry[]>([{ id: 'index', direction: 'desc' }])
  const [stickySort, setStickySort] = useState(false)
  const [highlighter, setHighlighter] = useState(false)
  const [highlightColor, setHighlightColor] = useState<HighlightColor>('lime')
  const [eraser, setEraser] = useState(false)
  const [highlights, setHighlights] = useState<Record<string, HighlightColor>>({})
  const [erased, setErased] = useState<Set<string>>(new Set())
  const [conditionsOpen, setConditionsOpen] = useState(false)
  const [toolsOpen, setToolsOpen] = useState(false)
  const [slateEdgeOpen, setSlateEdgeOpen] = useState(false)
  const [columnsOpen, setColumnsOpen] = useState(false)
  const [collapsedTeams, setCollapsedTeams] = useState<Set<string>>(new Set())
  const [preferencesReady, setPreferencesReady] = useState(false)
  useEffect(() => {
    if (!preferencesReady || !location.hash.startsWith('#nfl-player-')) return
    const id = decodeURIComponent(location.hash.slice(1))
    const frame = requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ block: 'center', inline: 'nearest' }))
    return () => cancelAnimationFrame(frame)
  }, [preferencesReady])
  const [highlightsReady, setHighlightsReady] = useState(false)
  const [matrices, setMatrices] = useState<NflMatrix[]>([])
  const [saveMessage, setSaveMessage] = useState('')
  const saveLocks = useRef(new Set<string>())
  const board = marketStory.board
  const currentBoard = marketStory.current
  const sourceBoards = useMemo(() => (currentBoard === board ? [board] : [currentBoard, board]), [currentBoard, board])
  const availableMarkets = useMemo(() => marketCatalog(sourceBoards), [sourceBoards])
  const availablePickMarkets = useMemo(() => publicPickCatalog(sourceBoards), [sourceBoards])
  const publicPickLabels=useMemo(()=>Object.fromEntries(availablePickMarkets.map(market=>[market.propType,market.label])),[availablePickMarkets])
  const publicShares=useBoardPublicShares({sport:'nfl',gameId:selectedId,markets:view==='all'||view==='custom'?availablePickMarkets.map(market=>market.propType):['first_td','anytime_td',shareProp],at:marketStory.selectedCapture,enabled:view!=='odds-board'&&view!=='props',revision:board.picksCapturedAt,includePickTotals:view==='public-share'})
  const availableBooks = useMemo(() => sportsbookCatalog(sourceBoards), [sourceBoards])
  const bookFilter = useResearchBooks(availableBooks.map(book=>book.id),initialBook ? [] : initialPreferences.books)
  const savedItems = useMemo(() => watchlistItems.filter(item => item.status === 'pending' && item.sport.toLowerCase() === 'nfl' && item.game_pk === selected.id), [selected.id, watchlistItems])
  const savedKeys = useMemo(() => new Set(savedItems.map(item => `${normalizedTeam(item.team ?? '')}:${normalizedName(item.player_name)}:${item.prop_key.replace(/^nfl:/, '')}:${item.book ?? ''}`)), [savedItems])
  const toggleSavedMarket = useCallback(
    (player: PlayerRow, marketKey: string, vendor: string) => publicWorkspaceAccessOr(() => {
      const market = findMarketByKey(player.market, marketKey, vendor)
      const offer = findOffer(market, vendor)
      if (!market || !offer) return
      const key = `${normalizedTeam(player.team)}:${normalizedName(player.name)}:${market.key}:${vendor}`
      if (saveLocks.current.has(key)) return
      saveLocks.current.add(key)
      setSaveMessage('')
      const existing = savedItems.find(item => `${normalizedTeam(item.team ?? '')}:${normalizedName(item.player_name)}:${item.prop_key.replace(/^nfl:/, '')}:${item.book ?? ''}` === key)
      if (existing) {
        void removeWatchlist(existing.id).then(() => setSaveMessage('Removed from watchlist.')).catch(() => setSaveMessage('Could not remove selection. Please try again.')).finally(() => saveLocks.current.delete(key))
        return
      }
      if (!player.market || nflMarketExclusion(player.market, selected.season) || offer.isOpeningOnly || offerCurrent(offer) == null) {
        saveLocks.current.delete(key)
        setSaveMessage('No available price to save.')
        return
      }
      void addWatchlist(nflWatchlistSelection(player.market, market, offer, 'over', { id: selected.id, gameday: selected.gameday }))
        .then(() => setSaveMessage('Saved. Open Watchlist to review and post your pick.'))
        .catch(() => setSaveMessage('Could not save selection. Check that you are signed in and try again.'))
        .finally(() => saveLocks.current.delete(key))
    }),
    [addWatchlist, removeWatchlist, savedItems, selected.gameday, selected.id, selected.season],
  )
  const columns = useColumnDefinitions({
    markets: availableMarkets,
    pickMarkets: availablePickMarkets,
    books: availableBooks,
    board,
    game: selected,
    savedKeys,
    onToggleSaved: toggleSavedMarket,
    publicShares:publicShares.series,shareLoading:publicShares.loading,publicShareView:view==='public-share',
  })
  const columnSignature = columns.map(column => column.id).join('|')
  const defaultOrder = useMemo(() => columnSignature.split('|'), [columnSignature])
  const defaultVisible = useMemo(() => new Set(columns.filter(column => GAME_DAY_ALWAYS_VISIBLE.has(column.id) || (column.propType != null && GAME_DAY_PROP_TYPES.has(column.propType))).map(column => column.id)), [columns])
  const [columnOrder, setColumnOrder] = useState<string[]>(defaultOrder)
  const [visibleIds, setVisibleIds] = useState<Set<string>>(defaultVisible)
  const windowData = lens.windows[windowId]

  useEffect(() => {
    let active = true
    const loadMatrices = async () => {
      if (currentPublicWorkspace()) return
      try {
        const response = await fetch('/api/nfl-matrices', {
          cache: 'no-store',
        })
        if (!response.ok) return
        const payload = (await response.json()) as { matrices?: NflMatrix[] }
        if (active) setMatrices(payload.matrices ?? [])
      } catch {
        /* signed-out and unavailable matrix states are non-fatal */
      }
    }
    void loadMatrices()
    window.addEventListener('ss:nfl-matrices-updated', loadMatrices)
    return () => {
      active = false
      window.removeEventListener('ss:nfl-matrices-updated', loadMatrices)
    }
  }, [])

  useEffect(() => {
    const animationFrame = window.requestAnimationFrame(() => {
      try {
        const raw = window.localStorage.getItem(PREFS_KEY)
        if (raw) {
          const prefs = JSON.parse(raw) as {
            order?: string[]
            visible?: string[]
          }
          const known = new Set(defaultOrder)
          const savedOrder = (prefs.order ?? []).filter(id => known.has(id))
          setColumnOrder([...savedOrder, ...defaultOrder.filter(id => !savedOrder.includes(id))])
          if (prefs.visible?.length) setVisibleIds(new Set(['player', ...prefs.visible.filter(id => known.has(id))]))
        }
      } catch {
        /* local preferences are optional */
      } finally {
        setPreferencesReady(true)
      }
    })
    return () => window.cancelAnimationFrame(animationFrame)
  }, [defaultOrder])

  useEffect(() => {
    if (!preferencesReady) return
    try {
      window.localStorage.setItem(PREFS_KEY, JSON.stringify({ order: columnOrder, visible: Array.from(visibleIds) }))
    } catch {
      /* private mode */
    }
  }, [columnOrder, preferencesReady, visibleIds])

  useEffect(() => {
    const key = `slipsurge:sideline:highlights:v1:${selectedId}`
    const animationFrame = window.requestAnimationFrame(() => {
      try {
        setHighlights(JSON.parse(window.localStorage.getItem(key) ?? '{}'))
      } catch {
        setHighlights({})
      } finally {
        setHighlightsReady(true)
      }
    })
    return () => window.cancelAnimationFrame(animationFrame)
  }, [selectedId])

  useEffect(() => {
    if (!highlightsReady) return
    const key = `slipsurge:sideline:highlights:v1:${selectedId}`
    try {
      window.localStorage.setItem(key, JSON.stringify(highlights))
    } catch {
      /* private mode */
    }
  }, [highlights, highlightsReady, selectedId])

  const baseRows = useMemo(() => {
    const matchupTeams = new Set([selected.away.abbr, selected.home.abbr].map(normalizedTeam))
    const marketPlayers = [...new Map([...(board.availabilityPlayers ?? []), ...board.players]
      .filter(player => matchupTeams.has(normalizedTeam(player.team))).map(player => [nflMarketPlayerKey(player), player])).values()]
    const trackingById = new Map(windowData.players.map(player => [player.id, player]))
    const trackingByName = new Map(windowData.players.map(player => [`${normalizedTeam(player.team)}:${normalizedName(player.name)}`, player]))
    const teamProfiles = new Map(windowData.teams.map(profile => [normalizedTeam(profile.team.abbr), profile]))
    const profileFor = (team: string) => teamProfiles.get(normalizedTeam(team)) ?? null
    const opponentFor = (team: string) => profileFor(normalizedTeam(team) === normalizedTeam(selected.away.abbr) ? selected.home.abbr : selected.away.abbr)
    const byId = new Map<string, PlayerRow>()
    {
      // The posted game board owns row membership. Historical samples enrich
      // those players, but must never pull a former player into a current team.
      for (const market of marketPlayers) {
        const tracked = (market.gsisId ? trackingById.get(market.gsisId) : null) ?? trackingByName.get(`${normalizedTeam(market.team)}:${normalizedName(market.name)}`) ?? null
        const base = tracked ?? buildEmptyPlayer(market)
        const identified = mergePlayerIdentity(base, market)
        const id = market.gsisId ?? base.id
        byId.set(id, {
          ...identified,
          id,
          market,
          hasTracking: Boolean(tracked),
          sampleTeam: tracked && normalizedTeam(tracked.team) !== normalizedTeam(market.team) ? tracked.team : (tracked?.sampleTeam ?? null),
          teamProfile: profileFor(market.team),
          opponentProfile: opponentFor(market.team),
          sportsbookRank: null,
          performanceRank: null,
          mm: null,
        })
      }
    }
    {
      // Before markets post, only retain players whose latest known roster is
      // one of the two teams in this game. The sample team is display context.
      for (const player of windowData.players) {
        const currentTeam = normalizedTeam(player.latestTeam || player.team)
        if (!matchupTeams.has(currentTeam)) continue
        if ([...byId.values()].some(row => row.id === player.id || normalizedTeam(row.team) === currentTeam && normalizedName(row.name) === normalizedName(player.name))) continue
        byId.set(player.id, {
          ...player,
          team: currentTeam,
          sampleTeam: normalizedTeam(player.team) !== currentTeam ? player.team : (player.sampleTeam ?? null),
          market: null,
          hasTracking: true,
          teamProfile: profileFor(currentTeam),
          opponentProfile: opponentFor(currentTeam),
          sportsbookRank: null,
          performanceRank: null,
          mm: null,
        })
      }
    }
    return Array.from(byId.values())
  }, [board, selected.away.abbr, selected.home.abbr, windowData.players, windowData.teams])

  const scoreProp = view === 'core' || view === 'touchdowns' ? 'anytime_td' : view === 'props' ? activeProp : roleFilter === 'passing' ? 'passing_yards' : roleFilter === 'receiving' ? 'receiving_yards' : roleFilter === 'rushing' ? 'rushing_yards' : 'role'
  const rows = useMemo(() => {
    const gameLine = board.gameLines.find(line => normalizedName(line.vendor) === 'fanduel') ?? board.gameLines[0]
    const { environment: unverifiedEnvironment, markets: affectedMarkets } = nflUnverifiedScoreInputs(board)
    return addNflMmRanks(
      baseRows.map(row => {
        const teamMoneyline = normalizedTeam(row.team) === normalizedTeam(selected.home.abbr) ? gameLine?.moneylineHome : gameLine?.moneylineAway
        const result = contextualNflScore(row, scoreProp, americanImpliedProbability(teamMoneyline ?? null), gameLine?.total ?? null)
        const status = nflAvailability({ availability: row.market?.availability, rosterStatus: row.market?.rosterStatus ?? row.rosterStatus }, selected.gameday)
        const marketAvailable = nflHasCurrentMarket(row.market, result.context.propType)
        return {
          ...row,
          volume: nflContextVolume(row, scoreProp),
          lane: result.context.family === 'touchdown' && row.position === 'QB' ? 'Personal scoring role' : row.lane,
          eligible: status.eligible && marketAvailable,
          availabilityEligible: status.eligible,
          marketAvailable,
          statusLabel: status.label ?? (!marketAvailable ? 'Unlisted' : null),
          baseIndex: row.index,
          index: result.score,
          contextLabel: result.context.label,
          contextProp: result.context.propType,
          unavailableMetrics: unverifiedEnvironment ? [...new Set([...(row.unavailableMetrics ?? []), 'index'])] : row.unavailableMetrics,
        }
      }),
    ).map(row => unverifiedEnvironment || affectedMarkets.has(row.contextProp ?? 'anytime_td') ? { ...row, mm: null, sportsbookRank: null, performanceRank: null } : row)
  }, [baseRows, board, scoreProp, selected.home.abbr, selected.gameday])

  const matrixMatches = useMemo(
    () => nflMatrixMatches(board, lens.windows, matrices, rows, selected.away.abbr, selected.home.abbr),
    [board, lens.windows, matrices, rows, selected.away.abbr, selected.home.abbr],
  )

  const resolvedColumns = useMemo(() => {
    const ordered = (columnOrder.map(id => columns.find(column => column.id === id)).filter(Boolean) as ColumnDefinition[]).filter(column=>!column.vendor||bookFilter.books.includes(column.vendor))
    if (view === 'custom') return ordered.filter(column => visibleIds.has(column.id))
    const positions = ROLE_OPTIONS.find(option => option.id === roleFilter)?.positions ?? []
    const activeRows = rows.filter(row => !erased.has(row.id) && (!positions.length || positions.includes(row.position)))
    const hasValue = (column: ColumnDefinition) => GAME_DAY_FOUNDATIONS.has(column.id) || GAME_DAY_SHARE_COLUMNS.has(column.id) || activeRows.some(row => column.available?.(row) || column.value(row) != null)
    if(view==='public-share')return ordered.filter(column=>column.id==='player'||column.propType===shareProp&&(column.publicShareKind||column.aggregate||column.id.startsWith('picks:')))
    if(view==='touchdowns')return ordered.filter(column=>GAME_DAY_FOUNDATIONS.has(column.id)||(column.group==='touchdowns'||column.publicShareKind&&['first_td','anytime_td'].includes(column.propType??''))&&hasValue(column))
    if (view === 'all') return ordered.filter(hasValue)
    if (view === 'core') {
      if (roleFilter === 'kicking' || roleFilter === 'defense') return ordered.filter(hasValue)
      return columns
        .filter(column => COMPACT_GAME_DAY.has(column.id) && hasValue(column))
        .map(column => ({
          ...column,
          // Compact density must not shrink multi-line market/ratio cards below their content.
          width: column.id === 'player' ? 204 : column.id.startsWith('picks:') ? 64 : column.id === 'index' ? 54 : Math.max(64, column.width),
        }))
    }
    return ordered.filter(column => GAME_DAY_FOUNDATIONS.has(column.id) || (column.group === view && hasValue(column)))
  }, [columnOrder, columns, erased, roleFilter, rows, view, visibleIds, bookFilter.books,shareProp])

  const scoreContextLabel = useMemo(() => {
    const labels = Array.from(new Set(rows.map(row => row.contextLabel).filter(Boolean)))
    return labels.length === 1 ? labels[0]! : 'Role'
  }, [rows])
  const scoreContextAbbr =
    (
      {
        'Anytime TD': 'ATD',
        'First TD': 'FTD',
        'Receiving yards': 'REC YDS',
        Receptions: 'REC',
        'Rushing yards': 'RUSH YDS',
        'Rushing attempts': 'RUSH ATT',
        'Passing yards': 'PASS YDS',
        'Passing TDs': 'PASS TD',
        'Passing attempts': 'PASS ATT',
        Completions: 'COMP',
        'Scrimmage yards': 'R+R YDS',
      } as Record<string, string>
    )[scoreContextLabel] ?? scoreContextLabel.toUpperCase()
  const displayColumns = useMemo(
    () =>
      resolvedColumns.map(column =>
        column.id === 'index'
          ? { ...column, label: `${scoreContextAbbr} SCORE`, title: `SlipSurge score for ${scoreContextLabel.toLowerCase()} using role, matchup, DvP, game environment and selected-window production` }
          : column.id === 'mm'
            ? { ...column, title: `Consensus sportsbook ${scoreContextLabel.toLowerCase()} rank minus the matching contextual analytics rank` }
            : column.id === 'roleMarket' ? { ...column, width: 168 }
              : column.id === 'ftdPct' || column.id === 'atdPct' ? { ...column, width: Math.max(124, column.width) }
                : column.id.toLowerCase().includes('ratio') ? { ...column, width: Math.max(104, column.width) }
                  : column.vendor ? { ...column, width: Math.max(152, column.width) } : column,
      ),
    [resolvedColumns, scoreContextAbbr, scoreContextLabel],
  )

  const columnById = useMemo(() => new Map(columns.map(column => [column.id, column])), [columns])
  const sortedRows = (team: string) =>
    rows
      .filter(row => {
        if (normalizedTeam(row.team) !== normalizedTeam(team) || erased.has(row.id)) return false
        if (view === 'core' && roleFilter === 'all' && !['QB', 'RB', 'FB', 'WR', 'TE'].includes(row.position)) return false
        const positions = ROLE_OPTIONS.find(option => option.id === roleFilter)?.positions ?? []
        return !positions.length || positions.includes(row.position)
      })
      .sort((a, b) => {
        if (a.eligible !== b.eligible) return a.eligible === false ? 1 : -1
        if (a.availabilityEligible !== b.availabilityEligible) return a.availabilityEligible === false ? 1 : -1
        for (const sort of sorts) {
          const column = columnById.get(sort.id)
          if (!column) continue
          const av = column.value(a)
          const bv = column.value(b)
          if (av == null && bv == null) continue
          if (av == null) return 1
          if (bv == null) return -1
          const difference = typeof av === 'string' || typeof bv === 'string' ? String(av).localeCompare(String(bv)) : av - bv
          if (difference) return sort.direction === 'asc' ? difference : -difference
        }
        return (POSITION_ORDER[a.position] ?? 20) - (POSITION_ORDER[b.position] ?? 20) || a.name.localeCompare(b.name)
      })

  const awayRows = sortedRows(selected.away.abbr)
  const homeRows = sortedRows(selected.home.abbr)
  const heat = buildBoardHeat(displayColumns, [...awayRows, ...homeRows].filter(row => row.eligible !== false))
  const comparePlayers = compareIds.map(id => rows.find(row => row.id === id)).filter(Boolean) as PlayerRow[]
  const ladderScores = useMemo(
    () =>
      new Map(
        rows.flatMap(row =>
          row.market && row.eligible !== false && !row.unavailableMetrics?.includes('index')
            ? [
                [
                  row.market.id,
                  {
                    score: row.index,
                    mm: row.mm,
                    label: row.contextLabel ?? 'Score',
                  },
                ] as const,
              ]
            : [],
        ),
      ),
    [rows],
  )
  const allTeams = [selected.away, selected.home]

  const changeSort = (id: string) => {
    setSorts(current => {
      const existing = current.find(item => item.id === id)
      if (!stickySort) return [{ id, direction: existing?.direction === 'desc' ? 'asc' : 'desc' }]
      if (!existing) return [...current, { id, direction: 'desc' }]
      if (existing.direction === 'desc') return current.map(item => (item.id === id ? { ...item, direction: 'asc' } : item))
      return current.filter(item => item.id !== id)
    })
  }

  const toggleCompare = (id: string) => setCompareIds(current => (current.includes(id) ? current.filter(item => item !== id) : current.length < 4 ? [...current, id] : current))
  const toggleHighlight = (row: PlayerRow, column: ColumnDefinition) => {
    if (!highlighter || column.id === 'player') return
    const key = `${row.id}:${column.id}`
    setHighlights(current => {
      const next = { ...current }
      if (next[key] === highlightColor) delete next[key]
      else next[key] = highlightColor
      return next
    })
  }
  const moveColumn = (id: string, direction: -1 | 1) =>
    setColumnOrder(current => {
      const index = current.indexOf(id)
      const next = index + direction
      if (index < 0 || next < 0 || next >= current.length) return current
      const copy = [...current]
      ;[copy[index], copy[next]] = [copy[next], copy[index]]
      return copy
    })

  if (!selected) return null
  const frameTime = marketStory.capturedAt ?? board.capturedAt
  const capturedLabel = frameTime
    ? new Date(frameTime).toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        timeZone: 'America/New_York',
      }) + ' ET'
    : 'Awaiting markets'
  const storyLabel = marketStory.loading ? 'Loading…' : marketStory.selectedCapture == null
    ? frameTime ? 'Latest' : 'Awaiting markets'
    : frameIndex === 0 ? 'First capture' : `Capture ${frameIndex + 1}`
  const statusCopy = gameStatusCopy(selected, marketStory.gameState)
  const periodScores = periodScoreCopy(marketStory.gameState)
  const gameSummary = <NflGameSummary key={selected.id} game={selected} board={board} preferredBooks={initialPreferences.books} at={marketStory.selectedCapture} loadingPrices={marketStory.loading}/>
  return (
    <NflScorerProvider gameId={selectedId} events={marketStory.touchdowns}><div className={`${styles.page} ${view === 'core' ? styles.compactBoard : ''}`} data-nfl-workspace={view}>{view!=='odds-board'&&<h1 className="sr-only">The Sideline · NFL research</h1>}
      {view!=='odds-board' && board.availabilityStale ? <p role="status">Checking current player availability. Rankings and prices are paused until the report is verified. <Pressable type="button" onClick={marketStory.retry}>Retry</Pressable></p> : null}
      <div className={styles.workspaceGrid}>
      {view !== 'odds-board' && gameSummary}
      <div className={styles.controlPanel}>
      <section className={styles.controlBar} aria-label="Board tools">
        <div className={styles.windowPicker}>
          <SelectField aria-label="NFL analysis window" value={windowId} onChange={event => setWindowId(event.target.value as SidelineWindow)}>
            {WINDOW_OPTIONS.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
          </SelectField>
        </div>
        <div className={styles.windowTabs}>
          {WINDOW_OPTIONS.map(option => (
            <Pressable key={option.id} type="button" aria-pressed={windowId===option.id} className={windowId === option.id ? styles.activeControl : ''} aria-label={option.label} onClick={() => setWindowId(option.id)}>
              {option.label.replace('Last ', 'L')}
            </Pressable>
          ))}
        </div>
        <Pressable type="button" aria-label="Columns" title="Columns" onClick={() => setColumnsOpen(true)}>
          <Columns3 size={15} /> Columns
        </Pressable>
        <Pressable type="button" aria-label="Tools" title="Tools" aria-expanded={toolsOpen} className={toolsOpen ? styles.activeControl : ''} onClick={() => setToolsOpen(value => !value)}>
          <Sparkles size={15} /> Tools
        </Pressable>
        <Pressable type="button" aria-label="Slate Edge" title="Slate Edge" className={styles.slateEdgeButton} onClick={() => setSlateEdgeOpen(true)}>
          <Crosshair size={15} /> Slate Edge
        </Pressable>
        <NflTouchdownTracker
          events={marketStory.touchdowns}
          onJumpToGame={(gameId) => router.push(publicWorkspaceHref(`/the-sideline?date=${selected.gameday}&game=${encodeURIComponent(gameId)}`))}
        />
      </section>
      {view !== 'odds-board' && <NflLastSeen board={board} />}
      {saveMessage ? <p role="status">{saveMessage}</p> : null}
      {matrices.some(matrix => matrix.enabled) ? <div className={styles.matrixLegend} aria-label="Active matrix matches">
        {matrices.filter(matrix => matrix.enabled).map(matrix => <Pressable key={matrix.id} type="button" style={{ borderColor: matrix.color }} onClick={() => window.dispatchEvent(new Event('ss:open-nfl-matrices'))}>
          <i style={{ background: matrix.color }} />{matrix.name} · {[...matrixMatches.values()].filter(matches => matches.some(match => match.id === matrix.id)).length} matches
        </Pressable>)}
      </div> : null}


      {view !== 'odds-board' && <section className={`${styles.storyGrid} ${styles.marketContext}`} data-expanded={conditionsOpen}>
        <Pressable className={styles.conditionsToggle} type="button" aria-expanded={conditionsOpen} aria-label={`Market Story, ${storyLabel}. Game status and conditions, ${statusCopy.headline}`} onClick={() => setConditionsOpen(value => !value)}>
          <span>{statusCopy.headline}</span>
          <strong>Market Story</strong>
          <span className={styles.captureTag} data-replay={marketStory.selectedCapture != null}>{storyLabel}</span>
          <ChevronDown size={15} aria-hidden="true"/>
        </Pressable>
        <article className={styles.stadiumCard} style={{ '--home-color': selected.home.color } as CSSProperties}>
          <small>Conditions</small>
          <strong>{selected.stadium ?? 'Stadium TBD'}</strong>
          <span>
            {selected.weatherSummary ?? 'Weather unavailable'}
          </span>
        </article>
        <article>
          <small>Game status</small>
          <strong>{statusCopy.headline}</strong>
          <span>{periodScores ?? statusCopy.detail}</span>
        </article>
        <article className={styles.marketStory}>
          <div>
            <small>Market Story</small>
            <strong>{storyLabel}</strong>
          </div>
          {marketStory.error ? (
            <span role="alert">
              {marketStory.error}{' '}
              <Pressable type="button" onClick={marketStory.retry}>
                Retry
              </Pressable>
            </span>
          ) : null}
          <input data-ss-research-field="" aria-label="Market Story capture" type="range" min={0} max={Math.max(0, history.length - 1)} value={frameIndex} disabled={history.length < 2} onChange={event => setFrameIndex(Number(event.target.value))} />
          <span className={marketStory.loading ? styles.captureLoading : undefined}>
            {capturedLabel}
            {board.picksCapturedAt ? ` · Picks ${new Date(board.picksCapturedAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' })} ET` : ''}
          </span>
        </article>
      </section>}

      {view !== 'odds-board' && board.status !== 'ready' ? (
        <section className={styles.marketStatus}>
          <div>
            <strong>{board.status === 'not-posted' ? 'Player markets have not posted yet' : 'Sportsbook feed is temporarily unavailable'}</strong>
            <span>{board.status === 'not-posted' ? 'Tracking, matchup and team context remain available. Odds columns will appear automatically when books publish this game.' : 'The board is showing the last valid context without inventing or zero-filling missing prices.'}</span>
          </div>
        </section>
      ) : null}

      {toolsOpen ? (
        <section className={styles.toolsPanel}>
          <Pressable type="button" className={stickySort ? styles.toolActive : ''} onClick={() => setStickySort(value => !value)}>
            <Layers3 size={15} /> Sticky sort {stickySort ? 'on' : 'off'}
          </Pressable>
          <Pressable
            type="button"
            className={highlighter ? styles.toolActive : ''}
            onClick={() => {
              setHighlighter(value => !value)
              setEraser(false)
            }}
          >
            <Highlighter size={15} /> Highlighter
          </Pressable>
          <div className={styles.palette}>
            {(['lime', 'cyan', 'amber', 'rose'] as HighlightColor[]).map(color => (
              <Pressable
                key={color}
                type="button"
                className={`${styles[color]} ${highlightColor === color ? styles.paletteActive : ''}`}
                onClick={() => {
                  setHighlightColor(color)
                  setHighlighter(true)
                  setEraser(false)
                }}
                aria-label={`${color} highlighter`}
              />
            ))}
          </div>
          <Pressable
            type="button"
            className={eraser ? styles.eraseActive : ''}
            onClick={() => {
              setEraser(value => !value)
              setHighlighter(false)
            }}
          >
            <Eraser size={15} /> Eraser
          </Pressable>
          <Pressable
            type="button"
            onClick={() => {
              setSorts([{ id: 'index', direction: 'desc' }])
              setHighlights({})
              setErased(new Set())
            }}
          >
            <RotateCcw size={15} /> Clear board tools
          </Pressable>
        </section>
      ) : null}

      {!['core','props','odds-board'].includes(view) && <ResearchBookFilter available={availableBooks.map(book=>book.id)} selected={bookFilter.books} onChange={bookFilter.setBooks}/>}
      {view !== 'odds-board' && <div className={styles.boardPickers}>
        <SelectField aria-label="Board view" value={view} onChange={event => setView(event.target.value as BoardView)}>
          {VIEW_OPTIONS.filter(option => option.id !== 'odds-board').map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
        </SelectField>
        <SelectField aria-label="Player position" value={roleFilter} onChange={event => setRoleFilter(event.target.value as RoleFilter)}>
          {ROLE_OPTIONS.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
        </SelectField>
      </div>}
      {view !== 'odds-board' && <ResearchSectionNav presentation="rail" className={styles.boardSections} label="NFL board column groups" value={view} onChange={setView} items={VIEW_OPTIONS.filter(option=>option.id!=='odds-board').map(option=>({value:option.id,label:option.label}))}/>}
      {view==='public-share'&&<div className={shareStyles.controls}><label>Public market<SelectField aria-label="NFL public share market" value={shareProp} onChange={event=>setShareProp(event.target.value)}>{availablePickMarkets.map(market=><option key={market.propType} value={market.propType}>{market.label}</option>)}</SelectField></label></div>}
      {publicShares.error&&view!=='odds-board'&&view!=='props'&&<p className={shareStyles.note} role="status">Public shares could not update. Displayed observations retain their recorded times.</p>}
      {view !== 'odds-board' && <nav className={styles.roleTabs} aria-label="NFL position lanes">
        {ROLE_OPTIONS.map(option => (
          <Pressable key={option.id} type="button" aria-pressed={roleFilter===option.id} className={roleFilter === option.id ? styles.roleActive : ''} onClick={() => setRoleFilter(option.id)}>
            {option.label}
          </Pressable>
        ))}
      </nav>}

      </div>
      </div>
      {view === 'odds-board' ? <NflOddsBoard summary={gameSummary} date={selected.gameday} phase={marketStory.oddsBoardPhase} market={activeProp} onMarket={setActiveProp} vendor={activeBook} onVendor={setActiveBook}/> : view === 'props' ? (
        <LadderBoard
              teams={[selected.away,selected.home]}
          board={board}
          prop={activeProp}
          onProp={setActiveProp}
          vendor={activeBook}
          onVendor={setActiveBook}
          scores={ladderScores}
          game={selected}
          finalResults={finalResults}
          finished={finished}
          initialPreview={initialPreview}
          matrixMatches={new Map(rows.flatMap(row => row.market ? [[row.market.id, matrixMatches.get(row.id) ?? []] as const] : []))}
          onPlayer={id => {
            const row = rows.find(row => row.market?.id === id)
            if (row) setExpanded(row)
          }}
        />
      ) : (
        [
          {
            team: selected.away,
            opponent: selected.home,
            rows: awayRows,
            side: 'away' as const,
          },
          {
            team: selected.home,
            opponent: selected.away,
            rows: homeRows,
            side: 'home' as const,
          },
        ].map(section => (
          <section className={styles.teamBoard} key={section.team.abbr} style={{ '--team-color': section.team.color } as CSSProperties}>
            <TeamSummary
              team={section.team}
              opponent={section.opponent}
              rows={section.rows}
              board={board}
              selectedWindow={windowId}
              side={section.side}
              savedCount={savedItems.filter(item => normalizedTeam(item.team ?? '') === normalizedTeam(section.team.abbr)).length}
              collapsed={collapsedTeams.has(section.team.abbr)}
              onToggle={() =>
                setCollapsedTeams(current => {
                  const next = new Set(current)
                  if (next.has(section.team.abbr)) next.delete(section.team.abbr)
                  else next.add(section.team.abbr)
                  return next
                })
              }
              onSelectPlayer={setExpanded}
            />
            {!collapsedTeams.has(section.team.abbr) ? (
              <div className={styles.tableScroller} key={`${view}:${roleFilter}`} role="region" aria-label={`${section.team.name} player statistics`} tabIndex={0}>
                <table
                  className={styles.boardTable}
                  style={{
                    minWidth: `calc(${displayColumns.filter(column => !column.sticky).reduce((total, column) => total + column.width, 0)}px + ${displayColumns.some(column => column.sticky) ? 'var(--player-column-width)' : '0px'})`,
                  }}
                >
                  <thead>
                    <tr>
                      {displayColumns.map(column => {
                        const sort = sorts.find(item => item.id === column.id)
                        const rank = sorts.findIndex(item => item.id === column.id)
                        const isPublicPicks = column.id.startsWith('picks:')
                        return (
                          <th
                            key={column.id}
                            className={`${column.sticky ? styles.stickyCell : ''} ${isPublicPicks ? styles.picksColumn : ''}`}
                            style={{
                              width: column.sticky ? 'var(--player-column-width)' : column.width,
                              minWidth: column.sticky ? 'var(--player-column-width)' : column.width,
                            }}
                          >
                            <Pressable type="button" aria-label={column.title} onClick={() => changeSort(column.id)}>
                              {column.brand ? <SlipSurgeLogo className={styles.scoreLogo} variant="symbol" width={16} /> : column.vendor ? <BookLogo vendor={column.vendor} size={14} /> : isPublicPicks ? <PicksMark/> : null}
                              <span>{isPublicPicks?column.label.replace(/ PICKS$/,''):column.label}</span>
                              {sort ? (
                                <em>
                                  {sort.direction === 'desc' ? <ChevronDown size={9} /> : <ChevronUp size={9} />}
                                  {stickySort ? rank + 1 : ''}
                                </em>
                              ) : null}
                            </Pressable>
                          </th>
                        )
                      })}
                    </tr>
                  </thead>
                  <tbody>
                    {section.rows.map((player, index) => {
                      const compareActive = compareIds.includes(player.id)
                      const groupKey = `${section.team.abbr}:${player.availabilityEligible === false ? 'unavailable' : 'unlisted'}`
                      const secondaryOpen = player.eligible !== false || secondaryGroups.has(groupKey)
                      return (
                        <Fragment key={player.id}>
                        {player.eligible === false && (index === 0 || section.rows[index - 1].eligible !== false || section.rows[index - 1].availabilityEligible !== player.availabilityEligible) ? <tr className={styles.secondaryPlayers}><td colSpan={displayColumns.length}><Pressable type="button" aria-expanded={secondaryOpen} onClick={() => setSecondaryGroups(current => { const next = new Set(current); if (next.has(groupKey)) next.delete(groupKey); else next.add(groupKey); return next })}><ChevronDown size={14}/><strong>{player.availabilityEligible === false ? 'Unavailable for this game' : 'Unlisted in this market'}</strong><span>{section.rows.filter(row => row.eligible === false && row.availabilityEligible === player.availabilityEligible).length}</span></Pressable><small>Research available · excluded from rankings</small></td></tr> : null}
                        {secondaryOpen ? <tr
                          key={player.id}
                          id={`nfl-player-${selected.id}-${player.id}`}
                          className={`${eraser ? styles.eraserRow : ''} ${player.eligible === false ? styles.unavailableRow : ''}`}
                          onClick={() => {
                            if (eraser) setErased(current => new Set([...current, player.id]))
                          }}
                        >
                          {displayColumns.map(column => {
                            const highlight = highlights[`${player.id}:${column.id}`]
                            const automaticHeat = heatStyle(heat.get(`${player.id}:${column.id}`))
                            const matches = matrixMatches.get(player.id) ?? []
                            return (
                              <td
                                key={column.id}
                                className={`${column.sticky ? styles.stickyCell : ''} ${column.id.startsWith('picks:') ? styles.picksColumn : ''} ${automaticHeat ? styles.heatCell : ''} ${highlight ? styles[`highlight${highlight.charAt(0).toUpperCase()}${highlight.slice(1)}`] : ''}`}
                                style={{
                                  width: column.sticky ? 'var(--player-column-width)' : column.width,
                                  minWidth: column.sticky ? 'var(--player-column-width)' : column.width,
                                  ...automaticHeat,
                                }}
                                onClick={() => toggleHighlight(player, column)}
                              >
                                {column.id === 'player' && matches.length ? (
                                  <span className={styles.matrixRail} aria-label={`Matches ${matches.map(matrix => matrix.name).join(', ')}`}>
                                    {matches.slice(0, 5).map(matrix => (
                                      <i key={matrix.id} style={{ background: matrix.color }} />
                                    ))}
                                    {matches.length > 5 ? <b>+{matches.length - 5}</b> : null}
                                  </span>
                                ) : null}
                                {column.id === 'player' ? (
                                  <>
                                  <div className={styles.playerCell}>
                                    <span className={styles.depth}>{player.eligible === false ? '—' : index + 1}</span>
                                    <PlayerAvatar player={player} team={section.team} rookie={player.rookieSeason===selected.season} />
                                    <Pressable
                                      type="button"
                                      className={styles.playerName}
                                      onClick={event => {
                                        event.stopPropagation()
                                        setExpanded(player)
                                      }}
                                    >
                                      <b>{player.name}<NflScorerBadges player={player.market ?? player} /></b>
                                      <small className={styles.playerRole}>
                                        <span>{player.position}{player.jersey!=null ? ` · #${player.jersey}` : ''}</span>
                                        <SidelineDesignation label={availabilityLabel(player)} injury={player.market?.availability?.injury}/>
                                      </small>
                                      {player.sampleTeam && normalizedTeam(player.sampleTeam)!==normalizedTeam(player.team) ? <span className={styles.sampleTeam}>{player.sampleTeam} sample</span> : null}
                                      <SidelineFinalLine player={player} result={finalResults} finished={finished} market={view==='touchdowns'?'anytime_td':undefined} />
                                      {matches.length ? <span className={styles.matrixNames}>{matches.map(matrix => <span key={matrix.id} style={{ color: matrix.color }}>{matrix.name}</span>)}</span> : null}
                                    </Pressable>
                                    <Pressable
                                      type="button"
                                      className={compareActive ? styles.compareActive : ''}
                                      onClick={event => {
                                        event.stopPropagation()
                                        toggleCompare(player.id)
                                      }}
                                      aria-label={`Compare ${player.name}`}
                                      aria-pressed={compareActive}
                                    >
                                      {compareActive ? <Minus size={14} /> : <Plus size={14} />}
                                    </Pressable>
                                    <Pressable
                                      type="button"
                                      onClick={event => {
                                        event.stopPropagation()
                                        setExpanded(player)
                                      }}
                                      aria-label={`Open ${player.name}`}
                                    >
                                      <ChevronDown size={14} />
                                    </Pressable>
                                  </div>
                                  {view==='public-share'&&<PlayerMarketPickTotals sport="nfl" position={player.position} player={player.name} market={shareProp} rows={publicShares.pickTotals[nflPublicSharePlayer(player.name,player.team)]} labels={publicPickLabels} loading={publicShares.loading} error={publicShares.error}/>}
                                  </>
                                ) : (
                                  player.eligible === false && ['index', 'mm'].includes(column.id) ? '—' : column.render(player)
                                )}
                              </td>
                            )
                          })}
                        </tr> : null}
                        </Fragment>
                      )
                    })}
                  </tbody>
                </table>
                {!section.rows.length ? (
                  <div className={styles.emptyTeam}>
                    <Eye size={18} />
                    <span>No posted player markets or tracking rows for {section.team.abbr} in this capture.</span>
                  </div>
                ) : null}
              </div>
            ) : null}
          </section>
        ))
      )}

      <ComparisonPanel players={comparePlayers} teams={allTeams} window={windowId} board={board} gameSeason={selected.season} finalResults={finalResults} finished={finished} onWindow={setWindowId} onOpen={setExpanded} onRemove={id => setCompareIds(current => current.filter(item => item !== id))} onClear={() => setCompareIds([])} />

      <NflSlateEdgeOverlay open={slateEdgeOpen} date={selected.gameday} sample={sample} onClose={() => setSlateEdgeOpen(false)} />

      <>
              {expanded ? (
                <PlayerModal
                  player={
                    rows.find(row => row.id === expanded.id) ?? {
                      ...expanded,
                      market: null,
                    }
                  }
                  players={rows}
                  team={allTeams.find(team => normalizedTeam(team.abbr) === normalizedTeam(expanded.team)) ?? selected.away}
                  lens={lens}
                  board={board}
                  game={selected}
                  gameSeason={selected.season}
                  finalResults={finalResults}
                  finished={finished}
                  initialWindow={windowId}
                  onSelect={setExpanded}
                  onClose={() => setExpanded(null)}
                />
              ) : null}
              {columnsOpen ? (
                <ColumnManager
                  columns={columns}
                  visibleIds={visibleIds}
                  order={columnOrder}
                  onVisible={id =>
                    setVisibleIds(current => {
                      const next = new Set(current)
                      if (next.has(id)) next.delete(id)
                      else next.add(id)
                      next.add('player')
                      return next
                    })
                  }
                  onMove={moveColumn}
                  onReset={() => {
                    setColumnOrder(defaultOrder)
                    setVisibleIds(defaultVisible)
                  }}
                  onClose={() => setColumnsOpen(false)}
                />
              ) : null}
      </>
    </div></NflScorerProvider>
  )
}
