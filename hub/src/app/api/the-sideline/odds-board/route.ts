import { NextRequest, NextResponse } from 'next/server'
import { requireNflAccess } from '@/lib/nflAccess'
import { readBestBookView, type BestBookEventReads } from '@/lib/bestbookServer'
import { bestbookNflPlayers } from '@/lib/bestbookProjection'
import { bestbookMarket, bestbookPlayer, BESTBOOK_MARKETS } from '@/lib/bestbook'
import { SPORTSBOOKS } from '@/lib/sportsbooks'
import { createAdminClient } from '@/lib/supabase/admin'
import { nbaSharedCache } from '@/lib/nbaSharedCache'
import { isNflOddsBoardLine, nflOddsBoardQuotes, nflOddsBoardTeam, type NflOddsBoardFrame, type NflOddsBoardQuote } from '@/lib/nflOddsBoard'
import { getSidelineGames, getSidelineOddsBundle } from '@/app/the-sideline/data'
import { nflKickoffAt } from '@/app/the-sideline/kickoff'
import type { SidelineOddsBoard } from '@/lib/nflOddsTypes'
import { nflOddsBoardPicks, nflBoardPickKey, nflFilterPickLadder, type NflBoardPick } from '@/lib/nflOddsBoardPicks'
import { fitNflResponsePicks, packNflBoardPicks, unpackNflBoardPicks } from '@/lib/nflOddsBoardBudget'
import { nflMatchupTeam } from '@/lib/nflMatchupBoard'
import { nflAvailability, nflAvailabilityIsFresh, nflMarketPlayerKey, nflMarketExclusions } from '@/lib/nflAvailability'
import { attachNflFanduel } from '@/lib/nflFanduel'
import { attachNflPikkitSnapshot, type NflPikkitSnapshot } from '@/lib/nflPikkit'
import { NFL_PAUSED_PROJECTION_ENFORCE_ENABLED, nflLegacyPauseNeedsLastSeen } from '@/lib/browserbaseSpendingPause'
import { visibleNflObservedOdds, type NflObservedOdds } from '@/lib/nflPausedProjection'
import { nflOddsBoardHash, nflOddsBoardSignature, readNflOddsBoardClocks, sharedNflOddsBoardClocks, type NflOddsBoardClock } from '@/lib/nflOddsBoardClock'
import { nflBoardIdentities,nflBoardIdentityKey,nflBoardImage,type NflBoardIdentity } from '@/lib/nflOddsBoardIdentity'
import { readNflBoardFinals } from '@/lib/nflOddsBoardResultsServer'
import { publicWorkspaceGames, publicWorkspaceScope } from '@/lib/publicWorkspaceScope'
import type { SidelineGame } from '@/app/the-sideline/types'
import { oddsContract, oddsFormat } from '@/lib/oddsContractFormat'
import { getNflBoardPublicShares, nflBoardPublicCaptureIndex } from '@/lib/nflBoardPublicSharesData'
import { nflPublicSharePlayer } from '@/lib/nflBoardPublicShares'
import { publicSharePlayerKey, type PublicShareSeries } from '@/lib/publicPickShares'
  
export const dynamic='force-dynamic'
export const maxDuration=120
type CompactQuote=[string,number,string,string,string,string,string,number,number,string,number|null,string|null,number|null,boolean]
type GameRow={id:string;away:string;home:string;status:'ready'|'incomplete'|'unavailable'}
type Pool={date:string;games:GameRow[];quotes:CompactQuote[];picks?:NflBoardPick[];identities?:NflBoardIdentity[];rosterExclusions?:Record<string,string[]>}
const MAX_POOL_BYTES=4*1024*1024
// Full NFL events include up to 32 tabs; a complete observed capture can exceed 1 MiB.
const MAX_FANDUEL_CAPTURE_BYTES=4*1024*1024
type PickSnapshotRow={snapshot:NflPikkitSnapshot;captured_at:string}
type FrozenOdds={board:NflObservedOdds;observedAt:string;cutoffAt:number}
type PickInput=FrozenOdds|PickSnapshotRow|null
const visibleFrozenOdds=(input:FrozenOdds,gameId:string)=>!NFL_PAUSED_PROJECTION_ENFORCE_ENABLED&&!input.board.pausedProjection
  ? input.board : visibleNflObservedOdds(input.board,gameId,nflLegacyPauseNeedsLastSeen(input.cutoffAt))
const tuple=(q:NflOddsBoardQuote):CompactQuote=>[q.gameId,q.playerId,q.player,q.team,q.position,q.market,q.vendor,q.line,q.current,q.updatedAt,q.previous,q.previousAt,q.opening,q.openingConflict]
const quoteKey=(q:CompactQuote)=>JSON.stringify([q[0],q[1],q[3],q[5],q[6],q[7]])

function verifiedPublicSnapshot(row: PickSnapshotRow, game: {id:string;gameday:string;away:{abbr:string};home:{abbr:string}}, cutoff: string, latest: string) {
  const { snapshot, captured_at: capturedAt } = row
  const time = Date.parse(capturedAt)
  if (snapshot?.gameId !== game.id || snapshot.gameDate !== game.gameday || !Number.isFinite(time)
    || time >= Date.parse(cutoff) || time > Date.parse(latest) || !Array.isArray(snapshot.markets)
    || snapshot.markets.length > 200 || Buffer.byteLength(JSON.stringify(snapshot)) > 1024 * 1024) return null
  const expected = [game.away.abbr, game.home.abbr].map(nflMatchupTeam).sort()
  const actual = [snapshot.awayTeam, snapshot.homeTeam].map(value => typeof value === 'string' ? nflMatchupTeam(value) : '').sort()
  return actual.every((team, index) => team === expected[index]) ? { ...snapshot, capturedAt } : null
}

