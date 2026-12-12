'use client'
import { Pressable } from '@/components/ui/Pressable'
import { SelectField } from '@/components/ui/SelectField'
import { publicWorkspaceFetch as fetch } from '@/lib/publicWorkspaceClient'
import { nbaModeHref } from '@/lib/nbaModeHref'
import { useNbaOddsMode } from '@/components/nba/NbaOddsModeContext'
import { useEffect, useMemo, useState } from 'react'
import { watchNbaRefresh } from '@/lib/nbaRefresh'
import { nbaAppeared, type PaintPlayer, type PaintTeam } from '@/lib/nbaPaint'
import type { NbaShot } from '@/lib/nbaShots'
import styles from './paint.module.css'
type ShotResult = { gameId: number; playerId: number; shots: NbaShot[]; boxScoreAttempts: number | null; coverageMatches: boolean; fetchedAt: string; stale: boolean }
export function PaintShotChart({ player, teams = [], researchGame, researchRevision = '' }: { player: PaintPlayer; teams?: PaintTeam[]; researchGame?: number; researchRevision?: string }) {
  const oddsMode = useNbaOddsMode()
  const games = useMemo(() => [...new Map(player.logs.filter(log => (log.game.season ?? 0) >= 2025 && (log.game.status === 'Final' || log.game.status_state === 'final') && nbaAppeared(log)).map(log => [log.game.id, log.game])).values()].sort((a, b) => b.date.localeCompare(a.date)), [player.logs])
  const [selectedGameId, setGameId] = useState(games[0]?.id ?? 0), [result, setResult] = useState<{ key: string; value: ShotResult } | null>(null), [errorState, setErrorState] = useState<{key: string; message: string} | null>(null), [retry, setRetry] = useState(0)
  const teamCodes = new Map([player.team, ...teams].map(team => [team.id, team.abbreviation]))
  const gameId = games.some(game => game.id === selectedGameId) ? selectedGameId : games[0]?.id ?? 0
  const resultKey = `${oddsMode}:${researchGame ?? 'history'}:${gameId}:${player.id}:${researchRevision}`
  const [period, setPeriod] = useState('all'), [outcome, setOutcome] = useState('all'), [points, setPoints] = useState('all'), [selected, setSelected] = useState<number | null>(null), [heat, setHeat] = useState(false)
  useEffect(() => {
    if (!gameId) return
    const controller = new AbortController(); let pending = false
    const update = async () => { if (pending) return; pending = true
      const timeout = AbortSignal.timeout(researchGame ? 115000 : 55000)
      try {
        const response = await fetch(nbaModeHref(`/the-paint/shots?game=${gameId}&player=${player.id}${researchGame ? `&researchGame=${researchGame}` : ''}`, oddsMode), { cache: 'no-store', signal: AbortSignal.any([controller.signal, timeout]) })
        if (!response.ok) throw new Error('Shot locations unavailable')
        const data = await response.json()
        if (!controller.signal.aborted) { if (data.gameId !== gameId || data.playerId !== player.id || !Array.isArray(data.shots)) throw new Error('Shot identity mismatch'); setResult({ key: resultKey, value: data }); setErrorState(null) }
      } catch { if (!controller.signal.aborted) setErrorState({key:resultKey,message:timeout.aborted ? 'Shot locations timed out.' : researchGame && oddsMode === 'pregame' ? 'Pregame shot sample unavailable. It may not have been saved before tipoff.' : 'Shot locations could not load.'}) }
      finally { pending = false }
    }
    void update(); const stop = !researchRevision || researchRevision.startsWith('frozen:') ? () => {} : watchNbaRefresh(update)
    return () => { controller.abort(); stop() }
  }, [oddsMode, gameId, player.id, researchGame, resultKey, researchRevision, retry])
  const current = result?.key === resultKey ? result.value : null
  const error = errorState?.key === resultKey ? errorState.message : ''
  const shots = (current?.shots ?? []).filter(shot => (period === 'all' || String(shot.period) === period) && (outcome === 'all' || shot.made === (outcome === 'made')) && (points === 'all' || String(shot.points) === points))
  const located = shots.filter(shot => shot.halfCourt), made = shots.filter(shot => shot.made).length
  const detail = shots.find(shot => shot.order === selected)
  const bins = new Map<string, { x: number; y: number; count: number; made: number }>()
  for (const shot of located) { const x = Math.min(45, Math.floor(shot.x! / 5) * 5), y = Math.floor((shot.y! + 5.25) / 5) * 5, key = `${x}:${y}`; const bin = bins.get(key) ?? { x, y, count: 0, made: 0 }; bin.count++; bin.made += Number(shot.made); bins.set(key, bin) }
  const maximum = Math.max(1, ...[...bins.values()].map(bin => bin.count))
  if (!games.length) return <p className={styles.toolNote}>No completed games with shot data.</p>
  return <section className={styles.shotResearch} aria-label={`${player.first_name} ${player.last_name} interactive shot chart`}>
    <div className={styles.sectionHeading}><h3>Shot map</h3></div>
    <div className={styles.toolControls}><SelectField branding="nba" aria-label="Shot chart game" value={gameId} onChange={event => { setGameId(Number(event.target.value)); setSelected(null); setErrorState(null); setPeriod('all') }}>{games.map(game => <option key={game.id} value={game.id} data-team={teamCodes.get(game.visitor_team_id)} data-opponent={teamCodes.get(game.home_team_id)}>{game.date.slice(0, 10)} · {player.logs.find(log => log.game.id === game.id)?.team.id === game.home_team_id ? 'Home' : 'Away'}</option>)}</SelectField><SelectField aria-label="Shot period" value={period} onChange={event => setPeriod(event.target.value)}><option value="all">All periods</option>{[...new Set([1,2,3,4,...(current?.shots.map(shot => shot.period) ?? [])])].sort((a, b) => a - b).map(value => <option key={value} value={value}>{value <= 4 ? `Quarter ${value}` : `Overtime ${value - 4}`}</option>)}</SelectField><SelectField aria-label="Shot result" value={outcome} onChange={event => setOutcome(event.target.value)}><option value="all">Made + missed</option><option value="made">Made</option><option value="missed">Missed</option></SelectField><SelectField aria-label="Shot value" value={points} onChange={event => setPoints(event.target.value)}><option value="all">Twos + threes</option><option value="2">Two-pointers</option><option value="3">Three-pointers</option></SelectField><div className={styles.segment} role="group" aria-label="Shot display"><Pressable aria-pressed={!heat} onClick={() => setHeat(false)}>Shots</Pressable><Pressable aria-pressed={heat} onClick={() => setHeat(true)}>Heatmap</Pressable></div></div>
    {error && !current ? <p role="status" className={styles.toolNote}>{error} <Pressable onClick={() => { setErrorState(null); setRetry(value => value + 1) }}>Retry</Pressable></p> : !current ? <p role="status" className={styles.toolNote}>Loading shots…</p> : <>
      <div className={styles.shotSummary}><strong>{made}/{shots.length}<small>Field goals</small></strong><strong>{shots.length ? `${Math.round(made / shots.length * 100)}%` : '—'}<small>FG%</small></strong><strong>{located.length}<small>On court</small></strong></div>
      <svg viewBox="0 0 50 47" className={styles.shotMap} role="group" aria-label="Half court. Filled dots are makes; outlined dots are misses. Select a shot for details.">
        <rect x=".25" y=".25" width="49.5" height="46.5" rx=".5" fill="var(--surface-2)" stroke="var(--chart-grid)" strokeWidth=".2"/>
        {heat && [...bins.values()].map(bin => <rect key={`${bin.x}:${bin.y}`} x={bin.x} y={bin.y} width="5" height={Math.min(5, 47 - bin.y)} fill="var(--accent)" opacity={.1 + bin.count / maximum * .6}></rect>)}
        <g fill="none" stroke="var(--text-2)" strokeWidth=".18" pointerEvents="none"><path d="M17 0V19H33V0 M3 0V14.2A23.75 23.75 0 0 0 47 14.2V0"/><circle cx="25" cy="19" r="6"/><path d="M19 47A6 6 0 0 1 31 47 M21 4H29 M21 5.25A4 4 0 0 0 29 5.25"/><circle cx="25" cy="5.25" r=".75" stroke="var(--gold)" strokeWidth=".3"/></g>
        {!heat && located.map((shot,index) => <g key={shot.order} data-shot-point tabIndex={shot.order===(located.some(item=>item.order===selected)?selected:located[0]?.order)?0:-1} role="button" aria-pressed={selected===shot.order} aria-label={`Period ${shot.period}, ${shot.clock}: ${shot.text}`} onFocus={()=>setSelected(shot.order)} onClick={() => setSelected(shot.order)} onKeyDown={event => {
          if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setSelected(shot.order);return }
          if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return
          event.preventDefault()
          const next=event.key==='Home'?0:event.key==='End'?located.length-1:(index+(event.key==='ArrowLeft'?-1:1)+located.length)%located.length
          event.currentTarget.ownerSVGElement?.querySelectorAll<SVGGElement>('[data-shot-point]')[next]?.focus()
        }}><circle cx={shot.x!} cy={shot.y!+5.25} r="2.2" fill="transparent"/><circle cx={shot.x!} cy={shot.y!+5.25} r={selected===shot.order?'.8':'.55'} fill={shot.made?'var(--green)':'transparent'} stroke={selected===shot.order?'var(--text-1)':shot.made?'var(--surface)':'var(--red)'} strokeWidth=".2" pointerEvents="none"/></g>)}

      </svg>
      <div className={styles.chartLegend}><span data-result="win">Made</span><span data-result="loss">Missed · outlined</span></div>
      {(shots.length > located.length || !current.coverageMatches || current.stale) && <p className={styles.toolNote}>{[shots.length > located.length ? `${shots.length - located.length} shots off-map` : null, !current.coverageMatches ? `Partial feed: ${current.shots.length}/${current.boxScoreAttempts ?? '—'} attempts` : null, current.stale ? 'Last available shots' : null].filter(Boolean).join(' · ')}</p>}
      {detail && <p className={styles.shotDetail} role="status">Q{detail.period} · {detail.clock}<strong>{detail.text}</strong></p>}
      <div className={styles.shotList}>{shots.map(shot => <Pressable key={shot.order} aria-pressed={selected === shot.order} onClick={() => setSelected(shot.order)}><span className={shot.made ? styles.hit : styles.miss}>{shot.made ? '●' : '○'}</span><small>{shot.period > 4 ? `OT${shot.period - 4}` : `Q${shot.period}`} · {shot.clock}</small><span>{shot.text}{!shot.halfCourt && <small>Location unavailable / beyond half court</small>}</span></Pressable>)}</div>
    </>}
  </section>
}
