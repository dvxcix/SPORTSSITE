'use client'

import { Pressable } from '@/components/ui/Pressable'
import { useMemo, useState, type CSSProperties } from 'react'
import { ModalSurface } from '@/components/ui/ModalSurface'
import { SafeImage } from '@/components/ui/SafeImage'
import { Download, Flame, Radio, X } from 'lucide-react'
import type { NflTouchdownEvent } from '@/lib/nflTouchdownFeed'
import { nflTouchdownQuoteLabel } from '@/lib/nflTouchdownQuoteLabel'
import styles from './touchdownTracker.module.css'

const KIND_LABELS: Record<NflTouchdownEvent['kind'], string> = {
  receiving: 'Receiving TD', rushing: 'Rushing TD', return: 'Return TD', defense: 'Defensive TD', other: 'Touchdown',
}

function american(value: number) { return value > 0 ? `+${value}` : String(value) }

function receiptQuotes(event: NflTouchdownEvent) {
  const eligible = event.marketQuotes
    .filter(quote => quote.vendor === 'fanduel' && (quote.propType === 'first_td' ? event.isFirstTdOfGame : quote.propType === 'anytime_td' && (quote.line ?? .5) <= .5))
  return ['first_td', 'anytime_td'].flatMap(prop => {
    const selected = eligible.find(quote => quote.propType === prop)
    return selected ? [selected] : []
  })
}

function Avatar({ event }: { event: NflTouchdownEvent }) {
  return <span className={styles.avatar}>
    <SafeImage src={event.headshot} alt={`${event.playerName} headshot`} width={48} height={48} fallback={<b>{event.playerName.split(' ').map(part => part[0]).slice(0, 2).join('')}</b>}/>
    {event.teamLogo ? <SafeImage className={styles.teamLogo} src={event.teamLogo} alt="" width={18} height={18} /> : null}
  </span>
}

export function NflTouchdownTracker({ events, onJumpToGame }: { events: NflTouchdownEvent[] | null; onJumpToGame: (gameId: string) => void }) {
  const [open, setOpen] = useState(false)
  const [filter, setFilter] = useState<'all' | NflTouchdownEvent['kind']>('all')


  const visible = useMemo(() => events?.filter(event => filter === 'all' || event.kind === filter) ?? [], [events, filter])
  const firstCount = events?.filter(event => event.isFirstTdOfGame).length
  return <>
    <Pressable type="button" className={events?.length ? styles.triggerLive : undefined} onClick={() => setOpen(true)} aria-label={events == null ? 'Open touchdown tracker, temporarily unavailable' : `Open today's touchdown tracker, ${events.length} touchdowns`}>
      <Flame size={15} /><span className={styles.triggerLabel}>Touchdowns</span><span className={styles.triggerShortLabel}>TDs</span>
      <span className={styles.count}>{events?.length ?? '—'}</span>
    </Pressable>
    <ModalSurface open={open} onClose={() => setOpen(false)} labelledBy="nfl-touchdown-title" backdropClassName={styles.backdrop} backdropStyle={{ display: 'grid' }} panelClassName={styles.sheet}>
          <header>
            <span className={styles.flame}><Flame size={20} /></span>
            <div>
              <h2 id="nfl-touchdown-title">Today&apos;s Touchdowns</h2>
              <p>{events == null ? 'Touchdowns temporarily unavailable' : `${events.length} touchdowns · ${firstCount} first scorers across the slate`}</p>
            </div>
            {events != null ? <span className={styles.live}><Radio size={12} /> LIVE</span> : null}
            <Pressable type="button" className={styles.close} onClick={() => setOpen(false)} aria-label="Close touchdown tracker"><X size={18} /></Pressable>
          </header>
          <nav aria-label="Touchdown type">
            {(['all', 'receiving', 'rushing', 'return', 'defense'] as const).map(kind => <Pressable key={kind} type="button" className={filter === kind ? styles.active : ''} aria-pressed={filter === kind} onClick={() => setFilter(kind)}>{kind === 'all' ? 'All TDs' : KIND_LABELS[kind]}</Pressable>)}
          </nav>
          <div className={styles.list}>
            {events == null ? <div className={styles.empty} role="status">Touchdowns temporarily unavailable</div> : !visible.length ? <div className={styles.empty}>No touchdowns in this view yet.</div> : visible.map(event => {
              const quotes = receiptQuotes(event)
              return <article key={event.id}>
              <Pressable type="button" className={styles.eventButton} onClick={() => { onJumpToGame(event.gameId); setOpen(false) }} aria-label={`${event.playerName}, ${event.team}, ${KIND_LABELS[event.kind]}, ${event.text}. ${quotes.map(quote => `${quote.propType === 'first_td' ? 'First touchdown' : 'Anytime touchdown'}${quote.marketType === 'over_under' && quote.line != null ? ` over ${quote.line}` : ''} ${american(quote.odds)}, ${nflTouchdownQuoteLabel(quote)}.`).join(' ')} Open ${event.team} versus ${event.opponent} in The Sideline`}>
                <Avatar event={event} />
                <span className={styles.identity}>
                  <span><strong>{event.playerName}</strong>{event.isFirstTdOfGame ? <mark>1ST</mark> : null}{event.playerTdNumber > 1 ? <mark>{event.playerTdNumber} TD</mark> : null}</span>
                  <small>{event.team} · {KIND_LABELS[event.kind]}{event.yards != null ? ` · ${event.yards} YD` : ''}</small>
                  <em>{event.text}</em>
                  {quotes.length ? <span className={styles.marketStrip}>{quotes.map(quote => <span key={`${quote.propType}:${quote.line}:${quote.marketType ?? 'unknown'}`}><b>{quote.propType === 'first_td' ? 'FTD' : 'ATD'}{quote.marketType === 'over_under' && quote.line != null ? ` O ${quote.line}` : ''}</b> {american(quote.odds)} · {nflTouchdownQuoteLabel(quote)}</span>)}</span> : null}
                </span>
                <span className={styles.moment}>
                  <b>Q{event.quarter} · {event.clock}</b>
                  <small>{event.team} vs {event.opponent}</small>
                  <em>{event.awayScore}–{event.homeScore}</em>
                </span>
              </Pressable>
              <div className={styles.replayRow}>
                <span className={styles.field} aria-hidden="true"><i style={{ '--start': `${Math.max(3, 100 - (event.startYardsToEndzone ?? event.yards ?? 20))}%`, '--finish': `${Math.min(97, 100 - (event.endYardsToEndzone ?? 0))}%` } as CSSProperties} /></span>
                <a href={`/the-sideline/touchdown-replay?date=${encodeURIComponent(event.gameDate)}&event=${encodeURIComponent(event.id)}`}><Download size={12} /> GIF replay</a>
              </div>
            </article>})}
          </div>
    </ModalSurface>
  </>
}
