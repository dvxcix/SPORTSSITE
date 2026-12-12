'use client'
import { Pressable } from '@/components/ui/Pressable'
import { SelectField } from '@/components/ui/SelectField'
import { publicWorkspaceFetch as fetch } from '@/lib/publicWorkspaceClient'
import { nbaModeHref } from '@/lib/nbaModeHref'
import { useNbaOddsMode } from '@/components/nba/NbaOddsModeContext'
import { useEffect, useMemo, useState } from 'react'
import { ChevronDown, SlidersHorizontal } from 'lucide-react'
import type { FirstBasketRow } from '@/lib/nbaFirstBasketOdds'
import { NBA_FIRST_MARKETS } from '@/lib/nbaFirstBasketMarkets'
import { nbaPrice } from '@/lib/nbaPaint'
import { impliedProbability } from '@/lib/nbaMarketMetrics'
import { watchNbaRefresh } from '@/lib/nbaRefresh'
import { BookLogo, bookName } from '@/components/BookLogo'
import { PaintPickActions } from './PaintPickActions'
import { PaintPriceValue } from './PaintPrice'
import { QuoteObserved } from '@/components/research/QuoteObserved'
import { PickCount } from '@/components/research/ResearchMetrics'
import { PublicShareMovement } from '@/components/research/PublicShareMovement'
import { OddsResearchFilters, PublicShareSortOptions } from '@/components/research/OddsResearchFilters'
import type { OddsResearchFilters as ShareFilters } from '@/lib/publicPickShares'
import { firstBasketGroups, firstBasketBestProbability, type FirstBasketSort } from '@/lib/nbaFirstBasketBoard'
import { useFirstBasketPublic } from './useFirstBasketPublic'
import { PlayerAvatar } from './PaintVisuals'
import styles from './paint.module.css'
import { ResearchBookFilter, useResearchBooks } from '@/components/research/ResearchBookFilter'
import { NBA_FIRST_PRICE_BOOKS, type NbaFirstBookCoverage } from '@/lib/nbaFirstBookMarkets'
import { nbaFirstQuoteClock, nbaFirstQuoteVisible } from '@/lib/nbaFirstQuoteFreshness'
import { nbaGameStart } from '@/lib/nbaOddsMode'

