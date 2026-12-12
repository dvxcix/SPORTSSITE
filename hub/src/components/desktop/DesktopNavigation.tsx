'use client'

import { Pressable } from '@/components/ui/Pressable'
import { SlipSurgeLogo } from '@/components/brand/SlipSurgeLogo'
import Link from 'next/link'
import { useNflAccess } from '@/lib/useNflAccess'
import { isNflToolHref } from '@/lib/nflAccessPolicy'
import { hasNbaAccess, isNbaToolHref } from '@/lib/nbaAccessPolicy'
import { usePathname, useSearchParams } from 'next/navigation'
import { useAuth } from '@/context/AuthContext'
import { ChevronLeft, ChevronRight, Crown, LockKeyhole } from 'lucide-react'
import { useSidebarCollapsed } from '@/lib/useSidebarCollapsed'
import { effectiveTier, hasFullAccessOverride, hasTierAccess, type Tier } from '@slipsurge/core/tiers'
import { ResearchNavGroup, researchToolGroup } from '@/components/layout/ResearchNavGroup'
import { AccountMenu } from '@/components/layout/AccountMenu'
import { accountQuickNavigation, getContextNavigation, primaryNavigation, routeMatches } from '@/components/layout/navigationConfig'
import { researchHome, researchSportForPath, resolveResearchSport, researchToolActive, researchNavigationHref } from '@/components/layout/researchNavigation'
import { useResearchSport } from '@/components/layout/useResearchSport'
import { ResearchSportSwitcher } from '@/components/layout/ResearchSportSwitcher'
import { MLB_HIBERNATING } from '@/lib/mlbOffseason'
import { UpdateCenter } from '@/components/layout/UpdateCenter'
import navigationStyles from '@/components/layout/researchNavigation.module.css'

export function DesktopNavigation() {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const { sport, chooseSport } = useResearchSport(pathname)
  const { allowed: nflAccess } = useNflAccess()
  const { profile } = useAuth()
  const nbaAccess = hasNbaAccess(profile)
  const mlbAccess = !MLB_HIBERNATING || profile?.account_type === 'admin'
  const selectedSport = resolveResearchSport(sport, nflAccess, mlbAccess)
  const { collapsed, toggle } = useSidebarCollapsed()
  const channelsWorkspace = pathname.startsWith('/channels')
  const contextCollapsed = collapsed && !channelsWorkspace
  const context = getContextNavigation(pathname)
  const profileTier = effectiveTier((profile?.tier as Tier | undefined) ?? 'free', profile?.discord_advanced_claimed, profile?.admin_granted_tier as Tier | null)
  const fullAccess = !!profile && hasFullAccessOverride(profile.account_type, profile.beta_access_active)
  const hasUltimate = !!profile && (fullAccess || hasTierAccess(profileTier, 'ultimate'))
  const items = context.items.filter(item => (isNbaToolHref(item.href) || !item.ultimateOnly || hasUltimate) && (!isNflToolHref(item.href) || nflAccess) && (context.area !== 'research' || !researchSportForPath(item.href.split('?')[0]) || researchSportForPath(item.href.split('?')[0]) === selectedSport))

  const renderNavItem = (item: typeof items[number]) => {
              const Icon = item.icon
              const nbaTool = isNbaToolHref(item.href)
              const locked = nbaTool && !nbaAccess
              const active = !locked && ((isNflToolHref(item.href) || nbaTool) ? researchToolActive(item.href, pathname, searchParams) : routeMatches(pathname, item))
              const label = nbaTool ? item.shortLabel ?? item.label : item.label
              return (
                <Link key={item.href} href={researchNavigationHref(item.href, pathname, searchParams, nbaAccess)} prefetch={false} className={navigationStyles.toolLink} data-active={active} aria-current={active ? 'page' : undefined} aria-label={locked ? `${label} · Ultimate required` : label} title={nbaTool ? undefined : label}>
                  <Icon size={15} aria-hidden="true" />
                  <span>{label}</span>
                  {locked && !contextCollapsed && <LockKeyhole size={13} className={navigationStyles.lock} aria-hidden="true" />}
                  {item.badge && <em>{item.badge}</em>}
                </Link>
              )
  }

  return (
    <aside className="ss-desktop-navigation" data-channel-workspace={channelsWorkspace} data-collapsed={contextCollapsed}>
      <div className="ss-desktop-app-rail">
        <Link className="ss-desktop-rail-logo" href="/feed" prefetch={false} aria-label="SlipSurge home">
          <SlipSurgeLogo variant="symbol" width={32} decorative />
        </Link>
        <nav aria-label="Desktop workspaces">
          {primaryNavigation.map(item => {
            const Icon = item.icon
            const active = routeMatches(pathname, item)
            return (
              <Link key={item.href} href={item.label === 'Research' ? researchNavigationHref(researchHome(selectedSport, nflAccess, nbaAccess, mlbAccess), pathname, searchParams, nbaAccess) : item.href} prefetch={false} data-active={active} title={item.label === 'Research' && selectedSport === 'nba' ? undefined : item.label} aria-label={item.label}>
                <Icon size={19} />
                {item.badge && <i>{item.badge === 'LIVE' ? '' : item.badge}</i>}
              </Link>
            )
          })}
        </nav>
        <div className="ss-desktop-rail-bottom">
          {channelsWorkspace && <AccountMenu placement="sidebar" compact />}
          {accountQuickNavigation.map(item => {
            const Icon = item.icon
            return <Link key={item.href} href={item.href} prefetch={false} title={item.label} aria-label={item.label} data-active={routeMatches(pathname, item)}><Icon size={18} /></Link>
          })}
        </div>
      </div>

      {!channelsWorkspace && (
        <div className="ss-desktop-context-nav">
          <header>
            <div><strong>{context.meta.label}</strong></div>
            <Link href="/pricing" prefetch={false} title="Upgrade"><Crown size={15} /></Link>
          </header>
          <Pressable className="ss-desktop-context-toggle" type="button" onClick={toggle} aria-label={contextCollapsed ? 'Expand navigation' : 'Collapse navigation'} title={contextCollapsed ? 'Expand navigation' : 'Collapse navigation'}>
            {contextCollapsed ? <ChevronRight size={14} /> : <><ChevronLeft size={14} /><span>Collapse</span></>}
          </Pressable>
          {context.area === 'research' && <ResearchSportSwitcher sport={selectedSport} onChange={chooseSport} nflAccess={nflAccess} nbaAccess={nbaAccess} mlbAccess={mlbAccess} compact={contextCollapsed} />}
          <div className={`ss-desktop-context-label ${navigationStyles.heading}`}>{context.area === 'research' ? selectedSport.toUpperCase() + ' RESEARCH' : 'WORKSPACE'}</div>
          <nav className={navigationStyles.desktopTools} aria-label={`${context.area === 'research' ? selectedSport.toUpperCase() + ' research' : context.meta.label} navigation`}>
            {items.map((item, index) => {
              const group = context.area === 'research' && !contextCollapsed ? researchToolGroup(item.href) : null
              if (!group) return renderNavItem(item)
              if (items.findIndex(row => researchToolGroup(row.href) === group) !== index) return null
              const members = items.filter(row => researchToolGroup(row.href) === group)
              return <ResearchNavGroup key={group} label={group} active={members.some(row => researchToolActive(row.href, pathname, searchParams))}>{members.map(renderNavItem)}</ResearchNavGroup>
            })}
          </nav>
          <UpdateCenter compact={contextCollapsed} />
          <AccountMenu placement="sidebar" compact={contextCollapsed} />
        </div>
      )}
    </aside>
  )
}