/** A partial view is separate from any verified baseline. Every carried
 * value retains its exact observation time and is labelled Last seen. */
function mergePartial(candidate:Pool, previous:Pool|null, clocks:NflOddsBoardClock[]):Pool {
  if(!previous)return candidate
  const games=new Map(candidate.games.map(game=>[game.id,game]))
  if(games.size!==candidate.games.length||previous.date!==candidate.date||!Array.isArray(previous.games)||!Array.isArray(previous.quotes)||previous.quotes.length>96000||previous.games.length!==candidate.games.length||new Set(previous.games.map(game=>game.id)).size!==previous.games.length||previous.games.some(game=>{const next=games.get(game.id);return !next||next.away!==game.away||next.home!==game.home}))throw new Error('Invalid saved odds board')
  const cutoff=new Map(clocks.map(clock=>[clock.id,clock.cutoff])), old=new Map<string,CompactQuote>()
  for(const raw of previous.quotes as unknown[]){
    // Version 3 contains the same genuine observations, without openings.
    // Retain that baseline during the versioned-cache rollout.
    const q=(Array.isArray(raw)&&raw.length===12?[...raw,null,false]:raw) as CompactQuote
    const stop=cutoff.get(q?.[0]),at=Date.parse(q?.[9]??'')
    if(!Array.isArray(q)||q.length!==14||!stop||!Number.isFinite(at)||at>=Date.parse(stop)||at>Date.now()||!Number.isSafeInteger(q[1])||q[1]<=0||typeof q[2]!=='string'||q[2].length>120||typeof q[3]!=='string'||q[3].length>12||![games.get(q[0])?.away,games.get(q[0])?.home].includes(q[3])||typeof q[4]!=='string'||q[4].length>12||typeof q[5]!=='string'||q[5].length>80||typeof q[6]!=='string'||q[6].length>40||!isNflOddsBoardLine(q[5],q[7])||typeof q[8]!=='number'||!Number.isFinite(q[8])||Math.abs(q[8])<100||((q[10]==null)!==(q[11]==null))||(q[10]!=null&&(typeof q[10]!=='number'||!Number.isFinite(q[10])||Math.abs(q[10])<100||!q[11]||!Number.isFinite(Date.parse(q[11]))||Date.parse(q[11])>=at))||(q[12]!=null&&(typeof q[12]!=='number'||!Number.isFinite(q[12])||Math.abs(q[12])<100))||typeof q[13]!=='boolean'||(q[13]&&q[12]!=null))throw new Error('Invalid saved odds board')
    const key=quoteKey(q);if(old.has(key))throw new Error('Ambiguous saved odds board');old.set(key,q)
  }
  const output=new Map<string,CompactQuote>(), incomplete=new Set<string>()
  for(const q of candidate.quotes){
    const key=quoteKey(q), prior=old.get(key);old.delete(key)
    if(!prior){output.set(key,q);continue}
    const a=Date.parse(q[9]),b=Date.parse(prior[9])
    if(a===b&&q[8]!==prior[8]){
      const conflict=q[13]||prior[13]||(q[12]!=null&&prior[12]!=null&&q[12]!==prior[12])
      output.set(key,conflict?[...prior.slice(0,12),null,true] as CompactQuote:prior);incomplete.add(q[0]);continue
    }
    const latest=a>=b?q:prior, other=a>=b?prior:q, latestAt=Date.parse(latest[9])
    if(a<b)incomplete.add(q[0])
    const choices:Array<{value:number;at:string}> = []
    if(Date.parse(other[9])<latestAt)choices.push({value:other[8],at:other[9]})
    for(const item of [latest,other])if(item[10]!=null&&item[11]&&Number.isFinite(Date.parse(item[11]))&&Date.parse(item[11])<latestAt)choices.push({value:item[10],at:item[11]})
    choices.sort((x,y)=>Date.parse(y.at)-Date.parse(x.at))
    const prev=choices[0],ambiguous=prev&&choices.some(x=>x.at===prev.at&&x.value!==prev.value)
    const openings=[...new Set([latest[12],other[12]].filter((value):value is number=>value!=null))]
    const openingConflict=latest[13]||other[13]||openings.length>1
    if(openingConflict)incomplete.add(q[0])
    output.set(key,[...latest.slice(0,10),ambiguous?null:prev?.value??null,ambiguous?null:prev?.at??null,!openingConflict&&openings.length===1?openings[0]:null,openingConflict] as CompactQuote)
  }
  for(const [key,q] of old){
    // Complete captures confirm withdrawals. Only a partial source read may
    // retain an absent quote, with its original last-seen observation time.
    if(games.get(q[0])?.status==='ready')continue
    output.set(key,q);incomplete.add(q[0])
  }
  const quotes=[...output.values()],wanted=new Set(quotes.map(q=>nflBoardIdentityKey(q[0],q[1],q[3],q[2]))),identities=new Map<string,NflBoardIdentity>()
  // A partial board may retain an older price and its saved player artwork;
  // unknown or malformed artwork never changes a valid odds observation.
  const artwork=(pool:Pool)=>Array.isArray(pool.identities)&&pool.identities.length<=3840?pool.identities:[]
  for(const item of [...artwork(candidate),...artwork(previous)]){
    if(!Array.isArray(item)||item.length!==6||typeof item[0]!=='string'||!Number.isSafeInteger(item[1])||typeof item[2]!=='string'||item[2].length>120||typeof item[3]!=='string'||!Array.isArray(item[5])||item[5].length>4)continue
    const key=nflBoardIdentityKey(item[0],item[1],item[3],item[2]),headshot=nflBoardImage(item[4]),fallbacks=item[5].map(nflBoardImage).filter((value):value is string=>!!value)
    if(wanted.has(key)&&headshot&&!identities.has(key))identities.set(key,[item[0],item[1],item[2],item[3],headshot,fallbacks])
  }
  return {date:candidate.date,games:candidate.games.map(game=>incomplete.has(game.id)?{...game,status:'incomplete' as const}:game),quotes,picks:candidate.picks??[],identities:[...identities.values()],rosterExclusions:{...previous.rosterExclusions,...candidate.rosterExclusions}}
}

