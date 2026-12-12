'use client'

import { Pressable } from '@/components/ui/Pressable'
import { SlipSurgeLogo } from '@/components/brand/SlipSurgeLogo'
import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useRef, useSyncExternalStore } from 'react'
import {
  Home, TrendingUp, MessageCircle, Users, Search, Compass,
  Bookmark, ShoppingBag,
  Bell, Star, Trophy, Activity, FlaskConical, Sparkles, CloudSun, Crosshair, Table2, Coins, Megaphone, Link2, X, Flame,
  ChartSpline, Layers3, Award, History, Settings,
  type LucideIcon,
} from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { useNflAccess } from '@/lib/useNflAccess'
import { effectiveTier, hasFullAccessOverride, hasTierAccess, type Tier } from '@slipsurge/core/tiers'
import { useResearchSport } from './useResearchSport'
import { ResearchSportSwitcher } from './ResearchSportSwitcher'
import { researchToolActive, researchNavigationHref, resolveResearchSport, researchSportForPath } from './researchNavigation'
import { hasNbaAccess } from '@/lib/nbaAccessPolicy'
import { nbaResearchNavigation } from './navigationConfig'
import { MLB_HIBERNATING } from '@/lib/mlbOffseason'
import { UpdateCenter } from './UpdateCenter'

// MLB league logo, hotlinked from ESPN's CDN — same pattern the rest of the
// app already uses for team logos (mlbstatic.com) rather than self-hosting.
const MLB_LOGO_URL = 'https://a.espncdn.com/i/teamlogos/leagues/500/mlb.png'
const NFL_LOGO_URL = 'https://a.espncdn.com/i/teamlogos/leagues/500/nfl.png'
const NBA_LOGO_URL = 'https://a.espncdn.com/i/teamlogos/leagues/500/nba.png'

const socialShortcuts = [
  { href: '/feed', label: 'Feed', icon: Home },
  { href: '/groups', label: 'Communities', icon: Users },
  { href: '/messages', label: 'Messages', icon: MessageCircle },
  { href: '/picks', label: 'Picks', icon: TrendingUp },
]
const hydrationSubscribe=()=>()=>{}

type NavLink = {
  href: string; icon: LucideIcon; label: string
  badge?: string; badgeColor?: string; ultimateOnly?: boolean; nflOnly?: boolean; nbaOnly?: boolean
}
type NavItem = NavLink | { section: string; logo?: string; nflOnly?: boolean; nbaOnly?: boolean } | null

const nav: NavItem[] = [
  { section: 'Community' },
  { href: '/feed',        icon: Home,          label: 'Feed' },
  { href: '/explore',     icon: Compass,       label: 'Explore' },
  { href: '/search',      icon: Search,        label: 'Search' },
  { href: '/picks',       icon: TrendingUp,    label: 'Picks' },
  { href: '/messages',    icon: MessageCircle, label: 'Messages' },
  { href: '/notifications',icon: Bell,         label: 'Notifications' },
  { href: '/channels', icon: MessageCircle, label: 'Live rooms' },
  null, // divider
  // A labeled section (logo header, no per-item red "MLB" badge needed
  // anymore) so these read as a distinct tool group, not just more generic
  // pages mixed in with Groups/Explore/etc.
  { section: 'MLB Research', logo: MLB_LOGO_URL },
  { href: '/dugout',      icon: FlaskConical,  label: 'The Dugout' },
  { href: '/weather-lab', icon: CloudSun,      label: 'Weather Lab' },
  { href: '/pitcher-report', icon: Crosshair,  label: 'Pitcher Report' },
  { href: '/slate-breakdown', icon: Table2,    label: 'Slate Breakdown' },
  { href: '/batter-cost', icon: Coins,         label: 'Batter Cost' },
  { href: '/odds-terminal', icon: ChartSpline, label: 'Odds Terminal' },
  { href: '/synergy',     icon: Link2,         label: 'Synergy' },
  { href: '/daily-recap', icon: Flame,         label: 'Daily Recap' },
  { href: '/spray-charts', icon: Crosshair,     label: 'Spray Charts', ultimateOnly: true },
  { href: '/the-public',  icon: Megaphone,     label: 'The Public' },
  null,
  { section: 'NFL Research', logo: NFL_LOGO_URL, nflOnly: true },
  { href: '/the-sideline', icon: Trophy, label: 'The Sideline', nflOnly: true },
  { href: '/the-sideline?view=odds-board', icon: Table2, label: 'Odds Board', nflOnly: true },
  { href: '/the-sideline?mode=cheatsheets', icon: Table2, label: 'Cheatsheets', nflOnly: true },
  { href: '/the-sideline?mode=public', icon: Megaphone, label: 'The Public', nflOnly: true },
  { href: '/the-sideline?mode=markets', icon: ChartSpline, label: 'Sportsbooks', nflOnly: true },
  { href: '/the-sideline?mode=research', icon: Crosshair, label: 'Matchup Lab', nflOnly: true },
  null,
  { section: 'NBA Research', logo: NBA_LOGO_URL, nbaOnly: true },
  ...nbaResearchNavigation.map(item => ({ href: item.href, icon: item.icon, label: item.shortLabel ?? item.label, nbaOnly: true })),
  null,
  { section: 'Connect' },
  { href: '/sports',      icon: Activity,      label: 'Live Scores', badge: 'LIVE' },
  { href: '/groups',   icon: Users,         label: 'Communities' },
  { href: '/marketplace', icon: ShoppingBag,   label: 'Matrix Marketplace', ultimateOnly: true },
  null,
  { section: 'Discover' },
  { href: '/leaderboard', icon: Trophy,        label: 'Leaderboard' },
  { href: '/missions',    icon: Award,         label: 'Missions' },
  { href: '/activity',    icon: History,       label: 'Activity Replay' },
  { href: '/creators',    icon: Star,          label: 'Creators' },
  { href: '/bookmarks',   icon: Bookmark,      label: 'Bookmarks' },
  { href: '/workspace',   icon: Layers3,       label: 'Research Workspace' },
  { href: '/pricing',     icon: Sparkles,      label: 'Memberships' },
]

