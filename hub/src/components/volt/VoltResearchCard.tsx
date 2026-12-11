'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Banknote, ChevronRight } from 'lucide-react'
import { SafeImage } from '@/components/ui/SafeImage'
import { BookLogo, bookName } from '@/components/BookLogo'
import { MarketMovement, PickCount } from '@/components/research/ResearchMetrics'
import { PublicShareCell } from '@/components/research/PublicShareCell'
import { PaintGameMarketCard } from '@/app/the-paint/PaintGameMarketCard'
import { NflGameMarketCard } from '@/app/the-sideline/NflGameMarketCard'
import { PaintPriceValue } from '@/app/the-paint/PaintPrice'
import { publicPickTotalChange } from '@/lib/publicPickTotals'
import { publicMarketActivityChange } from '@/lib/publicPickShares'
import type { VoltArtifact, VoltPlayerCard, VoltQuote, VoltSource } from '@/lib/volt/types'
import nbaStyles from '@/app/the-paint/PaintGameSummary.module.css'
import nflStyles from '@/app/the-sideline/NflGameSummary.module.css'
import styles from './pilot.module.css'

const marketName = (market: string) => ({ anytime_td: 'Anytime TD', first_td: 'First TD', threes: 'Threes', first_score: 'First basket' }[market] ?? market.replaceAll('_', ' ').replace(/\b\w/g, c => c.toUpperCase()))
const stamp = (at: string | null | undefined) => at && Number.isFinite(Date.parse(at)) ? new Date(at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York', timeZoneName: 'short' }) : 'Observation unavailable'
const record = (value: unknown): Record<string, unknown> => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}
const price = (value: unknown) => typeof value === 'number' && Number.isFinite(value) && value !== 0 ? value : null

function CapturedQuote({ quote, identity }: { quote: VoltQuote; identity: string }) {
  const current = record(quote.current), opening = record(quote.opening)
  const sides = quote.type === 'milestone' ? ['yes'] : ['over', 'under']
  return <div className={styles.capturedQuote}>
    <div><BookLogo vendor={quote.book} size={22}/><span>{bookName(quote.book)}</span></div>
    {sides.map(side => {
      const before = record(opening[side]), at = typeof before.at === 'string' ? before.at : undefined
      const now = price(current[side === 'yes' ? 'odds' : `${side}_odds`] ?? current[side])
      const first = price(before.odds ?? opening[side === 'yes' ? 'odds' : side])
      return <div className={styles.quoteSide} key={side}><span>{side === 'yes' ? `${quote.line ?? ''}+` : `${side === 'over' ? 'O' : 'U'} ${quote.line ?? '—'}`}</span><PaintPriceValue identity={`volt:${identity}:${quote.book}:${quote.type}:${quote.line}:${side}`} current={now} opening={first} at={at} comparable={quote.openingLine == null || Number(quote.openingLine) === Number(quote.line)} compact/></div>
    })}
  </div>
}

function PlayerCard({ player, market, href, onClose, onAsk, busy }: { player: VoltPlayerCard; market: string; href: string; onClose: () => void; onAsk: (prompt: string) => void; busy: boolean }) {
  const [more, setMore] = useState(false)
  const picksChange = publicPickTotalChange(player.picks)
  return <section className={styles.playerCard} aria-label={`${player.name} ${marketName(market)} research`}>
    <Link href={href} onClick={onClose} className={styles.playerHeading}>
      <span className={styles.playerPortrait}>{player.image ? <SafeImage src={player.image} alt={player.name} width={48} height={48}/> : <span aria-hidden="true">{player.name.slice(0, 1)}</span>}{player.teamLogo && <SafeImage src={player.teamLogo} alt={`${player.team} logo`} width={19} height={19}/>}</span>
      <span><strong>{player.name}</strong><small>{player.team} · {marketName(market)}</small></span><ChevronRight size={16}/>
    </Link>
    <div className={styles.pickHeadline}><PickCount value={player.picks?.current.count} observed/><span aria-label="Pick count change since open">{picksChange == null ? '—' : `${picksChange > 0 ? '+' : ''}${picksChange.toLocaleString()}`}</span></div>
    <div className={styles.playerShares}><PublicShareCell series={player.shares} kind="team" showLabel compact/><PublicShareCell series={player.shares} kind="category" showLabel compact/></div>
    {player.quotes.length ? <div className={styles.quoteList}>{player.quotes.slice(0, more ? 32 : 2).map((quote, i) => <CapturedQuote key={`${quote.book}:${quote.type}:${quote.line}:${i}`} quote={quote} identity={player.id}/>)}</div> : <p className={styles.quiet}>No prices available.</p>}
    {player.quotes.length > 2 && <button className={styles.inlineAction} onClick={() => setMore(value => !value)} aria-expanded={more}>{more ? 'Fewer prices' : 'More prices'}</button>}
    {player.otherMarkets.length > 0 && <details className={styles.otherMarkets}><summary>Other markets</summary><div className={styles.marketTable} role="region" aria-label={`${player.name} other market picks`} tabIndex={0}><table><caption className={styles.srOnly}>Market picks and team/category share changes since open</caption><thead><tr><th>Market</th><th>Picks</th><th>Team Δ</th><th>Category Δ</th></tr></thead><tbody>{player.otherMarkets.map(row => <tr key={row.market}><th scope="row">{marketName(row.market)}</th><td><PickCount value={row.current.count}/></td><td><MarketMovement value={row.activity ? publicMarketActivityChange(row.activity, 'opening', 'team') : null} metric="share" precision={2}/></td><td><MarketMovement value={row.activity ? publicMarketActivityChange(row.activity, 'opening', 'category') : null} metric="share" precision={2}/></td></tr>)}</tbody></table></div></details>}
    <button className={styles.inlineAction} disabled={busy} onClick={() => { const scope = new URLSearchParams(href.split('?')[1] ?? ''); onAsk(`For ${player.name}, game ${scope.get('game')} on ${scope.get('date')} and market ${market}, compare opening to latest team/category shares, other categories and odds movement. Identify confirmed teammates who crossed ahead.`) }}>Analyze <ChevronRight size={14}/></button>
  </section>
}

