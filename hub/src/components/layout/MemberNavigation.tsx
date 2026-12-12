'use client'

import Link from 'next/link'
import { LayoutGroup, motion, useReducedMotion } from 'motion/react'
import { SPRING_SWAP } from '@/lib/ease'
import { BoardArt } from './BoardArt'
import { usePathname, useSearchParams } from 'next/navigation'
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent, type PointerEvent } from 'react'
import { ChevronDown, ChevronRight, Home, LockKeyhole, TrendingUp, Users, Trophy, Star, Settings, LifeBuoy } from 'lucide-react'
import { effectiveTier, hasFullAccessOverride, hasTierAccess, type Tier } from '@slipsurge/core/tiers'
import { useAuth } from '@/context/AuthContext'
import { useNflAccess } from '@/lib/useNflAccess'
import { hasNbaAccess } from '@/lib/nbaAccessPolicy'
import { MLB_HIBERNATING } from '@/lib/mlbOffseason'
import { sportLogoUrl } from '@/lib/sportLogos'
import { SafeImage } from '@/components/ui/SafeImage'
import { Pressable } from '@/components/ui/Pressable'
import { areaNavigation, type ProductNavItem } from './navigationConfig'
import { researchToolSections } from './researchToolCatalog'
import { availableResearchSports, researchSportForPath, researchNavigationHref, researchToolActive, type ResearchSport } from './researchNavigation'
import { UpdateCenter } from './UpdateCenter'

type Menu = ResearchSport | 'community' | 'more'
type Group = {label: string; items: ProductNavItem[]}
const subscribe = () => () => {}
const pages = [...areaNavigation.social, ...areaNavigation.community, ...areaNavigation.commerce, ...areaNavigation.research]
const find = (href: string) => pages.find(page => page.href === href)!
const community = [{label:'Community',items:[
  find('/groups'), find('/explore'), {...find('/channels'),label:'Live rooms'},
  {href:'/creators', label:'Creators', icon:Star},
]}]
const more = [
  { label:'Research', items:[find('/sports'), find('/workspace'), find('/marketplace')] },
  { label:'Activity', items:[{href:'/leaderboard', label:'Leaderboard', icon:Trophy},find('/missions'),find('/activity')] },
  { label:'Library', items:[{...find('/bookmarks'), label:'Bookmarks'},find('/notifications'),find('/search')] },
  { label:'Account', items:[{href:'/settings',label:'Settings',icon:Settings},find('/pricing'),{href:'/support',label:'Help & support',icon:LifeBuoy}] },
]
const home:Record<ResearchSport,string> = {nba:'/the-paint',nfl:'/the-sideline',mlb:'/dugout'}
const isLeague = (menu:Menu):menu is ResearchSport => menu !== 'more' && menu !== 'community'

