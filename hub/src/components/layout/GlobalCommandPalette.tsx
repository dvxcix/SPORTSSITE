'use client'

import { Pressable } from '@/components/ui/Pressable'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { useNflAccess } from '@/lib/useNflAccess'
import { isNflToolHref } from '@/lib/nflAccessPolicy'
import { hasNbaAccess, isNbaToolHref } from '@/lib/nbaAccessPolicy'
import { useAuth } from '@/context/AuthContext'
import { ChevronRight, LockKeyhole, Search, ShieldCheck, UserRound, X } from 'lucide-react'
import { Modal } from '@/components/ui/Modal'
import { SafeImage } from '@/components/ui/SafeImage'
import type { NbaSearchPlayer, NbaSearchTeam } from '@/lib/nbaEntities'
import { productAreaMeta } from './navigationConfig'
import { NBA_UPGRADE_HREF, researchNavigationHref, researchSportForPath } from './researchNavigation'
import styles from './GlobalCommandPalette.module.css'
import { MLB_HIBERNATING } from '@/lib/mlbOffseason'
import { navigationDestinations } from './navigationSearch'
import { mlbHeadshot } from '@slipsurge/core/mlb-api'
import { sportTeamLogoUrl } from '@/lib/sportTeamArtwork'
import { sportLogoUrl } from '@/lib/sportLogos'

type CommandItem = { id: string; label: string; detail: string; href: string; icon: typeof Search; image?: string | null; keywords?: string; locked?: boolean }
const destinationDetails: Record<string, string> = {
  '/feed': 'Posts, picks, and live conversations',
  '/explore': 'People, games, creators, and communities',
  '/community': 'Groups, channels, forums, and live rooms',
  '/messages': 'Direct and group conversations',
  '/dugout': 'MLB markets and game intelligence',
  '/the-sideline': 'NFL markets and matchup intelligence',
  '/the-paint': 'NBA markets and matchup intelligence',
  '/workspace': 'Watchlists, Matrices, comparisons, and notes',
  '/settings': 'Account, profile, privacy, and membership',
  '/settings/connections': 'Connect or disconnect Whop, Discord, and X',
}

const destinations: CommandItem[] = navigationDestinations.map(item => ({
  id: `${item.area}-${item.href}`,
  label: item.label,
  detail: isNbaToolHref(item.href) ? 'NBA research · Ultimate' : destinationDetails[item.href] ?? `${productAreaMeta[item.area].label} · ${productAreaMeta[item.area].eyebrow}`,
  href: item.href,
  icon: item.icon,
  image: item.sport ? sportLogoUrl(item.sport) : undefined,
  keywords: `${item.area} ${item.shortLabel ?? ''} ${productAreaMeta[item.area].eyebrow}`,
}))
type SportsResults = { players?: Array<{ mlbId: number; name: string; position?: string | null; teamName?: string | null }>; teams?: Array<{ id: number; name: string; abbr: string }> }
type NflResults = { players?: Array<{ gsis_id: string; display_name: string; position?: string | null; latest_team?: string | null; headshot?: string | null; team_logo_espn?: string | null }>; teams?: Array<{ team_abbr: string; team_name: string; team_logo_espn?: string | null }> }
type NbaResults = { players?: NbaSearchPlayer[]; teams?: NbaSearchTeam[] }