export function Sidebar({ open, onClose }: { open: boolean; onClose: () => void }) {
  const path = usePathname()
  const router = useRouter()
  const searchParams = useSearchParams()
  const sidelineMode = searchParams.get('mode') ?? ''
  const paintView = searchParams.get('view') ?? ''
  const { profile } = useAuth()
  const hydrated=useSyncExternalStore(hydrationSubscribe,()=>true,()=>false)
  const { allowed: nflAllowed } = useNflAccess()
  const nflAccess=hydrated&&nflAllowed
  const { sport, chooseSport } = useResearchSport(path)
  const nbaAccess = hydrated&&hasNbaAccess(profile)
  const mlbAccess = !MLB_HIBERNATING || hydrated&&profile?.account_type === 'admin'
  const selectedSport = resolveResearchSport(sport, nflAccess, mlbAccess)
  function openResearch(next: 'nba' | 'nfl' | 'mlb') {
    chooseSport(next)
    const href = next === 'nba' ? '/the-paint' : next === 'nfl' ? '/the-sideline' : '/dugout'
    router.push(researchNavigationHref(href, path, searchParams, nbaAccess))
    onClose()
  }
  const drawerRef = useRef<HTMLElement>(null)
  const closeRef = useRef(onClose)
  useEffect(() => { closeRef.current = onClose }, [onClose])
  // Ignore the opening render. The drawer mounts on demand.
  const navigationKey = [path,sidelineMode,paintView].join(':')
  const openedAt = useRef(navigationKey)
  useEffect(() => {
    if (openedAt.current !== navigationKey) closeRef.current()
  }, [navigationKey])

  // Keep the page behind the mobile drawer stationary while it is open.
  useEffect(() => {
    if (!open) return
    const mobileQuery = window.matchMedia('(max-width: 767px), (max-width: 1024px) and (any-pointer: coarse)')
    const previousOverflow = document.body.style.overflow
    let locked = false

    const syncScrollLock = () => {
      if (mobileQuery.matches && !locked) {
        document.body.style.overflow = 'hidden'
        locked = true
      } else if (!mobileQuery.matches && locked) {
        document.body.style.overflow = previousOverflow
        locked = false
      }
    }

    syncScrollLock()
    const resize = () => { if (!mobileQuery.matches) closeRef.current(); syncScrollLock() }
    mobileQuery.addEventListener('change', resize)
    return () => {
      mobileQuery.removeEventListener('change', resize)
      if (locked) document.body.style.overflow = previousOverflow
    }
  }, [open])

  useEffect(() => {
    if (!open || !window.matchMedia('(max-width: 767px), (max-width: 1024px) and (any-pointer: coarse)').matches) return
    const previous = document.activeElement as HTMLElement | null
    drawerRef.current?.querySelector<HTMLButtonElement>('[aria-label="Close menu"]')?.focus()
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || document.body.classList.contains('ss-modal-open')) return
      if (event.key === 'Escape') { event.preventDefault(); closeRef.current(); return }
      if (event.key !== 'Tab') return
      const focusable = Array.from(drawerRef.current?.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input') ?? []).filter(element => element.getClientRects().length > 0)
      const first = focusable[0], last = focusable.at(-1)
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus() }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
    }
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('keydown', onKey); previous?.focus() }
  }, [open])

  const profileTier = effectiveTier((profile?.tier as Tier | undefined) ?? 'free', profile?.discord_advanced_claimed, profile?.admin_granted_tier as Tier | null)
  const hasUltimate = hydrated && !!profile && (hasFullAccessOverride(profile.account_type, profile.beta_access_active) || hasTierAccess(profileTier, 'ultimate'))
  const permittedNav = nav.filter(item => {
    if (!item) return true
    if (!mlbAccess && (('section' in item && item.section === 'MLB Research') || ('href' in item && researchSportForPath(item.href.split('?')[0]) === 'mlb'))) return false
    if (item.nflOnly && !nflAccess) return false
    if (!('href' in item)) return true
    if (item.ultimateOnly && !hasUltimate) return false
    return true
  })
  const groups: { heading: Extract<NavItem, { section: string }>; links: NavLink[] }[] = []
  for (const item of permittedNav) {
    if (!item) continue
    if ('section' in item) groups.push({ heading: item, links: [] })
    else groups.at(-1)?.links.push(item)
  }
  const orderedGroups = [...groups.filter(group => group.heading.section === selectedSport.toUpperCase() + ' Research'), ...groups.filter(group => group.heading.section !== selectedSport.toUpperCase() + ' Research')]
  const visibleNav: NavItem[] = orderedGroups.flatMap(group => {
    // NBA/NFL tools belong to their board's shared All tools picker.
    if (group.heading.logo && (selectedSport !== 'mlb' || group.heading.section !== 'MLB Research')) return []
    const links = group.links.filter(link => !socialShortcuts.some(shortcut => shortcut.href === link.href))
    return links.length ? [group.heading, ...links] : []
  })
  const links = visibleNav.filter((item): item is NavLink => !!item && 'href' in item)
  const primaryPages = new Set(['/explore', '/creators', '/channels', '/sports'])
  const primaryLinks = links.filter(item => primaryPages.has(item.href))
  const moreLinks = links.filter(item => !primaryPages.has(item.href))

  function active(href: string) {
    return researchToolActive(href, path, searchParams)
  }

  function renderNavItem(item: NavLink) {
    const Icon = item.icon
    return <Link key={item.href} href={researchNavigationHref(item.href,path,searchParams,nbaAccess)} prefetch={false}
      aria-current={active(item.href) ? 'page' : undefined} onClick={onClose}>
      <Icon size={18} aria-hidden="true"/><span>{item.label}</span>
    </Link>
  }

  return (
    <>
      {/* Backdrop — mobile only, dismisses the drawer on tap outside it */}
      {open && (
        <div onClick={onClose} className="ss-mobile-sidebar-backdrop md:hidden fixed inset-0 bg-[var(--overlay)]" aria-hidden="true" />
      )}
      <aside
        ref={drawerRef}
        className="ss-site-sidebar ss-member-drawer translate-x-0"
        role="dialog" aria-modal="true" aria-label="All pages"
      >
      <div className="ss-sidebar-brand" data-collapsed="false">
        <Link href="/launch" prefetch={false} onClick={onClose} aria-label="SlipSurge home"><SlipSurgeLogo variant="horizontal" width={136} decorative priority /></Link>
        <Pressable type="button" onClick={onClose} className="ss-sidebar-close md:hidden" aria-label="Close menu"><X size={18}/></Pressable>
      </div>

      <div className="ss-drawer-content">
        <ResearchSportSwitcher sport={selectedSport} nflAccess={nflAccess} nbaAccess={nbaAccess} mlbAccess={mlbAccess} onChange={openResearch}/>
        <nav className="ss-drawer-grid" aria-label="Social navigation">{socialShortcuts.map(renderNavItem)}</nav>
        <nav aria-label="All navigation">
          <h2>Discover</h2>
          <div className="ss-drawer-grid">{primaryLinks.map(renderNavItem)}</div>
          {moreLinks.length > 0 && <div className="ss-drawer-grid">{moreLinks.map(renderNavItem)}</div>}
        </nav>
        <div className="ss-drawer-footer">
          <UpdateCenter/>
          <Link href="/settings" prefetch={false} onClick={onClose}><Settings size={17}/>Settings</Link>
        </div>
      </div>
      </aside>
    </>
  )
}
