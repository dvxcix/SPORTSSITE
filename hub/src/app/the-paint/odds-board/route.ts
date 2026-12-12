import { readNbaBoardGames } from '@/lib/nbaBoardGames'
import { nbaStreamedOddsBoard } from '@/lib/nbaStreamedOddsBoard'
import { NextRequest, NextResponse } from 'next/server'
import { requirePaintAccess } from '@/lib/paintAccess'
import { getBestBookNba } from '@/lib/bestbookResearch'
import { artwork, getPaintMarketIds, getPaintResearchRoster, getPaintSchedule } from '@/lib/nbaPaintData'
import { nbaMarketRoster } from '@/lib/nbaMarketAvailability'
import { nbaFullBoardCutoffs } from '@/lib/nbaFullBoardCutoffsData'
import { getNbaOddsBoardPhase } from '@/lib/nbaOddsBoardPhaseData'
import { nbaBoardPhaseGames,nbaOddsBoardPhaseSignature,nbaReadOddsBoardPhase } from '@/lib/nbaOddsBoardPhase'
import { getNbaOddsGame } from '@/lib/nbaOddsClockData'
import { getNbaPhaseFrames, nbaPhaseBoundary, type NbaPhaseFrame } from '@/lib/nbaOddsPhaseData'
import { getNbaQuoteOpenings } from '@/lib/nbaOddsHistoryData'
import { getNbaBoardPublicCaptures } from '@/lib/nbaBoardPublicData'
import { nbaBoardPublicTotals } from '@/lib/nbaBoardEstimatedPicks'
import { nbaBoardPublicShares } from '@/lib/nbaBoardPublicShares'
import { nbaLiveFirstSeenConfident } from '@/lib/nbaLiveFirstSeenData'
import { readNbaPregameResearch } from '@/lib/nbaPregameResearchData'
import { nbaSharedCache } from '@/lib/nbaSharedCache'
import { nbaOddsBoardCache } from '@/lib/nbaOddsBoardCache'
import { nbaDate, nbaBinary, PAINT_MARKETS, type PaintBoard, type PaintGame, type PaintProp } from '@/lib/nbaPaint'
import { nbaGameFinal, nbaGameStart, nbaOddsMode, nbaPregameOpen, nbaLiveOpen, nbaPhasePricesKey, nbaQuoteInMode, type NbaOddsMode } from '@/lib/nbaOddsMode'
import { nbaBeforeCapture,nbaFullBoardCells,nbaFullBoardContract,nbaLiveBoardQuotes,nbaPackFullBoard,nbaSelectPackedBoard,nbaTimestampNanoseconds, type NbaFullOddsBoard, type NbaPackedBoard } from '@/lib/nbaFullOddsBoard'
import { nbaFullBoardPlayers } from '@/lib/nbaFullBoardPlayers'
import { nbaBoardCaptureWarnings } from '@/lib/nbaBoardCaptureWarning'
import { nbaSupplementalQuote } from '@/lib/nbaSupplementalProps'
import { createAdminClient } from '@/lib/supabase/admin'
import { publicWorkspaceGames, publicWorkspacePhase } from '@/lib/publicWorkspaceScope'
import { oddsFormat, type OddsContract } from '@/lib/oddsContractFormat'

export const maxDuration = 120
const phaseKeys=(games:PaintGame[],mode:NbaOddsMode)=>{
  const boundary=games.map(game=>nbaPhaseBoundary(game,mode).key).sort().join('|')
  // A game may start early or finish without changing its scheduled tip.
  // Never carry a cache filled in one state into the other.
  const status=games.map(game=>`${game.id}:${nbaGameFinal(game)?'final':nbaLiveOpen(game)?'live':nbaPregameOpen(game)?'pregame':'closed'}`).sort().join('|')
  return { boundary, key:boundary+':statuses:'+status }
}

