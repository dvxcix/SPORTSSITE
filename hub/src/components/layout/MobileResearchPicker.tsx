'use client'

import { Pressable } from '@/components/ui/Pressable'
import Link from 'next/link'
import { BoardArt } from './BoardArt'
import { useSearchParams } from 'next/navigation'
import { useEffect, useRef } from 'react'
import { ArrowUpRight, Layers3, LockKeyhole, X } from 'lucide-react'
import { ResearchSportSwitcher } from './ResearchSportSwitcher'
import { researchToolSections } from './researchToolCatalog'
import { researchToolActive, researchNavigationHref, resolveResearchSport, type ResearchSport } from './researchNavigation'
import styles from './mobileResearch.module.css'

export function MobileResearchPicker({ path, sport, nflAccess, nbaAccess = false, mlbAccess = false, hasUltimate, onSport, onClose }: {
  path: string; sport: ResearchSport; nflAccess: boolean; nbaAccess?: boolean; mlbAccess?: boolean; hasUltimate: boolean
  onSport: (sport: ResearchSport) => void; onClose: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const closeRef = useRef(onClose)
  useEffect(() => { closeRef.current = onClose }, [onClose])
  const search = useSearchParams()
  const selected = resolveResearchSport(sport, nflAccess, mlbAccess)
  const nbaLocked = selected === 'nba' && !nbaAccess
  const featured = selected === 'nba' || selected === 'nfl'
  const sections = researchToolSections(selected, hasUltimate)

  useEffect(() => {
    const node = dialog.current
    const previous = document.body.style.overflow
    const previousFocus = document.activeElement as HTMLElement | null
    node?.showModal()
    document.body.style.overflow = 'hidden'
    const media = window.matchMedia('(max-width:767px), (max-width:1024px) and (any-pointer:coarse)')
    const resized = () => { if (!media.matches) closeRef.current() }
    media.addEventListener('change', resized)
    return () => { media.removeEventListener('change', resized); node?.close(); document.body.style.overflow = previous; if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true }) }
  }, [])

  const href = (value: string) => researchNavigationHref(value, path, search, nbaAccess)
  return <dialog ref={dialog} className={styles.sheet} aria-labelledby="research-picker-title" onCancel={onClose} onClose={onClose} onClick={event => { if (event.target === event.currentTarget) onClose() }}>
    <div className={styles.content}>
      <header className={styles.header}><h2 id="research-picker-title">Research</h2><Pressable type="button" onClick={onClose} aria-label="Close research menu"><X size={20} aria-hidden="true" /></Pressable></header>
      <ResearchSportSwitcher sport={selected} onChange={onSport} nflAccess={nflAccess} nbaAccess={nbaAccess} mlbAccess={mlbAccess} />
      <div key={selected} className={styles.scroll}>
      <nav className={styles.sections} aria-label={selected.toUpperCase() + ' quick tools'}>
        {sections.map((section,index) => <section key={section.label + index} className={styles.toolSection} data-featured={featured && index === 0 || undefined}>
          {!(featured && index === 0) && <h3>{index === 0 ? 'Workspace' : section.label}</h3>}
          <div className={styles.tools}>{section.items.map(item => <Link key={item.href} href={href(item.href)} data-workspace={featured && index === 0 ? selected : undefined} prefetch={false} aria-current={!nbaLocked && researchToolActive(item.href, path, search) ? 'page' : undefined} aria-label={nbaLocked ? `${item.shortLabel ?? item.label} · Ultimate required` : undefined} onClick={onClose}>{featured && index === 0 ? <BoardArt sport={selected} odds={item.href.includes("odds-board")} /> : <item.icon size={18} aria-hidden="true" />}<span>{item.shortLabel ?? item.label.replace(/^(NFL|NBA) /, '')}</span>{nbaLocked && <LockKeyhole size={12} className={styles.lock} aria-hidden="true" />}</Link>)}</div>
        </section>)}
      </nav>
      <Link className={styles.workspace} href="/sports" prefetch={false} onClick={onClose}><Layers3 size={18} aria-hidden="true" /><span>Live Scores · {mlbAccess ? 'MLB, ' : ''}NFL & NBA</span><ArrowUpRight size={16} aria-hidden="true" /></Link>
      <Link className={styles.workspace} href="/workspace" prefetch={false} onClick={onClose}><Layers3 size={18} aria-hidden="true" /><span>Research Workspace</span><ArrowUpRight size={16} aria-hidden="true" /></Link>
      </div>
    </div>
  </dialog>
}