export function GlobalCommandPalette() {
  const router = useRouter()
  const pathname = usePathname()
  const { allowed: nflAccess } = useNflAccess()
  const { profile } = useAuth()
  const mlbAccess = !MLB_HIBERNATING || profile?.account_type === 'admin'
  const nbaAccess = hasNbaAccess(profile)
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [sports, setSports] = useState<{ query: string; items: CommandItem[] }>({ query: '', items: [] })
  const [active, setActive] = useState(0)
  const resultsId = useId()
  const resultsRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const focusPrimarySearch = () => {
      const input = document.querySelector<HTMLInputElement>('input[aria-label="Search SlipSurge"]')
      if (!input) return false
      const ownsSearchFocus = document.activeElement === input || document.querySelector('[role="dialog"][aria-label="Search suggestions"]')
      if (document.body.style.overflow === 'hidden' && !ownsSearchFocus) return false
      input.focus(); input.select()
      window.dispatchEvent(new CustomEvent('slipsurge:focus-search'))
      return true
    }
    const show = () => { if (focusPrimarySearch()) return; setActive(0); setOpen(true) }
    const keydown = (event: KeyboardEvent) => { if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); if (focusPrimarySearch()) return; setActive(0); setOpen(value => !value) } }
    window.addEventListener('slipsurge:open-command', show); window.addEventListener('keydown', keydown)
    return () => { window.removeEventListener('slipsurge:open-command', show); window.removeEventListener('keydown', keydown) }
  }, [])
  useEffect(() => {
    const value = query.trim()
    if (!open || value.length < 2) return
    let cancelled = false
    const controller = new AbortController()
    const timer = window.setTimeout(async () => {
      const [mlb, nfl, nba] = await Promise.all([
        mlbAccess ? fetch(`/api/search/sports?q=${encodeURIComponent(value)}`, { signal: controller.signal }).then(response => response.ok ? response.json() as Promise<SportsResults> : Promise.resolve({} as SportsResults)).catch(() => ({} as SportsResults)) : Promise.resolve({} as SportsResults),
        fetch(`/api/search/nfl?q=${encodeURIComponent(value)}`, { signal: controller.signal }).then(response => response.ok ? response.json() as Promise<NflResults> : Promise.resolve({} as NflResults)).catch(() => ({} as NflResults)),
        nbaAccess ? fetch(`/api/search/nba?q=${encodeURIComponent(value)}`, { cache: 'no-store', signal: controller.signal }).then(response => response.ok ? response.json() as Promise<NbaResults> : Promise.resolve({} as NbaResults)).catch(() => ({} as NbaResults)) : Promise.resolve({} as NbaResults),
      ])
      if (cancelled) return
      setSports({ query: value, items: [
        ...(mlb.players ?? []).slice(0, 4).map(player => ({ id: `mlb-${player.mlbId}`, label: player.name, detail: [player.teamName, player.position, 'MLB'].filter(Boolean).join(' · '), href: `/players/${player.mlbId}`, icon: UserRound, image: mlbHeadshot(player.mlbId) })),
        ...(nfl.players ?? []).slice(0, 4).map(player => ({ id: `nfl-${player.gsis_id}`, label: player.display_name, detail: [player.latest_team, player.position, 'NFL'].filter(Boolean).join(' · '), href: `/nfl/players/${player.gsis_id}`, icon: UserRound, image: player.headshot ?? player.team_logo_espn ?? sportTeamLogoUrl('nfl', player.latest_team) })),
        ...(nba.players ?? []).slice(0, 4).map(player => ({ id: `nba-${player.id}`, label: player.name, detail: [player.teamName, player.position, 'NBA'].filter(Boolean).join(' · '), href: `/nba/players/${player.id}`, icon: UserRound, image: player.headshot ?? player.teamLogo })),
        ...(mlb.teams ?? []).slice(0, 2).map(team => ({ id: `mlb-team-${team.id}`, label: team.name, detail: `${team.abbr} · MLB`, href: `/search?q=${encodeURIComponent(team.name)}`, icon: ShieldCheck, image: sportTeamLogoUrl('mlb', team.abbr) })),
        ...(nfl.teams ?? []).slice(0, 2).map(team => ({ id: `nfl-team-${team.team_abbr}`, label: team.team_name, detail: `${team.team_abbr} · NFL`, href: `/search?q=${encodeURIComponent(team.team_name)}`, icon: ShieldCheck, image: sportTeamLogoUrl('nfl', team.team_abbr) ?? team.team_logo_espn })),
        ...(nba.teams ?? []).slice(0, 2).map(team => ({ id: `nba-team-${team.id}`, label: team.name, detail: 'NBA team', href: `/nba/teams/${team.id}`, icon: ShieldCheck, image: team.logo })),
      ] })
    }, 180)
    return () => { cancelled = true; controller.abort(); window.clearTimeout(timer) }
  }, [query, nbaAccess, mlbAccess, open])
  const local = useMemo(() => {
    const value = query.trim().toLowerCase()
    return destinations.filter(item => (mlbAccess || researchSportForPath(item.href.split('?')[0]) !== 'mlb') && (!isNflToolHref(item.href) || nflAccess)
      && (!value || `${item.label} ${item.detail} ${item.keywords ?? ''}`.toLowerCase().includes(value)))
      .map(item => isNbaToolHref(item.href) && !nbaAccess ? { ...item, href: NBA_UPGRADE_HREF, detail: 'NBA research · Upgrade to Ultimate', locked: true } : item)
  }, [query, nflAccess, nbaAccess, mlbAccess])
  const searchPending = query.trim().length >= 2 && sports.query !== query.trim()
  const items = useMemo(() => {
    const results = sports.query === query.trim() ? sports.items.filter(item => (mlbAccess || !item.id.startsWith('mlb-')) && (nbaAccess || !isNbaToolHref(item.href))) : []
    const ordered = nbaAccess && isNbaToolHref(pathname ?? '')
      ? [...results.filter(item => isNbaToolHref(item.href)), ...results.filter(item => !isNbaToolHref(item.href))]
      : results
    return [...local, ...ordered]
  }, [local, sports, query, nbaAccess, mlbAccess, pathname])
  const activeIndex = Math.min(active, Math.max(0, items.length - 1))
  useEffect(() => {
    if (open) resultsRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [open, activeIndex, items])
  function close() { setOpen(false); setQuery(''); setSports({ query: '', items: [] }) }
  function navigate(href: string) { close(); router.push(researchNavigationHref(href, pathname, new URLSearchParams(window.location.search), nbaAccess)) }
  if (!open) return null
  return <Modal onClose={close} maxWidth={650} label="Search SlipSurge"><div className={styles.shell}>
    <div className={styles.header}><Search size={18}/><input data-ss-research-field="" autoFocus className={styles.input} value={query} onChange={event => { setQuery(event.target.value); setActive(0) }} onKeyDown={event => {
      if (event.key === 'ArrowDown') { event.preventDefault(); setActive(Math.max(0, Math.min(items.length - 1, activeIndex + 1))) }
      if (event.key === 'ArrowUp') { event.preventDefault(); setActive(Math.max(0, activeIndex - 1)) }
      if (event.key === 'Enter') { event.preventDefault(); if (items[activeIndex]) navigate(items[activeIndex].href); else if (query.trim()) navigate(`/search?q=${encodeURIComponent(query.trim())}`) }
      if (event.key === 'Escape') close()
    }} placeholder="Search people, players, teams, tools…" aria-label="Search SlipSurge" role="combobox" aria-expanded="true" aria-autocomplete="list" aria-controls={resultsId} aria-activedescendant={items.length ? `${resultsId}-${items[activeIndex].id}` : undefined} autoComplete="off"/>{query ? <Pressable type="button" className={styles.key} onClick={() => { setQuery(''); setActive(0) }} aria-label="Clear search"><X size={12}/></Pressable> : <kbd className={styles.key}>ESC</kbd>}</div>
    {searchPending && items.length > 0 && <div className={styles.searching} role="status">Searching players and teams…</div>}
    <div ref={resultsRef} id={resultsId} className={styles.body} role="listbox" aria-label="Search results" aria-busy={searchPending}>{items.length ? <div className={styles.section} role="group" aria-label={query ? 'Results' : 'Navigate'}><span className={styles.label} aria-hidden="true">{query ? 'Results' : 'Navigate'}</span>{items.map((item, index) => { const Icon = item.icon; return <Pressable key={item.id} id={`${resultsId}-${item.id}`} type="button" tabIndex={-1} className={styles.item} data-active={activeIndex === index} onMouseEnter={() => setActive(index)} onClick={() => navigate(item.href)} role="option" aria-selected={activeIndex === index}><span className={styles.icon}>{item.image ? <SafeImage src={item.image} alt="" width={28} height={28} style={{ objectFit: 'contain', borderRadius: 6 }} fallback={<Icon size={16}/>}/> : <Icon size={16}/>}</span><span className={styles.copy}><strong>{item.label}</strong><span>{item.detail}</span></span>{item.locked ? <LockKeyhole className={styles.arrow} size={15} aria-label="Ultimate required"/> : <ChevronRight className={styles.arrow} size={15} aria-hidden="true"/>}</Pressable> })}</div> : <div className={styles.empty} role="status"><Search size={24}/><strong>{searchPending ? 'Searching…' : 'No matching results'}</strong><span>{searchPending ? 'Finding players and teams.' : 'Press Enter to search the full network.'}</span></div>}</div>
    <div className={styles.footer}><span><kbd>↑</kbd><kbd>↓</kbd> Navigate</span><span><kbd>↵</kbd> Open</span><span><kbd>ESC</kbd> Close</span></div>
  </div></Modal>
}