/** Only the exact fields the comparison needs are retained, with strict size
 * and clock bounds. A malformed/oversized frame is unavailable, never sliced. */
function compact(board:SidelineOddsBoard, capturedAt:string, cutoff:string, baseHistory=false):NflOddsBoardFrame|null {
  const at=Date.parse(capturedAt), stop=Date.parse(cutoff), now=Date.now()
  if(!Number.isFinite(at)||at>=stop||at>now||!Array.isArray(board?.players)||board.players.length>160)return null
  let count=0
  for(const player of board.players){
    if(!Number.isSafeInteger(player.id)||player.id<=0||typeof player.name!=='string'||player.name.length>120||typeof player.team!=='string'||player.team.length>12||typeof player.position!=='string'||player.position.length>12||!Array.isArray(player.markets)||player.markets.length>500)return null
    for(const market of player.markets){
      if(typeof market.key!=='string'||market.key.length>120||typeof market.propType!=='string'||market.propType.length>80||typeof market.label!=='string'||market.label.length>160||!Array.isArray(market.offers)||market.offers.length>32||market.offers.some(offer=>typeof offer.vendor!=='string'||offer.vendor.length>40))return null
      count+=market.offers.length;if(count>4000)return null
    }
  }
  const typedOpeningSource=baseHistory&&board.source==='live'&&!('fanduelParserVersion' in board)
  const players=board.players.flatMap(player=>{
    const markets=player.markets.flatMap(market=>{
      const offers=market.offers.filter(offer=>{const time=Date.parse(offer.updatedAt??''),odds=offer.current?.odds;return offer.type==='milestone'&&!offer.isOpeningOnly&&Number.isFinite(time)&&time<=at&&time<stop&&time<=now&&typeof odds==='number'&&Number.isFinite(odds)&&Math.abs(odds)>=100}).map(offer=>({vendor:offer.vendor,type:offer.type,line:offer.line,openingLine:typedOpeningSource?offer.openingLine:null,current:{odds:offer.current.odds},opening:typedOpeningSource?offer.opening:null,updatedAt:offer.updatedAt}))
      return offers.length?[{key:market.key,propType:market.propType,label:market.label,category:market.category,line:market.line,offers}]:[]
    })
    return markets.length?[{id:player.id,name:player.name,team:player.team,position:player.position,headshot:nflBoardImage(player.headshot),headshotFallbacks:Array.isArray(player.headshotFallbacks)?player.headshotFallbacks.slice(0,4).map(nflBoardImage).filter((value):value is string=>!!value):[],markets}]:[]
  })
  return {capturedAt,typedOpeningSource,board:{bdlGameId:board.bdlGameId,status:board.status,source:'snapshot',capturedAt,gameLines:[],players}}
}

// Rapid book/market switches can request the identical roster concurrently.
// Share only the pending source work. Each request still verifies access,
// designation freshness and the full slate's durable clocks independently.
const pendingRosters = new Map<string,Promise<SidelineOddsBoard>>()
function readBoardRoster(game:SidelineGame, cutoff:string) {
  const key = JSON.stringify([publicWorkspaceScope('nfl') ?? 'member',game,cutoff,Date.parse(cutoff)>Date.now()])
  const pending = pendingRosters.get(key)
  if (pending) return pending
  const task = getSidelineOddsBundle(game, [], 'odds-board').then(bundle=>bundle.odds)
    .finally(()=>pendingRosters.delete(key))
  pendingRosters.set(key,task)
  return task
}

// A slow game should occupy one worker, not stall the rest of the slate.
async function forGames<T>(items: readonly T[], limit: number, visit: (item:T,index:number)=>Promise<void>) {
  let next = 0
  await Promise.all(Array.from({length:Math.min(items.length,limit)},async()=>{
    while (next < items.length) {
      const index = next++
      await visit(items[index],index)
    }
  }))
}

