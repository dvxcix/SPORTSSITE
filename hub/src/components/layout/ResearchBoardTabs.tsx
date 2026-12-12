'use client'

import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { ArrowRight, Check, ChevronDown, LayoutGrid, Search, X } from 'lucide-react'
import { LayoutGroup, motion, useReducedMotion } from 'motion/react'
import { FloatingSurface } from '@/components/ui/FloatingSurface'
import { ModalSurface } from '@/components/ui/ModalSurface'
import { Pressable } from '@/components/ui/Pressable'
import { SafeImage } from '@/components/ui/SafeImage'
import { SPRING_SWAP } from '@/lib/ease'
import { sportLogoUrl } from '@/lib/sportLogos'
import { researchToolSections, researchWorkspaceValue, researchToolMatches } from './researchToolCatalog'
import styles from './ResearchBoardTabs.module.css'

type PickerMode = 'preview' | 'pinned' | 'keyboard' | 'touch'
const hoverQuery = '(min-width: 768px) and (hover: hover) and (pointer: fine)'

/** One catalog for the mouse flyout and the touch / keyboard sheet. */
export function ResearchBoardTabs({ sport, value, onSelect, disabled = false }: {
  sport: 'NBA' | 'NFL'; value: string; onSelect: (workspace: string) => void; disabled?: boolean
}) {
  const [mode, setMode] = useState<PickerMode | null>(null)
  const [query, setQuery] = useState('')
  const trigger = useRef<HTMLButtonElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const searchInput = useRef<HTMLInputElement>(null)
  const hoverTimer = useRef<number | undefined>(undefined)
  const pointer = useRef('')
  const reduced = useReducedMotion()
  const sections = researchToolSections(sport === 'NBA' ? 'nba' : 'nfl')
  const primary = sections[0].items
  const selected = sections.slice(1).flatMap(section => section.items).find(item => researchWorkspaceValue(item) === value)
  const SelectedIcon = selected?.icon ?? LayoutGrid
  const groups = new Map<string, typeof primary>()
  for (const section of sections) groups.set(section.label, [...(groups.get(section.label) ?? []), ...section.items])
  const visible = [...groups].map(([label, items]) => ({
    label, items: items.filter(item => researchToolMatches(item, query, label)),
  })).filter(group => group.items.length)
  const matchCount = visible.reduce((sum, group) => sum + group.items.length, 0)
  const flyout = mode === 'preview' || mode === 'pinned'
  const label = sport + ' research tools'

  function cancelDelay() { window.clearTimeout(hoverTimer.current) }

  function close() {
    cancelDelay()
    if (flyout && content.current?.contains(document.activeElement)) trigger.current?.focus({ preventScroll: true })
    setMode(null)
  }

  function show(next: PickerMode) {
    cancelDelay()
    if (mode === null) setQuery('')
    setMode(next)
  }

  function choose(next: string) {
    close()
    if (!disabled) onSelect(next)
  }

  function leave() {
    cancelDelay()
    // Allow crossing the portal gap or moving diagonally toward a far option.
    if (mode === 'preview') hoverTimer.current = window.setTimeout(() => {
      setMode(current => current === 'preview' ? null : current)
    }, 240)
  }

  useEffect(() => {
    return () => window.clearTimeout(hoverTimer.current)
  }, [disabled, sport, value])

  useLayoutEffect(() => {
    if (!flyout) return
    const anchor = trigger.current
    const panel = content.current
    if (!anchor || !panel) return
    // Keep the trigger clickable on short screens. FloatingSurface chooses the side.
    const measure = () => {
      const rect = anchor.getBoundingClientRect()
      const room = Math.max(rect.top, window.innerHeight - rect.bottom)
      panel.style.setProperty('--tools-room', Math.max(150, room - 24) + 'px')
    }
    const dismissOnTab = (event: FocusEvent) => {
      if (event.target !== anchor && !panel.contains(event.target as Node)) setMode(null)
    }
    measure()
    window.addEventListener('resize', measure)
    document.addEventListener('focusin', dismissOnTab)
    return () => {
      window.removeEventListener('resize', measure)
      document.removeEventListener('focusin', dismissOnTab)
    }
  }, [flyout])

  function navigate(event: KeyboardEvent<HTMLDivElement>) {
    if (event.nativeEvent.isComposing || event.altKey || event.ctrlKey || event.metaKey) return
    const { key } = event
    if (key !== 'ArrowDown' && key !== 'ArrowUp' && key !== 'Enter') return
    const rows = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('section button:not(:disabled)')]
    const index = rows.indexOf(event.target as HTMLButtonElement)
    if (!rows.length || (index < 0 && event.target !== searchInput.current)) return
    if (key === 'Enter') {
      if (index < 0 && rows.length === 1) {
        event.preventDefault()
        rows[0].click()
      }
      return
    }
    event.preventDefault()
    const next = index === -1 && key === 'ArrowUp' ? rows.length - 1
      : (index + (key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length
    rows[next].focus()
  }

  const picker = mode && <div ref={content} className={styles.content} onKeyDown={navigate}
    onFocus={() => { if (mode === 'preview') show('pinned') }}>
    <header className={styles.pickerHeader}>
      <SafeImage className={styles.leagueMark} src={sportLogoUrl(sport)} alt={sport} loading="eager"/>
      <Pressable type="button" aria-label={'Close ' + sport + ' tools'} onClick={close}><X size={19}/></Pressable>
      <div className={styles.search}>
        <Search size={17} aria-hidden="true"/>
        <input data-ss-research-field="" ref={searchInput} type="search" data-modal-autofocus={mode === 'keyboard' ? 'true' : undefined}
          aria-label={'Find an ' + sport + ' tool'} placeholder={'Find an ' + sport + ' tool'} value={query} onChange={event => setQuery(event.target.value)}/>
        {query && <Pressable type="button" aria-label="Clear tool search" onClick={() => { setQuery(''); searchInput.current?.focus() }}><X size={16}/></Pressable>}
      </div>
    </header>
    <span className="sr-only" role="status">{matchCount} matching {matchCount === 1 ? 'tool' : 'tools'}</span>
    <div className={styles.toolGroups}>{visible.map(group =>
      <section key={group.label} aria-label={group.label}>
        <h3>{group.label}</h3>
        <div>{group.items.map(item => {
          const active = researchWorkspaceValue(item) === value
          return <Pressable type="button" key={item.href} className={styles.tool} aria-current={active ? 'page' : undefined}
            disabled={disabled} onClick={() => choose(researchWorkspaceValue(item))}>
            <item.icon className={styles.toolIcon} size={18} aria-hidden="true"/>
            <span>{item.shortLabel ?? item.label}</span>
            {active ? <Check size={16} aria-hidden="true"/> : <ArrowRight className={styles.arrow} size={16} aria-hidden="true"/>}
          </Pressable>
        })}</div>
      </section>
    )}</div>
    {!visible.length && <p className={styles.empty} role="status">No matching tools. Try another name.</p>}
  </div>

  return <>
    <nav className={styles.tabs} aria-label={sport + ' boards'}>
      <LayoutGroup id={sport + '-board-rail'}>
        {primary.map(item => {
          const active = researchWorkspaceValue(item) === value
          return <Pressable key={item.href} type="button" disabled={disabled} aria-current={active ? 'page' : undefined}
            onClick={() => choose(researchWorkspaceValue(item))}>
            {active && <motion.span aria-hidden="true" className={styles.activePill} layoutId="active-board" transition={reduced ? { duration: 0 } : SPRING_SWAP}/>}
            <item.icon size={17} aria-hidden="true"/><span>{item.shortLabel ?? item.label}</span>
          </Pressable>
        })}
        <Pressable ref={trigger} type="button" className={styles.more} disabled={disabled}
          aria-current={selected ? 'page' : undefined} aria-haspopup="dialog" aria-expanded={mode !== null}
          aria-label={sport + ' tools: ' + (selected?.shortLabel ?? 'All tools')}
          onPointerEnter={event => {
            cancelDelay()
            if (!disabled && !mode && event.pointerType === 'mouse' && window.matchMedia(hoverQuery).matches) {
              hoverTimer.current = window.setTimeout(() => show('preview'), 110)
            }
          }}
          onPointerLeave={leave}
          onPointerDown={event => { cancelDelay(); pointer.current = event.pointerType }}
          onKeyDown={event => {
            if (event.key === 'ArrowDown') { event.preventDefault(); show('keyboard') }
            if (event.key === 'Escape') close()
          }}
          onClick={event => {
            if (mode === 'pinned') close()
            else if (!event.detail) show('keyboard')
            else if (pointer.current === 'mouse' && window.matchMedia(hoverQuery).matches) show('pinned')
            else show('touch')
          }}>
          {selected && <motion.span aria-hidden="true" className={styles.activePill} layoutId="active-board" transition={reduced ? { duration: 0 } : SPRING_SWAP}/>}
          <SelectedIcon size={17} aria-hidden="true"/><span>{selected?.shortLabel ?? 'All tools'}</span>
          <ChevronDown size={15} aria-hidden="true"/>
        </Pressable>
      </LayoutGroup>
    </nav>
    <FloatingSurface open={flyout} onClose={close} anchorRef={trigger} ariaLabel={label} width={512}
      className={styles.flyout} gap={6} onPointerEnter={cancelDelay} onPointerLeave={leave}>
      {picker}
    </FloatingSurface>
    <ModalSurface open={mode === 'touch' || mode === 'keyboard'} onClose={close}
      label={label} backdropClassName={styles.backdrop} panelClassName={styles.picker}>
      {picker}
    </ModalSurface>
  </>
}
