'use client'
import type { CSSProperties, ReactNode } from 'react'
import { OddsBoardLoading } from '@/components/research/OddsBoardLoading'
import grid from '@/components/research/OddsMatrix.module.css'
import { SelectField } from '@/components/ui/SelectField'
import { LiveOdds } from '@/components/research/LiveOdds'
import { publicWorkspaceFetch as fetch } from '@/lib/publicWorkspaceClient'
import { watchBookUpdates } from '@/lib/watchBookUpdates'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { bookName } from '@/components/BookLogo'
import { SidelinePlayerAvatar } from './SidelinePlayerAvatar'
import { nflBoardIdentityKey,nflBoardImage,type NflBoardIdentity } from '@/lib/nflOddsBoardIdentity'
import { NFL_ODDS_BOARD_SCORER_MARKETS, nflOddsBoardMove, nflOddsBoardScorerLabel, type NflOddsBoardQuote } from '@/lib/nflOddsBoard'
import { nflBoardPickKey, nflUniqueBoardPicks, type NflBoardPick } from '@/lib/nflOddsBoardPicks'
import { nflOddsBoardTrust, type NflOddsBoardPhase } from '@/lib/nflOddsBoardTrust'
import { canShowLastSeenOdds, ODDS_BOARD_LAST_SEEN_MS } from '@/lib/oddsBoardContinuity'
import { MarketMovement, OddsBoardGuide, PickCount } from '@/components/research/ResearchMetrics'
import { PublicShareMovement } from '@/components/research/PublicShareMovement'
import { PlayerMarketActivity } from '@/components/research/PlayerMarketActivity'
import { OddsResearchFilters, PublicShareSortOptions } from '@/components/research/OddsResearchFilters'
import { EMPTY_ODDS_RESEARCH_FILTERS, compareOddsResearch, oddsResearchMatches, publicShareChange, publicSharePlayerKey, shareDirectionMatches, type OddsResearchSort, type PublicShareSeries } from '@/lib/publicPickShares'
import { Check, ChevronDown, SlidersHorizontal, X } from 'lucide-react'
import { nflBoardFinalMap, type NflBoardFinal } from '@/lib/nflOddsBoardResults'
import { oddsContractResult, oddsLineLabel, type OddsFormat, type OddsContract } from '@/lib/oddsContractFormat'
import styles from './nflOddsBoard.module.css'

type Quote=[string,number,string,string,string,string,string,number,number,string,number|null,string|null,number|null,boolean]
type Game={id:string;away:string;home:string;publicPicksOpenAt?:string;status:'ready'|'incomplete'|'unavailable'}
type TeamVisual=[gameId:string,abbr:string,primary:string,secondary:string,logo:string|null]
type Payload={date:string;games:Game[];markets:string[];books:string[];market:string;book:string;quotes:Quote[];publicShares?:Record<string,PublicShareSeries>;contract?:OddsContract['contract'];side?:OddsContract['side'];picks?:NflBoardPick[];identities?:NflBoardIdentity[];teams?:TeamVisual[];finals?:NflBoardFinal[];finalGames?:string[];resultsUnavailable?:string[];resultsPending?:boolean;unavailablePlayers?:Array<{gameId:string;id:number;name:string;team:string;position:string;status:string;injury:string|null;headshot:string|null}>;availabilityUnavailable?:string[];phaseToken:string;phaseObservedAt:string;availabilityObservedAt?:string;nextStart:string|null}
type Row={id:string;gameId:string;playerId:number;player:string;team:string;position:string;matchup:string;cells:Map<number,NflOddsBoardQuote>}
const price=(n:number|null)=>n==null?'—':n>0?`+${n}`:String(n)
const label=(name:string)=>name.replaceAll('_',' ').replace(/\b\w/g,c=>c.toUpperCase()).replace(/\bTds?\b/g,'Touchdowns')
const marketLabels={anytime_td:'Anytime TD',first_td:'First TD',tds:'Total TDs',passing_tds:'Passing TDs',rushing_receiving_yards:'Rush + rec yards',passing_rushing_yards:'Pass + rush yards'}
const unpack=(q:Quote):NflOddsBoardQuote=>({gameId:q[0],playerId:q[1],player:q[2],team:q[3],position:q[4],market:q[5],label:'',vendor:q[6],line:q[7],current:q[8],updatedAt:q[9],previous:q[10],previousAt:q[11],opening:q[12]??null,openingConflict:q[13]===true})