export async function GET(request:NextRequest){
  const gate=await requireNflAccess();if(gate.error)return gate.error
  const params=request.nextUrl.searchParams, input=params.get('date'),requestedMarket=params.get('market')??'receiving_yards',requestedBook=params.get('book')??'fanduel'
  const format=oddsFormat(params.get('format'))
  if(!format)return NextResponse.json({error:'Invalid market format'},{status:400})
  if(!input||!/^\d{4}-\d{2}-\d{2}$/.test(input)||!Number.isFinite(Date.parse(`${input}T00:00:00Z`))||new Date(`${input}T00:00:00Z`).toISOString().slice(0,10)!==input||!/^[a-z0-9_]{1,80}$/.test(requestedMarket)||!/^[a-z0-9_]{1,40}$/.test(requestedBook))return NextResponse.json({error:'Invalid odds board filters'},{status:400})
  try{
    const schedule=await getSidelineGames(input),date=schedule.date,games=publicWorkspaceGames(schedule.games,'nfl')
    if(date!==input||games.length>24||new Set(games.map(game=>game.id)).size!==games.length)throw new Error('Schedule unavailable')
    const proof=await sharedNflOddsBoardClocks(date,games),clocks=publicWorkspaceGames(proof.clocks,'nfl')
    const phase=nflOddsBoardSignature(clocks,Date.now())
    const cutoffById = new Map(clocks.map(clock => [clock.id, clock.cutoff]))
    const captureIndex = nflBoardPublicCaptureIndex(clocks)
    const sourceType=Object.entries(BESTBOOK_MARKETS).find(([,value])=>value.nfl===requestedMarket)?.[0]??(['two_plus_td','three_plus_td','four_plus_td'].includes(requestedMarket)?'player_tds':undefined)
    // The price pool, roster evidence and *selected* book are independent.
    // Start them after authorization and phase proof, then join before admitting
    // any player or quote. Never request every line for an unmapped market.
    const currentBoards = new Map<string,Promise<SidelineOddsBoard|null>>()
    for (const game of games) {
      const cutoff = cutoffById.get(game.id)
      if (cutoff && Date.parse(cutoff) > Date.now()) {
        currentBoards.set(game.id, readBoardRoster(game,cutoff).catch(()=>null))
      }
    }
    const eventReads: BestBookEventReads = new Map()
    const selectedViews = new Map<string,NonNullable<Awaited<ReturnType<typeof readBestBookView>>>>()
    const bookTask = process.env.BESTBOOK_API_KEY && sourceType ? forGames(games,4,async game=>{
      const cutoff = cutoffById.get(game.id)
      if (!cutoff) return
      const view = await readBestBookView({league:'nfl',date:game.gameday,away:game.away.abbr,home:game.home.abbr,cutoff},
        {book:requestedBook,type:sourceType,eventReads}).catch(()=>null)
      if (view) selectedViews.set(game.id,view)
    }) : null
    const candidate=await nbaSharedCache(`nfl:odds-board-candidate:v16:${date}:${nflOddsBoardHash(phase)}`,300,0,async()=>{
      const admin=createAdminClient(), capturedNow=new Date(Date.now()).toISOString()
      const entries:Array<{game:GameRow;quotes:CompactQuote[];picks?:NflBoardPick[];identities?:NflBoardIdentity[];excluded?:string[]}|null>=Array(games.length).fill(null)
      const latestPublic = await captureIndex
      await forGames(games,3,async(game,index)=>{
        const clock=clocks.find(item=>item.id===game.id), row:GameRow={id:game.id,away:game.away.abbr,home:game.home.abbr,status:'ready'}
        if(!clock?.cutoff){row.status='unavailable';entries[index]={game:row,quotes:[]};return}
        const cutoff=clock.cutoff
        // Use the same pregame player availability as Props, including once
        // the game starts. Raw odds frames alone do not verify eligibility.
        // Open games always replace exclusions from current, verified
        // evidence or withhold their prices. No second archive RPC is needed.
        const closed = Date.parse(cutoff) <= Date.parse(capturedNow)
        const researchTask = !closed ? Promise.resolve(null) : (async()=>{
              const kickoff=nflKickoffAt(game);if(!kickoff)return null
              const result=await admin.rpc('read_nfl_pregame_research',{p_game_id:game.id,p_resource:'odds:v1',p_version:1,p_kickoff:kickoff.toISOString()}).abortSignal(AbortSignal.timeout(1200))
              if(result.error||!result.data)return null
              const stored=result.data as {payload:NflObservedOdds;observed_at:string;kickoff_at:string;source:string}
              const observed=Date.parse(stored.observed_at),storedTip=Date.parse(stored.kickoff_at)
              const stop=Math.min(storedTip,kickoff.getTime(),Date.parse(cutoff))
              return stored.payload&&Number.isFinite(observed)&&Number.isFinite(storedTip)&&observed<stop&&observed<=Date.parse(capturedNow)&&['capture','recovered-cache'].includes(stored.source)?{board:stored.payload,observedAt:stored.observed_at,cutoffAt:stop}:null
            })().catch(()=>null)
        const picksTask:Promise<PickInput>=closed
          ? researchTask
          : latestPublic && !latestPublic.has(game.id) ? Promise.resolve(null)
          : Promise.resolve(admin.from('nfl_pikkit_picks_snapshot_history').select('snapshot,captured_at').eq('game_id',game.id).lt('captured_at',cutoff).lte('captured_at',capturedNow).order('captured_at',{ascending:false}).limit(1).abortSignal(AbortSignal.timeout(1200)).maybeSingle()).then(result=>result.error?null:result.data as PickSnapshotRow|null).catch(()=>null)
        const [results,pickInput,research]=await Promise.all([Promise.all(['nfl_odds_snapshot_history','nfl_fanduel_capture_history'].map((table,index)=>admin.from(table).select(index===1?'board,captured_at,raw_tabs':'board,captured_at').eq('game_id',game.id).lt('captured_at',cutoff).lte('captured_at',capturedNow).order('captured_at',{ascending:false}).limit(2).abortSignal(AbortSignal.timeout(12000)))),picksTask,researchTask])
        const excluded = research && Array.isArray(research.board.players) && research.board.players.some(player => player.rosterStatus || player.availability)
          ? [...nflMarketExclusions(research.board.players, game.season)] : undefined
        if(results.some(result=>result.error))row.status='incomplete'
        const sources=results.map((result,index)=>{
          if(result.error)return []
          const rows=(result.data??[]) as unknown as Array<{board:unknown;captured_at:string;raw_tabs?:unknown}>, version=(value:unknown)=>(value as {fanduelParserVersion?:number}|null)?.fanduelParserVersion
          if(!rows.length)row.status='incomplete'
          if(index===1&&rows.length&&version(rows[0].board)!==3){row.status='incomplete';return []}
          return rows.flatMap(item=>{
            if(index===1&&version(item.board)!==3){row.status='incomplete';return []}
            if(index===1){const tabs=(item as {raw_tabs?:unknown}).raw_tabs;if(!Array.isArray(tabs)||!tabs.length||tabs.length>32||Buffer.byteLength(JSON.stringify(tabs))>MAX_FANDUEL_CAPTURE_BYTES||tabs.some(tab=>!tab||typeof tab!=='object'||tab.incomplete!==false))row.status='incomplete'}
            const frame=compact(item.board as SidelineOddsBoard,item.captured_at,cutoff,index===0)
            if(!frame){row.status='incomplete';return []}
            return [frame]
          })
        })
        if(!sources.some(source=>source.length))row.status='unavailable'
        let fallback:NflOddsBoardFrame|null=null
        // Props can still read a validated frozen matchup when a source
        // history read is incomplete. Keep its original last-seen quotes.
        if(row.status!=='ready'&&pickInput&&'board' in pickInput){
          try{
            fallback=compact(visibleFrozenOdds(pickInput,game.id),pickInput.observedAt,new Date(pickInput.cutoffAt).toISOString())
          }catch{/* A broken fallback cannot hide verified source history. */}
        }
        const teams=[game.away.abbr,game.home.abbr], now=Date.parse(capturedNow)
        const observed=(frames:NflOddsBoardFrame[][])=>nflOddsBoardQuotes(game.id,teams,cutoff,frames,now,true)
        const combined=fallback?observed([...sources,[fallback]]):null
        const observations=combined&&combined.length<=4000?combined:observed(sources)
        if(row.status==='unavailable'&&observations.length)row.status='incomplete'
        if(observations.some(quote=>quote.openingConflict))row.status='incomplete'
        const quotes=observations.map(tuple)
        if(quotes.length>4000){row.status='unavailable';entries[index]={game:row,quotes:[],excluded};return}
        let picks:NflBoardPick[]=[]
        try{
          let board:SidelineOddsBoard|null=null
          if(pickInput&&'board' in pickInput){
            const at=pickInput.observedAt,visible=visibleFrozenOdds(pickInput,game.id)
            const stamp=visible.picksCapturedAt
            if(stamp&&Date.parse(stamp)<=Date.parse(at)){
              board=nflFilterPickLadder(visible,at,cutoff,Date.parse(capturedNow))
              // Some frozen boards recorded the public observation but lost every
              // count to team aliases. Recover that exact observation only.
              if(board&&!board.players.some(player=>player.publicPicks?.length)){
                const saved=await admin.from('nfl_pikkit_picks_snapshot_history').select('snapshot,captured_at')
                  .eq('game_id',game.id).eq('captured_at',stamp).abortSignal(AbortSignal.timeout(1200)).maybeSingle()
                const exact=saved.data as PickSnapshotRow|null
                const snapshot=!saved.error&&exact&&Date.parse(exact.captured_at)===Date.parse(stamp)
                  ? verifiedPublicSnapshot(exact,game,cutoff,at) : null
                if(snapshot)board=attachNflPikkitSnapshot(board,snapshot)
              }
            }
          }
          else if(pickInput&&'snapshot' in pickInput&&sources[0][0]){
            const snapshot=verifiedPublicSnapshot(pickInput,game,cutoff,capturedNow)
            const baseRows=(results[0].data??[]) as unknown as Array<{board:SidelineOddsBoard;captured_at:string}>,fdRows=(results[1].data??[]) as unknown as Array<{board:SidelineOddsBoard;captured_at:string;raw_tabs?:unknown}>
            const base=baseRows.find(item=>item.captured_at===sources[0][0].capturedAt),fd=fdRows.find(item=>item.captured_at===sources[1][0]?.capturedAt)
            if(base&&snapshot){
              const teams=[game.away.abbr,game.home.abbr],safeBase=nflFilterPickLadder(base.board,base.captured_at,cutoff,Date.parse(capturedNow))
              const safeDirect=fd&&Array.isArray(fd.raw_tabs)&&fd.raw_tabs.length>0&&fd.raw_tabs.length<=32&&fd.raw_tabs.every(tab=>tab&&typeof tab==='object'&&(tab as {incomplete?:boolean}).incomplete===false)?nflFilterPickLadder(fd.board,fd.captured_at,cutoff,Date.parse(capturedNow)):null
              if(safeBase){const baseBoard={...safeBase,players:safeBase.players.filter(player=>nflOddsBoardTeam(teams,player.team))};board=attachNflPikkitSnapshot(attachNflFanduel(baseBoard,safeDirect),snapshot)}
            }
          }
          if(board)picks=nflOddsBoardPicks(game.id,[game.away.abbr,game.home.abbr],board,cutoff,Date.parse(capturedNow))
        }catch{/* optional picks never hide otherwise valid prices */}
        entries[index]={game:row,quotes,picks,excluded,identities:nflBoardIdentities(game.id,[game.away.abbr,game.home.abbr],[...sources.flat(),...(fallback?[fallback]:[])],observations)}
      })
      const groups=entries.filter((entry):entry is NonNullable<typeof entry>=>entry!=null)
      // Keep games atomic: never silently truncate individual rungs. A game
      // that cannot fit is explicitly unavailable in this observation.
      // Reserve space for every game's prices before adding any pick counts.
      const rosterExclusions=Object.fromEntries(groups.flatMap(entry=>entry.excluded ? [[entry.game.id,entry.excluded]] : []))
      let remaining=MAX_POOL_BYTES-Buffer.byteLength(JSON.stringify({date,games:groups.map(entry=>entry.game),quotes:[],rosterExclusions}))-4096
      for(const entry of groups){
        const bytes=Buffer.byteLength(JSON.stringify([entry.quotes,entry.identities??[]]))
        if(bytes>remaining){entry.game.status='unavailable';entry.quotes=[];entry.picks=[];entry.identities=[]}
        else remaining-=bytes
      }
      const pool:Pool={date,games:groups.map(entry=>entry.game),quotes:groups.flatMap(entry=>entry.quotes),picks:groups.flatMap(entry=>entry.picks??[]),identities:groups.flatMap(entry=>entry.identities??[]),rosterExclusions}
      if(groups.length!==games.length)throw new Error('Odds board games missing')
      return packNflBoardPicks(pool,MAX_POOL_BYTES)
    },110)
    const viewKey=`nfl:odds-board-partial-view:v14:${date}:${nflOddsBoardHash(phase)}`
    const priorViewKeys=[`nfl:odds-board-partial-view:v13:${date}:${nflOddsBoardHash(phase)}`,`nfl:odds-board-partial-view:v12:${date}:${nflOddsBoardHash(phase)}`,`nfl:odds-board-partial-view:v11:${date}:${nflOddsBoardHash(phase)}`,`nfl:odds-board-partial-view:v10:${date}:${nflOddsBoardHash(phase)}`,`nfl:odds-board-partial-view:v9:${date}:${nflOddsBoardHash(phase)}`,`nfl:odds-board-partial-view:v8:${date}:${nflOddsBoardHash(phase)}`,`nfl:odds-board-partial-view:v7:${date}:${nflOddsBoardHash(phase)}`,`nfl:odds-board-partial-view:v6:${date}:${nflOddsBoardHash(phase)}`,`nfl:odds-board-partial-view:v5:${date}:${nflOddsBoardHash(phase)}`,`nfl:odds-board-partial-view:v4:${date}:${nflOddsBoardHash(phase)}`,`nfl:odds-board-partial-view:v3:${date}:${nflOddsBoardHash(phase)}`]
    // This namespace is intentionally separate from verified archive and
    // baseline data. An incomplete read never replaces or alters those rows.
    const view=await nbaSharedCache(viewKey,300,3600,async()=>{
      const admin=createAdminClient()
      const read=(key:string)=>admin.from('nba_source_cache').select('payload').eq('key',key).abortSignal(AbortSignal.timeout(10000)).maybeSingle()
      const current=await read(viewKey)
      if(current.error)throw new Error('Saved odds unavailable')
      let prior=current.data
      if(!prior){
        // Look up the previous versions in one metadata read. Keep the same
        // precedence and fetch the payload only for the newest available row.
        const known=await admin.from('nba_source_cache').select('key').in('key',priorViewKeys)
          .limit(priorViewKeys.length).abortSignal(AbortSignal.timeout(10000))
        if(known.error||!Array.isArray(known.data))throw new Error('Saved odds unavailable')
        const keys=new Set(known.data.map(row=>row.key))
        for(const key of priorViewKeys){
          if(!keys.has(key))continue
          const legacy=await read(key)
          if(legacy.error)throw new Error('Saved odds unavailable')
          prior=legacy.data
          if(prior)break
        }
      }
      const observed={...candidate.value,picks:unpackNflBoardPicks(candidate.value.quotes,candidate.value.pickCounts)}
      return packNflBoardPicks(mergePartial(observed,(prior?.payload??null) as Pool|null,clocks),MAX_POOL_BYTES)
    },110)
    const pool=view.stale?{...view.value,games:view.value.games.map(game=>({...game,status:'incomplete' as const}))}:view.value
    if(pool.date!==date||pool.games.length!==games.length||pool.games.some(row=>!games.some(game=>game.id===row.id&&game.away.abbr===row.away&&game.home.abbr===row.home)||!['ready','incomplete','unavailable'].includes(row.status)))throw new Error('Invalid saved odds board')
    // Validate even cached values against the current exact game/cutoff set.
    mergePartial({date,games:pool.games,quotes:[]},pool,clocks)
    // Apply after merging so a carried quote cannot bring an excluded player back.
    const excluded = new Map(Object.entries({ ...pool.rosterExclusions, ...candidate.value.rosterExclusions }).map(([id, keys]) => [id, new Set(keys)]))
    // Prices and availability have different clocks. Recheck open games even
    // when the price pool is cached; after kickoff only frozen evidence applies.
    const availabilityUnavailable: string[] = []
    let availabilityObservedAt = new Date().toISOString()
    const unavailablePlayers: Array<{gameId:string;id:number;name:string;team:string;position:string;status:string;injury:string|null;headshot:string|null}> = []
    await Promise.all(games.filter(game => currentBoards.has(game.id)).map(async game => {
      try {
        const odds = await currentBoards.get(game.id)
        if (!odds) throw new Error('Availability unavailable')
        const evidence = [...odds.players, ...(odds.availabilityPlayers ?? [])]
        if (odds.status !== 'ready' || !nflAvailabilityIsFresh(odds) || !evidence.some(player => player.availability)) throw new Error('Availability unavailable')
        if (odds.availabilityObservedAt! < availabilityObservedAt) availabilityObservedAt = odds.availabilityObservedAt!
        excluded.set(game.id, nflMarketExclusions(evidence, game.season))
        for (const player of evidence) {
          const status = nflAvailability(player, game.gameday)
          if (status.eligible) continue
          unavailablePlayers.push({gameId:game.id,id:player.id,name:player.name,team:player.team,position:player.position,status:status.label ?? 'Unavailable',injury:player.availability?.injury ?? null,headshot:nflBoardImage(player.headshot)})
        }
      } catch { availabilityUnavailable.push(game.id) }
    }))
    const extraQuotes:CompactQuote[]=[],overQuotes:CompactQuote[]=[],underQuotes:CompactQuote[]=[],extraIdentities:NflBoardIdentity[]=[],coveredGames=new Set<string>()
    await bookTask
    await forGames(games,3,async game=>{
      const view=selectedViews.get(game.id),cutoff=cutoffById.get(game.id)
      if (!view || !cutoff || availabilityUnavailable.includes(game.id)) return
      try {
        const board = await (currentBoards.get(game.id) ?? readBoardRoster(game,cutoff))
        if (!board || (!view.frozen && (Date.now()-Date.parse(view.observedAt)>45_000 || Date.now()>=Date.parse(view.cutoff??'')))) return
        const selected={...view,lines:view.lines.filter(row=>bestbookMarket(row.payload,'nfl')===requestedMarket)}
        const players=bestbookNflPlayers(selected,board.players,requestedBook)
        const capturedAt=selected.frozen?selected.lines.map(row=>row.observed_at).sort().at(-1):selected.observedAt
        if(!capturedAt)return
        const source:SidelineOddsBoard={...board,players,capturedAt,gameLines:[]}
        const frames=[{capturedAt,board:source,typedOpeningSource:true}]
        const observations=nflOddsBoardQuotes(game.id,[game.away.abbr,game.home.abbr],cutoff,[frames],Date.now())
        const over=nflOddsBoardQuotes(game.id,[game.away.abbr,game.home.abbr],cutoff,[frames],Date.now(),false,{contract:'over_under',side:'over'})
        const under=nflOddsBoardQuotes(game.id,[game.away.abbr,game.home.abbr],cutoff,[frames],Date.now(),false,{contract:'over_under',side:'under'})
        extraQuotes.push(...observations.map(tuple))
        overQuotes.push(...over.map(tuple));underQuotes.push(...under.map(tuple))
        extraIdentities.push(...nflBoardIdentities(game.id,[game.away.abbr,game.home.abbr],frames,[...observations,...over,...under]))
        if((observations.length||over.length||under.length)&&selected.lines.every(row=>!row.payload.player||bestbookPlayer(row.payload,board.players)))coveredGames.add(game.id)
      }catch{/* This optional source cannot erase valid prices from another source. */}
    })
    const selection=oddsContract(['anytime_td','first_td','two_plus_td','three_plus_td','four_plus_td'].includes(requestedMarket)?'milestone':format,[...pool.quotes,...extraQuotes].some(q=>q[5]===requestedMarket&&q[6]===requestedBook))
    const combined=new Map((selection.contract==='milestone'?pool.quotes:[]).map(q=>[quoteKey(q),q]));for(const q of selection.contract==='milestone'?extraQuotes:selection.side==='under'?underQuotes:overQuotes)combined.set(quoteKey(q),q)
    const eligibleQuotes = [...combined.values()].filter(q => !availabilityUnavailable.includes(q[0]) && !excluded.get(q[0])?.has(nflMarketPlayerKey({ name: q[2], team: q[3] })))
    const markets=[...new Set([...eligibleQuotes.map(q=>q[5]),...(process.env.BESTBOOK_API_KEY?Object.values(BESTBOOK_MARKETS).flatMap(market=>market.nfl?[market.nfl]:[]):[])])].sort()
    const market=requestedMarket
    const books=[...new Set([...eligibleQuotes.filter(q=>q[5]===market).map(q=>q[6]),...(process.env.BESTBOOK_API_KEY?SPORTSBOOKS.map(book=>book.key):[])])].sort()
    const book=requestedBook
    const quotes=eligibleQuotes.filter(q=>q[5]===market&&q[6]===book)
    const publicShares:Record<string,PublicShareSeries>={}
    const latestPublic = await captureIndex
    const pricedGames = new Set(quotes.map(q=>q[0]))
    const publicGames=games.filter(game=>pricedGames.has(game.id) && (!latestPublic || latestPublic.has(game.id)))
    const resultsTask=readNflBoardFinals(games,quotes).catch(()=>({finals:[],finalGames:[],resultsUnavailable:games.filter(game=>game.awayScore!=null&&game.homeScore!=null).map(game=>game.id)}))
    const sharesTask=forGames(publicGames,4,async game=>{
      const cutoff=cutoffById.get(game.id)
      if(!cutoff)return
      try{
        const shares=await getNflBoardPublicShares(game,market,cutoff,latestPublic?.get(game.id))
        for(const q of quotes.filter(q=>q[0]===game.id)){
          const series=shares.get(nflPublicSharePlayer(q[2],q[3]))
          if(series)publicShares[publicSharePlayerKey(q[0],q[1],q[3])]=series
        }
      }catch{/* Optional public history never blocks real prices. */}
    })
    const quoteKeys=new Set(quotes.map(q=>nflBoardPickKey(q[0],q[1],q[3],q[5],q[6],q[7])))
    const picks=selection.contract==='milestone'?unpackNflBoardPicks(pool.quotes,pool.pickCounts).filter(row=>quoteKeys.has(nflBoardPickKey(row[0],row[1],row[2],row[3],row[4],row[5]))):[]
    // An unavailable future game may acquire its first verified baseline;
    // its schedule is used only to decide when to poll, never to admit data.
    const wanted=new Set(quotes.map(q=>nflBoardIdentityKey(q[0],q[1],q[3],q[2])))
    const identities=[...new Map([...(Array.isArray(pool.identities)&&pool.identities.length<=3840?pool.identities:[]),...extraIdentities].filter(item=>Array.isArray(item)&&item.length===6&&typeof item[0]==='string'&&Number.isSafeInteger(item[1])&&typeof item[2]==='string'&&typeof item[3]==='string'&&Array.isArray(item[5])&&wanted.has(nflBoardIdentityKey(item[0],item[1],item[3],item[2]))).map(item=>[nflBoardIdentityKey(item[0],item[1],item[3],item[2]),item])).values()]
    const color=(value:string|null|undefined,fallback:string)=>{const clean=typeof value==='string'?value.replace(/^#/,''):'';return /^[\da-f]{6}$/i.test(clean)?`#${clean}`:fallback}
    const teams=games.flatMap(game=>[game.away,game.home].map(team=>[game.id,team.abbr,color(team.color,'#1b2430'),color(team.color2,'#111820'),nflBoardImage(team.logo)]))
    const [results]=await Promise.all([resultsTask,sharesTask])
    // Recheck after result reads too: crossing kickoff cannot extend a cached quote's authority.
    const phaseObservedAt=new Date().toISOString()
    const fresh=await readNflOddsBoardClocks(date,games)
    if(nflOddsBoardSignature(fresh,Date.now())!==phase)return NextResponse.json({error:'Odds board updating'},{status:503,headers:{'Cache-Control':'private, no-store'}})
    const starts=fresh.flatMap(item=>{const game=games.find(candidate=>candidate.id===item.id);const time=item.cutoff?Date.parse(item.cutoff):game?nflKickoffAt(game)?.getTime():undefined;return time==null?[]:[{id:item.id,time}]})
    const future=starts.filter(item=>item.time>Date.now()).map(item=>item.time)
    const finished=new Set<string>(results.finalGames)
    const resultsPending=starts.some(item=>item.time<=Date.now()&&!finished.has(item.id)&&quotes.some(q=>q[0]===item.id))
    // Communicate the capture window only for games with a verified future start.
    // Never use a slate-wide estimate for later games, finals or missing clocks.
    const windows = new Map(starts.filter(item=>item.time>Date.now()+24*3600_000&&!finished.has(item.id))
      .map(item=>[item.id,new Date(item.time-24*3600_000).toISOString()]))
    const responseGames = pool.games.map(game=>({
      ...game,
      status:coveredGames.has(game.id)?'ready' as const:game.status,
      publicPicksOpenAt:windows.get(game.id),
    }))
    let response={date,...selection,games:responseGames,markets,books,market,book,quotes,picks,identities,teams,publicShares,...results,resultsPending,unavailablePlayers,availabilityUnavailable,availabilityObservedAt,phaseToken:nflOddsBoardHash(phase),phaseObservedAt,nextStart:future.length?new Date(Math.min(...future)).toISOString():null}
    if(Buffer.byteLength(JSON.stringify(response))>1024*1024)response={...response,publicShares:Object.fromEntries(Object.entries(response.publicShares).map(([key,series])=>[key,{...series,markets:undefined,marketRows:undefined,marketTimes:undefined}]))}
    response=fitNflResponsePicks(response)
    if(Buffer.byteLength(JSON.stringify(response))>1024*1024)response={...response,publicShares:{}}
    if(Buffer.byteLength(JSON.stringify(response))>1024*1024)throw new Error('Odds board selection exceeds limit')
    return NextResponse.json(response,{headers:{'Cache-Control':'private, no-store'}})
  }catch{return NextResponse.json({error:'Odds board unavailable'},{status:503,headers:{'Cache-Control':'private, no-store'}})}
}
