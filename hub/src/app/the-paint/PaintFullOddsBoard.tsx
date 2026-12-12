'use client'
import type { CSSProperties, ReactNode } from 'react'
import { ChevronDown, SlidersHorizontal } from 'lucide-react'
import { OddsBoardLoading } from '@/components/research/OddsBoardLoading'
import grid from '@/components/research/OddsMatrix.module.css'
import { nbaTeamColors } from '@/lib/nbaTeamColors'
import { SelectField } from '@/components/ui/SelectField'
import { LiveOdds } from '@/components/research/LiveOdds'
import { publicWorkspaceFetch as fetch } from '@/lib/publicWorkspaceClient'
import { watchBookUpdates } from '@/lib/watchBookUpdates'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import Link from 'next/link'
import { bookName } from '@/components/BookLogo'
import { useNbaOddsMode } from '@/components/nba/NbaOddsModeContext'
import { nbaModeHref } from '@/lib/nbaModeHref'
import { nbaGameStart, nbaPregameOpen } from '@/lib/nbaOddsMode'
import { nbaBinary, nbaOdds, PAINT_MARKETS, type PaintGame, type PaintMarket } from '@/lib/nbaPaint'
import type { NbaFinalOutcome } from '@/lib/nbaFinalOutcomes'
import { nbaFinalContractResult, nbaFinalLabel } from '@/lib/nbaFinalOutcomes'
import { type OddsFormat } from '@/lib/oddsContractFormat'
import { nbaFinalValue } from './useNbaFinalOutcomes'
import { nbaBoardMove,nbaFullBoardLineLabel,nbaUnpackFullBoard, type NbaFullOddsBoard, type NbaPackedBoard } from '@/lib/nbaFullOddsBoard'
import { nbaBoardEstimatedPicks } from '@/lib/nbaBoardEstimatedPicks'
import { NBA_ODDS_BOARD_PHASE_MAX_AGE,nbaOddsBoardPhaseSignature,type NbaOddsBoardPhaseCheck } from '@/lib/nbaOddsBoardPhase'
import { canShowLastSeenOdds, ODDS_BOARD_LAST_SEEN_MS } from '@/lib/oddsBoardContinuity'
import { PaintBookSelect } from './PaintEntitySelect'
import { PlayerAvatar } from './PaintVisuals'
import { MarketMovement, OddsBoardGuide, PickCount } from '@/components/research/ResearchMetrics'
import { PublicShareMovement } from '@/components/research/PublicShareMovement'
import { PlayerMarketActivity } from '@/components/research/PlayerMarketActivity'
import { NBA_FIRST_MARKETS } from '@/lib/nbaFirstBasketMarkets'
import { OddsResearchFilters, PublicShareSortOptions } from '@/components/research/OddsResearchFilters'
import { EMPTY_ODDS_RESEARCH_FILTERS, compareOddsResearch, oddsResearchMatches, publicShareChange, shareDirectionMatches, type OddsResearchSort } from '@/lib/publicPickShares'
import styles from './full-odds-board.module.css'

