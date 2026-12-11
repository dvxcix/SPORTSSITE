import assert from 'node:assert/strict'
import test from 'node:test'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { build } from 'esbuild'
import { nbaUnpackFullBoard } from '../src/lib/nbaFullOddsBoard.ts'
import { nbaOddsBoardPhaseSignature } from '../src/lib/nbaOddsBoardPhase.ts'

const game={id:12,date:'2026-11-02',datetime:'2026-11-02T15:00:00Z',status:'Final',status_state:'final',ist_stage:'Championship',postseason:false,home_team:{id:1,abbreviation:'AAA'},visitor_team:{id:2,abbreviation:'BBB'}}
const player={id:4,first_name:'Alex',last_name:'Player',position:'G',team:{id:1,abbreviation:'AAA',full_name:'Alpha'}}
const quote=(at:string,odds:number)=>({id:1,game_id:12,player_id:4,vendor:'draftkings',prop_type:'points',line_value:'20',market:{type:'milestone',odds},updated_at:at})
const state={openingReads:0,priorError:false,latestError:false,liveGame:false,cachePayload:null as unknown,cacheReads:0,cutoffReads:0,clockReads:0,phaseCalls:0,reusedSchedule:false,publicReads:0,publicError:false,noGames:false,incomplete:false,partial:null as unknown,failFull:false,legacy:null as unknown,legacyKey:'',cacheKeys:[] as string[],firstConfident:true,firstError:false,openingError:false,extraGame:false,failedGame:0,liveOpenings:[] as unknown[],latest:{captured_at:'2026-11-02T16:00:00Z',quotes:[quote('2026-11-02T16:00:00Z',150),{...quote('2026-11-02T14:59:59Z',999),player_id:5}]},prior:{captured_at:'2026-11-02T15:30:00Z',quotes:[quote('2026-11-02T15:30:00Z',175)]},badCutoff:false,clockDelay:0,phaseAt:Date.now()-20_000,phaseExpiresAt:Date.now()+15_000,badPhase:false,phaseStart:Date.parse(game.datetime),secondPhaseStart:0}
;(globalThis as typeof globalThis&{fullOddsRoute:typeof state}).fullOddsRoute=state
const built=await build({stdin:{contents:"export {GET} from './src/app/the-paint/odds-board/route'",resolveDir:resolve('.'),loader:'ts'},bundle:true,write:false,platform:'node',format:'cjs',tsconfig:'tsconfig.json',plugins:[{name:'full-board-fixture',setup(builder){
 const modules:Record<string,string>={
  'server-only': '',
  'next/server':`export const NextResponse={json:(value,options)=>Response.json(value,options)}`,
  '@/lib/paintAccess':`export async function requirePaintAccess(){return {userId:'member'}}`,
  '@/lib/bestbookResearch':`export async function getBestBookNba(){return {props:[],gameOdds:[],available:false}}`,
  '@/lib/nbaPaintData':`export async function getPaintSchedule(date,exact){if(exact!==true)throw Error('date must be exact');const s=globalThis.fullOddsRoute,g={...${JSON.stringify(game)},...(s.liveGame?{status:'In progress',status_state:'in_progress'}:{})};return {date,complete:!s.incomplete,games:s.noGames?[]:s.extraGame?[g,{...g,id:13}]:[g]}};export async function getPaintResearchRoster(g){return [{...${JSON.stringify(player)},id:g.id===13?5:4}]};export async function getPaintMarketIds(g){return new Set(globalThis.fullOddsRoute.ruledOut?[]:[g.id===13?5:4])};export async function artwork(){throw Error('Closed games must not read current artwork')}`,
  '@/lib/nbaOddsClockData':`export async function getNbaOddsGame(game){const s=globalThis.fullOddsRoute;s.clockReads++;if(s.clockDelay)await new Promise(r=>setTimeout(r,s.clockDelay));return {...game,datetime:s.badCutoff?'invalid':game.datetime}}`,
  '@/lib/nbaOddsBoardPhaseData':`export async function getNbaOddsBoardPhase(date,exactSchedule){const s=globalThis.fullOddsRoute;s.phaseCalls++;if(exactSchedule)s.reusedSchedule=exactSchedule.date===date&&exactSchedule.complete;if(s.clockDelay)await new Promise(r=>setTimeout(r,s.clockDelay));const start=s.secondPhaseStart&&s.phaseCalls>1?s.secondPhaseStart:s.phaseStart,flag=s.badPhase?'0':'${nbaOddsBoardPhaseSignature([game as never])!.split(',')[2]}';return {header:'v1|'+date+'|'+s.phaseAt+'|'+(s.noGames?'':'12,'+start+','+flag+(s.extraGame?';13,'+start+','+flag:'')),expiresAt:s.phaseExpiresAt}}`,
  '@/lib/nbaOddsPhaseData':`export function nbaPhaseBoundary(game,mode){const start=Date.parse(game.datetime);if(!Number.isFinite(start))throw Error('bad cutoff');return {tipoff:new Date(start).toISOString(),key:mode+':'+game.id+':'+start+':'+(Date.now()>=start?'closed':'open')}};export async function getNbaPhaseFrames(game,mode,feed,scope){if(!scope.asOf&&globalThis.fullOddsRoute.latestError)throw Error('Tape unavailable');if(scope.asOf&&globalThis.fullOddsRoute.priorError)throw Error('Earlier prices unavailable');const f=scope.asOf?globalThis.fullOddsRoute.prior:globalThis.fullOddsRoute.latest;return [game.id===13?{...f,quotes:f.quotes.map(q=>({...q,game_id:13,player_id:q.player_id===4?5:6}))}:f]}`,
  '@/lib/nbaOddsHistoryData':`export async function getNbaQuoteOpenings(_game,mode){const s=globalThis.fullOddsRoute;s.openingReads++;if(s.openingError)throw Error('unavailable');return mode==='live'?s.liveOpenings:[]}`,
  '@/lib/nbaBoardPublicData':`export async function getNbaBoardPublicCaptures(game,mode){const s=globalThis.fullOddsRoute;s.publicReads++;if(s.publicError)throw Error('unavailable');const at=mode==='live'?'2026-11-02T15:01:00Z':'2026-11-02T14:59:00Z',p={playerId:game.id===13?5:4,market:'points',picks:mode==='live'?7:42,capturedAt:at};return [{captured_at:at,snapshot:{gameId:game.id,complete:true,normalizationVersion:'nba-public-v5',rows:s.outPublic?[p,{...p,playerId:99}]:[p]}}]}`,
  '@/lib/nbaLiveFirstSeenData':`export async function nbaLiveFirstSeenConfident(game){const s=globalThis.fullOddsRoute;if(s.firstError||s.failedGame===game.id)throw Error('unavailable');return s.firstConfident}`,
  '@/lib/nbaFullBoardCutoffsData':`export async function nbaFullBoardCutoffs(games){globalThis.fullOddsRoute.cutoffReads++;return games}`,
  '@/lib/nbaPregameResearchData':`export async function readNbaPregameResearch(g){const p={...${JSON.stringify(player)},id:g.id===13?5:4,headshot:'https://images.example/saved.png'};return {value:{players:globalThis.fullOddsRoute.outPublic?[p,{...p,id:99,injury:{status:'Out'}}]:[p]}}}`,
  '@/lib/nbaSupplementalProps':`export const nbaSupplementalQuote=quote=>quote.id<=-1000000000000`,
  '@/lib/supabase/admin':`export function createAdminClient(){return {from(){const s=globalThis.fullOddsRoute;const read={select(){return read},eq(k,key){if(!key.startsWith('phase-prices:v5:live:12:'))throw Error('wrong cache key');return read},abortSignal(){return read},async maybeSingle(){s.cacheReads++;return {data:s.cachePayload,error:null}}};return read}}}`,
  '@/lib/nbaSharedCache':`export async function nbaSharedCache(key,ttl,stale,load){const s=globalThis.fullOddsRoute;s.cacheKeys.push(key);if(key.startsWith('odds-board:v14-complete-activity:')&&s.failFull)throw Error('refresh failed');if(key===s.legacyKey&&s.legacy)return {value:s.legacy,stale:false};if(key.startsWith('odds-board-partial:')&&s.partial)return {value:s.partial,stale:false};const value=await load();if(key.startsWith('odds-board-partial:'))s.partial=value;return {value,stale:false}}`,
 }
 builder.onResolve({filter:/.*/},args=>args.path in modules?{path:args.path,namespace:'fixture'}:undefined)
 builder.onLoad({filter:/.*/,namespace:'fixture'},args=>({contents:modules[args.path],loader:'js'}))
}}]})
const fixture={exports:{} as {GET:(request:{nextUrl:URL})=>Promise<Response>}}
new Function('module','exports','require',built.outputFiles[0].text)(fixture,fixture.exports,createRequire(import.meta.url))
const get=(mode:string,market='points',format?:string)=>fixture.exports.GET({nextUrl:new URL(`https://test/odds-board?date=2026-11-02&market=${market}&book=draftkings&mode=${mode}${format?'&format='+format:''}`)})

