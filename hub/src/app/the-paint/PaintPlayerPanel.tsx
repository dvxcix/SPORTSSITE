'use client'
import { publicWorkspaceFetch as fetch } from '@/lib/publicWorkspaceClient'
import dynamic from 'next/dynamic'
import { nbaModeHref } from '@/lib/nbaModeHref'
import { nbaResearchRevision } from '@/lib/nbaResearchRevision'
import { useNbaOddsMode } from '@/components/nba/NbaOddsModeContext'
import { nbaSelectedProps, nbaSelectedPlayers, type NbaMarketSelection } from '@/lib/nbaMarketSelection'
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { watchNbaRefresh } from '@/lib/nbaRefresh'
import Link from 'next/link'
import { ArrowDown, ArrowDownRight, ArrowUp, ArrowUpRight, ChevronDown, Columns3, X } from 'lucide-react'
import { ModalSurface } from '@/components/ui/ModalSurface'
import { BookLogo } from '@/components/BookLogo'
import { PaintBookSelect } from './PaintEntitySelect'
import { gradeNbaValue, nbaPrice, nbaBinary, nbaPeriod, nbaTarget, nbaMarketLogs, nbaAverage, nbaHitRate, nbaMinutes, nbaReference, nbaSample, nbaSeason, nbaValue, PAINT_MARKETS, type PaintBoard, type PaintMarket, type PaintPlayer } from '@/lib/nbaPaint'
import { number, PlayerAvatar, ShotCourt, TeamLogo, TrendBars } from './PaintVisuals'
import { PaintPickActions } from './PaintPickActions'
import { nbaRosterHistory } from '@/lib/nbaRosterHistory'
import { nbaMarketRanks } from '@/lib/nbaMarketMetrics'
import { nbaTeamColors } from '@/lib/nbaTeamColors'





import { PaintPrice } from './PaintPrice'
import { QuoteObserved } from '@/components/research/QuoteObserved'
import { nbaCurrentQuotes, nbaQuoteFormats } from '@/lib/nbaQuoteSelection'
import styles from './paint.module.css'
import { nbaHeatStyle } from './paintHeat'

function ToolLoading() { return <div className={styles.panelEmpty} role="status">Loading research…</div> }
const PaintLadders = dynamic(() => import('./PaintLadders').then(module => module.PaintLadders), { loading: ToolLoading })
const PaintMovement = dynamic(() => import('./PaintMovement').then(module => module.PaintMovement), { loading: ToolLoading })
const PaintTracking = dynamic(() => import('./PaintTracking').then(module => module.PaintTracking), { loading: ToolLoading })
const PaintEstimate = dynamic(() => import('./PaintEstimate').then(module => module.PaintEstimate), { loading: ToolLoading })
const PaintShotChart = dynamic(() => import('./PaintShotChart').then(module => module.PaintShotChart), { loading: ToolLoading })

export type PaintPlayerTab = 'trends' | 'court' | 'markets' | 'ladder' | 'movement' | 'tracking'

