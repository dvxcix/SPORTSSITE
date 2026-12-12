'use client'
import { Pressable } from '@/components/ui/Pressable'
import { SelectField } from '@/components/ui/SelectField'
import { watchBookUpdates } from '@/lib/watchBookUpdates'
import { publicWorkspaceFetch as fetch, publicWorkspaceHref, currentPublicWorkspace, PUBLIC_WORKSPACE_ACCESS_EVENT } from '@/lib/publicWorkspaceClient'
import dynamic from 'next/dynamic'
import { nbaPlayerMarketGroups } from '@/lib/nbaPlayerMarketGroups'
import { PaintPlayerMarketGroups } from './PaintPlayerMarketGroups'
import { ResearchBoardTabs } from '@/components/layout/ResearchBoardTabs'
import { ResearchSectionNav } from '@/components/research/ResearchSectionNav'
import { PublicShareCell } from '@/components/research/PublicShareCell'
import { PlayerMarketPickTotals } from '@/components/research/PlayerMarketPickTotals'
import { useBoardPublicShares } from '@/components/research/useBoardPublicShares'
import { publicShareChange } from '@/lib/publicPickShares'
import shareStyles from '@/components/research/PublicShareCell.module.css'
import { nbaResearchRevision } from '@/lib/nbaResearchRevision'
import { nbaModeHref } from '@/lib/nbaModeHref'
import { nbaGameStart, nbaOddsMode, nbaPregameOpen, type NbaOddsMode } from '@/lib/nbaOddsMode'
import { nbaReadOddsBoardPhase, type NbaOddsBoardPhaseCheck } from '@/lib/nbaOddsBoardPhase'
import { NbaOddsModeProvider } from '@/components/nba/NbaOddsModeContext'
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from 'react'
import { flushSync } from 'react-dom'
import { useRouter, useSearchParams } from 'next/navigation'
import { ArrowDown, ArrowUpRight, Check, CircleHelp, Columns3, Search, SlidersHorizontal, Star, X } from 'lucide-react'
import { PaintBoardControls, useCompactBoard } from './PaintBoardControls'
import { ModalSurface } from '@/components/ui/ModalSurface'
import { BookLogo } from '@/components/BookLogo'
import { useWatchlist } from '@/context/WatchlistContext'
import { nbaSelectedPlayers } from '@/lib/nbaMarketSelection'
import { nbaBinary, nbaPeriod, nbaPrice, nbaTarget, nbaMarketLogs, nbaAverage, nbaHitRate, nbaReference, nbaSample, nbaSeason, nbaValue, PAINT_MARKETS, type PaintBoard, type PaintGame, type PaintMarket, type PaintPlayer } from '@/lib/nbaPaint'
import { CourtMark, marketNumber, number, PlayerAvatar, TrendBars } from './PaintVisuals'
import { PaintPlayerPanel, type PaintPlayerTab } from './PaintPlayerPanel'
import { PaintSlateHeader } from './PaintSlateHeader'
import { PaintBookSelect, PaintTeamSelect } from './PaintEntitySelect'
import { PaintPickActions } from './PaintPickActions'
import { PaintMatchup } from './PaintMatchup'
import { PaintGameSummary } from './PaintGameSummary'
import { NbaMatrixButton } from '@/components/nba/NbaMatrixButton'
import { ResearchSavedActions } from '@/components/research/ResearchSavedActions'
import { NbaMatrixProvider, NbaMatrixResults } from '@/components/nba/NbaMatrixContext'









import { useNbaFinalOutcomes, nbaFinalValue } from './useNbaFinalOutcomes'
import { nbaFinalContractResult, nbaFinalLabel } from '@/lib/nbaFinalOutcomes'

import { PAINT_TOOLS, type PaintTool } from './paintTools'
import { watchNbaRefresh } from '@/lib/nbaRefresh'
import { nbaMarketRanks, nbaMmDescription } from '@/lib/nbaMarketMetrics'
import { PaintPrice } from './PaintPrice'
import { nbaHeatStyle } from './paintHeat'
import { PaintComparisonPrices } from './PaintComparisonPrices'
import styles from './paint.module.css'
import { DEFAULT_RESEARCH_PREFERENCES, comparisonBookDefaults, initialResearchBook, type ResearchPreferences } from '@/lib/researchPreferences'

const publicPickLabels:Readonly<Record<string,string>>={...Object.fromEntries(PAINT_MARKETS.map(item=>[item.key,item.label])),threes:'3PM',first_score:'First field goal',first_scorer:'First scorer'}

function ToolLoading() { return <div className={styles.panelEmpty} role="status">Loading research…</div> }
const PaintOddsBoard = dynamic(() => import('./PaintOddsBoard').then(module => module.PaintOddsBoard), { loading: ToolLoading })
const PaintLadderBoard = dynamic(() => import('./PaintLadders').then(module => module.PaintLadderBoard), { loading: ToolLoading })
const PaintFirstBasket = dynamic(() => import('./PaintFirstBasket').then(module => module.PaintFirstBasket), { loading: ToolLoading })
const PaintMovement = dynamic(() => import('./PaintMovement').then(module => module.PaintMovement), { loading: ToolLoading })
const PaintPublic = dynamic(() => import('./PaintPublic').then(module => module.PaintPublic), { loading: ToolLoading })
const PaintIntelligence = dynamic(() => import('./PaintIntelligence').then(module => module.PaintIntelligence), { loading: ToolLoading })
const PaintDivergence = dynamic(() => import('./PaintDivergence').then(module => module.PaintDivergence), { loading: ToolLoading })
const PaintSlate = dynamic(() => import('./PaintSlate').then(module => module.PaintSlate), { loading: ToolLoading })
const PaintFullOddsBoard = dynamic(() => import('./PaintFullOddsBoard').then(module => module.PaintFullOddsBoard), { loading: ToolLoading })
const PaintTracking = dynamic(() => import('./PaintTracking').then(module => module.PaintTracking), { loading: ToolLoading })
const PaintCheatsheets = dynamic(() => import('./PaintResearchTools').then(module => module.PaintCheatsheets), { loading: ToolLoading })
const PaintUsage = dynamic(() => import('./PaintResearchTools').then(module => module.PaintUsage), { loading: ToolLoading })
const PaintAvailability = dynamic(() => import('./PaintResearchTools').then(module => module.PaintAvailability), { loading: ToolLoading })
const PaintGameMarkets = dynamic(() => import('./PaintResearchTools').then(module => module.PaintGameMarkets), { loading: ToolLoading })
const PaintMatchupLab = dynamic(() => import('./PaintResearchTools').then(module => module.PaintMatchupLab), { loading: ToolLoading })