test('double/triple-double API accepts exact binary Yes/No offers with side-separated shared caches',async()=>{
 const latest=state.latest,prior=state.prior
 try{for(const market of ['double_double','triple_double']){
  const offer={...quote('2026-11-02T14:59:00Z',250),prop_type:market,line_value:'.5',market:{type:'over_under',over_odds:250,under_odds:-300}}
  state.latest={captured_at:'2026-11-02T14:59:00Z',quotes:[offer,{...offer,id:2,line_value:'1.5'}] as unknown as typeof latest.quotes}
  state.prior={captured_at:'2026-11-02T14:58:00Z',quotes:[{...offer,updated_at:'2026-11-02T14:58:00Z',market:{type:'over_under',over_odds:200,under_odds:-250}}] as unknown as typeof prior.quotes}
  state.phaseExpiresAt=Date.now()+15000;state.partial=null;state.cacheKeys=[]
  const yes=await get('pregame',market,'milestone');assert.equal(yes.status,200)
  const yesBoard=nbaUnpackFullBoard(await yes.json(),market);assert.equal(yesBoard.contract,'over_under');assert.equal(yesBoard.side,'over');assert.deepEqual(yesBoard.cells.map(c=>[c.line,c.current.odds,c.previous?.odds]),[[.5,250,200]])
  const no=await get('pregame',market,'under');assert.equal(no.status,200)
  const noBoard=nbaUnpackFullBoard(await no.json(),market);assert.equal(noBoard.side,'under');assert.deepEqual(noBoard.cells.map(c=>[c.line,c.current.odds,c.previous?.odds]),[[.5,-300,-250]])
  assert.ok(state.cacheKeys.some(k=>k.includes(':binary:over')));assert.ok(state.cacheKeys.some(k=>k.includes(':binary:under')))
 }}finally{state.latest=latest;state.prior=prior;state.partial=null}
})