export async function GET(request:NextRequest) {
  const gate=await requirePaintAccess();if(gate.error)return gate.error
  const date=request.nextUrl.searchParams.get('date'), market=request.nextUrl.searchParams.get('market'), book=request.nextUrl.searchParams.get('book')??'fanduel'
  const format=oddsFormat(request.nextUrl.searchParams.get('format'))
  if(!format)return NextResponse.json({error:'Choose a valid market format'},{status:400})
  if(!date||nbaDate(date)!==date||!PAINT_MARKETS.some(item=>item.key===market)||!/^[a-z0-9_]{1,30}$/.test(book))return NextResponse.json({error:'Choose a valid date and market'},{status:400})
  const binary=nbaBinary(market!),selection=binary?nbaFullBoardContract(market!,format):undefined
  const mode=nbaOddsMode(request.nextUrl.searchParams.get('mode'))
  try {
    const fullSchedule=await getPaintSchedule(date,true)
    const schedule={...fullSchedule,games:publicWorkspaceGames(fullSchedule.games,'nba')}
    if(schedule.date!==date)return NextResponse.json(nbaPackFullBoard({date,games:[],players:[],cells:[],failed:[],unavailable:[],complete:schedule.complete}),{headers:{'Cache-Control':'private, no-store'}})
    if(schedule.games.length>16)throw new Error('NBA slate exceeds capacity')
    // Complete slates share one small phase proof instead of one clock-cache
    // lookup per game per viewer. An incomplete pregame slate retains its
    // existing per-game resolution and partial reporting.
    const readPhase=async(exactSchedule?:typeof fullSchedule)=>{
      const token=await getNbaOddsBoardPhase(date,exactSchedule),now=Date.now(),phase=nbaReadOddsBoardPhase(token.header,date,now)
      if(!phase||!Number.isSafeInteger(token.expiresAt)||token.expiresAt<=now)throw new Error('NBA phase unavailable')
      return publicWorkspacePhase(phase)
    }
    const games=schedule.complete?nbaBoardPhaseGames(schedule.games,await readPhase(fullSchedule)):await Promise.all(schedule.games.map(game=>getNbaOddsGame(game)))
    const {boundary,key:phaseKey}=phaseKeys(games,mode),key=binary?`${phaseKey}:binary:${selection!.side}`:phaseKey
    // Earlier cached boards predate the player availability check.
    const version=binary?'v14-binary-complete-activity':process.env.BESTBOOK_API_KEY?'v14-shared-complete-activity':'v14-complete-activity'
    const partialKey=`odds-board-partial:${version}:${date}:${market}:${key}`
    const interval=60
    let cached:Awaited<ReturnType<typeof nbaSharedCache<NbaPackedBoard>>>
    try{
      cached=await nbaOddsBoardCache(`odds-board:${version}:${date}:${market}:${key}`,interval,mode==='live'?0:60,async()=>{
        const loaded=await loadSlate(date,market!,mode,games,schedule.complete,selection),packed=nbaPackFullBoard(loaded)
        if(packed.identities.length>1024||packed.books.length>64||packed.times.length>36000)throw new Error('NBA odds board exceeds capacity')
        if(!loaded.complete){
          // Never overwrite the last verified complete slate with a partial
          // response. A separately cached partial serves other callers too.
          await nbaOddsBoardCache(partialKey,interval,0,async()=>packed,25)
          throw new Error('NBA slate incomplete')
        }
        return packed
      },110,interval)
    }catch{
      const legacySafe=!games.some(game=>{const tip=nbaGameStart(game);return tip!=null&&!nbaPregameOpen(game)&&Date.now()<tip || mode==='live'&&nbaGameFinal(game)})
      const priorKeys=binary?[]:[`odds-board:v6:${date}:${market}:${key}`,...(legacySafe?['v5',mode==='live'?'v3':'v2'].map(prior=>`odds-board:${prior}:${date}:${market}:${boundary}`):[])]
      let prior:typeof cached|undefined
      for(const priorKey of priorKeys){
        try {
          const candidate=await nbaSharedCache<NbaPackedBoard>(priorKey,interval,mode==='live'?0:60,async()=>{throw new Error('NBA prior slate unavailable')},25)
          if(!candidate.value.complete)continue
          // Earlier boards can retain exact-phase prices through an outage once
          // current or frozen matchup eligibility has been checked independently.
          const allowed=new Map(await Promise.all(games.map(async game=>[game.id,await getPaintMarketIds(game,mode)] as const)))
          if([...allowed.values()].some(ids=>!ids))break
          const value=candidate.value
          prior={...candidate,stale:true,value:{...value,
            players:value.players.filter(player=>allowed.get(player.gameId)?.has(player.id)),
            quotes:value.quotes.filter(row=>{const [gameId,playerId]=value.identities[row[0]];return allowed.get(gameId)?.has(playerId)}),
          }}
          break
        }catch{/* Try the older exact-phase cache. */}
      }
      cached=prior??await nbaOddsBoardCache(partialKey,interval,0,async()=>{throw new Error('NBA slate unavailable')},25)
    }
    // A phase crossing while a shared result was loading must not use the old
    // slate key. The next request loads the new boundary, never a live fallback.
    const streamed = await nbaStreamedOddsBoard(cached.value,games,market!,book,mode,format)
    let phaseCheckedAt:number
    if(mode==='pregame'){
      phaseCheckedAt=Date.now();const check=await nbaFullBoardCutoffs(games)
      if(phaseKeys(check,mode).key!==phaseKey) return NextResponse.json({error:'Slate changed; please wait for the saved board.'},{status:503})
      // The durable clock reader cannot report an early status transition.
      // Recheck the existing bounded shared phase proof before returning.
      if(schedule.complete && cached.value.captureWarning?.length && (await readPhase()).signature!==nbaOddsBoardPhaseSignature(check))return NextResponse.json({error:'Slate changed; please wait for the saved board.'},{status:503})
    }else{
      // Reuse the shared phase proof's original pre-read time, not the time
      // a cached clock was returned. Mismatched/expired proofs fail closed.
      const phase=await readPhase()
      if(phase.signature!==nbaOddsBoardPhaseSignature(games))throw new Error('NBA phase unavailable')
      phaseCheckedAt=phase.checkedAt
    }
    return NextResponse.json({...nbaSelectPackedBoard(streamed,book),stale:cached.stale||cached.value.stale,phaseCheckedAt},{headers:{'Cache-Control':'private, no-store'}})
  }catch{return NextResponse.json({error:'Odds board unavailable'},{status:503})}
}