type Comparison='opening'|'previous'
const marketLabels={...Object.fromEntries([...PAINT_MARKETS,...NBA_FIRST_MARKETS].map(item=>[item.key,item.label])),first_basket:'First basket',first_basket_including_ft:'First basket · Incl. FT'}
function trackedGames(games:PaintGame[],learned:PaintGame[],now:number) {
  return games.map(item=>{const prior=learned.find(game=>game.id===item.id),starts=[nbaGameStart(item),prior?nbaGameStart(prior):null].filter((value):value is number=>value!=null);return {game:item,start:starts.length?Math.min(...starts):null,open:nbaPregameOpen(item,now)&&(!prior||nbaPregameOpen(prior,now))}})
}
const trackedSignature=(tracked:ReturnType<typeof trackedGames>)=>tracked.map(item=>`${item.game.id}:${item.start??'unknown'}:${item.open?'open':'closed'}`).sort().join('|')
export function PaintFullOddsBoard({matchup,finalOutcomes,date,games,phaseCheck=null,onResume,selectedMarket,selectedBook,preferredBook,onMarketChange,onBookChange}:{matchup?:ReactNode;finalOutcomes?:ReadonlyMap<string,NbaFinalOutcome>;date:string;games:PaintGame[];phaseCheck?:NbaOddsBoardPhaseCheck|null;onResume?:(at:number)=>void;selectedMarket?:PaintMarket;selectedBook?:string;preferredBook?:string|null;onMarketChange?:(market:PaintMarket)=>void;onBookChange?:(book:string)=>void}) {
  const mode=useNbaOddsMode(), [localMarket,setLocalMarket]=useState<PaintMarket>('points'), [localBook,setLocalBook]=useState('all'), [defaultBook,setDefaultBook]=useState(preferredBook??'fanduel')
  const market=selectedMarket??localMarket, parentBook=selectedBook??localBook, book=parentBook==='all'?defaultBook:parentBook
  const setMarket=(value:PaintMarket)=>{setLocalMarket(value);onMarketChange?.(value)}, setBook=(value:string)=>{setLocalBook(value);onBookChange?.(value)}
  const supported=PAINT_MARKETS.some(item=>item.key===market),binary=nbaBinary(market)
  const [game,setGame]=useState('all'),[team,setTeam]=useState('all'),[sort,setSort]=useState<OddsResearchSort>('name'),[target,setTarget]=useState('all'),[query,setQuery]=useState(''),[comparison,setComparison]=useState<Comparison>('opening')
  const [shareFilters,setShareFilters]=useState(EMPTY_ODDS_RESEARCH_FILTERS)
  const activeComparison:Comparison=comparison
  const [preferredFormat,setFormat]=useState<OddsFormat>('auto')
  const format:OddsFormat=binary?(preferredFormat==='under'?'under':'over'):preferredFormat
  const [clock,setClock]=useState(()=>Date.now()),[data,setData]=useState<{key:string;value:NbaFullOddsBoard}|null>(null),[errorKey,setErrorKey]=useState<string|null>(null)
  const [deniedKey,setDeniedKey]=useState<string|null>(null)
  const [resumeAfter,setResumeAfter]=useState(0)
  const [invalidated,setInvalidated]=useState<NbaFullOddsBoard|null>(null)
  const [verified,setVerified]=useState<{value:NbaFullOddsBoard;at:number}|null>(null)
  const pending=useRef<AbortSignal|null>(null),active=useRef<AbortController|null>(null),retryAfter=useRef<(()=>void)|null>(null),attempted=useRef(''),hidden=useRef(false),lastLoadedKey=useRef('')
  const scroll=useRef<HTMLDivElement|null>(null),scrollLeft=useRef(0)
  const scopedCheck=phaseCheck?.date===date&&phaseCheck.mode===mode?phaseCheck:null
  const now=Math.max(clock,scopedCheck?.receivedAt??0)
  // Include clocks returned by the phase-safe server, not just the page's
  // potentially older schedule. Never let a later clock reopen an early tip.
  const learned=data?.value.date===date?data.value.games:[]
  const tracked=trackedGames(games,learned,now)
  const signature=trackedSignature(tracked)
  const hasOpen=tracked.some(item=>item.open)
  const nextStart=tracked.map(item=>item.start).filter((start):start is number=>start!=null&&start>now).sort((a,b)=>a-b)[0]
  const key=`${date}:${mode}:${market}:${book}:${format}:${signature}`
  const candidate=data?.key===key?data.value:null,dataAt=candidate?.phaseCheckedAt??0,tokenAt=scopedCheck?.phase?.checkedAt??0
  const phaseFailed=!!scopedCheck&&!scopedCheck.phase&&scopedCheck.receivedAt>=dataAt
  const mismatch=!!candidate&&!!scopedCheck?.phase&&tokenAt>=dataAt&&nbaOddsBoardPhaseSignature(candidate.games)!==scopedCheck.phase.signature
  const verifiedAt=Math.max(dataAt,tokenAt),expired=!!candidate&&now-verifiedAt>NBA_ODDS_BOARD_PHASE_MAX_AGE
  // Returning from a background/offline page needs one successful later
  // phase check. The existing board poll supplies it; this adds no polling.
  const awaitingResume=resumeAfter>0&&dataAt<=resumeAfter&&(!scopedCheck?.phase||scopedCheck.phase.checkedAt<=resumeAfter)
  const rejected=!!candidate&&(mismatch||candidate===invalidated)
  const accessDenied=scopedCheck?.accessDenied===true||deniedKey===key
  const phaseUnsafe=accessDenied||phaseFailed||rejected||expired||awaitingResume
  // Only a board that was already safe to display can become Last seen.
  if(mismatch&&candidate!==invalidated)setInvalidated(candidate)
  if(candidate&&!phaseUnsafe&&(verified?.value!==candidate||verified.at!==verifiedAt))setVerified({value:candidate,at:verifiedAt})
  const lastSeen=!!candidate&&phaseUnsafe&&verified?.value===candidate&&!accessDenied&&canShowLastSeenOdds(now,verified.at,rejected)
  const retryKey=mismatch&&scopedCheck?.phase?`${scopedCheck.receivedAt}:${scopedCheck.phase.signature}`:''
  useEffect(()=>{
    const check=()=>flushSync(()=>setClock(Date.now()))
    const resume=()=>{const at=Date.now();flushSync(()=>{setClock(at);setResumeAfter(at)});onResume?.(at)}
    const visibility=()=>{if(document.visibilityState==='hidden')hidden.current=true;else if(hidden.current){hidden.current=false;resume()}else check()}
    const pageShow=(event:PageTransitionEvent)=>{if(event.persisted)resume()}
    const timer=nextStart==null?null:window.setTimeout(check,Math.min(2_147_000_000,Math.max(1,nextStart-Date.now()+10)))
    window.addEventListener('focus',check);window.addEventListener('pageshow',pageShow);window.addEventListener('online',resume);window.addEventListener('offline',resume);document.addEventListener('visibilitychange',visibility)
    return()=>{if(timer!=null)window.clearTimeout(timer);window.removeEventListener('focus',check);window.removeEventListener('pageshow',pageShow);window.removeEventListener('online',resume);window.removeEventListener('offline',resume);document.removeEventListener('visibilitychange',visibility)}
  },[nextStart,now,onResume])
  useEffect(()=>{
    if(!candidate||verifiedAt<=0)return
    const delay=verifiedAt+NBA_ODDS_BOARD_PHASE_MAX_AGE+1-Date.now();if(delay<=0)return
    const timer=window.setTimeout(()=>flushSync(()=>setClock(Date.now())),delay)
    return()=>window.clearTimeout(timer)
  },[candidate,verifiedAt])
  const update=useCallback(async(signal:AbortSignal)=>{if(signal.aborted||pending.current===signal)return;pending.current=signal;try{
      const response=await fetch(nbaModeHref(`/the-paint/odds-board?${new URLSearchParams({date,market,book,format})}`,mode),{cache:'no-store',signal:AbortSignal.any([signal,AbortSignal.timeout(115000)])})
      if(response.status===401||response.status===403){if(!signal.aborted)setDeniedKey(key);return}
      if(!response.ok)throw new Error('board')
      const value=nbaUnpackFullBoard(await response.json() as NbaPackedBoard,market)
      if(format!=='auto'&&(value.contract!==(format==='milestone'?'milestone':'over_under')||(value.side??'over')!==(format==='under'?'under':'over')))throw new Error('contract identity')
      if(value.date!==date||value.selectedBook!==book||!Array.isArray(value.games)||!Array.isArray(value.players)||!Array.isArray(value.cells)||!Number.isSafeInteger(value.phaseCheckedAt)||value.phaseCheckedAt!>Date.now()+5000||Date.now()-value.phaseCheckedAt!>NBA_ODDS_BOARD_PHASE_MAX_AGE)throw new Error('identity')
      if(!signal.aborted){
        const responseAt=Date.now(),resultSignature=trackedSignature(trackedGames(games,value.games,responseAt)),resultKey=`${date}:${mode}:${market}:${book}:${format}:${resultSignature}`
        setClock(responseAt)
        // A response which crossed tip after its phase validation cannot stand
        // in for the final frozen board. The changed key triggers a fresh read.
        if(mode==='pregame'&&value.games.some(game=>{const start=nbaGameStart(game);return start!=null&&start>value.phaseCheckedAt!&&start<=responseAt}))throw new Error('phase changed')
        const availableBooks=value.books??[]
        if(parentBook==='all'&&availableBooks.length&&!availableBooks.includes(book)){setDefaultBook(availableBooks[0]);return}
        lastLoadedKey.current=resultKey;setData({key:resultKey,value});setErrorKey(null);setDeniedKey(null)
      }
    }catch{if(!signal.aborted)setErrorKey(key) }finally{if(pending.current===signal){pending.current=null;const retry=retryAfter.current;retryAfter.current=null;if(retry)queueMicrotask(retry)}}
  },[date,market,book,parentBook,mode,key,games,format])
  useEffect(()=>{
    const controller=new AbortController();active.current=controller;if(supported&&lastLoadedKey.current!==key)void update(controller.signal)
    // Fully closed pregame slates are immutable. Open/live users share one
    // bounded server cache rather than starting source requests per viewer.
    const timer=supported&&(mode==='live'||hasOpen)?window.setInterval(()=>{if(document.visibilityState==='visible')void update(controller.signal)},60000):null
    const stopBooks=supported&&(mode==='live'||hasOpen)?watchBookUpdates('nba',()=>update(controller.signal)):()=>{}
    return()=>{stopBooks();controller.abort();if(active.current===controller)active.current=null;retryAfter.current=null;if(timer!=null)window.clearInterval(timer)}
  },[update,hasOpen,mode,key,supported])
  useEffect(()=>{
    if(!retryKey||!active.current||attempted.current===retryKey)return
    const signal=active.current.signal,run=()=>{if(signal.aborted)return;attempted.current=retryKey;void update(signal)}
    if(pending.current===signal)retryAfter.current=run;else run()
  },[retryKey,update])
  useEffect(()=>{
    if(!lastSeen||!verified)return
    const timer=window.setTimeout(()=>setClock(Date.now()),Math.max(1,verified.at+ODDS_BOARD_LAST_SEEN_MS-Date.now()))
    return()=>window.clearTimeout(timer)
  },[lastSeen,verified])
  const slate=phaseUnsafe&&!lastSeen?null:candidate
  useLayoutEffect(()=>{
    const node=scroll.current;if(!slate||!node)return
    node.scrollLeft=scrollLeft.current
    return()=>{scrollLeft.current=node.scrollLeft}
  },[slate])
  useLayoutEffect(()=>{
    if(scroll.current)scroll.current.scrollTop=0
  },[market,book,game,team,sort,target,query,comparison])
  const error=errorKey===key
  const books=useMemo(()=>slate?.books??[],[slate])
  const actualBook=slate?.selectedBook??book
  const contract=slate?.contract??'milestone',side=slate?.side??'over'
  const lineLabel=(line:number)=>nbaFullBoardLineLabel(market,line,{contract,side})
  const filtered=useMemo(()=>(slate?.cells??[]).filter(cell=>cell.vendor===actualBook&&(game==='all'||String(cell.gameId)===game)),[slate,actualBook,game])
  const playerIndex=useMemo(()=>new Map((slate?.players??[]).map(player=>[`${player.gameId}:${player.id}`,player])),[slate])
  const teams=useMemo(()=>[...new Map((slate?.players??[]).map(player=>[player.team.id,player.team])).values()].sort((a,b)=>a.full_name.localeCompare(b.full_name)),[slate])
  const rows=useMemo(()=>{
    const groups=new Map<string,typeof filtered>()
    for(const cell of filtered){const id=`${cell.gameId}:${cell.playerId}`,player=playerIndex.get(id);if(!player||(team!=='all'&&String(player.team.id)!==team)||!`${player.first_name} ${player.last_name} ${player.team.full_name}`.toLowerCase().includes(query.toLowerCase()))continue;const group=groups.get(id)??[];group.push(cell);groups.set(id,group)}
    return [...groups].map(([id,cells])=>{
      const player=playerIndex.get(id)!,values=cells.filter(cell=>target==='all'||cell.line===Number(target)).map(cell=>nbaBoardMove(cell,activeComparison)).filter((value):value is number=>value!=null)
      const metrics={name:`${player.last_name} ${player.first_name}`,movementGain:values.length?Math.max(...values):null,movementLoss:values.length?Math.min(...values):null,
        team:publicShareChange(player.publicShares,'team',activeComparison),category:publicShareChange(player.publicShares,'category',activeComparison)}
      const movement=(shareFilters.movement==='unavailable'?values[0]:values.find(value=>shareDirectionMatches(value,shareFilters.movement)))??null
      return {id,player,cells,metrics,movement}
    }).filter(row=>oddsResearchMatches({...row.metrics,movement:row.movement},shareFilters))
      .sort((a,b)=>compareOddsResearch(a.metrics,b.metrics,sort,shareFilters.secondary)||a.id.localeCompare(b.id))
  },[filtered,playerIndex,team,query,sort,target,activeComparison,shareFilters])
  const columns=useMemo(()=>[...new Set(rows.flatMap(row=>row.cells.map(cell=>cell.line)))].sort((a,b)=>a-b),[rows])
  const unavailable=slate?.games.filter(item=>slate.failed.includes(item.id)||slate.unavailable.includes(item.id)).map(item=>`${item.visitor_team.abbreviation} @ ${item.home_team.abbreviation}`)??[]
  const firstUnavailable=slate?.games.filter(item=>slate.firstUnavailable?.includes(item.id)).map(item=>`${item.visitor_team.abbreviation} @ ${item.home_team.abbreviation}`)??[]
  const captureWarning=slate?.games.filter(item=>slate.captureWarning?.includes(item.id)).map(item=>`${item.visitor_team.abbreviation} @ ${item.home_team.abbreviation}`)??[]
  const filterCount=Number(game!=='all')+Number(team!=='all')+Number(comparison!=='opening')+Number(target!=='all')+Number(shareFilters.movement!=='any')+Number(shareFilters.team!=='any')+Number(shareFilters.category!=='any')+Number(shareFilters.secondary!=='none')
  return <section className={styles.board}>
    <h3 className="sr-only">Odds Board</h3>
    <div className={styles.workspace}>
    {matchup && <div className={styles.matchup}>{matchup}</div>}
    <div className={styles.controlPanel}>
    <div className={`${styles.controls} ${styles.primaryControls} ${grid.selectors}`}>
      <label><span className={styles.controlLabel}>Market</span><SelectField aria-label="Odds board market" value={market} onChange={event=>{setMarket(event.target.value as PaintMarket);setTarget('all')}}>{PAINT_MARKETS.map(item=><option key={item.key} value={item.key}>{item.label}</option>)}</SelectField></label>
      <div className={styles.control}><span>Sportsbook</span><PaintBookSelect showLabel label="Odds board sportsbook" value={actualBook} onChange={setBook} books={books.length?books:[actualBook]} allowAll={false}/></div>
      <label><span className={styles.controlLabel}>Sort</span><SelectField aria-label="Sort odds board" value={sort} onChange={event=>setSort(event.target.value as OddsResearchSort)}><option value="name">Player A–Z</option><option value="lengthened">Most lengthened</option><option value="shortened">Most shortened</option><PublicShareSortOptions/></SelectField></label>
      <label><span className={styles.controlLabel}>Player</span><input data-ss-research-field="" aria-label="Find player on odds board" placeholder="Player or team" value={query} onChange={event=>setQuery(event.target.value)}/></label>
    </div>
    <div className={styles.filterBar}>
    <details className={styles.options}>
      <summary><SlidersHorizontal size={14} aria-hidden="true"/>Filters{filterCount>0&&<span>{filterCount} active</span>}<ChevronDown size={14} aria-hidden="true"/></summary>
      <div className={styles.controls}>
      <label>{binary?'Outcome':'Market format'}<SelectField aria-label="Odds board market format" value={format} onChange={event=>{setFormat(event.target.value as OddsFormat);setTarget('all')}}>{binary?<><option value="over">Yes</option><option value="under">No</option></>:<><option value="auto">Book’s markets</option><option value="milestone">Milestones · N+</option><option value="over">Over lines</option><option value="under">Under lines</option></>}</SelectField></label>
      <label>Game<SelectField branding="nba" aria-label="Odds board game" value={game} onChange={event=>setGame(event.target.value)}><option value="all">All games</option>{(slate?.games??games).map(item=><option key={item.id} value={item.id} data-team={item.visitor_team.abbreviation} data-opponent={item.home_team.abbreviation}>{item.visitor_team.abbreviation} @ {item.home_team.abbreviation}</option>)}</SelectField></label>
      <label>Team<SelectField branding="nba" aria-label="Odds board team" value={team} onChange={event=>setTeam(event.target.value)}><option value="all">All teams</option>{teams.map(item=><option key={item.id} value={item.id} data-team={item.abbreviation}>{item.full_name}</option>)}</SelectField></label>
      <label>Compare<SelectField aria-label="Compare odds to" value={comparison} onChange={event=>setComparison(event.target.value as Comparison)}><option value="opening">{mode==='live'?'First seen':'Opening'}</option><option value="previous">Earlier</option></SelectField></label>
      <label>Sort line<SelectField aria-label="Sort by milestone" value={target} onChange={event=>setTarget(event.target.value)}><option value="all">All lines</option>{target!=='all'&&!columns.includes(Number(target))&&<option value={target}>{lineLabel(Number(target))} · not posted</option>}{columns.map(line=><option key={line} value={line}>{lineLabel(line)}</option>)}</SelectField></label>
      <OddsResearchFilters value={shareFilters} onChange={setShareFilters}/>
      </div>
    </details>
    {slate && supported && <OddsBoardGuide className={styles.guide} players={rows.length}/>}
    </div>
    </div>
    </div>
    {supported&&(error||phaseUnsafe)&&<p role="status">{accessDenied?'Odds Board access unavailable.':lastSeen?'Showing last verified prices while game times are checked.':phaseUnsafe?'Game times unavailable.':slate?'Latest refresh unavailable. Showing last observed prices.':'Odds board unavailable.'}</p>}
    {!supported?<p role="status">Choose an available market.</p>:!slate?!error&&!phaseUnsafe&&<OddsBoardLoading/>:<>
      {(slate.stale||unavailable.length>0||(!slate.complete&&!firstUnavailable.length))&&<p role="status">{slate.stale?'Last observed prices shown. ':''}{unavailable.length?`Unavailable: ${unavailable.join(', ')}.`:!slate.complete&&!firstUnavailable.length?'Some games are unavailable.':''}</p>}
      {activeComparison==='opening'&&firstUnavailable.length>0&&<p role="status">{mode==='live'?'First seen':'Opening'} unavailable: {firstUnavailable.join(', ')}.</p>}
      {captureWarning.length>0&&<p role="status">Prices may be out of date: {captureWarning.join(', ')}.</p>}
      {rows.length>0&&rows.every(row=>row.player.publicPicks==null)&&<p role="status">Pick estimates unavailable.</p>}

      <div ref={scroll} onScroll={event=>{scrollLeft.current=event.currentTarget.scrollLeft}} className={`${styles.scroll} ${grid.matrix}`} role="region" aria-label="NBA milestone odds board" tabIndex={0}><table><thead><tr><th scope="col">Player</th>{columns.map(line=><th scope="col" key={line}>{lineLabel(line)}</th>)}</tr></thead><tbody>{rows.map(row=>{
        const estimates=contract==='milestone'?nbaBoardEstimatedPicks(row.cells,row.player.publicPicks):new Map<number,number>(),actual=mode==='pregame'?nbaFinalValue(finalOutcomes,row.player.gameId,row.player.id,row.player.team.id):null
        const [primary,secondary]=nbaTeamColors(row.player.team.abbreviation)
        return <tr key={row.id}><th scope="row" style={{'--club': primary, '--club-alt': secondary} as CSSProperties}><div className={styles.player}><PlayerAvatar player={{id:row.player.id,team:row.player.team,headshot:row.player.headshot??null}}/><span className={styles.playerText}><strong>{row.player.first_name} {row.player.last_name}</strong><small>{row.player.team.abbreviation}{row.player.position?` · ${row.player.position}`:''}</small>{row.player.injuryStatus&&<small className={styles.injuryStatus}>{row.player.injuryStatus}</small>}{actual!=null&&<small>Final {nbaFinalLabel(actual,market)}</small>}</span></div><PlayerMarketActivity key={market} player={`${row.player.first_name} ${row.player.last_name}`} market={market} series={row.player.publicShares} fallbackPicks={row.player.publicPicks} baseline={activeComparison} labels={marketLabels}/></th>{columns.map(line=>{
          const cell=row.cells.find(item=>item.line===line),base=cell?.[activeComparison],change=cell?nbaBoardMove(cell,activeComparison):null,estimate=estimates.get(line)
          return <td key={line} className={!cell||change==null?styles.unknown:change>0?styles.shortenedCell:change<0?styles.lengthenedCell:styles.unchangedCell}>{cell?<div className={styles.quote}>
            <div className={styles.priceLine}><small className="sr-only">Last seen</small>{lastSeen?<strong><LiveOdds value={cell.current.odds} identity={[cell.gameId,cell.playerId,cell.vendor,market,contract,side,line].join(':')}/></strong>:<Link prefetch={false} aria-label={`Analyze ${row.player.first_name} ${row.player.last_name} ${lineLabel(line)} ${PAINT_MARKETS.find(item=>item.key===market)?.label ?? market}, ${bookName(cell.vendor)}, last seen ${nbaOdds(cell.current.odds)}`} href={nbaModeHref(`/the-paint?${new URLSearchParams({date,game:String(cell.gameId),player:String(cell.playerId),market,book:cell.vendor,side,view:'research',panel:'ladder',line:String(line),type:contract,contract,target:String(line)})}`,mode)}><strong><LiveOdds value={cell.current.odds} identity={[cell.gameId,cell.playerId,cell.vendor,market,contract,side,line].join(':')}/></strong></Link>}</div>
            <div className={styles.priceLine}><small>{activeComparison==='opening'?(mode==='live'?'First seen':'Open'):'Earlier'}</small><b>{base?nbaOdds(base.odds):'—'}</b></div>
            <div className={styles.quoteMeta}><MarketMovement value={change}/><PickCount value={estimate} estimated/></div>
            {row.player.publicShares&&<PublicShareMovement series={row.player.publicShares} baseline={activeComparison}/>}
            {actual!=null&&<div className={styles.picksLine}><small>Result</small><b>{nbaFinalContractResult(actual,market,line,contract,side)}</b></div>}

          </div>:<span className={styles.muted}>—</span>}</td>
        })}</tr>
      })}</tbody></table></div>
      {!rows.length&&<p role="status">{filterCount>0?'No players match these filters. Any direction includes all public activity; Comparison unavailable finds missing history.':binary?'No prices posted for this outcome, sportsbook and these filters.':`No ${contract==='milestone'?'milestone':side} prices posted for this book and these filters.`}</p>}
    </>}
  </section>
}