type PaintView = PaintTool | 'odds' | 'ladders' | 'movement' | 'public' | 'tracking' | 'shares'
type Sort = 'mm' | 'average' | 'line' | 'odds' | 'l5' | 'l10' | 'l20' | 'minutes' | 'name' | 'teamShare' | 'categoryShare' | 'teamShareChange' | 'categoryShareChange'
export function PaintBoardClient({ initial, games, days, date, initialMode = 'pregame', scheduleComplete = true, selectedGameId, initialPreferences = DEFAULT_RESEARCH_PREFERENCES }: { initial: PaintBoard | null; games: PaintGame[]; days: string[]; date: string; initialMode?: NbaOddsMode; scheduleComplete?:boolean; selectedGameId?:number; initialPreferences?:ResearchPreferences }) {
  const compactControls = useCompactBoard()
  const oddsMode = nbaOddsMode(initialMode)
  const [requestedMode, setRequestedMode] = useState(oddsMode)
  const switchingMode = requestedMode !== oddsMode
  const router = useRouter(); const params = useSearchParams(); const [navigating, startTransition] = useTransition()
  // Tool links can update the query while this same game component stays mounted.
  const view: PaintView = ['research','shares','odds','ladders','movement','cheatsheets','usage','tracking','matchup','availability','game-markets','public','score','dvp','divergence','slate','first-basket','odds-board'].includes(params.get('view')??'')?params.get('view') as PaintView:'research'
  const [board, setBoard] = useState(initial); const [market, setMarket] = useState<PaintMarket>(() => PAINT_MARKETS.find(m => m.key === params.get('market'))?.key ?? 'points')
  const [preferredContract,setContract]=useState<'milestone'|'over_under'>(()=>params.get('contract')==='over_under'||params.get('side')==='under'?'over_under':'milestone'),[target,setTarget]=useState<{market:string;line:string}>(()=>({market:params.get('market')??'points',line:params.get('target')??'all'}))
  const [query, setQuery] = useState(''); const [team, setTeam] = useState('all'); const [vendor, setVendor] = useState(()=>initialResearchBook(params.get('book'),initialPreferences,'all',view==='odds'||view==='first-basket')); const [position, setPosition] = useState('all'); const [location, setLocation] = useState<'all' | 'home' | 'away'>('all'); const [side, setSide] = useState<'over' | 'under'>(()=>params.get('side')==='under'?'under':'over')
  const offered=(board?.players??[]).flatMap(player=>player.props).filter(quote=>quote.prop_type===market&&(vendor==='all'||quote.vendor===vendor)&&nbaPrice(quote,side)!=null)
  const contract=offered.some(quote=>quote.market.type===preferredContract)||!offered.length?preferredContract:offered.some(quote=>quote.market.type==='over_under')?'over_under':'milestone'
  const targetLine=preferredContract===contract&&!nbaBinary(market)&&target.market===market&&target.line!=='all'&&Number.isFinite(Number(target.line))&&Number(target.line)>=0?Number(target.line):undefined
  const selection={type:contract,...(targetLine==null?{}:{line:targetLine})}
  const selectedPlayers=useMemo(()=>nbaSelectedPlayers(board?.players??[],market,{type:contract,...(targetLine==null?{}:{line:targetLine})}),[board,market,contract,targetLine])
  const [sort, setSort] = useState<Sort>(()=>['mm','average','line','odds','l5','l10','l20','minutes','name','teamShare','categoryShare','teamShareChange','categoryShareChange'].includes(params.get('sort')??'')?params.get('sort') as Sort:'average'); const [ascending, setAscending] = useState(params.get('order')==='asc'); const [detail, setDetail] = useState<number | null>(()=>initial?.players.some(player=>String(player.id)===params.get('player'))?Number(params.get('player')):null); const [detailTab, setDetailTab] = useState<PaintPlayerTab>(()=>['trends','ladder','movement','tracking','court','markets'].includes(params.get('panel')??'')?params.get('panel') as PaintPlayerTab:'trends'); const [compare, setCompare] = useState<number[]>([]); const [comparing, setComparing] = useState(false); const [filters, setFilters] = useState(false); const [savedOnly, setSavedOnly] = useState(false)
  const [comparisonDefaults,setComparisonDefaults] = useState(()=>comparisonBookDefaults(params.get('books'),params.get('book'),initialPreferences))
  const [lastDetail, setLastDetail] = useState<{gameId:number; mode:NbaOddsMode; player:PaintPlayer}|null>(() => { const player=initial?.players.find(item=>String(item.id)===params.get('player')); return player && initial ? {gameId:initial.game.id, mode:oddsMode, player} : null })
  const [detailQuote,setDetailQuote]=useState<{line:number;type:'over_under'|'milestone'}|null>(()=>params.has('line')&&Number.isFinite(Number(params.get('line')))&&['over_under','milestone'].includes(params.get('type')??'')?{line:Number(params.get('line')),type:params.get('type') as 'over_under'|'milestone'}:null)
  const [trackingMetric,setTrackingMetric]=useState(()=>params.get('metric')??'usage_percentage')
  const [refreshing, setRefreshing] = useState(false); const [refreshError, setRefreshError] = useState(''); const refreshLock = useRef(false); const requestRef = useRef<AbortController | null>(null); const watchlist = useWatchlist()
  const [oddsBoardPhase,setOddsBoardPhase]=useState<NbaOddsBoardPhaseCheck|null>(null)
  const resumePhase=useRef<{after:number;tries:number;timer:number|null;kind:'immediate'|'deferred'|null;lastStart:number}>({after:0,tries:0,timer:null,kind:null,lastStart:0})
  const [boundaryNow, setBoundaryNow] = useState(() => Date.now())
  const targetLines=[...new Set(board?.players.flatMap(p=>p.props.filter(q=>q.prop_type===market&&q.market.type===contract&&(vendor==='all'||q.vendor===vendor)).map(q=>Number(q.line_value)))??[])].sort((a,b)=>a-b)
  const gameId = board?.game.id
  const finalOutcomes=useNbaFinalOutcomes(date,market,oddsMode,games,board?.game,view==='research'||view==='shares'||view==='odds-board')
  const revisionRef=useRef<string|null>(null)
  const coreView=['research','odds','ladders','movement','shares'].includes(view)
  const trendView=view==='usage'||view==='tracking'
  const activeWorkspace=coreView?'research':trendView?'usage':view
  const workspaceTitle=coreView?'Player board':view==='public'?'ThePublic':PAINT_TOOLS.find(tool=>tool.key===activeWorkspace)?.label??'Player board'
  const openResearch=(id:number,nextMarket?:PaintMarket,nextBook?:string,panel:PaintPlayerTab='trends',quote?:{line:number;type:'over_under'|'milestone'},nextSide?:'over'|'under')=>{
    const selected=board?.players.find(item=>item.id===id);if(selected&&board)setLastDetail({gameId:board.game.id,mode:oddsMode,player:selected})
    if(nextMarket)setMarket(nextMarket)
    if(nextBook)setVendor(nextBook)
    if(nextSide)setSide(nextSide);else if(nextBook)setSide('over')
    setDetailQuote(quote??null);setDetailTab(panel);setDetail(id)
  }
  useEffect(()=>{
    // Native history writes also update Next's router. Let an in-flight
    // server navigation commit its mode before syncing local board filters.
    if(switchingMode||navigating)return
    const query=new URLSearchParams(window.location.search)
    for(const [key,value] of Object.entries({date,mode:oddsMode,market,side,book:vendor,sort,order:ascending?'asc':'desc'}))query.set(key,value)
    if(gameId??selectedGameId)query.set('game',String(gameId??selectedGameId));else query.delete('game')
    if(detail!=null){query.set('player',String(detail));query.set('panel',detailTab);if(detailTab==='tracking')query.set('metric',trackingMetric);else query.delete('metric');if(detailQuote){query.set('line',String(detailQuote.line));query.set('type',detailQuote.type)}else{query.delete('line');query.delete('type')}}else{query.delete('player');query.delete('panel');query.delete('metric');query.delete('line');query.delete('type')}
    if(view==='odds'||view==='first-basket')query.set('books',comparisonDefaults.length?comparisonDefaults.join(','):'all');else query.delete('books')
    query.set('contract',contract);if(targetLine!=null)query.set('target',String(targetLine));else query.delete('target');const search=`?${query}`
    if(window.location.search!==search)window.history.replaceState(null,'',`${window.location.pathname}${search}`)
  },[date,oddsMode,switchingMode,navigating,market,side,vendor,sort,ascending,gameId,selectedGameId,detail,detailTab,trackingMetric,detailQuote,contract,targetLine,view,comparisonDefaults])
  const boundaryQueued = useRef(false)
  const refreshAgain = useRef<() => void>(() => {})
  const refresh = useCallback(async (boundary = false): Promise<void> => {
    const phaseOnly = view === 'odds-board'
    const requestGame = gameId ?? selectedGameId
    if (switchingMode || (!phaseOnly && !requestGame)) return
    if (refreshLock.current) { if (boundary) boundaryQueued.current = true; return }
    refreshLock.current = true; setRefreshing(true)
    const controller = new AbortController(); requestRef.current = controller
    const timeout = setTimeout(() => controller.abort(), 115_000)
    try {
      const query=phaseOnly?new URLSearchParams({slate_date:date,phase_only:'1'}):new URLSearchParams({game:String(requestGame),extra_market:market,extra_book:vendor})
      const response = await fetch(nbaModeHref(`/the-paint/board?${query}`, oddsMode), { cache: 'no-store', signal: controller.signal,headers:revisionRef.current?{'If-None-Match':revisionRef.current}:{} })
      const recordPhase=()=>{if(view==='odds-board'){
        const receivedAt=Date.now(),phase=nbaReadOddsBoardPhase(response.headers.get('X-NBA-Slate-Phase'),date,receivedAt),expiresAt=Number(response.headers.get('X-NBA-Slate-Phase-Expires')),resume=resumePhase.current
        setOddsBoardPhase({date,mode:oddsMode,phase,receivedAt,expiresAt:Number.isFinite(expiresAt)?expiresAt:null})
        if(resume.after&&resume.timer!=null&&resume.kind==='immediate'){window.clearTimeout(resume.timer);resume.timer=null;resume.kind=null}
        if(resume.after&&phase&&phase.checkedAt>resume.after){if(resume.timer!=null)window.clearTimeout(resume.timer);resume.after=0;resume.timer=null;resume.kind=null}
        else if(resume.after&&phase&&resume.tries===0&&Number.isFinite(expiresAt)&&expiresAt>=phase.checkedAt&&expiresAt-receivedAt<=20000){
          if(resume.timer!=null)window.clearTimeout(resume.timer);resume.tries=1;resume.kind='deferred'
          const delay=Math.max(Math.max(0,expiresAt-receivedAt)+1000+Math.floor(Math.random()*4000),resume.lastStart+5000-receivedAt)
          resume.timer=window.setTimeout(()=>{resume.timer=null;resume.kind=null;resume.lastStart=Date.now();refreshAgain.current()},delay)
        }
      }}
      if(phaseOnly&&response.status===204){if(!controller.signal.aborted){recordPhase();setRefreshError('')}return}
      if(response.status===304){if(!controller.signal.aborted){recordPhase();setBoundaryNow(Date.now());setRefreshError('')}return}
      if (phaseOnly&&(response.status===401||response.status===403)) {
        if(!controller.signal.aborted)setOddsBoardPhase({date,mode:oddsMode,phase:null,receivedAt:Date.now(),accessDenied:true})
        return
      }
      if (!response.ok) throw new Error('refresh')
      const next = await response.json() as PaintBoard
      if (next.game.id !== requestGame || nbaOddsMode(next.oddsMode) !== oddsMode || !Array.isArray(next.players)) throw new Error('shape')
      if(!controller.signal.aborted){recordPhase();setBoundaryNow(Date.now());revisionRef.current=response.headers.get('ETag');setBoard(next);setRefreshError('')}
    }
    catch { if(view==='odds-board'&&requestRef.current===controller){setOddsBoardPhase(previous=>({date,mode:oddsMode,phase:null,receivedAt:Date.now(),accessDenied:previous?.date===date&&previous.mode===oddsMode&&previous.accessDenied}));const resume=resumePhase.current;if(resume.timer!=null&&resume.kind==='immediate'){window.clearTimeout(resume.timer);resume.timer=null;resume.kind=null}}if (!controller.signal.aborted) setRefreshError('Refresh failed. Showing your last loaded board.'); else if (requestRef.current === controller) setRefreshError('Refresh timed out. Your board is preserved.') }
    finally { clearTimeout(timeout); refreshLock.current = false; setRefreshing(false); if (boundaryQueued.current && requestRef.current === controller) { boundaryQueued.current = false; queueMicrotask(() => refreshAgain.current()) } else boundaryQueued.current = false }
  }, [gameId, selectedGameId, oddsMode, switchingMode,view,date,market,vendor])
  useEffect(() => { refreshAgain.current = () => { void refresh(true) }; return () => { refreshAgain.current = () => {}; boundaryQueued.current = false } }, [refresh])
  useEffect(() => { const stop = watchNbaRefresh(refresh); const stopBooks = watchBookUpdates('nba', refresh); return () => { stop(); stopBooks(); requestRef.current?.abort(); requestRef.current = null } }, [refresh])
  const resumeOddsBoard=useCallback((at:number)=>{
    if(view!=='odds-board')return
    const resume=resumePhase.current;resume.after=at;resume.tries=0
    if(resume.timer!=null)window.clearTimeout(resume.timer)
    if(navigator.onLine===false){resume.timer=null;resume.kind=null;return}
    // Reuse the board request, deduplicating a visibility-triggered poll and
    // quick successive returns. No additional periodic request is introduced.
    resume.kind='immediate';resume.timer=window.setTimeout(()=>{resume.timer=null;resume.kind=null;if(!refreshLock.current){resume.lastStart=Date.now();void refresh()}},Math.max(1000+Math.floor(Math.random()*4000),resume.lastStart+5000-at))
  },[view,refresh])
  useEffect(()=>()=>{const resume=resumePhase.current;if(resume.timer!=null)window.clearTimeout(resume.timer);resume.timer=null;resume.kind=null;resume.after=0;resume.tries=0},[date,oddsMode,view])
  // A slow or failed background request must never leave an open pregame
  // board visible after the earliest known start. Do not wait for a poll to
  // establish the boundary: the timer hides it first, then requests the saved
  // pregame view. React state above this gate retains the user's filters.
  const slateGame = games.find(game => game.id === gameId)
  const boundaryStarts = [board?.game, slateGame].flatMap(game => { const start = game && nbaGameStart(game); return start == null ? [] : [start] })
  // Once an earlier start has been observed, a later clock correction must
  // not reopen the pregame view for the same game.
  const [earliestStarts, setEarliestStarts] = useState<Record<number,number>>({})
  const rememberedStart = gameId == null ? undefined : earliestStarts[gameId]
  const knownStarts = [...boundaryStarts, ...(rememberedStart == null ? [] : [rememberedStart])]
  const boundaryAt = knownStarts.length ? Math.min(...knownStarts) : null
  if (gameId != null && boundaryAt != null && boundaryAt !== rememberedStart) setEarliestStarts(previous => ({...previous,[gameId]:boundaryAt}))
  const observedAt = Date.parse(board?.researchSnapshot?.observedAt ?? '')
  const validFrozen = !!board?.researchSnapshot?.frozen && boundaryAt != null && Number.isFinite(observedAt) && observedAt < boundaryAt && observedAt <= boundaryNow
  const closedClock = (board != null && !nbaPregameOpen(board.game, boundaryNow)) || (slateGame != null && !nbaPregameOpen(slateGame, boundaryNow))
  const invalidFrozen = !!board?.researchSnapshot?.frozen && !validFrozen
  useEffect(() => {
    if (view === 'odds-board' || oddsMode !== 'pregame' || !gameId || validFrozen) return
    const check = () => flushSync(() => setBoundaryNow(Date.now()))
    let timer: number | null = null
    const schedule = () => {
      if (boundaryAt == null) return
      const delay = boundaryAt - Date.now()
      if (delay <= 0) { check(); return }
      timer = window.setTimeout(schedule, Math.min(delay + 1, 2_147_000_000))
    }
    if ((boundaryAt != null && boundaryAt <= Date.now()) || closedClock || invalidFrozen) timer = window.setTimeout(() => { void refresh(true) }, 0)
    else if (boundaryAt != null) schedule()
    const resume = () => { if (document.visibilityState !== 'visible') return; check(); if (closedClock || invalidFrozen) void refresh(true) }
    document.addEventListener('visibilitychange', resume); window.addEventListener('focus', resume)
    return () => { if (timer != null) window.clearTimeout(timer); document.removeEventListener('visibilitychange', resume); window.removeEventListener('focus', resume) }
  }, [oddsMode, gameId, boundaryAt, validFrozen, closedClock, invalidFrozen, refresh, view])
  const waitingForFrozen = oddsMode === 'pregame' && !!board && !validFrozen &&
    (invalidFrozen || (boundaryAt != null && boundaryNow >= boundaryAt) || closedClock)
  const teams = board ? [board.game.visitor_team, board.game.home_team] : []
  const vendors = useMemo(() => { const priority = ['fanduel', 'draftkings', 'caesars', 'betmgm', 'fanatics', 'betrivers', 'betparx']; return [...new Set([...(vendor==='all'?[]:[vendor]),...board?.players.flatMap(p => p.props.filter(o => (view==='cheatsheets'||o.prop_type === market) && nbaPrice(o, side) != null).map(o => o.vendor)) ?? []])].sort((a, b) => (priority.includes(a) ? priority.indexOf(a) : 99) - (priority.includes(b) ? priority.indexOf(b) : 99) || a.localeCompare(b)) }, [board, market, side, vendor, view])
  const ranks = useMemo(() => !board?.statsComplete || nbaPeriod(market) && board.periodStatsComplete === false ? new Map() : nbaMarketRanks(selectedPlayers, market, vendor, location, { gameId: board.game.id, beforeDate: board.game.date }), [board, selectedPlayers, market, vendor, location])
  const chosenMarket = PAINT_MARKETS.find(m => m.key === market)!
  const publicShares=useBoardPublicShares({sport:'nba',gameId:board?.game.id,markets:[market],mode:oddsMode,enabled:coreView&&!switchingMode&&!waitingForFrozen,includePickTotals:view==='shares'})
  const playerPublicShares=(id:number)=>publicShares.series[market]?.[String(id)]
  const visible = useMemo(() => {
    const rows = selectedPlayers.filter(p => (team === 'all' || String(p.team.id) === team) && (!(coreView||view==='cheatsheets') || position === 'all' || p.position.includes(position)) && `${p.first_name} ${p.last_name}`.toLowerCase().includes(query.toLowerCase()) && (!savedOnly || watchlist.items.some(i => i.status === 'pending' && i.sport.toLowerCase() === 'nba' && i.game_pk === String(board?.game.id) && i.prop_key.startsWith(`nba:${p.id}:`))))
    const measure = (p: PaintPlayer) => { if(sort==='teamShare'||sort==='categoryShare')return publicShares.series[market]?.[String(p.id)]?.current[sort==='teamShare'?'team':'category']?.value??-Infinity; if(sort==='teamShareChange'||sort==='categoryShareChange')return publicShareChange(publicShares.series[market]?.[String(p.id)],sort==='teamShareChange'?'team':'category')??-Infinity; const offer = nbaReference(p.props, market, vendor, side); if (sort === 'mm') return ranks.get(p.id)?.mm ?? -Infinity; if (sort === 'name') return `${p.last_name} ${p.first_name}`; if (sort === 'line') return offer ? Number(offer.line_value) : -Infinity; if (sort === 'odds') return offer ? nbaPrice(offer,side)??-Infinity : -Infinity; if (sort === 'minutes') return p.average.min ?? -Infinity; if (sort === 'l5' || sort === 'l10' || sort === 'l20') return offer ? nbaHitRate(nbaSample(nbaMarketLogs(p, market), sort === 'l5' ? 5 : sort === 'l10' ? 10 : 20, location), market, Number(offer.line_value), side, offer.market.type === 'milestone').rate ?? -Infinity : -Infinity; return nbaValue(p.average, market) ?? -Infinity }
    return rows.sort((a, b) => { const av = measure(a), bv = measure(b); if (av === -Infinity || bv === -Infinity) return av === bv ? a.id - b.id : av === -Infinity ? 1 : -1; const result = typeof av === 'string' && typeof bv === 'string' ? av.localeCompare(bv) : av === bv ? a.id - b.id : Number(av) < Number(bv) ? -1 : 1; return ascending ? result : -result })
  }, [board, selectedPlayers, team, position, query, savedOnly, watchlist.items, market, vendor, sort, location, side, ascending, ranks, coreView, view,publicShares.series])
  const marketGroups = useMemo(() => nbaPlayerMarketGroups(visible, market, vendor, side), [visible, market, vendor, side])
  const [expandedGroups, setExpandedGroups] = useState({ unpriced: false, unavailable: false })
  const toggleGroup = (group: 'unpriced' | 'unavailable') => setExpandedGroups(prior => ({ ...prior, [group]: !prior[group] }))
  function setView(next: PaintView) {
    const query = new URLSearchParams(window.location.search); query.set('view', next)
    if (!board && next !== 'odds-board') {
      startTransition(() => router.push(publicWorkspaceHref(`${window.location.pathname}?${query}`), { scroll: false }))
      return
    }
    window.history.replaceState(null, '', `${window.location.pathname}?${query}`)
  }
  function go(nextDate: string, nextGame?: number) { if(currentPublicWorkspace()&&(nextDate!==date||nextGame!=null&&nextGame!==gameId)){window.dispatchEvent(new Event(PUBLIC_WORKSPACE_ACCESS_EVENT));return} const query = new URLSearchParams({ date: nextDate, mode: requestedMode, market, view, side, book:vendor, sort, order:ascending?'asc':'desc' }); query.set('contract',contract);if(targetLine!=null)query.set('target',String(targetLine));if (nextGame) query.set('game', String(nextGame)); startTransition(() => router.push(publicWorkspaceHref(`/the-paint?${query}`), { scroll: false })) }
  function changeMode(next: NbaOddsMode) {
    if (next === requestedMode) return
    setRequestedMode(next)
    requestRef.current?.abort()
    const query = new URLSearchParams(window.location.search); query.set('mode', next)
    startTransition(() => router.push(publicWorkspaceHref(`/the-paint?${query}`), { scroll: false }))
  }
  function sortBy(key: Sort) { if (sort === key) setAscending(v => !v); else { setSort(key); setAscending(key === 'name') } }
  const player = board?.players.find(p => p.id === detail)
  // Keep the open panel component mounted if a partial refreshed roster omits
  // its player. The panel itself withholds its content and all pick actions.
  const panelPlayer = player ?? (lastDetail?.gameId === gameId && lastDetail?.mode === oddsMode && lastDetail.player.id === detail ? lastDetail.player : undefined)
  const comparison = board?.players.filter(p => compare.includes(p.id)) ?? []
  function toggleCompare(id: number) { setCompare(ids => ids.includes(id) ? ids.filter(i => i !== id) : ids.length < 3 ? [...ids, id] : ids) }
  function heat(player: PaintPlayer, count: number) { const offer = nbaReference(player.props, market, vendor, side); const result = offer ? nbaHitRate(nbaSample(nbaMarketLogs(player, market), count, location), market, Number(offer.line_value), side, offer.market.type === 'milestone') : null; return <span className={styles.heat} style={nbaHeatStyle(result?.rate)} data-heat={result?.rate == null ? 'none' : result.rate >= 70 ? 'hot' : result.rate >= 50 ? 'warm' : 'cold'} aria-label={result ? `${result.wins}/${result.games-result.pushes} hits · ${result.pushes} pushes` : 'No current reference line'}>{result?.rate == null ? '—' : `${Math.round(result.rate)}%`}<small>{result?.games ? `${result.wins}/${result.games-result.pushes}${result.pushes ? ` · ${result.pushes}P` : ''}` : '—'}</small></span> }
  const playerSearch = <label className={styles.search}><Search size={16}/><input data-ss-research-field="" aria-label="Find a player" placeholder="Find a player…" value={query} onChange={e => setQuery(e.target.value)}/>{query && <Pressable onClick={() => setQuery('')} aria-label="Clear player search"><X size={14}/></Pressable>}</label>
  const marketControls = <>{(coreView&&view!=='movement'&&view!=='ladders'||view==='score'||view==='slate'||view==='dvp')&&<details className={styles.marketSettings}><summary aria-label="Market settings"><SlidersHorizontal size={14} aria-hidden="true"/><span>Market</span><strong>{nbaBinary(market)?side==='over'?'Yes':'No':contract==='milestone'?'N+':side==='over'?'Over':'Under'}</strong>{targetLine!=null&&<span>{targetLine}{contract==='milestone'?'+':''}</span>}<ArrowDown size={13} aria-hidden="true"/></summary><div className={styles.movementTools}>{nbaBinary(market)?<label>Outcome <SelectField aria-label="NBA binary outcome" value={side} onChange={event=>setSide(event.target.value as typeof side)}><option value="over">Yes</option><option value="under">No</option></SelectField></label>:<><label>Market format <SelectField aria-label="NBA market format" value={contract==='milestone'?'milestone':side} onChange={e=>{setContract(e.target.value==='milestone'?'milestone':'over_under');setSide(e.target.value==='under'?'under':'over');setTarget({market,line:'all'})}}><option value="milestone">Milestones · N+</option><option value="over">Over lines</option><option value="under">Under lines</option></SelectField></label><label>Target <SelectField aria-label="NBA exact target" value={targetLine??'all'} onChange={e=>setTarget({market,line:e.target.value})}><option value="all">{contract==='milestone'?'Balanced N+ target':'Main line'}</option>{targetLine!=null&&!targetLines.includes(targetLine)&&<option value={targetLine}>{targetLine}{contract==='milestone'?'+':''} · not posted</option>}{targetLines.map(line=><option key={line} value={line}>{line}{contract==='milestone'?'+':''}</option>)}</SelectField></label></>}</div></details>}</>
  const mmControls = <><Pressable className={styles.mmSort} aria-pressed={sort==='mm'&&!ascending} onClick={() => { setSort('mm'); setAscending(false); setView('research') }}>+MM</Pressable><Pressable className={styles.mmSort} aria-pressed={sort==='mm'&&ascending} onClick={() => { setSort('mm'); setAscending(true); setView('research') }}>−MM</Pressable></>
  const toolNavigation = <>{coreView&&<ResearchSectionNav label="NBA player board views" value={view==='shares'?'shares':'research'} onChange={value=>setView(value as PaintView)} items={[{value:'research',label:'Player research'},{value:'shares',label:'Public Share'}]}/>}{trendView&&<div className={styles.trendWorkspaceSwitch} role="group" aria-label="Player trend workspace"><Pressable aria-pressed={view==='usage'} onClick={()=>setView('usage')}>Role & minutes</Pressable><Pressable aria-pressed={view==='tracking'} onClick={()=>setView('tracking')}>Game tracking</Pressable></div>}{(view==='movement'||view==='ladders')&&<div className={styles.viewSwitch}>{mmControls}</div>}</>
  const playerWorkspace = view === 'research' || view === 'shares'
  const desktopPlayers = playerWorkspace && !compactControls
  const workspaceHeading = board && <div className={styles.context} data-compact={!coreView&&!trendView} data-core={coreView}><div><h2>{workspaceTitle}</h2></div>{toolNavigation}<div className={styles.sampleBadge} aria-label={`Statistics season ${nbaSeason(board.sampleSeason)}`}><span>{nbaSeason(board.sampleSeason)}</span>{board.researchSnapshot?.frozen && <details className={styles.snapshot}><summary aria-label="Pregame snapshot details"><CircleHelp size={15}/></summary><small>Frozen pregame baseline · Observed {new Date(board.researchSnapshot.observedAt).toISOString().slice(0, 16).replace('T', ' ')} UTC{board.researchSnapshot.source === 'recovered-cache' ? ' · Recovered observation' : ''}</small></details>}</div></div>
  const sortPlayers = <>{(view==='research'||view==='shares')&&<SelectField aria-label="Sort NBA players" value={sort} onChange={event=>sortBy(event.target.value as Sort)}><option value="average">Season production</option><option value="mm">MM</option><option value="line">Line</option><option value="odds">Current price</option><option value="l5">L5 hit rate</option><option value="l10">L10 hit rate</option><option value="l20">L20 hit rate</option><option value="minutes">Minutes</option><option value="name">Player name</option><option value="teamShare">Latest team share</option><option value="categoryShare">Latest category share</option><option value="teamShareChange">Team share change</option><option value="categoryShareChange">Category share change</option></SelectField>}{(coreView||view==='cheatsheets')&&<div className={styles.mmControls} role="group" aria-label="MM sort shortcuts">{mmControls}</div>}</>
  const savedPlayers = <Pressable className={styles.filterToggle} aria-pressed={savedOnly} onClick={() => setSavedOnly(v => !v)} aria-label="Show saved players" title="Saved players"><Star size={16} fill={savedOnly ? 'currentColor' : 'none'}/><span>Saved</span></Pressable>
  const boardControls = <PaintBoardControls compact={compactControls} count={visible.length} search={playerSearch} summary={coreView ? `${chosenMarket.label} · ${contract === 'milestone' ? 'N+' : side === 'under' ? 'Under' : 'Over'}` : 'Player filters'}>
      {desktopPlayers ? <ResearchSectionNav<PaintMarket> presentation="rail" className={styles.marketPicker} label="Player stat market" value={market} onChange={setMarket} items={PAINT_MARKETS.map(item=>({value:item.key,label:item.label}))}/> : coreView&&<div className={styles.marketRail} role="group" aria-label="Player stat market">{PAINT_MARKETS.map(m => <Pressable key={m.key} aria-pressed={market === m.key} onClick={() => setMarket(m.key)}>{m.label}</Pressable>)}</div>}
      {coreView && <label className={styles.mobileMarketSelect}>Market<SelectField aria-label="NBA player stat market" value={market} onChange={event=>setMarket(event.target.value as PaintMarket)}>{PAINT_MARKETS.map(item=><option key={item.key} value={item.key}>{item.label}</option>)}</SelectField></label>}
      {coreView && !desktopPlayers && marketControls}
      <div className={styles.filters}>
        {!compactControls && playerSearch}<PaintTeamSelect label="Filter team" value={team} onChange={setTeam} teams={teams}/>{(coreView&&view!=='movement'&&view!=='ladders'||view==='cheatsheets') && <PaintBookSelect label="Filter sportsbook" value={vendor} onChange={setVendor} books={vendors}/>}{(coreView||view==='cheatsheets')&&<Pressable data-extra-filters title="Filters" className={styles.filterToggle} aria-pressed={filters} onClick={() => setFilters(v => !v)}><SlidersHorizontal size={16}/><span>Filters</span></Pressable>}
        {desktopPlayers ? <>{savedPlayers}<div className={styles.boardOrder}>{marketControls}{sortPlayers}</div></> : <>{sortPlayers}{savedPlayers}</>}
      </div>
      {(filters || compactControls) && (coreView||view==='cheatsheets') && <div className={styles.extraFilters}><label>Position<SelectField aria-label="Position" value={position} onChange={e => setPosition(e.target.value)}><option value="all">All positions</option><option value="G">Guards</option><option value="F">Forwards</option><option value="C">Centers</option></SelectField></label><label>Game sample<SelectField aria-label="Home and away split" value={location} onChange={e => setLocation(e.target.value as typeof location)}><option value="all">All games</option><option value="home">Home</option><option value="away">Away</option></SelectField></label><label>Hit-rate side<SelectField aria-label="Hit-rate side" value={side} onChange={e => setSide(e.target.value as typeof side)}><option value="over">{nbaBinary(market)?'Yes':'Over'}</option><option value="under">{nbaBinary(market)?'No':'Under'}</option></SelectField></label><Pressable onClick={() => { setPosition('all'); setLocation('all'); setSide('over'); setVendor('all'); setTeam('all'); setQuery(''); setSavedOnly(false) }}>Reset filters</Pressable></div>}
      </PaintBoardControls>
  const boardMeta = coreView && <div className={styles.boardMeta}><span>{visible.length} {visible.length===1?'player':'players'} <i/> {chosenMarket.label}</span><span>{view==='shares'?'Public · Open → Latest':<>Hit rate · {nbaBinary(market)?side==='over'?'Yes':'No':side}</>}</span></div>
  const matchup = <>
    {board&&!switchingMode&&!waitingForFrozen&&<PaintMatchup key={board.game.id} board={board} refreshPrices={view==='odds-board'} phaseCheck={view==='odds-board'?oddsBoardPhase:null}/>}
    {!switchingMode&&(!board||waitingForFrozen)&&games.filter(game=>game.id===(selectedGameId??board?.game.id??games[0]?.id)).map(game=><PaintGameSummary initialBook={initialResearchBook(params.get('book'),initialPreferences,'draftkings')} key={game.id} board={{game}} refreshPrices phaseCheck={view==='odds-board'?oddsBoardPhase:null}/>)}
  </>
  return <NbaOddsModeProvider mode={requestedMode}><NbaMatrixProvider board={switchingMode||waitingForFrozen?null:board} gameIds={!switchingMode&&!waitingForFrozen&&(view==='slate'||view==='first-basket'||view==='odds-board')?games.map(game=>game.id):undefined}><div className={styles.paint} data-court-workspace={view} aria-busy={navigating}>
    <header className={styles.header}><div className={styles.identity}><span className={styles.mark}><CourtMark/></span><div><h1>The&nbsp;<span>Court</span><i>NBA</i></h1></div></div><ResearchBoardTabs sport="NBA" value={view==='shares'?'research':view} onSelect={value=>setView(value as PaintView)}/><div className={styles.oddsMode} role="group" aria-label="NBA odds mode"><Pressable type="button" aria-pressed={requestedMode==='pregame'} onClick={()=>changeMode('pregame')}>Pregame</Pressable><Pressable type="button" aria-pressed={requestedMode==='live'} onClick={()=>changeMode('live')}>Live</Pressable></div><div className={styles.headerActions}>{!waitingForFrozen&&<NbaMatrixButton gameId={board?.game.id??selectedGameId} initialOpen={params.get('matrix')==='1'}/>}<ResearchSavedActions/></div></header>

    <PaintSlateHeader date={date} days={days} games={games} gameId={board?.game.id??selectedGameId} onChange={go}/>
    {view!=='odds-board' && (!playerWorkspace || !board || waitingForFrozen) && matchup}
    {!switchingMode&&view==='odds-board'&&<>{toolNavigation}<PaintFullOddsBoard matchup={matchup} preferredBook={initialPreferences.primaryBook} finalOutcomes={finalOutcomes} date={date} games={games} selectedMarket={market} selectedBook={vendor} onMarketChange={setMarket} onBookChange={setVendor} phaseCheck={oddsBoardPhase?.date===date&&oddsBoardPhase.mode===oddsMode?oddsBoardPhase:null} onResume={resumeOddsBoard}/></>}
    {switchingMode ? <section className={styles.empty} role="status">Loading {requestedMode === 'live' ? 'live' : 'pregame'} markets…</section> : view==='odds-board' ? null : waitingForFrozen ? <section className={styles.empty} role="status">Pregame research is unavailable while the saved game snapshot loads.</section> : !board ? games.length ? <section className={styles.empty} role="status"><CourtMark/><h2>Research unavailable for this matchup</h2><p>Choose another matchup or date.</p></section> : <section className={styles.empty}><CourtMark/><h2>{scheduleComplete?'No NBA games on this slate':'NBA schedule unavailable'}</h2><p>Choose another date to explore the board.</p></section> : <>
      {playerWorkspace ? <div className={styles.playerWorkspace}>
        {matchup}
        <div className={styles.playerToolbar}>
          {workspaceHeading}
          {boardControls}
          {boardMeta}
        </div>
      </div> : workspaceHeading}
      {(refreshError || board.issues.length > 0) && <div className={styles.notice} role="status"><CircleHelp size={15}/><span>{refreshError || board.issues.join(' · ')}</span><Pressable onClick={() => void refresh()} disabled={refreshing}>Retry</Pressable></div>}
      {!coreView && marketControls}<NbaMatrixResults board={board} open={openResearch}/><section className={styles.board} aria-label="NBA player research board">{!['matchup','game-markets','public','score','dvp','divergence','slate','first-basket','odds-board'].includes(view) && <>{!playerWorkspace && boardControls}
      {publicShares.error&&coreView&&<p className={shareStyles.note} role="status">Public shares could not update. Displayed observations retain their recorded times.</p>}{!playerWorkspace && boardMeta}
      </>}
      {view==='first-basket'?<PaintFirstBasket board={board} open={openResearch} preferredBooks={comparisonDefaults} initialBook={vendor}/>:view==='tracking'?<PaintTracking key={board.game.id} board={board} players={visible} open={(id,metric)=>{setTrackingMetric(metric);openResearch(id,undefined,undefined,'tracking')}}/>:view==='slate'?<PaintSlate selection={selection} onBookChange={setVendor} books={vendors} date={date} market={market} book={vendor} side={side} onMarketChange={setMarket} onSideChange={value=>{setSide(value);if(value==='under')setContract('over_under')}}/>:view==='divergence'?<PaintDivergence initialMarket={market} initialTarget={contract==='milestone'?targetLine:undefined} initialBook={vendor} key={board.game.id} board={board} open={openResearch}/>:view==='score'||view==='dvp'?<PaintIntelligence key={board.game.id} board={board} market={market} book={vendor} side={side} mode={view} selection={selection} open={openResearch} onMarketChange={setMarket} onBookChange={setVendor} onSideChange={setSide}/>:view==='public'?<PaintPublic key={`${oddsMode}:${board.game.id}:${nbaResearchRevision(board)}`} board={board} open={openResearch}/>:view==='cheatsheets'?<PaintCheatsheets board={board} players={visible} vendor={vendor} side={side} location={location} open={openResearch}/>:view==='usage'?<PaintUsage key={board.game.id} board={board} players={visible} open={openResearch}/>:view==='availability'?<PaintAvailability board={board} players={visible} open={openResearch}/>:view==='matchup'?<PaintMatchupLab board={board} open={openResearch}/>:view==='game-markets'?<PaintGameMarkets board={board} book={vendor} onBookChange={setVendor}/>:view === 'ladders' ? <PaintLadderBoard players={[...visible.map(p=>board.players.find(raw=>raw.id===p.id)??p)].sort((a,b)=>(nbaValue(b.average,market)??-1)-(nbaValue(a.average,market)??-1))} board={board} market={market} side={side} vendor={vendor} location={location} onVendorChange={setVendor} open={id=>openResearch(id,undefined,undefined,'ladder')}/> : view === 'movement' ? <PaintMovement key={`${board.game.id}:${market}:${targetLine??'all'}`} initialLine={contract==='milestone'?targetLine:undefined} board={board} market={market} side={side} book={vendor} onBookChange={setVendor} players={visible} open={(id,offer)=>offer?openResearch(id,market,offer.vendor,'movement',{line:Number(offer.line_value),type:offer.market.type},'over'):openResearch(id,undefined,undefined,'movement')}/> : view === 'odds' ? <PaintOddsBoard onBooksChange={setComparisonDefaults} preferredBooks={vendor==='all'?comparisonDefaults:[]} players={visible} board={board} market={market} side={side} vendors={vendor === 'all' ? vendors : [vendor]} ranks={ranks} open={(id,offer)=>offer?openResearch(id,market,offer.vendor,'ladder',{line:Number(offer.line_value),type:offer.market.type},side):openResearch(id,undefined,undefined,'ladder')}/> : <>{!compactControls && <div className={styles.tableScroll} role="region" aria-label="Player research table" tabIndex={0}><table className={styles.table}><thead><tr><th className={styles.compareCell}><Columns3 size={14}/><span className={styles.srOnly}>Compare</span></th><th aria-sort={sort === 'name' ? ascending ? 'ascending' : 'descending' : 'none'}><Pressable onClick={() => sortBy('name')}>Player</Pressable></th>{([{ key: 'mm', label: 'MM' }, { key: 'line', label: 'Line / Odds' }] as const).map(c=><th key={c.key} aria-sort={sort===c.key?ascending?'ascending':'descending':'none'}><Pressable onClick={()=>sortBy(c.key)}>{c.label}</Pressable></th>)}{(['team','category'] as const).map(kind=><th key={kind} className={shareStyles.column} aria-sort={sort===(kind==='team'?'teamShareChange':'categoryShareChange')?ascending?'ascending':'descending':'none'}><Pressable onClick={()=>sortBy(kind==='team'?'teamShareChange':'categoryShareChange')}>{kind==='team'?'Team share':'Category share'}<span aria-hidden="true"> ↕</span></Pressable></th>)}{view!=='shares'&&([{ key: 'average', label: nbaPeriod(market) ? 'Q1 sample' : board.researchSnapshot?.frozen ? 'Pregame' : board.historical ? 'Sample' : 'Season' }, { key: 'l5', label: 'L5' }, { key: 'l10', label: 'L10' }, { key: 'l20', label: 'L20' }] as const).map(c => <th key={c.key} aria-sort={sort === c.key ? ascending ? 'ascending' : 'descending' : 'none'}><Pressable onClick={() => sortBy(c.key)}>{c.label}{sort === c.key && <ArrowDown size={12} style={{ transform: ascending ? 'rotate(180deg)' : undefined }}/>}</Pressable></th>)}<th className={styles.formColumn} hidden={view==='shares'}>Last 10</th><th hidden={view==='shares'} className={styles.minutesColumn} aria-sort={sort === 'minutes' ? ascending ? 'ascending' : 'descending' : 'none'}><Pressable onClick={() => sortBy('minutes')}>MIN</Pressable></th><th><span className={styles.srOnly}>Open player</span></th></tr></thead><tbody><PaintPlayerMarketGroups layout="table" columns={view==='shares'?7:13} groups={marketGroups} expanded={expandedGroups} onToggle={toggleGroup} searching={query.trim().length > 0}>{groupPlayers => groupPlayers.map(p => { const offer = nbaReference(p.props, market, vendor, side); const value = nbaValue(p.average, market); const logs = nbaSample(nbaMarketLogs(p, market), 10, location); return <tr key={p.id} data-selected={detail === p.id}><td className={styles.compareCell}><Pressable aria-label={`Compare ${p.first_name} ${p.last_name}`} aria-pressed={compare.includes(p.id)} disabled={!compare.includes(p.id) && compare.length >= 3} onClick={() => toggleCompare(p.id)} className={compare.includes(p.id) ? styles.checked : styles.compareCheck}>{compare.includes(p.id) ? <Check size={13}/> : <span/>}</Pressable></td><td><Pressable className={styles.playerButton} aria-label={`Analyze ${p.first_name} ${p.last_name}, ${p.team.full_name}`} onClick={() => openResearch(p.id)}><PlayerAvatar player={p}/><span><strong>{p.first_name} {p.last_name}</strong><small>{p.position || '—'}{p.injury && <em>{p.injury.status}</em>}</small>{nbaFinalValue(finalOutcomes,board.game.id,p.id,p.team.id)!=null&&<small>Final {nbaFinalLabel(nbaFinalValue(finalOutcomes,board.game.id,p.id,p.team.id)!,market)}{offer&&nbaFinalContractResult(nbaFinalValue(finalOutcomes,board.game.id,p.id,p.team.id)!,market,Number(offer.line_value),offer.market.type,side)?` · ${nbaFinalContractResult(nbaFinalValue(finalOutcomes,board.game.id,p.id,p.team.id)!,market,Number(offer.line_value),offer.market.type,side)}`:''}</small>}</span></Pressable>{view==='shares'&&<PlayerMarketPickTotals player={`${p.first_name} ${p.last_name}`} market={market} rows={publicShares.pickTotals[String(p.id)]} labels={publicPickLabels} loading={publicShares.loading} error={publicShares.error}/>}</td><td><b className={(ranks.get(p.id)?.mm ?? 0) > 0 ? styles.hit : (ranks.get(p.id)?.mm ?? 0) < 0 ? styles.miss : styles.muted} aria-label={ranks.has(p.id) ? `MM ${ranks.get(p.id)!.mm}. ${nbaMmDescription(ranks.get(p.id))}` : nbaMmDescription()}>{ranks.has(p.id) ? `${ranks.get(p.id)!.mm > 0 ? '+' : ''}${ranks.get(p.id)!.mm}` : '—'}</b></td><td><Pressable className={styles.lineButton} disabled={!offer} aria-label={offer?`Analyze ${p.first_name} ${p.last_name}, ${nbaTarget(offer,side)}, ${offer.vendor}`:'No player quote available'} onClick={() => {if(offer)openResearch(p.id,market,offer.vendor,'trends',{line:Number(offer.line_value),type:offer.market.type},side)}}>{offer ? <><strong>{nbaTarget(offer,side)}</strong><span><BookLogo vendor={offer.vendor} size={13}/><PaintPrice offer={offer} side={side} compact/></span></> : <span className={styles.muted}>—</span>}</Pressable></td><td className={shareStyles.column}><PublicShareCell series={playerPublicShares(p.id)} kind="team" loading={publicShares.loading}/></td><td className={shareStyles.column}><PublicShareCell series={playerPublicShares(p.id)} kind="category" loading={publicShares.loading}/></td>{view!=='shares'&&<><td className={styles.average}>{marketNumber(value,market)}<small>{chosenMarket.short}</small></td><td>{heat(p, 5)}</td><td>{heat(p, 10)}</td><td>{heat(p, 20)}</td><td className={styles.formColumn}><TrendBars logs={logs} market={market} side={side} line={offer ? Number(offer.line_value) : null} milestone={offer?.market.type==='milestone'}/></td><td className={styles.minutesColumn}>{number(p.average.min)}</td></>}<td><div className={styles.boardRowActions}>{offer&&<PaintPickActions player={p} offer={offer} side={side} game={board.game}/>}<Pressable className={styles.openPlayer} aria-label={`Open ${p.first_name} ${p.last_name} details`} onClick={() => openResearch(p.id)}><ArrowUpRight size={17}/></Pressable></div></td></tr> })}</PaintPlayerMarketGroups></tbody></table></div>}
      {compactControls && <div className={styles.mobileList}><PaintPlayerMarketGroups layout="cards" groups={marketGroups} expanded={expandedGroups} onToggle={toggleGroup} searching={query.trim().length > 0}>{groupPlayers => groupPlayers.map(p => { const offer = nbaReference(p.props, market, vendor, side); return <article key={p.id} className={styles.mobilePlayer}><div><Pressable className={styles.playerButton} aria-label={`Analyze ${p.first_name} ${p.last_name}, ${p.team.full_name}`} onClick={() => openResearch(p.id)}><PlayerAvatar player={p}/><span><strong>{p.first_name} {p.last_name}</strong><small>{p.position || '—'}{p.injury && <em>{p.injury.status}</em>}</small>{nbaFinalValue(finalOutcomes,board.game.id,p.id,p.team.id)!=null&&<small>Final {nbaFinalLabel(nbaFinalValue(finalOutcomes,board.game.id,p.id,p.team.id)!,market)}{offer&&nbaFinalContractResult(nbaFinalValue(finalOutcomes,board.game.id,p.id,p.team.id)!,market,Number(offer.line_value),offer.market.type,side)?` · ${nbaFinalContractResult(nbaFinalValue(finalOutcomes,board.game.id,p.id,p.team.id)!,market,Number(offer.line_value),offer.market.type,side)}`:''}</small>}</span></Pressable><Pressable className={styles.iconButton} aria-label={`Open ${p.first_name} ${p.last_name} details`} onClick={() => openResearch(p.id)}><ArrowUpRight size={18}/></Pressable></div>{view==='shares'&&<PlayerMarketPickTotals player={`${p.first_name} ${p.last_name}`} market={market} rows={publicShares.pickTotals[String(p.id)]} labels={publicPickLabels} loading={publicShares.loading} error={publicShares.error}/>}<div className={styles.mobileMm}><span>MM <b className={(ranks.get(p.id)?.mm ?? 0) > 0 ? styles.hit : (ranks.get(p.id)?.mm ?? 0) < 0 ? styles.miss : styles.muted}>{ranks.has(p.id) ? `${ranks.get(p.id)!.mm > 0 ? '+' : ''}${ranks.get(p.id)!.mm}` : '—'}</b></span>{ranks.has(p.id) && <small>Book #{ranks.get(p.id)!.marketRank} · Stats #{ranks.get(p.id)!.statRank}</small>}</div><div className={shareStyles.mobile}><PublicShareCell series={playerPublicShares(p.id)} kind="team" loading={publicShares.loading} showLabel/><PublicShareCell series={playerPublicShares(p.id)} kind="category" loading={publicShares.loading} showLabel/></div>{view!=='shares'&&<div className={styles.mobileStats}><span><small>LINE</small><b>{offer ? nbaTarget(offer, side) : '—'}</b></span><span><small>{nbaPeriod(market)?'Q1 SAMPLE':board.researchSnapshot?.frozen?'PREGAME':board.historical ? 'SAMPLE' : 'SEASON'}</small><b>{marketNumber(nbaValue(p.average, market),market)}</b></span><span><small>L5</small>{heat(p, 5)}</span><span><small>L10</small>{heat(p, 10)}</span><span><small>L20</small>{heat(p, 20)}</span></div>}<div className={styles.mobileFoot}><Pressable onClick={() => toggleCompare(p.id)} aria-pressed={compare.includes(p.id)} disabled={!compare.includes(p.id) && compare.length >= 3}><Columns3 size={14}/>{compare.includes(p.id) ? 'Comparing' : 'Compare'}</Pressable>{offer ? <><span><BookLogo vendor={offer.vendor} size={15}/><PaintPrice offer={offer} side={side} compact/></span><PaintPickActions player={p} offer={offer} side={side} game={board.game}/></> : <small>Market not posted</small>}</div></article> })}</PaintPlayerMarketGroups></div>}</>}
      {coreView && view!=='ladders' && !visible.length && <div className={styles.empty}><Search size={24}/><h3>No matching players</h3><Pressable onClick={() => { setQuery(''); setTeam('all'); setPosition('all'); setSavedOnly(false) }}>Clear filters</Pressable></div>}
      </section>

      {panelPlayer && <PaintPlayerPanel available={!!player} selection={selection} key={panelPlayer.id} player={panelPlayer} board={board} market={market} side={side} initialTab={detailTab} trackingMetric={trackingMetric} book={vendor} quote={detailQuote} onClearQuote={()=>setDetailQuote(null)} onBookChange={setVendor} onMarketChange={setMarket} onSideChange={setSide} onTabChange={setDetailTab} close={() => {setDetail(null);setDetailTab('trends');setDetailQuote(null)}} compare={() => toggleCompare(panelPlayer.id)} compared={compare.includes(panelPlayer.id)} compareDisabled={!compare.includes(panelPlayer.id) && compare.length >= 3}/>}
      <ModalSurface open={comparing} onClose={() => setComparing(false)} label="Compare NBA players" backdropClassName={styles.modalBackdrop} panelClassName={styles.comparePanel}><header><h2>Side by side</h2><Pressable className={styles.iconButton} aria-label="Close player comparison" onClick={() => setComparing(false)}><X size={20}/></Pressable></header><div className={styles.comparison} data-count={comparison.length} role="region" aria-label="NBA player comparison table" tabIndex={0}><table><thead><tr><th>{nbaSeason(board.sampleSeason)}</th>{comparison.map(p => <th key={p.id}><PlayerAvatar player={p}/><strong>{p.first_name} {p.last_name}</strong><small>{p.team.name}</small></th>)}</tr></thead><tbody>{PAINT_MARKETS.slice(0, 5).map(m => <tr key={m.key}><th>{m.label}</th>{comparison.map(p => <td key={p.id}>{number(nbaValue(p.average, m.key))}</td>)}</tr>)}<tr><th>Minutes</th>{comparison.map(p => <td key={p.id}>{number(p.average.min)}</td>)}</tr><tr><th>L10 {chosenMarket.short}</th>{comparison.map(p => <td key={p.id}>{number(nbaAverage(nbaSample(nbaMarketLogs(p, market), 10), market))}</td>)}</tr></tbody></table></div><PaintComparisonPrices key={`${market}:${side}:${vendor}`} players={comparison} board={board} market={market} side={side} book={vendor} onBookChange={setVendor}/></ModalSurface>
      {compare.length > 0 && <div className={styles.compareDock}><span><Columns3 size={17}/>{compare.length}/3 players</span><Pressable onClick={() => setComparing(true)} disabled={compare.length < 2}>Compare<ArrowUpRight size={15}/></Pressable><Pressable aria-label="Clear player comparison" onClick={() => setCompare([])}><X size={16}/></Pressable></div>}
    </>}
  </div></NbaMatrixProvider></NbaOddsModeProvider>
}