// Research already has a shared, short-lived price snapshot for active
// games. Read it only when the tape has no prices for this market. A
// cache miss never starts a collector or a provider refresh.
async function readActiveCachedPrices(game:PaintGame,mode:NbaOddsMode,market:string):Promise<Pick<NbaPhaseFrame,'captured_at'|'quotes'>|null> {
  const active=()=>mode==='pregame'?nbaPregameOpen(game):nbaLiveOpen(game)
  if(!active())return null
  try{
    const {data,error}=await createAdminClient().from('nba_source_cache').select('payload,expires_at')
      .eq('key',nbaPhasePricesKey(game,mode)).abortSignal(AbortSignal.timeout(1500)).maybeSingle()
    const now=Date.now(),payload=data?.payload as {observedAt?:unknown;props?:unknown}|null|undefined
    if(error||!data||!(Date.parse(data.expires_at)>now)||!active()||typeof payload?.observedAt!=='string'
      ||!nbaQuoteInMode({updated_at:payload.observedAt},game,mode,now)||!Array.isArray(payload.props)||payload.props.length>5000)return null
    const capturedAt=payload.observedAt,observed=Date.parse(capturedAt)
    const quotes=(payload.props as PaintProp[]).filter(quote=>quote?.game_id===game.id&&quote.prop_type===market
      &&quote.market?.type===(nbaBinary(market)?'over_under':'milestone')&&(!nbaBinary(market)||Number(quote.line_value)===0.5)&&nbaQuoteInMode(quote,game,mode,observed)
      &&(!nbaSupplementalQuote(quote)||now-Date.parse(quote.updated_at)<=300_000))
    return quotes.length?{captured_at:capturedAt,quotes}:null
  }catch{return null}
}