function GameCard({ artifact }: { artifact: Extract<VoltArtifact, { kind: 'nba-game' | 'nfl-game' }> }) {
  const [book, setBook] = useState(''), [market, setMarket] = useState(artifact.market)
  const books = [...new Set(artifact.quotes.map(q => q.vendor))], selected = books.includes(book) ? book : books.includes('fanduel') ? 'fanduel' : books[0]
  const overview = artifact.overview, nba = artifact.kind === 'nba-game'
  const away = nba ? artifact.game.visitor_team.abbreviation : artifact.game.away.abbr, home = nba ? artifact.game.home_team.abbreviation : artifact.game.home.abbr
  const css = nba ? nbaStyles : nflStyles
  return <div className={`${css.summary} ${styles.embeddedGame}`} data-density="compact" aria-label={`${away} at ${home} captured game markets`}>
    <div className={styles.cardControls}><div role="group" aria-label="Captured game market">{(['moneyline', 'spread', 'total'] as const).map(key => <button key={key} aria-pressed={key === market} onClick={() => setMarket(key)}>{marketName(key)}</button>)}</div>{books.length > 0 && <label><BookLogo vendor={selected} size={20}/><select aria-label="Captured game sportsbook" value={selected} onChange={event => setBook(event.target.value)}>{books.map(key => <option value={key} key={key}>{bookName(key)}</option>)}</select></label>}</div>
    {artifact.kind === 'nba-game' ? <PaintGameMarketCard game={artifact.game} quote={artifact.quotes.find(q => q.vendor === selected)} overview={artifact.overview} market={market}/> : <NflGameMarketCard game={artifact.game} quote={artifact.quotes.find(q => q.vendor === selected)} overview={artifact.overview} market={market}/>}
    {overview && <div className={styles.cardReceipt}><PickCount value={overview.totalBets}/>{overview.totalHandleDollars != null && <span><Banknote size={14}/>{overview.totalHandleDollars.toLocaleString('en-US', { style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 1 })}</span>}</div>}
  </div>
}

export function VoltResearchCard({ source, onClose, onAsk, busy }: { source: VoltSource; onClose: () => void; onAsk: (prompt: string) => void; busy: boolean }) {
  const href = /^\/(the-paint|the-sideline)(?:\?|$)/.test(source.href) ? source.href : '#'
  return <section className={styles.researchSource} aria-label={source.title}>
    <Link href={href} className={styles.sourceHeading} onClick={onClose}><span>{source.sport.toUpperCase()}</span><strong>{source.title}</strong><ChevronRight size={16}/></Link>
    {source.artifact?.kind === 'nba-game' || source.artifact?.kind === 'nfl-game' ? <GameCard artifact={source.artifact}/> : source.artifact?.kind === 'players' ? <div className={styles.playerCards}>{source.artifact.players.map(player => <PlayerCard key={player.id} player={player} market={source.artifact!.kind === 'players' ? source.artifact!.market : ''} href={source.sport === 'nba' ? `${href}&player=${encodeURIComponent(player.id)}&panel=markets` : href} onClose={onClose} onAsk={onAsk} busy={busy}/>)}</div> : <div className={styles.sourceBody}>{source.rows?.slice(0, 4).map((row, i) => <div className={styles.sourceRow} key={i}>{row.image && <SafeImage src={row.image} alt="" width={28} height={28}/>}<span><b>{row.name}</b><small>{row.detail}</small></span></div>)}</div>}
    {source.artifact && <details className={styles.sourceDetails}><summary>Details</summary><dl><div><dt>Game date</dt><dd>{new URLSearchParams(href.split('?')[1] ?? '').get('date') ?? '—'}</dd></div>{source.artifact.kind === 'players' ? source.artifact.players.map(player => <div key={player.id}><dt>{player.name} · public</dt><dd>{stamp(player.picks?.current.at)}</dd></div>) : <div><dt>Public</dt><dd>{stamp(source.artifact.overview?.observedAt)}</dd></div>}<div><dt>Latest source</dt><dd>{stamp(source.observedAt)}</dd></div></dl></details>}
  </section>
}
