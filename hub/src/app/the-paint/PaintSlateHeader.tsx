'use client'
import { Pressable } from '@/components/ui/Pressable'
import { publicWorkspaceFetch as fetch } from '@/lib/publicWorkspaceClient'

import { useEffect, useRef, useState } from 'react'
import { CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react'
import { nbaToday, type PaintGame } from '@/lib/nbaPaint'
import { nbaGameFinal } from '@/lib/nbaOddsMode'
import { watchNbaRefresh } from '@/lib/nbaRefresh'
import { nbaModeHref } from '@/lib/nbaModeHref'
import { useNbaOddsMode } from '@/components/nba/NbaOddsModeContext'
import { TeamLogo } from './PaintVisuals'
import styles from './slateHeader.module.css'

const dayFormat = new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'UTC' })
const monthFormat = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const timeFormat = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' })

export function paintSlateDay(date: string, direction: number) {
  const next = new Date(`${date}T12:00:00Z`)
  next.setUTCDate(next.getUTCDate() + direction)
  return next.toISOString().slice(0, 10)
}

function gameTime(game: PaintGame) {
  if (game.status_state === 'final') return 'Final'
  if (game.status_state === 'in_progress') return 'Live'
  const timestamp = Date.parse(game.datetime ?? game.status)
  return Number.isFinite(timestamp) ? timeFormat.format(timestamp) : 'Time TBD'
}

export function PaintSlateHeader({ date, days, games, gameId, onChange }: {
  date: string
  days: string[]
  games: PaintGame[]
  gameId?: number
  onChange: (date: string, gameId?: number) => void
}) {
  const activeDay = useRef<HTMLButtonElement>(null)
  const activeGame = useRef<HTMLButtonElement>(null)
  const mode = useNbaOddsMode()
  const [updated, setUpdated] = useState<{ date: string; games: PaintGame[] } | null>(null)
  const [failedDate, setFailedDate] = useState<string | null>(null), [retry, setRetry] = useState(0)
  const displayed = updated?.date === date ? updated.games : games
  const poll = displayed.some(game => !nbaGameFinal(game)) || displayed.length === 0 && date >= nbaToday()
  useEffect(() => {
    if (!poll) return
    const controller = new AbortController(); let pending = false
    const load = async () => {
      if (pending) return
      pending = true
      try {
        const response = await fetch(nbaModeHref(`/the-paint/schedule?date=${encodeURIComponent(date)}`, mode), { cache: 'no-store', signal: AbortSignal.any([controller.signal, AbortSignal.timeout(20000)]) })
        if (!response.ok) throw new Error('Schedule unavailable')
        const next = await response.json() as { date: string; games: PaintGame[] }
        if (next.date !== date || !Array.isArray(next.games) || next.games.length > 16 || new Set(next.games.map(game => game.id)).size !== next.games.length || next.games.some(game => !Number.isSafeInteger(game.id) || game.id <= 0 || game.date !== date || !game.home_team || !game.visitor_team)) throw new Error('Invalid schedule')
        if (!controller.signal.aborted) { setUpdated(next); setFailedDate(null) }
      } catch { if (!controller.signal.aborted) setFailedDate(date) }
      finally { pending = false }
    }
    void load()
    const stop = watchNbaRefresh(load, 30000)
    return () => { controller.abort(); stop() }
  }, [date, mode, poll, retry])
  // Keep recent dates reachable even when the schedule query starts today.
  const slateDays = [...new Set([...days, ...Array.from({length:8},(_,index)=>paintSlateDay(date,-index))])].sort()
  useEffect(() => {
    const active = activeDay.current, rail = active?.parentElement
    if (active && rail) rail.scrollLeft = active.offsetLeft - rail.offsetLeft - (rail.clientWidth - active.clientWidth) / 2
  }, [date])
  useEffect(() => {
    const active = activeGame.current, rail = active?.parentElement
    if (active && rail) rail.scrollLeft = active.offsetLeft - rail.offsetLeft
  }, [gameId])

  return <section className={styles.slate} aria-label="NBA slate">
    <div className={styles.dateRow}>
      <label className={styles.calendar}>
        <CalendarDays size={17}/>
        <span>{monthFormat.format(new Date(`${date}T12:00:00Z`))}</span>
        <ChevronDown size={13}/>
        <input data-ss-research-field="" type="date" aria-label="Slate date" value={date} onChange={event => { if (event.target.value) onChange(event.target.value) }}/>
      </label>
      <div className={styles.dateNavigation}>
        <Pressable type="button" className={styles.arrow} aria-label="Previous day" onClick={() => onChange(paintSlateDay(date, -1))}><ChevronLeft size={17}/></Pressable>
        <nav className={styles.days} aria-label="NBA slate dates">
          {slateDays.map(day => <Pressable type="button" key={day} ref={day === date ? activeDay : undefined} aria-pressed={day === date} aria-label={new Date(`${day}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' })} onClick={() => onChange(day)}>
            <small>{dayFormat.format(new Date(`${day}T12:00:00Z`))}</small><strong>{Number(day.slice(-2))}</strong>
          </Pressable>)}
        </nav>
        <Pressable type="button" className={styles.arrow} aria-label="Next day" onClick={() => onChange(paintSlateDay(date, 1))}><ChevronRight size={17}/></Pressable>
      </div>
    </div>
    {displayed.length > 0 && <div className={styles.gamesRow}>
      <div className={styles.slateLabel}><span>{displayed.length} {displayed.length === 1 ? 'game' : 'games'}</span><small>All times ET</small>{failedDate === date && <Pressable type="button" className={styles.arrow} aria-label="Game status refresh delayed. Retry" title="Game status refresh delayed. Retry" onClick={() => setRetry(value => value + 1)}><RefreshCw size={14}/></Pressable>}</div>
      <nav className={styles.games} aria-label="NBA matchups">
        {displayed.map(game => {
          const selected = game.id === gameId
          const hasScore = ['final', 'in_progress'].includes(game.status_state ?? '')
          return <Pressable type="button" key={game.id} ref={selected ? activeGame : undefined} className={styles.game} aria-pressed={selected} aria-label={`${game.visitor_team.full_name} at ${game.home_team.full_name}, ${gameTime(game)}${hasScore ? `, ${game.visitor_team_score} to ${game.home_team_score}` : ' Eastern'}`} onClick={() => onChange(game.date, game.id)}>
            <span className={styles.teams}><TeamLogo abbr={game.visitor_team.abbreviation} size={36}/><span className={styles.score}>{hasScore ? <><b>{game.visitor_team_score}</b><i>–</i><b>{game.home_team_score}</b></> : <i className={styles.versus}>vs</i>}</span><TeamLogo abbr={game.home_team.abbreviation} size={36}/></span>
            <span className={styles.gameTime} data-live={game.status_state === 'in_progress'}>{game.status_state === 'in_progress' && <i/>}{gameTime(game)}</span>
            {selected && <Check className={styles.selected} size={11}/>}
          </Pressable>
        })}
      </nav>
    </div>}
  </section>
}