test('Live keeps phase-specific first-seen and earlier prices without per-viewer cutoff reads',async()=>{
 state.firstConfident=true;state.liveOpenings=[{game_id:12,player_id:4,vendor:'draftkings',market:'points',market_type:'milestone',line:20,side:'over',odds:999,observed_at:'2026-11-02T14:59:59Z'},{game_id:12,player_id:4,vendor:'draftkings',market:'points',market_type:'milestone',line:20,side:'over',odds:200,observed_at:'2026-11-02T15:10:00Z'}]
 state.openingReads=0;state.cutoffReads=0;state.clockReads=0;state.phaseCalls=0;const response=await get('live');assert.equal(response.status,200)
 const packed=await response.json(),board=nbaUnpackFullBoard(packed,'points')
 assert.equal(state.openingReads,1);assert.equal(state.cutoffReads,0);assert.equal(state.clockReads,0);assert.equal(board.phaseCheckedAt,state.phaseAt)
 assert.deepEqual(board.cells.map(cell=>[cell.current.odds,cell.previous?.odds,cell.opening?.odds]),[[150,175,200]])
 assert.equal(board.cells[0].current.at,'2026-11-02T16:00:00Z');assert.equal(board.cells[0].previous?.at,'2026-11-02T15:30:00Z')
 assert.equal(board.cells[0].opening?.at,'2026-11-02T15:10:00Z')
 state.firstConfident=false;const uncertain=await get('live'),uncertainBoard=nbaUnpackFullBoard(await uncertain.json(),'points');assert.equal(uncertainBoard.cells[0].opening,null);assert.equal(uncertainBoard.cells[0].current.odds,150);assert.deepEqual(uncertainBoard.firstUnavailable,[12]);assert.equal(uncertainBoard.complete,true);state.firstConfident=true
 // If the canonical cutoff moves earlier, retained >= old-cutoff observations
 // remain live. Earlier newly eligible observations may still be absent.
 assert.ok(Date.parse(board.cells[0].current.at)>=Date.parse('2026-11-02T14:00:00Z'))
 state.phaseStart=Date.parse(game.datetime)-60_000;const corrected=await get('live'),correctedBoard=nbaUnpackFullBoard(await corrected.json(),'points')
 assert.equal(corrected.status,200);assert.equal(correctedBoard.games[0].datetime,new Date(state.phaseStart).toISOString());assert.equal(correctedBoard.cells[0].current.at,'2026-11-02T16:00:00Z')
 state.phaseStart=Date.parse(game.datetime)+60_000;assert.equal((await get('live')).status,503);state.phaseStart=Date.parse(game.datetime);state.liveOpenings=[]
})
test('failed first-seen verification retains current and earlier prices only in the partial view',async()=>{
 for(const failure of ['firstError','openingError'] as const){
  state.partial=null;state[failure]=true;const response=await get('live');assert.equal(response.status,200)
  const board=nbaUnpackFullBoard(await response.json(),'points');assert.equal(board.complete,false);assert.deepEqual(board.firstUnavailable,[12]);assert.deepEqual(board.failed,[])
  assert.equal(board.cells[0].current.odds,150);assert.equal(board.cells[0].previous?.odds,175);assert.equal(board.cells[0].opening,null)
  state[failure]=false
 }
 state.partial=null
})
test('a first-seen failure for one game preserves current prices for every game',async()=>{
 state.extraGame=true;state.failedGame=13;state.partial=null;state.phaseCalls=0
 const response=await get('live');assert.equal(response.status,200)
 const board=nbaUnpackFullBoard(await response.json(),'points')
 assert.deepEqual(board.cells.map(cell=>cell.gameId).sort(),[12,13]);assert.deepEqual(board.firstUnavailable,[13]);assert.deepEqual(board.failed,[]);assert.equal(board.complete,false)
 state.extraGame=false;state.failedGame=0;state.partial=null
})
test('Live does not borrow an ineligible earlier frame, rejects malformed cutoff, and preserves conservative proof after a slow read',async()=>{
 state.prior={captured_at:'2026-11-02T14:59:59Z',quotes:[quote('2026-11-02T14:59:59Z',175)]};state.clockDelay=25
 const response=await get('live'),body=nbaUnpackFullBoard(await response.json(),'points')
 assert.equal(response.status,200);assert.equal(body.cells[0].previous,null);assert.equal(body.phaseCheckedAt,state.phaseAt)
 state.badPhase=true;assert.equal((await get('live')).status,503);state.badPhase=false
 state.phaseExpiresAt=Date.now()-1;assert.equal((await get('live')).status,503);state.phaseExpiresAt=Date.now()+15_000
 state.phaseStart=Number.NaN;assert.equal((await get('live')).status,503);state.phaseStart=Date.parse(game.datetime)
 state.phaseCalls=0;state.secondPhaseStart=state.phaseStart-60000;assert.equal((await get('live')).status,503);state.secondPhaseStart=0
 state.clockDelay=0;state.prior={captured_at:'2026-11-02T15:30:00Z',quotes:[quote('2026-11-02T15:30:00Z',175)]}
})
test('Pregame retains fresh cutoff and opening reads',async()=>{
 state.openingReads=0;state.cutoffReads=0;state.clockReads=0;state.reusedSchedule=false;const response=await get('pregame');assert.equal(response.status,200);assert.equal(state.openingReads,1);assert.equal(state.cutoffReads,1);assert.equal(state.clockReads,0);assert.equal(state.reusedSchedule,true)
 assert.equal(nbaUnpackFullBoard(await response.json(),'points').players[0]?.headshot,'https://images.example/saved.png')
 state.incomplete=true;const partial=await get('pregame');assert.equal(partial.status,200);assert.equal((await partial.json()).complete,false);assert.equal(state.clockReads,1);state.incomplete=false
})
test('public counts are scoped to each game and phase; a failed read leaves odds available',async()=>{
 state.publicReads=0;state.publicError=false
 const pre=nbaUnpackFullBoard(await (await get('pregame')).json(),'points'),live=nbaUnpackFullBoard(await (await get('live')).json(),'points')
 assert.equal(pre.players[0]?.publicPicks,42);assert.equal(live.players[0]?.publicPicks,7);assert.equal(state.publicReads,2)
 state.publicError=true
 try{const response=await get('pregame'),board=nbaUnpackFullBoard(await response.json(),'points');assert.equal(response.status,200);assert.equal(board.players[0]?.publicPicks,null);assert.ok(board.cells.length)}finally{state.publicError=false}
})