export function NflOddsBoard({date,phase=null,market,onMarket,vendor,onVendor,summary}:{summary?:ReactNode;date:string;phase?:NflOddsBoardPhase|null;market:string;onMarket:(market:string)=>void;vendor:string;onVendor:(vendor:string)=>void}){
  const [game,setGame]=useState('all'),[team,setTeam]=useState('all'),[sort,setSort]=useState<OddsResearchSort>('shortened'),[sortLine,setSortLine]=useState('all'),[search,setSearch]=useState(''),[comparison,setComparison]=useState<'opening'|'earlier'>('opening')
  const [shareFilters,setShareFilters]=useState(EMPTY_ODDS_RESEARCH_FILTERS)
  const [preferredFormat,setFormat]=useState<OddsFormat>('auto')
  const scorerMarket=['anytime_td','first_td','two_plus_td','three_plus_td','four_plus_td'].includes(market)
  const format:OddsFormat=scorerMarket?'milestone':preferredFormat
  const requestKey=JSON.stringify([date,market,vendor,format])
  const [saved,setSaved]=useState<{key:string;value:Payload;receivedAt:number}|null>(null),[errorKey,setErrorKey]=useState<string|null>(null)
  const [deniedKey,setDeniedKey]=useState<string|null>(null)
  const [openedAt]=useState(()=>Date.now()),[clock,setClock]=useState(()=>Date.now()),[requireAfter,setRequireAfter]=useState(0)
  const reload=useRef<()=>void>(()=>{}), scroll=useRef<HTMLDivElement|null>(null), scrollLeft=useRef(0), wasHidden=useRef(false)
  const [invalidated,setInvalidated]=useState<Payload|null>(null)
  const [verified,setVerified]=useState<{key:string;value:Payload;at:number}|null>(null)
  const incoming=saved?.key===requestKey?saved.value:null
  const now=Math.max(clock,saved?.receivedAt??0,phase?.checkedAt??0)
  const futureProofAt=incoming?Math.max(Date.parse(incoming.phaseObservedAt),incoming.nextStart==null?0:Date.parse(incoming.availabilityObservedAt??'')):0
  const waitingForClock=futureProofAt>now&&futureProofAt-now<=5000
  // A fast response can arrive a few seconds ahead of the browser clock.
  // Keep the existing table only within this exact request and game phase.
  // Recheck the older receipt on its own deadlines, never the incoming ones.
  const prior=verified?.key===requestKey?verified.value:null
  const hold=waitingForClock&&incoming&&prior&&prior!==invalidated
    &&incoming.phaseToken===prior.phaseToken&&incoming.nextStart===prior.nextStart
    &&incoming.contract===prior.contract&&incoming.side===prior.side
    &&!incoming.availabilityUnavailable?.length
    &&(incoming.unavailablePlayers??[]).every(p=>prior.unavailablePlayers?.some(old=>old.gameId===p.gameId&&old.id===p.id&&old.name===p.name))
  const raw=hold?prior:incoming
  const trust=raw?nflOddsBoardTrust(raw,phase,openedAt,now,requireAfter):null
  const confirmedPhaseChange=trust?.reason==='changed'||trust?.reason==='boundary'||trust?.reason==='invalid'&&!waitingForClock||trust?.reason==='availability'
  const observedAt=raw?Date.parse(raw.phaseObservedAt):0
  const phaseAt=phase&&raw&&phase.token===raw.phaseToken&&phase.checkedAt>=openedAt?Date.parse(phase.observedAt??''):0
  const verifiedAt=Math.max(observedAt,Number.isFinite(phaseAt)?phaseAt:0)
  if(raw&&confirmedPhaseChange&&raw!==invalidated)setInvalidated(raw)
  const rejected=confirmedPhaseChange||raw===invalidated
  if(raw&&deniedKey!==requestKey&&trust?.safe&&!rejected&&(verified?.value!==raw||verified.at!==verifiedAt))setVerified({key:requestKey,value:raw,at:verifiedAt})
  const accessDenied=deniedKey===requestKey||trust?.reason==='denied'||phase?.accessDenied===true&&phase.checkedAt>=openedAt
  if(verified&&(accessDenied||rejected||verified.key!==requestKey))setVerified(null)
  const lastSeen=!accessDenied&&!!raw&&!trust?.safe&&verified?.value===raw&&canShowLastSeenOdds(now,verified.at,rejected)
  const payload=!accessDenied&&((trust?.safe&&!rejected)||lastSeen)?raw:null
  const selection:OddsContract={contract:payload?.contract??'milestone',side:payload?.side??'over'}
  const lineLabel=(line:number)=>oddsLineLabel(line,selection)
  useEffect(()=>{
    const controller=new AbortController();let timer:ReturnType<typeof setTimeout>,pending=false,queued=false,nextStart:number|null=null,failures=0,resultsPending=false
    const load=async()=>{
      if(controller.signal.aborted)return
      if(pending){queued=true;return}
      if(document.visibilityState!=='visible'){timer=setTimeout(load,300000);return}
      pending=true
      try{
        const query=new URLSearchParams({date,market,book:vendor,format})
        const response=await fetch(`/api/the-sideline/odds-board?${query}`,{cache:'no-store',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(115000)])})
        if(response.status===401||response.status===403){if(!controller.signal.aborted)setDeniedKey(requestKey);throw new Error('access denied')}
        if(!response.ok)throw new Error('unavailable')
        const value=await response.json() as Payload
        if(format!=='auto'&&!nflOddsBoardScorerLabel(market)&&(value.contract!==(format==='milestone'?'milestone':'over_under')||(value.side??'over')!==(format==='under'?'under':'over')))throw new Error('contract identity')
        if(value.date!==date||value.market!==market||value.book!==vendor||!Array.isArray(value.games)||!Array.isArray(value.markets)||!Array.isArray(value.books)||!Array.isArray(value.quotes)||value.quotes.length>5000||!value.phaseToken||!value.phaseObservedAt)throw new Error('invalid')
        if(value.nextStart!=null&&!Number.isFinite(Date.parse(value.nextStart)))throw new Error('invalid')
        if(!controller.signal.aborted){setSaved({key:requestKey,value,receivedAt:Date.now()});setErrorKey(null);setDeniedKey(null);failures=0;resultsPending=value.resultsPending===true;nextStart=value.nextStart?Date.parse(value.nextStart):null}
      }catch{if(!controller.signal.aborted){setErrorKey(requestKey);failures++}}
      finally{
        pending=false
        if(!controller.signal.aborted){
          if(queued&&document.visibilityState==='visible'){queued=false;queueMicrotask(()=>void load())}
          else {const delay=failures?Math.min(300000,30000*2**Math.min(failures-1,3))+Math.floor(Math.random()*10000):resultsPending?30000:nextStart==null?null:Math.min(30000+Math.floor(Math.random()*1500),Math.max(250,nextStart-Date.now()+250));if(delay!=null)timer=setTimeout(load,delay)}
        }
      }
    }
    reload.current=()=>{clearTimeout(timer);void load()}
    const stopBooks=watchBookUpdates('nfl',()=>{clearTimeout(timer);return load()})
    void load()
    return()=>{stopBooks();controller.abort();clearTimeout(timer);reload.current=()=>{}}
  },[date,market,vendor,requestKey,format])
  useEffect(()=>{if(trust?.reason==='availability'||trust?.reason==='changed'&&phase?.token)reload.current()},[trust?.reason,phase?.token,phase?.observedAt])
  useEffect(()=>{
    const invalidate=()=>{const now=Date.now();flushSync(()=>{setClock(now);setRequireAfter(previous=>Math.max(previous,now))})}
    const visibility=()=>{if(document.visibilityState!=='visible'){wasHidden.current=true;return}if(wasHidden.current){wasHidden.current=false;invalidate()}}
    const pageShow=(event:PageTransitionEvent)=>{if(event.persisted)invalidate()}
    const offline=()=>invalidate(),online=()=>invalidate()
    document.addEventListener('visibilitychange',visibility);window.addEventListener('pageshow',pageShow);window.addEventListener('offline',offline);window.addEventListener('online',online)
    return()=>{document.removeEventListener('visibilitychange',visibility);window.removeEventListener('pageshow',pageShow);window.removeEventListener('offline',offline);window.removeEventListener('online',online)}
  },[])
  useEffect(()=>{
    if(!waitingForClock)return
    // Keep future observations blocked. Re-evaluate the exact same receipt
    // once the browser clock actually reaches it, without extending its age.
    const timer=setTimeout(()=>setClock(Date.now()),Math.max(1,futureProofAt-Date.now()+1))
    return()=>clearTimeout(timer)
  },[waitingForClock,futureProofAt])
  useEffect(()=>{
    if(!trust?.safe)return
    const delay=trust.until-Date.now()
    if(delay<=0){const timer=setTimeout(()=>setClock(Date.now()),0);return()=>clearTimeout(timer)}
    const timer=setTimeout(()=>setClock(Date.now()),Math.min(delay+1,2147000000))
    return()=>clearTimeout(timer)
  },[trust?.safe,trust?.until])
  useEffect(()=>{
    if(!lastSeen||!verified)return
    // Last seen still stops at the original kickoff and roster expiry.
    const expiry=verified.value.nextStart==null?Infinity:Math.min(Date.parse(verified.value.nextStart),Date.parse(verified.value.availabilityObservedAt??'')+90000)
    const timer=setTimeout(()=>setClock(Date.now()),Math.max(1,Math.min(expiry,verified.at+ODDS_BOARD_LAST_SEEN_MS)-Date.now()))
    return()=>clearTimeout(timer)
  },[lastSeen,verified])
  useLayoutEffect(()=>{if(payload&&scroll.current)scroll.current.scrollLeft=scrollLeft.current},[payload])
  const catalog=saved?.value.date===date?saved.value:null,shownMarket=payload?.market??market,shownBook=payload?.book??vendor
  const scorerLabel = nflOddsBoardScorerLabel(shownMarket)
  const marketOptions = [...new Set([market, ...Object.keys(NFL_ODDS_BOARD_SCORER_MARKETS), ...(catalog?.markets ?? [])])]
  const quotes=useMemo(()=>payload?.quotes.map(unpack)??[],[payload])
  const finalValues=useMemo(()=>nflBoardFinalMap(payload?.finals,payload?.quotes??[]),[payload])
  const finalValue=(row:Row)=>finalValues.get(JSON.stringify([row.gameId,row.playerId,row.team]))
  const picks=useMemo(()=>new Map(nflUniqueBoardPicks(payload?.picks).map(row=>[nflBoardPickKey(row[0],row[1],row[2],row[3],row[4],row[5]),row])),[payload])
  const identities=useMemo(()=>new Map((Array.isArray(payload?.identities)?payload.identities:[]).filter(item=>Array.isArray(item)&&item.length===6&&typeof item[0]==='string'&&Number.isSafeInteger(item[1])&&typeof item[2]==='string'&&typeof item[3]==='string'&&Array.isArray(item[5])).map(item=>[nflBoardIdentityKey(item[0],item[1],item[3],item[2]),item])),[payload])
  const visuals=useMemo(()=>new Map((Array.isArray(payload?.teams)?payload.teams:[]).filter(item=>Array.isArray(item)&&item.length===5&&typeof item[0]==='string'&&typeof item[1]==='string').map(item=>[`${item[0]}:${item[1]}`,item])),[payload])
  const teams=useMemo(()=>[...new Set(quotes.filter(q=>game==='all'||q.gameId===game).map(q=>q.team))].sort(),[quotes,game])
  const filtered=useMemo(()=>quotes.filter(q=>(game==='all'||q.gameId===game)&&(team==='all'||q.team===team)&&q.player.toLowerCase().includes(search.trim().toLowerCase())),[quotes,game,team,search])
  const publicSeries=(row:{gameId:string;playerId:number;team:string})=>payload?.publicShares?.[publicSharePlayerKey(row.gameId,row.playerId,row.team)]
  const {rows,lines}=useMemo(()=>{
    const groups=new Map<string,Row>(),columns=new Set<number>()
    for(const q of filtered){
      const id=`${q.gameId}:${q.playerId}:${q.team}`,matchup=payload?.games.find(g=>g.id===q.gameId),row=groups.get(id)??{id,gameId:q.gameId,playerId:q.playerId,player:q.player,team:q.team,position:q.position,matchup:matchup?`${matchup.away} @ ${matchup.home}`:'',cells:new Map()}
      if(!row.cells.has(q.line)){row.cells.set(q.line,q);columns.add(q.line)}
      groups.set(id,row)
    }
    const selectedLine=columns.has(Number(sortLine))?sortLine:'all',baseline=comparison==='opening'?'opening':'previous'
    const all=[...groups.values()].map(row=>{
      const selected=selectedLine==='all'?[...row.cells.values()]:[row.cells.get(Number(selectedLine))].filter((q):q is NflOddsBoardQuote=>!!q)
      const values=selected.map(q=>nflOddsBoardMove(q.current,baseline==='opening'?q.opening:q.previous)).filter((x):x is number=>x!=null)
      const series=payload?.publicShares?.[publicSharePlayerKey(row.gameId,row.playerId,row.team)]
      const metrics={name:row.player,movementGain:values.length?Math.max(...values):null,movementLoss:values.length?Math.min(...values):null,team:publicShareChange(series,'team',baseline),category:publicShareChange(series,'category',baseline)}
      const movement=(shareFilters.movement==='unavailable'?values[0]:values.find(value=>shareDirectionMatches(value,shareFilters.movement)))??null
      return {row,metrics,movement}
    }).filter(item=>oddsResearchMatches({...item.metrics,movement:item.movement},shareFilters))
      .sort((a,b)=>compareOddsResearch(a.metrics,b.metrics,sort,shareFilters.secondary)||a.row.id.localeCompare(b.row.id))
    return {rows:all.map(item=>item.row),lines:[...new Set(all.flatMap(item=>[...item.row.cells.keys()]))].sort((a,b)=>a-b)}
  },[filtered,payload,sort,sortLine,comparison,shareFilters])
  const pricedGames = new Set(quotes.map(quote => quote.gameId))
  const selectedGames = (payload?.games ?? []).filter(item =>
    (game === 'all' || item.id === game) && (team === 'all' || item.away === team || item.home === team))
  const beforeWindow = new Map<string,number>()
  if (payload && selectedGames.some(match=>match.publicPicksOpenAt)) {
    const capturedGames = new Set(payload?.picks?.map(pick=>pick[0]))
    for (const row of rows) if(publicSeries(row)) capturedGames.add(row.gameId)
    for (const match of selectedGames) {
      const opens = Date.parse(match.publicPicksOpenAt ?? '')
      if (opens > now && !capturedGames.has(match.id) && !payload?.finalGames?.includes(match.id)) beforeWindow.set(match.id, opens)
    }
  }
  const firstWindow = beforeWindow.size > 0 && selectedGames.length === beforeWindow.size ? Math.min(...beforeWindow.values()) : null
  const windowLabel = (time:number) => new Date(time).toLocaleString('en-US', {
    timeZone:'America/New_York', weekday:'short', hour:'numeric', minute:'2-digit',
  }).replace(',', '') + ' ET'
  const gamesWithoutPrices = selectedGames.filter(item => !pricedGames.has(item.id))
  const selectedGameHasPartialCoverage = game !== 'all' && selectedGames.some(item =>
    item.status !== 'ready' && pricedGames.has(item.id))
  const filterCount=Number(game!=='all')+Number(team!=='all')+Number(comparison!=='opening')+Number(sortLine!=='all')+Number(shareFilters.movement!=='any')+Number(shareFilters.team!=='any')+Number(shareFilters.category!=='any')+Number(shareFilters.secondary!=='none')
  const playerCard=(row:Row)=>{
    const saved=identities.get(nflBoardIdentityKey(row.gameId,row.playerId,row.team,row.player)),visual=visuals.get(`${row.gameId}:${row.team}`)
    const color=(value:unknown,fallback:string)=>typeof value==='string'&&/^#[\da-f]{6}$/i.test(value)?value:fallback
    const actual=finalValue(row)
    const primary=color(visual?.[2],'#1b2430'),secondary=color(visual?.[3],'#111820')
    return <th scope="row" style={{'--club': primary, '--club-alt': secondary} as CSSProperties}><span className={styles.player}><SidelinePlayerAvatar player={{name:row.player,headshot:nflBoardImage(saved?.[4]),headshotFallbacks:(saved?.[5]??[]).map(nflBoardImage).filter((value):value is string=>!!value)}} team={{abbr:row.team,name:row.team,color:primary,color2:secondary,logo:nflBoardImage(visual?.[4])}}/><span className={styles.playerText}><b>{row.player}</b><small>{row.team} · {row.position} · {row.matchup}</small>{actual!=null?<small className={styles.finalTotal}>Final <strong>{shownMarket==='first_td'?(actual===1?'First TD':'Not first TD'):actual}</strong></small>:payload?.finalGames?.includes(row.gameId)?<small className={styles.muted}>Final · stat unavailable</small>:null}</span></span>{beforeWindow.has(row.gameId)
      ? firstWindow == null && <span className={styles.pickWindow}>Picks open {windowLabel(beforeWindow.get(row.gameId)!)}</span>
      : <PlayerMarketActivity key={shownMarket} player={row.player} market={shownMarket} series={publicSeries(row)} baseline={comparison==='opening'?'opening':'previous'} labels={marketLabels}/>}</th>
  }
  return <section className={styles.panel} aria-label="NFL odds board" data-verification-state={waitingForClock?'clock-wait':trust?.reason??'loading'}>
    <h1 className="sr-only">NFL Odds Board</h1>
    <div className={styles.overview} data-with-summary={!!summary}>
    {summary}
    <div className={styles.filterPane}>
    <div className={`${styles.controls} ${styles.primaryControls} ${grid.selectors}`}>
      <label><span className={styles.controlLabel}>Market</span><SelectField aria-label="Odds board market" value={shownMarket} onChange={e=>{onMarket(e.target.value);setSortLine('all')}}>{marketOptions.map(item=><option key={item} value={item}>{nflOddsBoardScorerLabel(item) ?? label(item)}</option>)}</SelectField></label>
      <label><span className={styles.controlLabel}>Sportsbook</span><SelectField aria-label="Odds board sportsbook" branding="book" value={shownBook} onChange={e=>{onVendor(e.target.value);setSortLine('all')}}>{[...new Set([vendor,...(catalog?.books??[])])].map(item=><option key={item} value={item}>{bookName(item)}</option>)}</SelectField></label>
      <label><span className={styles.controlLabel}>Sort</span><SelectField aria-label="Sort odds board" value={sort} onChange={e=>setSort(e.target.value as typeof sort)}><option value="shortened">Most shortened</option><option value="lengthened">Most lengthened</option><option value="player">Player A–Z</option><PublicShareSortOptions/></SelectField></label>
      <label><span className={styles.controlLabel}>Player</span><input data-ss-research-field="" aria-label="Find odds board player" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Find a player"/></label>
    </div>
    <div className={styles.filterFooter}>
    <details className={styles.options}>
      <summary><SlidersHorizontal size={15} aria-hidden="true"/>Filters{filterCount>0&&<span>{filterCount} active</span>}<ChevronDown size={14} aria-hidden="true"/></summary>
      <div className={styles.controls}>
      <label>Game<SelectField aria-label="Odds board game" branding="nfl" value={game} onChange={e=>{setGame(e.target.value);setTeam('all')}}><option value="all">All games</option>{payload?.games.map(item => {
        const coverage = !pricedGames.has(item.id) ? ' · no saved prices' : item.status !== 'ready' ? ' · partial source coverage' : ''
        return <option key={item.id} value={item.id} data-team={item.away} data-opponent={item.home}>{item.away} @ {item.home}{coverage}</option>
      })}</SelectField></label>
      <label>Team<SelectField aria-label="Odds board team" branding="nfl" value={team} onChange={e=>setTeam(e.target.value)}><option value="all">All teams</option>{teams.map(t=><option key={t} value={t}>{t}</option>)}</SelectField></label>
      <label>Compare<SelectField aria-label="Compare odds to" value={comparison} onChange={e=>setComparison(e.target.value as typeof comparison)}><option value="opening">Opening</option><option value="earlier">Earlier</option></SelectField></label>
      {!scorerMarket && <label>Market format<SelectField aria-label="Odds board market format" value={format} onChange={e=>{setFormat(e.target.value as OddsFormat);setSortLine('all')}}><option value="auto">Book’s markets</option><option value="milestone">Milestones · N+</option><option value="over">Over lines</option><option value="under">Under lines</option></SelectField></label>}
      {!scorerLabel && <label>Sort line<SelectField aria-label="Sort odds board milestone" value={sortLine} onChange={e=>setSortLine(e.target.value)}><option value="all">Any line</option>{sortLine!=='all'&&!lines.includes(Number(sortLine))&&<option value={sortLine}>{lineLabel(Number(sortLine))} · not posted</option>}{lines.map(line=><option key={line} value={line}>{lineLabel(line)}</option>)}</SelectField></label>}
      <OddsResearchFilters value={shareFilters} onChange={setShareFilters}/>
      </div>
    </details>
    {!!rows.length&&<OddsBoardGuide players={rows.length} className={styles.boardMeta}/>}
    </div>
    </div>
    </div>
    {accessDenied&&<p role="status">Odds Board access unavailable.</p>}
    {lastSeen&&<p role="status">Showing last verified prices while game times are checked.</p>}
    {!accessDenied&&!lastSeen&&errorKey===requestKey&&<p role="status">{payload?'Latest update unavailable. Showing saved observations.':'Odds board unavailable.'}</p>}
    {!accessDenied&&!payload&&errorKey!==requestKey&&<OddsBoardLoading checking={!!raw}/>}
    {selectedGameHasPartialCoverage && <p role="status">Showing saved prices. Additional source coverage is incomplete for this game.</p>}
    {!!payload?.availabilityUnavailable?.length && <p role="status">Checking player availability for {payload.games.filter(item=>payload.availabilityUnavailable?.includes(item.id)).map(item=>`${item.away} @ ${item.home}`).join(', ')}. Prices are withheld until verified.</p>}
    {!!payload?.resultsUnavailable?.length && <p role="status">Final results are being verified for {payload.games.filter(item=>payload.resultsUnavailable?.includes(item.id)).map(item=>`${item.away} @ ${item.home}`).join(', ')}.</p>}
    {!!rows.length && !!gamesWithoutPrices.length && <p role="status">No saved prices for this market and sportsbook in {gamesWithoutPrices.map(item => `${item.away} @ ${item.home}`).join(', ')}.</p>}
    {!!rows.length&&<div ref={scroll} onScroll={event=>{scrollLeft.current=event.currentTarget.scrollLeft}} className={`${styles.scroll} ${grid.matrix}`} role="region" aria-label={scorerLabel ? `${scorerLabel} odds and movement` : "NFL milestone odds and movement"} tabIndex={0}>
      <table><thead><tr><th scope="col">Player{firstWindow != null && <span className={styles.pickWindow} role="status">{new Set(beforeWindow.values()).size > 1 ? 'First picks window' : 'Picks open'} {windowLabel(firstWindow)}</span>}</th>{lines.map(line=><th scope="col" key={line}>{scorerLabel ?? lineLabel(line)}</th>)}</tr></thead><tbody>{rows.map(row=><tr key={row.id}>
        {playerCard(row)}{lines.map(line=>{
          const q=row.cells.get(line)
          if(!q)return <td key={line} className={styles.unknown}>—</td>
          const baseline=comparison==='opening'?q.opening:q.previous,move=nflOddsBoardMove(q.current,baseline),count=picks.get(nflBoardPickKey(q.gameId,q.playerId,q.team,q.market,q.vendor,q.line)),actual=finalValue(row),result=actual==null?null:oddsContractResult(actual,line,selection)
          return <td key={line} className={move==null?styles.unknown:move>0?styles.shortenedCell:move<0?styles.lengthenedCell:styles.unchangedCell}>
            <span className={styles.priceLine}><small className="sr-only">Last seen</small>{' '}<b><LiveOdds value={q.current} identity={[q.gameId,q.playerId,q.vendor,q.market,selection.contract,selection.side,line].join(':')}/></b></span>
            <span className={styles.priceLine}><small>{comparison==='opening'?'Open':'Earlier'}</small>{' '}<b>{price(baseline)}</b></span>
            <div className={styles.quoteMeta}><MarketMovement value={move} precision={2}/>{!beforeWindow.has(row.gameId)&&<PickCount value={count?.[6]} estimated={count?.[7]===true}/>}</div>
            {publicSeries(row)&&<PublicShareMovement series={publicSeries(row)} baseline={comparison==='opening'?'opening':'previous'}/>}
            {result&&<span className={styles.result} data-result={result.toLowerCase()}>{result==='Hit'?<Check size={13}/>:result==='Miss'?<X size={13}/>:null} {result}</span>}
          </td>
        })}</tr>)}</tbody></table>
    </div>}
    {payload&&!rows.length&&<p role="status">{filterCount>0?'No players match these filters. Any direction includes all public activity; Comparison unavailable finds missing history.':scorerLabel ? `No saved ${scorerLabel.toLowerCase()} prices for these filters.` : `No ${selection.contract==='milestone'?'milestone':selection.side} prices posted for this book and these filters.`}</p>}
    {!!payload?.unavailablePlayers?.length && <details className={styles.unavailablePlayers}><summary>Unavailable for this game <span>{payload.unavailablePlayers.filter(player=>(game==='all'||player.gameId===game)&&(team==='all'||player.team===team)&&(!search||player.name.toLowerCase().includes(search.toLowerCase()))).length}</span></summary><div>{payload.unavailablePlayers.filter(player=>(game==='all'||player.gameId===game)&&(team==='all'||player.team===team)&&(!search||player.name.toLowerCase().includes(search.toLowerCase()))).map(player=><div key={player.gameId+':'+player.id}><strong>{player.name}</strong><span>{player.team} · {player.position}</span><span>{player.status}{player.injury?` · ${player.injury}`:''}</span></div>)}</div></details>}
  </section>
}