async function loadSlate(date:string,market:string,mode:NbaOddsMode,games:PaintGame[],scheduleComplete:boolean,selection:OddsContract={contract:'milestone',side:'over'}):Promise<NbaFullOddsBoard> {
  type GameRead={game:PaintGame;players:NbaFullOddsBoard['players'];publicRoster:{id:number;team:{id:number}}[];cells:NbaFullOddsBoard['cells'];missing:boolean;firstUnavailable:boolean;firstFailed:boolean;fallbackUsed:boolean;capturedAt:string|null;fingerprint:string|null}
  const deadline=Date.now()+100_000
  async function readGame(game:PaintGame):Promise<GameRead>{
    const open=nbaPregameOpen(game)
    // The opening lookup has its own verified game clock. Let the prior
    // frame and portraits load while this independent lookup finishes.
    const openingRead=getNbaQuoteOpenings(game.id,mode).then(value=>({value,ok:true as const}),()=>({value:[],ok:false as const}))
    const [frames,fullRoster,confidenceResult,liveEligible]=await Promise.all([
      getNbaPhaseFrames(game,mode,'props',{market,selection:'latest'}).catch(()=>null),
      open?getPaintResearchRoster(game):readNbaPregameResearch<PaintBoard>(game,'board:v1').then(snapshot=>{if(!snapshot)throw new Error('Saved roster unavailable');return snapshot.value.players}),
      mode==='live'?nbaLiveFirstSeenConfident(game).then(value=>({value,ok:true as const}),()=>({value:false,ok:false as const})):Promise.resolve({value:true,ok:true as const}),
      mode==='live'&&nbaLiveOpen(game)?getPaintMarketIds(game,mode):null,
    ])
    const roster=nbaMarketRoster(game,fullRoster)
    const tape=frames?.at(-1)
    const cachedPrices=tape?.quotes.some(quote=>'prop_type' in quote&&quote.market?.type===selection.contract)?null:await readActiveCachedPrices(game,mode,market)
    const fallback=cachedPrices&&(!tape||Date.parse(cachedPrices.captured_at)>Date.parse(tape.captured_at))?cachedPrices:null
    if(!frames&&!fallback&&!process.env.BESTBOOK_API_KEY)throw new Error('NBA current odds unavailable')
    const latest=fallback??tape, previousAt=latest?nbaBeforeCapture(latest.captured_at):null
    if(!roster.length)throw new Error('NBA roster unavailable')
    // An unavailable comparison must not hide otherwise valid current prices.
    const eligibleRoster=liveEligible?roster.filter(player=>liveEligible.has(player.id)):roster
    const [prior,rosterPlayers,openingResult]=await Promise.all([
      previousAt&&!fallback?getNbaPhaseFrames(game,mode,'props',{market,selection:'latest',asOf:previousAt}).catch(()=>[]):[],
      nbaFullBoardPlayers(game,eligibleRoster,open,!!latest?.quotes.length,artwork),
      openingRead,
    ])
    const openings=openingResult.value,firstSeenConfident=confidenceResult.value
    const players=rosterPlayers.map(player=>({...player,publicPicks:null}))
    const known=new Set(players.map(player=>player.id))
    const lastPrior=prior.at(-1), currentAt=latest?nbaTimestampNanoseconds(latest.captured_at):null,priorAt=lastPrior?nbaTimestampNanoseconds(lastPrior.captured_at):null,limitAt=previousAt?nbaTimestampNanoseconds(previousAt):null
    if((latest&&currentAt==null)||(lastPrior&&(priorAt==null||limitAt==null||priorAt>limitAt)))throw new Error('Invalid NBA observation time')
    const quotesAt=(quotes:NbaPhaseFrame['quotes'],at:bigint|null)=>quotes.filter((quote):quote is PaintProp=>{
      if(!('prop_type' in quote))return false
      const observed=nbaTimestampNanoseconds(quote.updated_at)
      return observed!=null&&at!=null&&observed<=at
    })
    const cutoff=nbaPhaseBoundary(game,mode).tipoff,cutoffAt=nbaTimestampNanoseconds(cutoff)
    if(cutoffAt==null)throw new Error('Invalid NBA phase cutoff')
    const currentRaw=latest?quotesAt(latest.quotes,currentAt):[],previousRaw=lastPrior?quotesAt(lastPrior.quotes,priorAt):[]
    const current=mode==='live'&&latest?nbaLiveBoardQuotes(currentRaw,latest.captured_at,cutoff):currentRaw
    const previous=mode==='live'&&lastPrior?(priorAt!>=cutoffAt?nbaLiveBoardQuotes(previousRaw,lastPrior.captured_at,cutoff):[]):previousRaw
    if(roster.length>150||current.length>5000||previous.length>5000||openings.length>100000)throw new Error('NBA odds board exceeds capacity')
    // Never borrow a pregame opening in Live, even if an upstream cache or
    // reader returns a malformed row. First-seen time must satisfy this exact
    // phase cutoff and the observation must already exist by the saved frame.
    const eligibleOpenings=firstSeenConfident?openings.filter(row=>{
      if(row.market!==market||row.market_type!==selection.contract||row.side!==selection.side)return false
      const at=nbaTimestampNanoseconds(row.observed_at)
      return at!=null && currentAt!=null && at<=currentAt && (mode==='live'?at>=cutoffAt:at<cutoffAt)
    }):[]
    const cells=nbaFullBoardCells(game.id,market,current.filter(quote=>quote.oddsProvider!=='bestbook'&&quote.quoteSource?.provider!=='bestbook'),previous.filter(quote=>quote.oddsProvider!=='bestbook'&&quote.quoteSource?.provider!=='bestbook'),eligibleOpenings,latest?.captured_at,selection).filter(cell=>known.has(cell.playerId))
    // Only establish missing-source availability here. The selected book is
    // projected below the shared fill; an all-book read adds no visible cells.
    const extra=!latest?await getBestBookNba(game,eligibleRoster,mode,{market}).catch(()=>null):null
    // Streamed prices are layered after this heavy shared cache.
    if(!latest&&!extra?.available)throw new Error('NBA current odds unavailable')
    return {game,players,publicRoster:fullRoster.map(player=>({id:player.id,team:{id:player.team.id}})),cells,missing:!latest&&!extra?.props.length,firstUnavailable:!openingResult.ok||!confidenceResult.ok||!firstSeenConfident,firstFailed:!openingResult.ok||!confidenceResult.ok,fallbackUsed:!!fallback,capturedAt:latest?.captured_at??extra?.props[0]?.updated_at??null,fingerprint:fallback?null:tape?.fingerprint??null}
  }
  const results=await readNbaBoardGames(games,game=>readGame(game).catch(()=>null),deadline-26_000)
  const good=results.filter(result=>result!==null)
  // One bounded, service-only read per shared fill. Never consult mutable
  // receipt state to describe a closed pregame game.
  // The existing shared phase proof does not distinguish Live from Final.
  // Avoid attaching mutable receipt state to a Live board until it can.
  const openScopes=mode==='pregame'&&scheduleComplete?good.filter(value=>!!value.capturedAt&&nbaPregameOpen(value.game)):[]
  async function readWarnings(){
    if(!openScopes.length)return []
    try {
      const keys=openScopes.map(value=>`market-attempt:v4:${mode}:${value.game.id}`)
      const receipt=await createAdminClient().from('nba_source_cache').select('key,payload,fetched_at').in('key',keys).abortSignal(AbortSignal.timeout(1500))
      return nbaBoardCaptureWarnings(openScopes,mode,receipt.error||!Array.isArray(receipt.data)?null:receipt.data,Date.now())
    } catch { return nbaBoardCaptureWarnings(openScopes,mode,null,Date.now()) }
  }
  const warnings=readWarnings()
  // Optional public counts never delay the critical quote/roster work. Reads
  // run only in the shared slate fill, at most four games/eight bounded reads
  // at once within the remaining budget; requests abort after 1.5 seconds.
  const publicGames=good,publicDeadline=Math.min(Date.now()+3_500,deadline-2_000)
  for(let offset=0;offset<publicGames.length&&Date.now()+1_750<publicDeadline;offset+=4){
    await Promise.all(publicGames.slice(offset,offset+4).map(async value=>{
      try{
        const captures=await getNbaBoardPublicCaptures(value.game,mode)
        const totals=nbaBoardPublicTotals(captures,value.game.id,market,mode,nbaGameStart(value.game)??NaN)
        const shares=nbaBoardPublicShares(captures,value.publicRoster,value.game.id,market,mode,nbaGameStart(value.game)??NaN,Date.now(),true)
        value.players=value.players.map(player=>({...player,publicPicks:totals.get(player.id)??null,publicShares:shares.get(String(player.id))??null}))
      }catch{/* Prices remain available if public counts cannot load. */}
    }))
  }
  const captureWarning=await warnings
  if(good.reduce((sum,value)=>sum+value.cells.length,0)>12000)throw new Error('NBA odds board exceeds capacity')
  const failed=results.flatMap((result,index)=>result===null?[games[index].id]:[]),unavailable=good.filter(value=>value.missing).map(value=>value.game.id)
  const firstUnavailable=good.filter(value=>value.firstUnavailable).map(value=>value.game.id)
  return {date,games,players:good.flatMap(value=>value.players),cells:good.flatMap(value=>value.cells),...selection,failed,unavailable,firstUnavailable,captureWarning,stale:good.some(value=>value.fallbackUsed),complete:scheduleComplete&&!failed.length&&!unavailable.length&&!good.some(value=>value.firstFailed||value.fallbackUsed)}
}