test('streamed-only market rosters still receive observed public counts before price overlay',async()=>{
 const saved=state.latest;state.latest={...saved,quotes:[]}
 try{
  const response=await get('pregame'),board=nbaUnpackFullBoard(await response.json(),'points')
  assert.equal(response.status,200);assert.deepEqual(board.cells,[]);assert.equal(board.players[0]?.publicPicks,42)
 }finally{state.latest=saved}
})

test('out players remain in public team totals without returning to the eligible odds board',async()=>{
 Object.assign(state,{outPublic:true})
 try{
  const board=nbaUnpackFullBoard(await (await get('pregame')).json(),'points')
  assert.deepEqual(board.players.map(p=>p.id),[4])
  assert.equal(board.players[0].publicShares?.current.team?.total,84)
  assert.equal(board.players[0].publicShares?.current.team?.value,.5)
 }finally{Object.assign(state,{outPublic:false})}
})
test('an exact off-day returns an empty board for that day instead of a later slate',async()=>{
 state.noGames=true;state.phaseCalls=0
 try{for(const mode of ['pregame','live']){const response=await get(mode),board=nbaUnpackFullBoard(await response.json(),'points');assert.equal(response.status,200);assert.equal(board.date,'2026-11-02');assert.deepEqual(board.games,[]);assert.deepEqual(board.cells,[])}}finally{state.noGames=false}
})
test('a cold cache failure uses only a complete prior board for the exact phase and still checks cutoffs',async()=>{
 state.cacheKeys=[];state.partial=null;state.failFull=false;state.legacy=null;state.legacyKey='';state.phaseCalls=0
 const fresh=await get('pregame');assert.equal(fresh.status,200);const old=await fresh.json()
 const legacyBase=state.cacheKeys.find(key=>key.startsWith('odds-board:v14-complete-activity:'))!.split(':statuses:')[0]
 state.legacyKey=legacyBase.replace('odds-board:v14-complete-activity:','odds-board:v5:')
 state.legacy=old;state.failFull=true;state.cutoffReads=0;state.openingReads=0
 try{
  const response=await get('pregame');assert.equal(response.status,200);const board=nbaUnpackFullBoard(await response.json(),'points')
  assert.equal(board.stale,true);assert.equal(board.players[0]?.headshot,'https://images.example/saved.png');assert.equal(state.cutoffReads,1);assert.equal(state.openingReads,0)
  Object.assign(state,{ruledOut:true})
  try {
    const response=await get('pregame'),filtered=nbaUnpackFullBoard(await response.json(),'points')
    assert.equal(response.status,200);assert.deepEqual(filtered.cells,[]);assert.deepEqual(filtered.players,[])
  } finally { Object.assign(state,{ruledOut:false}) }
  state.legacyKey=legacyBase.replace('odds-board:v14-complete-activity:','odds-board:v2:')
  assert.equal((await get('pregame')).status,200,'legacy fallback remains available after the v5 miss')
  state.phaseStart-=60_000;assert.equal((await get('pregame')).status,503,'changed cutoff must not use an older phase key')
  state.phaseStart+=60_000;state.legacy={...old,complete:false};assert.equal((await get('pregame')).status,503,'incomplete prior board is not a complete fallback')
 }finally{state.failFull=false;state.legacy=null;state.legacyKey='';state.partial=null}
})

