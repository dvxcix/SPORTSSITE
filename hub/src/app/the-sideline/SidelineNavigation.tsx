'use client'
import { Pressable } from '@/components/ui/Pressable'
import { SelectField } from '@/components/ui/SelectField'
import { publicWorkspaceHref } from '@/lib/publicWorkspaceClient'

import Image from 'next/image'
import { useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useRef, useState, useTransition, type CSSProperties } from 'react'
import type { SidelineGame, SidelineTeam } from './types'
import styles from './sidelineNavigation.module.css'
import { scheduleWeekKey, scheduleWeekLabel, type SidelineScheduleDay } from './scheduleNavigation'
import { researchToolHref } from '@/components/layout/researchNavigation'
import { ResearchBoardTabs } from '@/components/layout/ResearchBoardTabs'
import { ResearchSavedActions } from '@/components/research/ResearchSavedActions'

function shortDay(date: string) {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })
}

function gameStatus(game: SidelineGame) {
  if (game.awayScore != null && game.homeScore != null) return `${game.awayScore}–${game.homeScore} · Final`
  return game.gametime ? `${game.gametime} ET` : 'Time TBD'
}

function NavigationTeamLogo({ team }: { team: SidelineTeam }) {
  const [failed, setFailed] = useState(false)
  if (team.logo && !failed) return <Image unoptimized src={team.logo} alt={`${team.name} logo`} width={32} height={32} onError={() => setFailed(true)} />
  return <span style={{ '--team-color': team.color } as CSSProperties}>{team.abbr.slice(0, 2)}</span>
}

export function SidelineNavigation({ games, days, selected, sample, mode }: { games: SidelineGame[]; days: SidelineScheduleDay[]; selected: SidelineGame; sample: string; mode: string }) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [pending, startTransition] = useTransition()
  const gamesRail = useRef<HTMLDivElement>(null)
  const daysRail = useRef<HTMLElement>(null)
  useEffect(() => {
    // Restore the selected tile on long slates without moving the page.
    for (const rail of [gamesRail.current, daysRail.current]) {
      const current = rail?.querySelector('[aria-pressed=true],[aria-current=date]')
      if (!current || !rail) continue
      const tile = current.getBoundingClientRect(), bounds = rail.getBoundingClientRect()
      if (tile.left < bounds.left || tile.right > bounds.right) rail.scrollLeft += tile.left - bounds.left - (bounds.width - tile.width) / 2
    }
  }, [selected.id])
  const workspace = !mode && searchParams.get('view') === 'odds-board' ? 'odds-board' : mode
  const href = (section: string, game = selected.id, date = selected.gameday, reference = sample) => `/the-sideline?${new URLSearchParams({ game, date, sample: reference, ...(section === 'odds-board' ? { view: 'odds-board' } : section ? { mode: section } : {}) })}`
  const change = (url: string) => startTransition(() => router.push(publicWorkspaceHref(url), { scroll: false }))
  const selectedDay = { ...selected, date: selected.gameday }
  const weekKey = scheduleWeekKey(selectedDay)
  const weeks = [...new Map(days.map(day => [scheduleWeekKey(day), day])).values()]
  const weekDays = days.filter(day => scheduleWeekKey(day) === weekKey)

  return <section className={styles.shell} aria-label="NFL workspace" aria-busy={pending}>
    <header className={styles.topBar}>
      <div className={styles.boardHeading}><div className={styles.identity}>
        <Image className={styles.nflMark} src="https://a.espncdn.com/i/teamlogos/leagues/500/nfl.png" alt="NFL" width={30} height={30} unoptimized />
        <div><strong>The Sideline</strong><small>{scheduleWeekLabel(selectedDay)}</small></div>
      </div>
      <ResearchBoardTabs sport="NFL" value={workspace} disabled={pending} onSelect={value => change(researchToolHref(href(value), '/the-sideline', searchParams))}/></div>
      <div className={styles.savedActions}><ResearchSavedActions nflMatrix /></div>
      <div className={styles.contextControls}>
        <label className={styles.selectControl}>
          <span>Week</span>
          <span><SelectField aria-label="NFL week" value={weekKey} disabled={pending} onChange={event => { const day = days.find(item => scheduleWeekKey(item) === event.target.value); if (day) change(href(workspace, '', day.date)) }}>{weeks.map(day => <option key={scheduleWeekKey(day)} value={scheduleWeekKey(day)}>{scheduleWeekLabel(day)}</option>)}</SelectField></span>
        </label>
        <label className={styles.selectControl}>
          <span>Stat sample</span>
          <span><SelectField aria-label="NFL stat sample" value={sample} disabled={pending} onChange={event => change(href(workspace, selected.id, selected.gameday, event.target.value))}><option value="previous">{selected.season - 1} regular</option><option value="preseason">{selected.season} preseason</option><option value="regular">{selected.season} regular</option></SelectField></span>
        </label>
      </div>
    </header>

    <div className={styles.schedulePicker}>
      <div className={styles.dayMenu}>
        <SelectField aria-label="NFL game day" value={selected.gameday} disabled={pending || weekDays.length < 2} onChange={event => change(href(workspace, '', event.target.value))}>
          {weekDays.map(day => <option key={day.date} value={day.date}>{shortDay(day.date)}</option>)}
        </SelectField>
      </div>
      <nav ref={daysRail} className={styles.dayRail} aria-label="NFL game days">
        {weekDays.map(day => {
          const [weekday, date] = shortDay(day.date).split(', ')
          return <Pressable key={day.date} type="button" aria-current={day.date === selected.gameday ? 'date' : undefined} disabled={pending} onClick={() => change(href(workspace, '', day.date))}><small>{weekday}</small><strong>{date}</strong></Pressable>
        })}
      </nav>
      <div className={styles.gamePicker}>
        <div className={styles.gamePickerTitle}><span>Games</span><b>{games.length}</b></div>
        <div ref={gamesRail} className={styles.gameCards}>
          {games.map(game => <Pressable key={game.id} type="button" className={game.id === selected.id ? styles.gameActive : ''} disabled={pending} aria-pressed={game.id === selected.id} onClick={() => change(href(workspace, game.id, game.gameday))} style={{ '--away-color': game.away.color, '--home-color': game.home.color } as CSSProperties}>
            <span className={styles.matchupTeam} data-side="away"><NavigationTeamLogo team={game.away} /><strong>{game.away.abbr}</strong></span>
            <span className={styles.matchupCenter}><i>at</i><small>{gameStatus(game)}</small></span>
            <span className={styles.matchupTeam} data-side="home"><NavigationTeamLogo team={game.home} /><strong>{game.home.abbr}</strong></span>
          </Pressable>)}
        </div>
      </div>
    </div>

    {pending ? <span className={styles.progress} aria-hidden="true" /> : null}
  </section>
}