type Profile = { shooting: Record<string, number | null> | null; advanced: Record<string, number | null> | null; season?: number }
export function PaintPlayerPanel({ available = true, selection, player, board, market: initialMarket, side: initialSide, initialTab = 'trends', trackingMetric = 'usage_percentage', book, quote, onClearQuote, onBookChange, onMarketChange, onSideChange, onTabChange, close, compare, compared, compareDisabled }: { available?:boolean; selection?:NbaMarketSelection; player: PaintPlayer; board: PaintBoard; market: PaintMarket; side: 'over' | 'under'; initialTab?: PaintPlayerTab; trackingMetric?:string; book?:string;quote?:{line:number;type:'over_under'|'milestone'}|null;onClearQuote?:()=>void;onBookChange?:(book:string)=>void; onMarketChange?:(market:PaintMarket)=>void; onSideChange?:(side:'over'|'under')=>void; onTabChange?:(tab:PaintPlayerTab)=>void; close: () => void; compare: () => void; compared: boolean; compareDisabled: boolean }) {
  const oddsMode = useNbaOddsMode()
  const scrollRef = useRef<HTMLDivElement>(null)
  const bodyRef = useRef<HTMLDivElement>(null)
  const tabsRef = useRef<HTMLDivElement>(null)
  const mobileTabsRef = useRef<HTMLLabelElement>(null)
  const [primary, secondary] = nbaTeamColors(player.team.abbreviation)
  const [tab, setTab] = useState<PaintPlayerTab>(initialTab); const [market, setMarket] = useState(initialMarket); const [side, setSide] = useState(initialSide); const [window, setWindow] = useState(10); const [split, setSplit] = useState<'all' | 'home' | 'away' | 'h2h'>('all'); const [alternate, setAlternate] = useState(true); const [profileState, setProfile] = useState<{ key: string; value: Profile } | null>(null); const [profileError, setProfileError] = useState<string | null>(null)
  const researchRevision = nbaResearchRevision(board)
  const profileKey = `${oddsMode}:${board.game.id}:${player.id}:${researchRevision}`
  const profile = profileState?.key === profileKey ? profileState.value : null
  const [ladderType,setLadderType]=useState<'milestone'|'over_under'>(quote?.type??'milestone')
  const changeMarket=(next:PaintMarket)=>{setMarket(next);onClearQuote?.();onMarketChange?.(next)}
  const changeSide=(next:'over'|'under')=>{setSide(next);onClearQuote?.();onSideChange?.(next)}
  const changeTab=(next:PaintPlayerTab)=>{
    if(next === tab)return
    setTab(next);onTabChange?.(next)
    if(scrollRef.current&&bodyRef.current){
      const navHeight=tabsRef.current?.offsetHeight||mobileTabsRef.current?.offsetHeight||0
      scrollRef.current.scrollTop=Math.max(0,bodyRef.current.offsetTop-navHeight)
    }
  }
  const reference = quote?player.props.find(offer=>offer.prop_type===market&&offer.market.type===quote.type&&Number(offer.line_value)===quote.line&&(book==null||book==='all'||offer.vendor===book)&&nbaPrice(offer,side)!=null)??null:nbaReference(nbaSelectedProps(player.props,market,selection), market, book ?? 'all', side); const line = reference ? Number(reference.line_value) : null
  const opponent = board.game.home_team.id === player.team.id ? board.game.visitor_team : board.game.home_team
  const logs = useMemo(() => nbaSample(split === 'h2h' ? nbaMarketLogs(player, market).filter(l => l.game.home_team_id === opponent.id || l.game.visitor_team_id === opponent.id) : nbaMarketLogs(player, market), window, split === 'h2h' ? 'all' : split), [player, market, window, split, opponent.id])
  const [logSort,setLogSort]=useState<'date'|'minutes'|'stat'>('date'),[logAscending,setLogAscending]=useState(false)
  const displayedLogs=useMemo(()=>[...logs].sort((a,b)=>{const value=(log:typeof a)=>logSort==='date'?Date.parse(log.game.date):logSort==='minutes'?nbaMinutes(log.min):nbaValue(log,market);const av=value(a),bv=value(b);if(av==null||bv==null)return av===bv?0:av==null?1:-1;return(logAscending?1:-1)*(av-bv)||b.id-a.id}),[logs,logSort,logAscending,market])
  const sortLogs=(next:typeof logSort)=>{if(next===logSort)setLogAscending(value=>!value);else{setLogSort(next);setLogAscending(false)}}
  const average = nbaAverage(logs, market); const hits = line != null ? nbaHitRate(logs, market, line, side, reference?.market.type === 'milestone') : null
  const rank = board.statsComplete && (!nbaPeriod(market) || board.periodStatsComplete !== false) ? nbaMarketRanks(nbaSelectedPlayers(board.players,market,selection), market, book ?? 'all', 'all', { gameId: board.game.id, beforeDate: board.game.date }).get(player.id) : undefined
  const teamContext = nbaRosterHistory(player, board.game.date)
  const definition = PAINT_MARKETS.find(m => m.key === market)!
  const currentOffers = nbaCurrentQuotes(player.props, market, book ?? 'all', side)
  const formats = nbaQuoteFormats(currentOffers, alternate ? 'milestone' : 'over_under')
  const offers = currentOffers.filter(p => p.market.type === formats.type).sort((a, b) => Number(a.line_value) - Number(b.line_value) || a.vendor.localeCompare(b.vendor))
  useEffect(() => {
    if (!available || tab !== 'court') return
    const controller = new AbortController()
    let pending = false
    const update = async () => { if (pending) return; pending = true
      await fetch(nbaModeHref(`/the-paint/profile?game=${board.game.id}&player=${player.id}`, oddsMode), { signal: AbortSignal.any([controller.signal, AbortSignal.timeout(115000)]), cache: 'no-store' }).then(async r => { if (!r.ok) throw new Error('profile'); const value = await r.json(); if (value.gameId !== board.game.id || value.playerId !== player.id) throw new Error('profile'); return value as Profile }).then(value => { if (!controller.signal.aborted) { setProfile({ key: profileKey, value }); setProfileError(null) } }).catch(() => { if (!controller.signal.aborted) setProfileError(profileKey) }).finally(() => { pending = false }) }
    void update(); const stop = researchRevision.startsWith('frozen:') ? () => {} : watchNbaRefresh(update)
    return () => { controller.abort(); stop() }
  }, [available, oddsMode, player.id, board.game.id, profileKey, researchRevision, tab])
  return <ModalSurface open onClose={close} label={`${player.first_name} ${player.last_name} research`} backdropClassName={styles.drawerBackdrop} backdropStyle={{ justifyContent: 'flex-end', alignItems: 'stretch' }} panelClassName={styles.drawer}>
    {available ? <>
    <header className={styles.drawerTop}><span><Link href={nbaModeHref(`/nba/teams/${player.team.id}?game=${board.game.id}`, oddsMode)} className="inline-flex items-center gap-2"><TeamLogo abbr={player.team.abbreviation} size={23}/>{player.team.full_name}</Link></span><Link className={styles.iconButton} href={nbaModeHref(`/nba/players/${player.id}?game=${board.game.id}`, oddsMode)} aria-label={`Open ${player.first_name} ${player.last_name} full profile`}><ArrowUpRight size={19}/></Link><button className={styles.iconButton} onClick={close} aria-label="Close player details"><X size={20}/></button></header>
    <div className={styles.drawerScroll} ref={scrollRef}>
    <div className={styles.playerHero} style={{'--player-primary':primary,'--player-secondary':secondary} as CSSProperties}><div><span className={styles.playerPosition}>#{player.jersey_number || '—'} · {player.position} · {player.height || '—'}</span>{player.draft_year!=null&&<span className={styles.draftContext}>{player.draft_year} draft{player.draft_number!=null?' · #'+player.draft_number:''}</span>}<h2>{player.first_name} <strong>{player.last_name}</strong></h2><span className={styles.playerOpponent}><TeamLogo abbr={opponent.abbreviation} size={20}/>vs {opponent.name}</span></div><PlayerAvatar player={player} large/></div>
    {teamContext.newTeam && <div className={styles.teamContext}><strong>New team</strong>{teamContext.priorTeams.map(id=>{const team=board.teams?.find(team=>team.id===id);return team?<span key={id}><TeamLogo abbr={team.abbreviation} size={20}/>{team.full_name}</span>:null})}<span>→</span><span><TeamLogo abbr={player.team.abbreviation} size={20}/>{player.team.full_name}</span></div>}
    <div className={styles.playerStrip}>{[{ label: 'PTS', value: player.average.pts }, { label: 'REB', value: player.average.reb }, { label: 'AST', value: player.average.ast }, { label: 'MIN', value: player.average.min }].map(s => <span key={s.label}><b>{number(s.value)}</b><small>{s.label}</small></span>)}</div>
    <div className={styles.playerSample}><span>{nbaSeason(player.averageSeason??board.sampleSeason)} · Per game</span>{onBookChange&&<PaintBookSelect label="Player sportsbook" value={book??'all'} onChange={value=>{onClearQuote?.();onBookChange(value)}} books={[...new Set(player.props.filter(p=>p.prop_type===market).map(p=>p.vendor))].sort()}/>}<button onClick={compare} disabled={compareDisabled} aria-pressed={compared}><Columns3 size={14}/>{compared ? 'Comparing' : 'Compare'}</button></div>
    {player.injury && <details className={styles.injury}><summary>{player.injury.status}<span>Injury report<ChevronDown size={13}/></span></summary><p>{player.injury.description}</p>{player.injury.return_date && <small>Expected return: {player.injury.return_date}</small>}</details>}
    <div className={styles.panelTabs} ref={tabsRef} role="group" aria-label="Player research view" onKeyDown={event=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;const buttons=[...event.currentTarget.querySelectorAll<HTMLButtonElement>('button')],index=buttons.indexOf(event.target as HTMLButtonElement);if(index<0)return;event.preventDefault();buttons[event.key==='Home'?0:event.key==='End'?buttons.length-1:(index+(event.key==='ArrowLeft'?-1:1)+buttons.length)%buttons.length]?.focus()}}>{(['trends', 'tracking', 'ladder', 'movement', 'court', 'markets'] as const).map(t => <button type="button" key={t} aria-pressed={tab === t} onClick={() => changeTab(t)}>{t === 'tracking' ? 'Game tracking' : t === 'court' ? 'Shots' : t === 'markets' ? 'All odds' : t === 'ladder' ? 'Ladders' : t === 'movement' ? 'Market Story' : 'Overview'}</button>)}</div>
    <label className={styles.panelMobileTabs} ref={mobileTabsRef}><span className="sr-only">Player research view</span><select aria-label="Player research section" value={tab} onChange={event=>changeTab(event.target.value as PaintPlayerTab)}><option value="trends">Overview</option><option value="tracking">Game tracking</option><option value="ladder">Ladders</option><option value="movement">Market Story</option><option value="court">Shots</option><option value="markets">All odds</option></select></label>
    <div className={styles.panelBody} ref={bodyRef}>
      {tab === 'tracking' ? <PaintTracking board={board} players={[player]} initialMetric={trackingMetric}/> : tab === 'ladder' || tab === 'movement' ? <><div className={styles.panelMarket}><select aria-label="Player tool market" value={market} onChange={e=>changeMarket(e.target.value as PaintMarket)}>{PAINT_MARKETS.map(m=><option key={m.key} value={m.key}>{m.label}</option>)}</select><div className={styles.segment}>{(['over','under'] as const).map(s=><button key={s} aria-pressed={s===side} onClick={()=>changeSide(s)}>{s==='over'?'Over':'Under'}</button>)}</div></div>{tab === 'ladder' ? <PaintLadders key={`${market}:${quote?.type??"default"}:${quote?.line??"all"}`} player={player} board={board} market={market} side={side} vendor={book} initialType={quote?.type??ladderType} selectedLine={quote?.line} onTypeChange={next=>{setLadderType(next);onClearQuote?.()}}/> : <PaintMovement key={`${market}:${quote?.line??'all'}`} initialLine={quote?.type==='milestone'?quote.line:undefined} board={board} market={market} side={side} book={book} onBookChange={onBookChange} player={player}/>}</> : tab === 'court' ? <>
        <PaintShotChart player={player} researchGame={board.game.id} researchRevision={researchRevision}/>
        <div className={styles.sectionHeading}><h3>Season shooting</h3><span>{nbaSeason(profile?.season ?? board.sampleSeason)}</span></div>
        {profileError === profileKey && !profile ? <div className={styles.panelEmpty} role="status">{oddsMode === 'pregame' ? 'Saved pregame shot profile unavailable for this matchup.' : 'Shot profile unavailable.'}</div> : !profile ? <div className={styles.panelEmpty} role="status">Loading shooting zones…</div> : <>{profile.shooting ? <ShotCourt stats={profile.shooting}/> : <div className={styles.panelEmpty}>No shooting-zone sample returned.</div>}{profile.advanced && <div className={styles.advancedGrid}>{[{ label: 'Usage', key: 'usg_pct', percentage: true }, { label: 'True shooting', key: 'ts_pct', percentage: true }, { label: 'Assist share', key: 'ast_pct', percentage: true }, { label: 'Rebound share', key: 'reb_pct', percentage: true }, { label: 'Off. rating', key: 'off_rating' }, { label: 'Def. rating', key: 'def_rating' }].map(m => <span key={m.key}><small>{m.label}</small><b>{profile.advanced?.[m.key] == null ? '—' : m.percentage ? `${number(profile.advanced[m.key]! * 100)}%` : number(profile.advanced[m.key])}</b></span>)}</div>}</>}
      </> : <>
        <div className={styles.mobileMm}><span>MM <b className={(rank?.mm ?? 0) > 0 ? styles.hit : (rank?.mm ?? 0) < 0 ? styles.miss : styles.muted}>{rank ? `${rank.mm > 0 ? '+' : ''}${rank.mm}` : '—'}</b></span>{rank && <small>Book #{rank.marketRank} · Stats #{rank.statRank}</small>}</div><div className={styles.panelMarket}><select aria-label="Player detail market" value={market} onChange={e => changeMarket(e.target.value as PaintMarket)}>{PAINT_MARKETS.map(m => <option key={m.key} value={m.key}>{m.label}</option>)}</select><div className={styles.segment}>{(['over', 'under'] as const).map(s => <button key={s} aria-pressed={s === side} onClick={() => changeSide(s)}>{nbaBinary(market) ? (s === 'over' ? 'Yes' : 'No') : (s === 'over' ? 'Over' : 'Under')}</button>)}</div></div>
        {tab === 'trends' ? <>
          <div className={styles.trendSummary}><div><span>L{window} average</span><strong>{nbaBinary(market) && average != null ? `${(average*100).toFixed(1)}%` : number(average)}<small>{definition.short}</small></strong></div><div><span>Line</span><strong>{reference ? nbaTarget(reference,side) : '—'}</strong></div><div className={styles.summaryHit} style={nbaHeatStyle(hits?.rate)} data-heat={hits?.rate == null ? "none" : hits.rate >= 70 ? "hot" : hits.rate >= 50 ? "warm" : "cold"}><span>Hit rate · {nbaBinary(market) ? (side === 'over' ? 'yes' : 'no') : side}</span><strong>{hits?.rate == null ? '—' : `${Math.round(hits.rate)}%`}</strong><small aria-label={hits?`${hits.wins} hits, ${hits.games-hits.pushes} graded games, ${hits.pushes} pushes`:undefined}>{hits ? `${hits.wins}/${hits.games-hits.pushes}${hits.pushes?` · ${hits.pushes} pushes`:''}` : 'No current line'}</small></div></div>
          <div className={styles.chartFilters}><div className={styles.segment}>{[5, 10, 20].map(n => <button key={n} aria-pressed={window === n} onClick={() => setWindow(n)}>L{n}</button>)}</div><select aria-label="Player game-log split" value={split} onChange={e => setSplit(e.target.value as typeof split)}><option value="all">All games</option><option value="home">Home</option><option value="away">Away</option><option value="h2h">vs {opponent.name}</option></select></div>
          <TrendBars logs={logs} market={market} line={line} side={side} milestone={reference?.market.type === 'milestone'} tall/>
          <div className={styles.chartCaption}><span>Oldest → newest</span><span>{nbaSeason(board.sampleSeason)}</span></div>

          <PaintEstimate player={player} market={market} game={board.game.id} researchRevision={researchRevision}/>
          <div className={styles.sectionHeading}><h3>Game log</h3><span>{definition.short}</span></div>
          <div className={styles.gameLogScroll} role="region" aria-label="Player game log" tabIndex={0}><table className={styles.logTable}><caption className="sr-only">{player.first_name} {player.last_name} · {definition.label} game log</caption><thead><tr><th aria-sort={logSort==='date'?logAscending?'ascending':'descending':'none'}><button type="button" onClick={()=>sortLogs('date')}>Date{logSort==='date'?(logAscending?<ArrowUp size={11}/>:<ArrowDown size={11}/>):null}</button></th><th>Opponent</th><th aria-sort={logSort==='minutes'?logAscending?'ascending':'descending':'none'}><button type="button" onClick={()=>sortLogs('minutes')}>MIN{logSort==='minutes'?(logAscending?<ArrowUp size={11}/>:<ArrowDown size={11}/>):null}</button></th><th aria-sort={logSort==='stat'?logAscending?'ascending':'descending':'none'}><button type="button" onClick={()=>sortLogs('stat')}>{definition.short}{logSort==='stat'?(logAscending?<ArrowUp size={11}/>:<ArrowDown size={11}/>):null}</button></th><th>Result</th></tr></thead><tbody>{displayedLogs.map(log => { const value = nbaValue(log, market); const result = line == null ? null : gradeNbaValue(value,line,reference?.market.type === 'milestone'?'milestone':side); const hit = result == null ? null : result === 'win'; const push = result === 'push'; return <tr key={log.id}><td>{new Date(`${log.game.date}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })}</td><td>{(()=>{const home=log.team.id===log.game.home_team_id,opponent=board.teams?.find(team=>team.id===(home?log.game.visitor_team_id:log.game.home_team_id));return <span className={styles.logOpponent}>{opponent&&<TeamLogo abbr={opponent.abbreviation} size={21}/>}<span>{opponent?.name??'Opponent'}<small className={styles.blockMuted}>{home?'Home':'Away'}</small></span></span>})()}</td><td>{number(nbaMinutes(log.min), 0)}</td><td>{value ?? '—'}</td><td><span className={push || hit == null ? styles.muted : hit ? styles.hit : styles.miss}>{push ? 'Push' : hit == null ? '—' : hit ? <><ArrowUpRight size={13}/>Hit</> : <><ArrowDownRight size={13}/>Miss</>}</span></td></tr> })}</tbody></table></div>
          {!logs.length && <div className={styles.panelEmpty}>No appearances in this sample.</div>}
        </> : <>
          <div className={styles.chartFilters}><div className={styles.segment}><button disabled={!formats.overUnder} aria-pressed={formats.type==='over_under'} onClick={() => setAlternate(false)}>All O/U lines</button><button disabled={!formats.milestone} aria-pressed={formats.type==='milestone'} onClick={() => setAlternate(true)}>Milestones</button></div><span className={styles.muted}>{offers.length} offers</span></div>
          <div className={styles.offerList}>{offers.map(offer => <div className={styles.offer} key={offer.id}><span><BookLogo vendor={offer.vendor} size={30}/></span><span><small className="sr-only">{formats.type==='milestone' ? 'Target' : side}</small><b>{nbaTarget(offer,side)}</b></span><span className={styles.offerOdds}><PaintPrice offer={offer} side={side}/><QuoteObserved at={offer.updated_at}/></span><PaintPickActions player={player} offer={offer} side={side} game={board.game}/></div>)}</div>
          {!offers.length && <div className={styles.panelEmpty}>No {formats.type==='milestone' ? 'milestone' : 'O/U'} prices posted for this market.</div>}

        </>}
      </>}
    </div>
    </div>
    {tab !== 'markets' && tab !== 'ladder' && reference && <footer className={styles.drawerFooter}><BookLogo vendor={reference.vendor} size={22}/><span><strong>{nbaTarget(reference, side)} {definition.short}</strong><PaintPrice offer={reference} side={side} compact/><QuoteObserved at={reference.updated_at}/></span><PaintPickActions player={player} offer={reference} side={side} game={board.game}/><button onClick={() => {onClearQuote?.();onBookChange?.('all');changeTab('markets')}}>All books<ArrowUpRight size={15}/></button></footer>}
    </> : <section className={styles.panelEmpty} role="status"><p>Player unavailable for this matchup.</p><button onClick={close}>Close</button></section>}
  </ModalSurface>
}