test('an earlier-frame outage leaves the current price and eligible opening in Live',async()=>{
  state.priorError=true;state.phaseAt=Date.now()-20_000;state.phaseExpiresAt=Date.now()+15_000
  try{
    const response=await get('live');assert.equal(response.status,200)
    const board=nbaUnpackFullBoard(await response.json(),'points')
    assert.equal(board.cells[0].current.odds,150);assert.equal(board.cells[0].previous,null)
  }finally{state.priorError=false}
})

test('a missing live tape can use an exact existing Research cache without importing pregame prices',async()=>{
  state.latestError=true;state.liveGame=true;state.cacheReads=0;state.phaseAt=Date.now()-2000;state.phaseExpiresAt=Date.now()+15000
  const observedAt=new Date(Date.now()-1000).toISOString(), quoteAt=new Date(Date.now()-1500).toISOString()
  state.cachePayload={expires_at:new Date(Date.now()+10000).toISOString(),payload:{observedAt,props:[quote(quoteAt,125),{...quote('2026-11-02T14:59:00Z',999),line_value:25}]}}
  try{
    const response=await get('live');assert.equal(response.status,200)
    const board=nbaUnpackFullBoard(await response.json(),'points')
    assert.deepEqual(board.cells.map(cell=>[cell.current.odds,cell.current.at,cell.previous]),[[125,quoteAt,null]])
    assert.equal(board.complete,false);assert.equal(board.stale,true);assert.equal(state.cacheReads,1)
    state.partial=null;state.cacheReads=0
    const pregame=await get('pregame');assert.equal(pregame.status,200)
    assert.deepEqual(nbaUnpackFullBoard(await pregame.json(),'points').cells,[]);assert.equal(state.cacheReads,0)
  }finally{state.latestError=false;state.liveGame=false;state.cachePayload=null;state.partial=null}
})