export function MemberNavigation() {
  const path = usePathname()
  const search = useSearchParams()
  const {profile} = useAuth()
  const hydrated = useSyncExternalStore(subscribe, () => true, () => false)
  const {allowed} = useNflAccess()
  const nba = hydrated && hasNbaAccess(profile)
  const tier = effectiveTier((profile?.tier as Tier | undefined) ?? 'free',profile?.discord_advanced_claimed,profile?.admin_granted_tier as Tier | null)
  const ultimate = hydrated && !!profile && (hasFullAccessOverride(profile.account_type,profile.beta_access_active) || hasTierAccess(tier,'ultimate'))
  const leagues = availableResearchSports(hydrated && allowed,!MLB_HIBERNATING || (hydrated && profile?.account_type === 'admin'))
  const reduceMotion = useReducedMotion()
  const currentLeague = researchSportForPath(path)
  const [menu, setMenu] = useState<Menu | null>(null)
  const [pinned, setPinned] = useState(false)
  const nav = useRef<HTMLElement>(null)
  const delay = useRef<ReturnType<typeof setTimeout> | null>(null)
  const route = path + '?' + search.toString()
  const cancel = useCallback(() => {
    if (delay.current !== null) clearTimeout(delay.current)
    delay.current = null
  }, [])
  const close = useCallback(() => { cancel(); setMenu(null); setPinned(false) }, [cancel])
  function toggle(key:Menu) {
    cancel()
    if (menu === key && pinned) close()
    else { setMenu(key); setPinned(true) }
  }
  function preview(event:PointerEvent, key:Menu) {
    if (event.pointerType !== 'mouse' || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return
    cancel()
    if (key === menu || nav.current?.querySelector('.ss-nav-panel:focus-within') || document.body.classList.contains('ss-modal-open')) return
    delay.current = setTimeout(() => { setMenu(key); setPinned(false) }, 125)
  }
  function leave() {
    cancel()
    if (!pinned) delay.current = setTimeout(() => {
      if (!document.body.classList.contains('ss-modal-open') && !nav.current?.querySelector('.ss-nav-panel:focus-within')) setMenu(null)
    }, 215)
  }
  useEffect(() => {
    const outside = (event:Event) => { if (!document.body.classList.contains('ss-modal-open') && !nav.current?.contains(event.target as Node)) close() }
    const escape = (event:globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || document.body.classList.contains('ss-modal-open')) return
      const trigger = nav.current?.querySelector<HTMLButtonElement>('[aria-expanded="true"]')
      if (nav.current?.contains(document.activeElement)) trigger?.focus({preventScroll:true})
      close()
    }
    const mobile = window.matchMedia('(max-width:767px), (max-width:1024px) and (any-pointer:coarse)')
    mobile.addEventListener('change',close)
    document.addEventListener('pointerdown',outside)
    document.addEventListener('focusin',outside)
    document.addEventListener('keydown',escape)
    window.addEventListener('blur',close)
    return () => {
      cancel()
      mobile.removeEventListener('change',close)
      document.removeEventListener('pointerdown',outside)
      document.removeEventListener('focusin',outside)
      document.removeEventListener('keydown',escape)
      window.removeEventListener('blur',close)
    }
  }, [cancel,close])
  const [lastRoute,setLastRoute] = useState(route)
  if (route !== lastRoute) { setLastRoute(route); setMenu(null); setPinned(false) }
  useEffect(() => cancel, [cancel,route])
  function move(event:KeyboardEvent<HTMLDivElement>,key:Menu) {
    if (!event.currentTarget.contains(event.target as Node)) return
    if (!['ArrowDown','ArrowUp','Home','End'].includes(event.key)) return
    const host = event.currentTarget
    if (event.key === 'Home' || event.key === 'End') {
      if (menu !== key) return
    }
    event.preventDefault()
    cancel()
    setPinned(true)
    setMenu(key)
    const direction = event.key
    requestAnimationFrame(() => {
      const items = Array.from(host.querySelectorAll<HTMLElement>('.ss-nav-panel a, .ss-nav-panel button'))
      const index = items.indexOf(document.activeElement as HTMLElement)
      const next = direction === 'Home' ? 0 : direction === 'End' ? items.length-1 :
        direction === 'ArrowUp' ? (index <= 0 ? items.length - 1 : index - 1) : (index + 1) % items.length
      items[next]?.focus()
    })
  }
  function dropdown(key:Menu, label:string, groups:Group[], href?:string) {
    const league = isLeague(key)
    const featured = key === 'nba' || key === 'nfl'
    const locked = key === 'nba' && !nba
    const expanded = menu === key
    const active = league ? currentLeague === key && !locked : groups.some(group=>group.items.some(item=>researchToolActive(item.href,path,search)))
    const id = 'member-navigation-' + key
    const title = league ? label + ' tools' : label + ' pages'
    return <div key={key} className="ss-nav-group" data-current={active} data-open={expanded}
      onPointerEnter={event=>preview(event,key)} onPointerLeave={leave} onKeyDown={event=>move(event,key)}>
      {expanded && <motion.span aria-hidden="true" layoutId={reduceMotion ? undefined : "menu-hover"} transition={SPRING_SWAP} className="ss-nav-hover"/>}
      {href && <Link href={researchNavigationHref(href,path,search,nba)} prefetch={false} onClick={close}
        aria-label={locked ? label+' research · Ultimate required' : league ? label+' research' : label}
        aria-current={active ? 'location' : undefined}>
        {league ? <SafeImage src={sportLogoUrl(key)} alt="" width={24} height={24} loading="eager"/> : <Users size={17}/>}
        <span>{label}</span>{locked && <LockKeyhole size={12}/>}
      </Link>}
      <Pressable type="button" aria-expanded={expanded} aria-controls={id} aria-label={title} onClick={()=>toggle(key)}>
        {!href && <span>{label}</span>}<ChevronDown size={14} aria-hidden="true"/>
      </Pressable>
      {(expanded || key === 'more') && <motion.div id={id} hidden={!expanded} layoutId={expanded && !reduceMotion ? "member-menu" : undefined} transition={SPRING_SWAP} className="ss-nav-panel" data-menu={key} aria-label={title} role="group">
        {league && !featured && <div className="ss-nav-league"><SafeImage src={sportLogoUrl(key)} alt="" width={30} height={30}/>{label}</div>}
        <div className="ss-nav-links">{groups.map((group,i)=><section data-featured={featured && i === 0 || undefined} key={group.label+i}>
          {groups.length > 1 && !(featured && i === 0) && <h3>{league && i === 0 ? 'Featured' : group.label}</h3>}
          {group.items.map(item => <Link key={item.href} data-workspace={featured && i === 0 ? key : undefined} href={researchNavigationHref(item.href,path,search,nba)}
            aria-current={!locked && researchToolActive(item.href,path,search) ? 'page' : undefined}
            prefetch={false} onClick={close}>
            {featured && i === 0 ? <BoardArt sport={key} odds={item.href.includes("odds-board")} /> : <item.icon size={17} aria-hidden="true"/>}<span>{item.shortLabel ?? item.label}</span>
            {locked ? <LockKeyhole size={14} aria-label="Ultimate required"/> : <ChevronRight size={14} aria-hidden="true"/>}
          </Link>)}
        </section>)}</div>
        {key === 'more' && <UpdateCenter />}
      </motion.div>}
    </div>
  }
  return <LayoutGroup id="member-navigation"><nav className="ss-member-nav" ref={nav} aria-label="Member navigation">
    <div className="ss-member-leagues">{leagues.map(league => dropdown(league, league.toUpperCase(), researchToolSections(league,ultimate), home[league]))}</div>
    <Link href="/feed" prefetch={false} onClick={close} aria-current={path === '/feed' ? 'page' : undefined}><Home size={17}/>Feed</Link>
    {dropdown('community','Communities',community,'/groups')}
    <Link href="/picks" prefetch={false} onClick={close} aria-current={path.startsWith('/picks') ? 'page' : undefined}><TrendingUp size={17}/>Picks</Link>
    {dropdown('more','More',more.map(group=>({...group,items:group.items.filter(item=>!item.ultimateOnly || ultimate)})))}
  </nav></LayoutGroup>
}
