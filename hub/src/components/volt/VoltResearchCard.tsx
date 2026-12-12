'use client'

import { Pressable } from '@/components/ui/Pressable'
import { SelectField } from '@/components/ui/SelectField'
import { useState, type CSSProperties } from 'react'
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
import { voltQuoteRows } from '@/lib/volt/quoteView'
import { sportTeamBackground, sportTeamColors, sportTeamLogoUrl } from '@/lib/sportTeamArtwork'
import nbaStyles from '@/app/the-paint/PaintGameSummary.module.css'
import nflStyles from '@/app/the-sideline/NflGameSummary.module.css'
import styles from './pilot.module.css'

const marketName = (market: string) => ({ anytime_td: 'Anytime TD', first_td: 'First TD', threes: 'Threes', first_score: 'First basket' }[market] ?? market.replaceAll('_', ' ').replace(/\b\w/g, c => c.toUpperCase()))
const stamp = (at: string | null | undefined) => at && Number.isFinite(Date.parse(at)) ? new Date(at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York', timeZoneName: 'short' }) : 'Observation unavailable'

function CapturedQuote({ quote, identity, market }: { quote: VoltQuote; identity: string; market: string }) {
  const binary = ['anytime_td', 'first_td', 'double_double', 'triple_double', 'first_score', 'first_basket_including_ft', 'first_field_goal'].includes(market)
  return <div className={styles.capturedQuote}>
    <div><BookLogo vendor={quote.book} size={22}/><span>{bookName(quote.book)}</span></div>
    {voltQuoteRows(quote).map(row => {
      return <div className={styles.quoteSide} key={row.side}><span>{row.side === 'yes' ? binary ? 'Yes' : `${quote.line ?? ''}+` : `${row.side === 'over' ? 'O' : 'U'} ${quote.line ?? '—'}`}</span><PaintPriceValue identity={`volt:${identity}:${quote.book}:${quote.type}:${quote.line}:${row.side}`} current={row.current} opening={row.opening} at={row.at} compact/></div>
    })}
  </div>
}

function PlayerCard({ player, sport, market, href, onClose, onAsk, busy }: { player: VoltPlayerCard; sport: 'nba' | 'nfl'; market: string; href: string; onClose: () => void; onAsk: (prompt: string) => void; busy: boolean }) {
  const [more, setMore] = useState(false)
  const picksChange = publicPickTotalChange(player.picks)
  const colors = sportTeamColors(sport, player.team)
  const atmosphere = { '--volt-team-primary': colors?.[0] ?? 'var(--accent)', '--volt-team-backdrop': sportTeamBackground(sport, player.team) } as CSSProperties
  return <section className={styles.playerCard} style={atmosphere} aria-label={`${player.name} ${marketName(market)} research`}>
    <Link href={href} onClick={onClose} className={styles.playerHeading}>
      <span className={styles.playerPortrait}>{player.image ? <SafeImage src={player.image} alt={player.name} width={80} height={88}/> : <span aria-hidden="true">{player.name.slice(0, 1)}</span>}</span>
      <span>{player.teamLogo && <SafeImage className={styles.playerTeamLogo} src={player.teamLogo} alt={`${player.team} logo`} width={28} height={28}/>}<strong>{player.name}</strong><small>{player.team} · {marketName(market)}</small></span><ChevronRight size={16}/>
    </Link>
    <div className={styles.playerResearch}>
    <div className={styles.pickHeadline}><PickCount value={player.picks?.current.count} observed/><span aria-label="Pick count change since open">{picksChange == null ? '—' : `${picksChange > 0 ? '+' : ''}${picksChange.toLocaleString()}`}</span></div>
    <div className={styles.playerShares}><PublicShareCell series={player.shares} kind="team" showLabel compact/><PublicShareCell series={player.shares} kind="category" showLabel compact/></div>
    {player.quotes.length ? <div className={styles.quoteList}>{player.quotes.slice(0, more ? 32 : 2).map((quote, i) => <CapturedQuote key={`${quote.book}:${quote.type}:${quote.line}:${i}`} quote={quote} identity={player.id} market={market}/>)}</div> : <p className={styles.quiet}>No prices available.</p>}
    {player.quotes.length > 2 && <Pressable className={styles.inlineAction} onClick={() => setMore(value => !value)} aria-expanded={more}>{more ? 'Fewer prices' : 'More prices'}</Pressable>}
    {player.otherMarkets.length > 0 && <details className={styles.otherMarkets}><summary>Other markets</summary><div className={styles.marketTable} role="region" aria-label={`${player.name} other market picks`} tabIndex={0}><table><caption className={styles.srOnly}>Market picks and team/category share changes since open</caption><thead><tr><th>Market</th><th>Picks</th><th>Team Δ</th><th>Category Δ</th></tr></thead><tbody>{player.otherMarkets.map(row => <tr key={row.market}><th scope="row">{marketName(row.market)}</th><td><PickCount value={row.current.count}/></td><td><MarketMovement value={row.activity ? publicMarketActivityChange(row.activity, 'opening', 'team') : null} metric="share" precision={2}/></td><td><MarketMovement value={row.activity ? publicMarketActivityChange(row.activity, 'opening', 'category') : null} metric="share" precision={2}/></td></tr>)}</tbody></table></div></details>}
    <Pressable className={styles.inlineAction} disabled={busy} onClick={() => { const scope = new URLSearchParams(href.split('?')[1] ?? ''); onAsk(`For ${player.name}, game ${scope.get('game')} on ${scope.get('date')} and market ${market}, compare opening to latest team/category shares, other categories and odds movement. Identify confirmed teammates who crossed ahead.`) }}>Analyze <ChevronRight size={14}/></Pressable>
    </div>
  </section>
}

function GameCard({ artifact }: { artifact: Extract<VoltArtifact, { kind: 'nba-game' | 'nfl-game' }> }) {
  const [book, setBook] = useState(''), [market, setMarket] = useState(artifact.market)
  const books = [...new Set(artifact.quotes.map(q => q.vendor))], selected = books.includes(book) ? book : books.includes('fanduel') ? 'fanduel' : books[0]
  const overview = artifact.overview, nba = artifact.kind === 'nba-game'
  const away = nba ? artifact.game.visitor_team.abbreviation : artifact.game.away.abbr, home = nba ? artifact.game.home_team.abbreviation : artifact.game.home.abbr
  const css = nba ? nbaStyles : nflStyles
  return <div className={`${css.summary} ${styles.embeddedGame}`} data-density="compact" aria-label={`${away} at ${home} captured game markets`}>
    <div className={styles.cardControls}><div role="group" aria-label="Captured game market">{(['moneyline', 'spread', 'total'] as const).map(key => <Pressable key={key} aria-pressed={key === market} onClick={() => setMarket(key)}>{marketName(key)}</Pressable>)}</div>{books.length > 0 && <label><BookLogo vendor={selected} size={20}/><SelectField aria-label="Captured game sportsbook" value={selected} onChange={event => setBook(event.target.value)}>{books.map(key => <option value={key} key={key}>{bookName(key)}</option>)}</SelectField></label>}</div>
    {artifact.kind === 'nba-game' ? <PaintGameMarketCard game={artifact.game} quote={artifact.quotes.find(q => q.vendor === selected)} overview={artifact.overview} market={market}/> : <NflGameMarketCard game={artifact.game} quote={artifact.quotes.find(q => q.vendor === selected)} overview={artifact.overview} market={market}/>}
    {overview && <div className={styles.cardReceipt}><PickCount value={overview.totalBets}/>{overview.totalHandleDollars != null && <span><Banknote size={14}/>{overview.totalHandleDollars.toLocaleString('en-US', { style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 1 })}</span>}</div>}
  </div>
}

export function VoltResearchCard({ source, onClose, onAsk, busy }: { source: VoltSource; onClose: () => void; onAsk: (prompt: string) => void; busy: boolean }) {
  const href = /^\/(the-paint|the-sideline)(?:\?|$)/.test(source.href) ? source.href : '#'
  const artifact = source.artifact
  const teams = artifact?.kind === 'nba-game' ? [artifact.game.visitor_team.abbreviation, artifact.game.home_team.abbreviation] : artifact?.kind === 'nfl-game' ? [artifact.game.away.abbr, artifact.game.home.abbr] : artifact?.kind === 'players' ? [...new Set(artifact.players.map(player => player.team))].slice(0, 2) : []
  const headingStyle = { '--volt-away': sportTeamColors(source.sport, teams[0])?.[0] ?? 'var(--surface)', '--volt-home': sportTeamColors(source.sport, teams[1])?.[0] ?? 'var(--surface)' } as CSSProperties
  return <section className={styles.researchSource} aria-label={source.title}>
    <Link href={href} className={styles.sourceHeading} style={headingStyle} onClick={onClose}>{teams.length > 0 ? <span className={styles.matchupLogos}>{teams.map(team => { const logo = sportTeamLogoUrl(source.sport, team); return logo && <SafeImage key={team} src={logo} alt={`${team} logo`} width={28} height={28}/> })}</span> : <span>{source.sport.toUpperCase()}</span>}<strong>{source.title}</strong><ChevronRight size={16}/></Link>
    {source.artifact?.kind === 'nba-game' || source.artifact?.kind === 'nfl-game' ? <GameCard artifact={source.artifact}/> : source.artifact?.kind === 'players' ? <div className={styles.playerCards}>{source.artifact.players.map(player => <PlayerCard key={player.id} player={player} sport={source.sport} market={source.artifact!.kind === 'players' ? source.artifact!.market : ''} href={source.sport === 'nba' ? `${href}&player=${encodeURIComponent(player.id)}&panel=markets` : href} onClose={onClose} onAsk={onAsk} busy={busy}/>)}</div> : <div className={styles.sourceBody}>{source.rows?.slice(0, 4).map((row, i) => <div className={styles.sourceRow} key={i}>{row.image && <SafeImage src={row.image} alt="" width={28} height={28}/>}<span><b>{row.name}</b><small>{row.detail}</small></span></div>)}</div>}
    {source.artifact && <details className={styles.sourceDetails}><summary>Details</summary><dl><div><dt>Game date</dt><dd>{new URLSearchParams(href.split('?')[1] ?? '').get('date') ?? '—'}</dd></div>{source.artifact.kind === 'players' ? source.artifact.players.map(player => <div key={player.id}><dt>{player.name} · public</dt><dd>{stamp(player.picks?.current.at)}</dd></div>) : <div><dt>Public</dt><dd>{stamp(source.artifact.overview?.observedAt)}</dd></div>}<div><dt>Latest source</dt><dd>{stamp(source.observedAt)}</dd></div></dl></details>}
  </section>
}