type Slate = {mode?:'pregame'|'live';date:string;requestedDate:string;games:number;loaded:number;failed:number;status:string;unmatched:number;rows:FirstBasketRow[];fetchedAt:string;frozenGameIds?:number[];bookCoverage?:NbaFirstBookCoverage[]}
const publicClock=new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZone:'America/New_York'})
export function PaintFirstBasketOdds({date,initialBook='all',preferredBooks=[]}:{date:string;initialBook?:string;preferredBooks?:string[]}) {
  const oddsMode = useNbaOddsMode()
  const publicActivity = useFirstBasketPublic(date,oddsMode)
  const [state,setState]=useState<{slate:Slate;requestStarted:number}|null>(null),[error,setError]=useState(''),[retry,setRetry]=useState(0)
  const [monotonicNow,setMonotonicNow]=useState(0)
  useEffect(()=>{
    const tick=()=>setMonotonicNow(performance.now())
    tick()
    window.addEventListener('focus',tick);document.addEventListener('visibilitychange',tick)
    return()=>{window.removeEventListener('focus',tick);document.removeEventListener('visibilitychange',tick)}
  },[])
  useEffect(()=>{
    if(!state)return
    const now=nbaFirstQuoteClock(state.slate.fetchedAt,state.requestStarted,performance.now())
    const deadlines=state.slate.rows.filter(row=>!state.slate.frozenGameIds?.includes(row.game.id)).flatMap(row=>[Date.parse(row.offer.updated_at)+300_000,nbaGameStart(row.game)??NaN]).filter(at=>Number.isFinite(at)&&at>=now)
    if(!Number.isFinite(now)||!deadlines.length)return
    const timer=window.setTimeout(()=>setMonotonicNow(performance.now()),Math.min(2_147_483_647,Math.max(1,Math.min(...deadlines)-now+1)))
    return()=>window.clearTimeout(timer)
  },[state,monotonicNow])
  const [game,setGame]=useState('all'),[team,setTeam]=useState('all'),[market,setMarket]=useState('all'),[book,setBook]=useState(initialBook),[query,setQuery]=useState('')
  const [sort,setSort]=useState<FirstBasketSort>('movement'),[direction,setDirection]=useState('all'),[basis,setBasis]=useState<'opening'|'previous'>('opening'),[minimum,setMinimum]=useState(0)
  const [shareFilters,setShareFilters]=useState<ShareFilters>({movement:'any',team:'any',category:'any',secondary:'none'})
  useEffect(()=>{
    const controller=new AbortController();let pending=false
    const update=async()=>{
      if(pending)return;pending=true
      const requestStarted=performance.now()
      try {
        const response=await fetch(nbaModeHref(`/the-paint/first-basket/odds?date=${date}`, oddsMode),{cache:'no-store',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(115000)])})
        if(!response.ok)throw new Error('unavailable')
        const data=await response.json() as Slate
        if(!controller.signal.aborted){setState({slate:data,requestStarted});setMonotonicNow(performance.now());setError('')}
      } catch {if(!controller.signal.aborted)setError('First-basket prices could not refresh.')} finally {pending=false}
    }
    void update();const stop=watchNbaRefresh(update,30_000);return()=>{controller.abort();stop()}
  },[oddsMode, date,retry])
  const slate=state?.slate.requestedDate===date&&(!state.slate.mode||state.slate.mode===oddsMode)?state.slate:null
  const quoteNow=slate&&state?nbaFirstQuoteClock(slate.fetchedAt,state.requestStarted,monotonicNow):NaN
  const currentRows=useMemo(()=>(slate?.rows??[]).filter(row=>nbaFirstQuoteVisible(row,oddsMode,quoteNow,slate?.frozenGameIds)),[slate,oddsMode,quoteNow])
  const catalog=useMemo(()=>{
    const rows=slate?.rows??[]
    return {books:[...new Set([...NBA_FIRST_PRICE_BOOKS,...rows.map(row=>row.offer.vendor)])].sort(),games:[...new Map(rows.map(row=>[row.game.id,row.game])).values()],teams:[...new Map(rows.filter(row=>game==='all'||String(row.game.id)===game).map(row=>[row.player.team.id,row.player.team])).values()]}
  },[slate,game])
  const bookFilter=useResearchBooks(catalog.books,preferredBooks)
  const groups=useMemo(()=>firstBasketGroups(currentRows,{game,team,market,books:book==='all'?bookFilter.books:[book],query,basis,direction,minimum,sort,shares:shareFilters,activity:publicActivity.activity}),[currentRows,game,team,market,book,query,basis,direction,minimum,sort,bookFilter.books,shareFilters,publicActivity.activity])
  const vendors=book==='all'?bookFilter.books.filter(vendor=>groups.some(group=>group.quotes.some(row=>row.offer.vendor===vendor))):[book]
  const pageKey=[game,team,market,book,query,basis,direction,minimum,sort,shareFilters.team,shareFilters.category,shareFilters.secondary,...vendors].join(':')
  const [pagination,setPagination]=useState({key:pageKey,index:0})
  const page=Math.min(pagination.key===pageKey?pagination.index:0,Math.max(0,Math.ceil(groups.length/40)-1))
  const pageRows=groups.slice(page*40,(page+1)*40)
  const pager=<nav className={styles.firstBasketPagination} aria-label="First-basket result pages"><span>{groups.length?`${page*40+1}–${Math.min((page+1)*40,groups.length)} of ${groups.length}`:'0 selections'}</span><Pressable disabled={page===0} onClick={()=>setPagination({key:pageKey,index:page-1})}>Previous</Pressable><Pressable disabled={(page+1)*40>=groups.length} onClick={()=>setPagination({key:pageKey,index:page+1})}>Next</Pressable></nav>
  return <section aria-label="First-basket slate odds" className={`${styles.movement} ${styles.firstBasketOdds}`}>
    <div className={styles.sectionHeading}><h3>First-basket odds · NBA slate</h3></div>
    <div className={styles.movementTools}>
      <label>Game<SelectField branding="nba" aria-label="First-basket game" value={game} onChange={event=>{setGame(event.target.value);setTeam('all')}}><option value="all">Full NBA slate</option>{catalog.games.map(value=><option key={value.id} value={value.id} data-team={value.visitor_team.abbreviation} data-opponent={value.home_team.abbreviation}>{value.visitor_team.abbreviation} @ {value.home_team.abbreviation}</option>)}</SelectField></label>
      <label>Team<SelectField branding="nba" aria-label="First-basket team" value={team} onChange={event=>setTeam(event.target.value)}><option value="all">All teams</option>{catalog.teams.map(value=><option key={value.id} value={value.id} data-team={value.abbreviation}>{value.full_name}</option>)}</SelectField></label>
      <label>Market<SelectField aria-label="First-basket market" value={market} onChange={event=>setMarket(event.target.value)}><option value="all">All first-basket markets</option>{NBA_FIRST_MARKETS.map(value=><option key={value.key} value={value.key}>{value.label}</option>)}</SelectField></label>
      <ResearchBookFilter available={catalog.books} selected={book==='all'?bookFilter.books:[book]} onChange={books=>{setBook('all');bookFilter.setBooks(books)}}/>
      <label>Sort<SelectField aria-label="Sort first-basket prices" value={sort} onChange={event=>setSort(event.target.value as FirstBasketSort)}><option value="movement">Most movement</option><option value="lengthened">Most lengthened</option><option value="shortened">Most shortened</option><option value="picks">Most recorded picks</option><option value="team_share">Highest team share</option><option value="team_share_low">Lowest team share</option><option value="category_share">Highest category share</option><option value="category_share_low">Lowest category share</option><PublicShareSortOptions/><option value="price">Longest best price</option><option value="shortest">Shortest best price</option><option value="name">Player A–Z</option><option value="game">Game time</option></SelectField></label>
      <input data-ss-research-field="" aria-label="Search first-basket players" placeholder="Find a player" value={query} onChange={event=>setQuery(event.target.value)}/>
    </div>
    <details className={styles.marketSettings}>
      <summary aria-label="First-basket research filters"><SlidersHorizontal size={15}/><span>Research filters</span>{(basis!=='opening'||direction!=='all'||minimum>0||shareFilters.team!=='any'||shareFilters.category!=='any'||shareFilters.secondary!=='none')&&<small>Filtered</small>}<ChevronDown size={14}/></summary>
      <div className={styles.movementTools}>
        <label>Change from<SelectField aria-label="First-basket movement baseline" value={basis} onChange={event=>setBasis(event.target.value as 'opening'|'previous')}><option value="opening">Opening capture</option><option value="previous">Previous capture</option></SelectField></label>
        <label>Movement<SelectField aria-label="First-basket movement direction" value={direction} onChange={event=>setDirection(event.target.value)}><option value="all">All movement</option><option value="shortened">Shortened</option><option value="lengthened">Lengthened</option><option value="unchanged">Unchanged</option><option value="untracked">Awaiting comparison</option></SelectField></label>
        <label>Minimum Δ<SelectField aria-label="Minimum first-basket change" value={minimum} onChange={event=>setMinimum(Number(event.target.value))}>{[0,.1,.25,.5,1,2,5].map(value=><option key={value} value={value}>{value===0?'Any change':`${value} pp`}</option>)}</SelectField></label>
        <OddsResearchFilters value={shareFilters} onChange={setShareFilters} includeMovement={false}/>
      </div>
    </details>
    {error&&<p className={styles.notice} role="status">{error} <Pressable onClick={()=>setRetry(n=>n+1)}>Retry</Pressable></p>}
    {!slate&&!error&&<p className={styles.panelEmpty} role="status">Loading first-basket prices…</p>}
    {slate?.status==='connection_unavailable'&&<p className={styles.panelEmpty} role="status">First-basket prices unavailable.</p>}
    {slate&&slate.status!=='connection_unavailable'&&<p className={styles.finePrint}>{slate.loaded}/{slate.games} games · {currentRows.length} prices · {groups.length} selections{slate.failed?` · ${slate.failed} games could not refresh`:''}{currentRows.length<slate.rows.length?' · Awaiting fresh prices':''}</p>}
    <p className={styles.finePrint} role={publicActivity.loading||publicActivity.error?'status':undefined}>{publicActivity.loading?'Loading public picks and shares…':publicActivity.error?'Some public picks and shares could not refresh.':'Recorded public picks and shares are for the labelled market across books, not this exact quote.'}</p>
    {groups.length>0&&pager}
    {groups.length>0&&<div className={styles.oddsScroll} role="region" aria-label="First-basket book comparisons" tabIndex={0}><table className={styles.ladderTable}>
      <thead><tr><th>Player / market</th>{vendors.map(vendor=><th key={vendor}><BookLogo vendor={vendor} size={25}/><span>{bookName(vendor)}</span></th>)}</tr></thead>
      <tbody>{pageRows.map(group=>{
        const {row,quotes,activity}=group,best=firstBasketBestProbability(group),comparison=new Set(quotes.map(quote=>quote.offer.vendor)).size>1
        return <tr key={group.key}><th><div className={styles.firstBasketPlayer}><PlayerAvatar player={row.player}/><span><strong>{row.player.first_name} {row.player.last_name}</strong><small>{row.player.position} · {row.game.visitor_team.abbreviation} @ {row.game.home_team.abbreviation}</small></span></div><small className={styles.firstBasketMarket}>{NBA_FIRST_MARKETS.find(value=>value.key===row.offer.prop_type)?.label}</small><div className={styles.firstBasketPublicCount}><PickCount value={activity?.picks} observed/><span>recorded picks</span></div>{activity?.at&&<small><time dateTime={activity.at} title="Public picks observed">Public {publicClock.format(new Date(activity.at))} ET</time></small>}</th>{vendors.map(vendor=>{
          const quote=quotes.find(value=>value.offer.vendor===vendor),isBest=comparison&&quote&&impliedProbability(nbaPrice(quote.offer))===best
          if(!quote)return <td key={vendor}>—</td>
          const opening=basis==='previous'?quote.movement?.previousOdds:quote.offer.opening?.over?.odds,at=basis==='previous'?quote.movement?.previousAt:quote.offer.opening?.over?.at
          return <td key={vendor} data-best={isBest}><div className={styles.firstBasketQuote}>
            {isBest&&<span className={styles.bestPrice}>Best price</span>}
            <PaintPriceValue identity={[quote.offer.game_id,quote.offer.player_id,quote.offer.vendor,quote.offer.prop_type,quote.offer.market.type,quote.offer.line_value].join(':')} current={nbaPrice(quote.offer)} opening={opening} at={at??undefined} openingLabel={basis==='previous'?'PREV':'OPEN'} comparable={(basis==='previous'?quote.movement?.previousChange:quote.movement?.change)!=null}/>
            <QuoteObserved at={quote.offer.updated_at}/>
            <PublicShareMovement series={activity?.shares} baseline={basis}/>
            <PaintPickActions player={quote.player} game={quote.game} offer={quote.offer} side="over"/>
          </div></td>
        })}</tr>
      })}</tbody>
    </table></div>}
    {groups.length>40&&pager}
    {slate&&slate.status!=='connection_unavailable'&&!groups.length&&<p className={styles.panelEmpty}>{slate.failed?'Price coverage is incomplete. Retry the failed games.':'No matching first-basket prices.'}</p>}
  </section>
}
