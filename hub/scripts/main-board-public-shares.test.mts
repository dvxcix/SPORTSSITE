import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { boardShareMarkets } from '../src/lib/mainBoardPublicShares'
import { publicWorkspaceRequest } from '../src/lib/publicWorkspacePolicy'
import { reviewPublicShares } from '../review/public-shares'

const require=createRequire(import.meta.url)
const state={denied:0,open:true,closeDuringRoster:false,saved:true,clock:true,sourceReads:0,currentReads:0,frozenReads:0,requests:[] as unknown[][],cache:new Map(),frames:[] as unknown[]}
Object.assign(globalThis,{mainSharesRoute:state})
const stubs:Record<string,string>={
 'server-only':'',
 'next/server':`export class NextResponse extends Response {static json(value,init={}){return new Response(JSON.stringify(value),{...init,headers:{'Content-Type':'application/json',...init.headers}})}}`,
 '@/lib/nflAccess':`export const requireNflAccess=async()=>globalThis.mainSharesRoute.denied?{error:new Response('',{status:globalThis.mainSharesRoute.denied})}:{userId:'fixture'}`,
 '@/lib/paintAccess':`export const requirePaintAccess=async()=>globalThis.mainSharesRoute.denied?{error:new Response('',{status:globalThis.mainSharesRoute.denied})}:{userId:'fixture'}`,
 '../data':`export const getSidelineGames=async()=>({date:'2026-12-03',games:[{id:'nfl-game',gameday:'2026-12-03',away:{abbr:'KC'},home:{abbr:'LA'}}]})`,
 '@/lib/nflOddsBoardClock':`export const sharedNflOddsBoardClocks=async()=>({clocks:[{id:'nfl-game',cutoff:globalThis.mainSharesRoute.clock?'2026-12-04T01:15:00Z':null}]})`,
 '@/lib/nflBoardPublicSharesData':`export const getNflBoardPublicShareMarkets=async(...args)=>{globalThis.mainSharesRoute.requests.push(args);return Object.fromEntries(args[1].map(m=>[m,{}]))};export const getNflBoardPublicResearch=async(...args)=>({series:await getNflBoardPublicShareMarkets(...args),pickTotals:{}})`,
 '@/lib/nbaPaintData':`export const getPaintGame=async(id)=>({id,datetime:'2026-12-03T19:00:00Z'});export const getPaintRoster=async()=>{const s=globalThis.mainSharesRoute;s.currentReads++;if(s.closeDuringRoster)s.open=false;return[{id:7,team:{id:1}},{id:8,team:{id:1}}]}`,
 '@/lib/nbaOddsMode':`export const nbaGameStart=()=>Date.parse('2026-12-03T19:00:00Z');export const nbaPregameOpen=()=>globalThis.mainSharesRoute.open;export const nbaOddsMode=m=>m==='live'?'live':'pregame'`,
 '@/lib/nbaBoardPublicData':`export const getNbaBoardPublicCaptures=async(...args)=>{const s=globalThis.mainSharesRoute;s.sourceReads++;s.requests.push(args);return s.frames}`,
 '@/lib/nbaPregameResearchData':`export const readNbaPregameResearch=async()=>{const s=globalThis.mainSharesRoute;s.frozenReads++;return s.saved?{value:{players:[{id:7,team:{id:1}},{id:8,team:{id:1}}]}}:null}`,
 '@/lib/nbaSharedCache':`export const nbaSharedCache=async(key,ttl,stale,load)=>{const cache=globalThis.mainSharesRoute.cache;if(!cache.has(key))cache.set(key,await load());return{value:cache.get(key)}}`,
}
const bundled=await build({stdin:{contents:`export {GET as nfl} from './src/app/the-sideline/public-shares/route';export {GET as nba} from './src/app/the-paint/public-shares/route';export {withPublicWorkspace} from './src/lib/publicWorkspaceScope'`,resolveDir:resolve('.'),loader:'ts'},bundle:true,write:false,platform:'node',format:'cjs',tsconfig:'tsconfig.json',plugins:[{name:'fixture',setup(builder){builder.onResolve({filter:/.*/},args=>args.path in stubs?{path:args.path,namespace:'fixture'}:undefined);builder.onLoad({filter:/.*/,namespace:'fixture'},args=>({contents:stubs[args.path],loader:'js'}))}}]})
const compiled={exports:{} as {nfl:(req:Request)=>Promise<Response>;nba:(req:Request)=>Promise<Response>;withPublicWorkspace:typeof import('../src/lib/publicWorkspaceScope').withPublicWorkspace}}
new Function('module','exports','require',bundled.outputFiles[0].text)(compiled,compiled.exports,require)
const api=compiled.exports
function reset(){state.denied=0;state.open=true;state.closeDuringRoster=false;state.saved=true;state.clock=true;state.sourceReads=0;state.currentReads=0;state.frozenReads=0;state.requests=[];state.cache.clear();state.frames=[]}
const call=(sport:'nba'|'nfl',query:string)=>api[sport](new Request('https://www.slipsurge.com/'+sport+'?'+query))

test('market scope is bounded, deduplicated and never accepts blank or arbitrary paths',()=>{
 assert.deepEqual(boardShareMarkets('receiving_yards,anytime_td,receiving_yards'),['anytime_td','receiving_yards'])
 for(const raw of [null,'','points,','../private','a'.repeat(81),Array.from({length:49},(_,i)=>'market_'+i).join(',')])assert.equal(boardShareMarkets(raw),null)
})
test('both routes preserve membership denial before reading sources',async()=>{
 for(const sport of ['nba','nfl'] as const){reset();state.denied=403;assert.equal((await call(sport,'game=7&markets=points')).status,403);assert.equal(state.sourceReads,0);assert.equal(state.requests.length,0)}
})
test('NFL batches markets in one source call with canonical earliest cutoff and replay at',async()=>{
 reset();const response=await call('nfl','game=nfl-game&markets=anytime_td,first_td&at=2026-12-02T18:00:00Z')
 assert.equal(response.status,200);assert.equal(state.requests.length,1)
 assert.deepEqual(state.requests[0].slice(1),[['anytime_td','first_td'],'2026-12-04T01:15:00Z','2026-12-02T18:00:00.000Z'])
 assert.deepEqual((await response.json()).series,{anytime_td:{},first_td:{}})
})

test('NFL count/story requests use the same scoped source and exact replay without changing ordinary responses',async()=>{
 reset();const response=await call('nfl','game=nfl-game&markets=anytime_td&counts=1&at=2026-12-02T18:00:00Z')
 assert.equal(response.status,200);assert.deepEqual((await response.json()).pickTotals,{})
 assert.equal(state.requests.length,1);assert.deepEqual(state.requests[0].slice(1),[['anytime_td'],'2026-12-04T01:15:00Z','2026-12-02T18:00:00.000Z'])
 reset();const ordinary=await(await call('nfl','game=nfl-game&markets=anytime_td')).json();assert.equal(ordinary.pickTotals,undefined)
})
test('NFL unknown game, missing cutoff, invalid/future replay fail closed',async()=>{
 reset();assert.equal((await call('nfl','game=other&markets=anytime_td')).status,404)
 state.clock=false;assert.equal((await call('nfl','game=nfl-game&markets=anytime_td')).status,503)
 for(const at of ['invalid','2099-01-01T00:00:00Z'])assert.equal((await call('nfl','game=nfl-game&markets=anytime_td&at='+at)).status,400)
 assert.equal(state.requests.length,0)
})
test('NBA batches selected markets through one shared source read and keeps unpriced roster members',async()=>{
 reset();state.frames=[{captured_at:'2026-12-03T17:00:00Z',snapshot:{gameId:7,complete:true,normalizationVersion:'nba-public-v5',rows:[{playerId:7,market:'points',picks:20},{playerId:8,market:'points',picks:80},{playerId:7,market:'assists',picks:60}]}}]
 const response=await call('nba','game=7&markets=points,assists');assert.equal(response.status,200)
 const result=await response.json();assert.equal(result.series.points['7'].current.team.value,.2);assert.equal(result.series.points['7'].current.category.value,.25)
 await call('nba','game=7&markets=points');assert.equal(state.sourceReads,1);assert.equal(state.currentReads,1)
})
test('NBA after kickoff uses only the full frozen roster; missing archive never invokes a current roster',async()=>{
 reset();state.open=false;assert.equal((await call('nba','game=7&markets=points')).status,200)
 assert.equal(state.frozenReads,1);assert.equal(state.currentReads,0)
 reset();state.open=false;state.saved=false;assert.equal((await call('nba','game=7&markets=points')).status,503);assert.equal(state.currentReads,0)
 reset();state.closeDuringRoster=true;assert.equal((await call('nba','game=7&markets=points')).status,503);assert.equal(state.cache.size,0)
 assert.equal((await call('nba','game=7&markets=points')).status,200);assert.equal(state.frozenReads,1)
})
test('NBA Live is a separate source scope and unsupported categories cannot trigger reads',async()=>{
 reset();await call('nba','game=7&markets=points&mode=live');assert.equal((state.requests[0][1]),'live')
 reset();assert.equal((await call('nba','game=7&markets=unknown')).status,400);assert.equal(state.sourceReads,0)
})
test('one-game guest scope constrains both added readers before source access',async()=>{
 reset();const nba=await api.withPublicWorkspace({sport:'nba',game:'8',date:'2026-12-03'},()=>call('nba','game=7&markets=points'))
 assert.equal(nba.status,404);assert.equal(state.sourceReads,0)
 const nfl=await api.withPublicWorkspace({sport:'nfl',game:'other',date:'2026-12-03'},()=>call('nfl','game=nfl-game&markets=anytime_td'))
 assert.equal(nfl.status,404);assert.equal(state.requests.length,0)
 for(const sport of ['nba','nfl'] as const){const resource=sport==='nba'?'/the-paint/public-shares':'/the-sideline/public-shares';assert.ok(publicWorkspaceRequest(sport,{game:'7',date:'2026-12-03'},new URLSearchParams({resource,game:'7',markets:'points'})));assert.equal(publicWorkspaceRequest(sport,{game:'7',date:'2026-12-03'},new URLSearchParams({resource,game:'8',markets:'points'})),null)}
})
test('local illustrative source includes valid zero, unavailable and current-only states without false opening',()=>{
 const people=Array.from({length:6},(_,i)=>({key:String(i),team:i<3?'A':'B'})),result=reviewPublicShares('fixture',people,['points'],'2026-12-03T18:00:00Z').points
 assert.equal(result['3'].current.team?.value,0)
 assert.equal(result['4'].opening,null)
 assert.equal(result['5'],undefined)
})

test('NBA optional pick totals cover every captured market in the same source read and frozen phase',async()=>{
 reset();state.open=false
 const capture=(at:string,points:number,rebounds:number,opening=false)=>({captured_at:at,opening,snapshot:{gameId:7,complete:true,normalizationVersion:'nba-public-v5',rows:[{playerId:7,market:'points',picks:points},{playerId:7,market:'rebounds',picks:rebounds}]}})
 state.frames=[capture('2026-12-03T17:00:00Z',10,20,true),capture('2026-12-03T18:00:00Z',25,15),capture('2026-12-03T19:00:00Z',999,999)]
 const response=await call('nba','game=7&markets=rebounds&counts=1');assert.equal(response.status,200)
 const result=await response.json();assert.deepEqual(Object.keys(result.series),['rebounds'])
 assert.deepEqual(result.pickTotals['7'].map((row:{market:string;current:{count:number};opening:{count:number}})=>[row.market,row.opening.count,row.current.count]),[['points',10,25],['rebounds',20,15]])
 assert.equal(state.sourceReads,1);assert.equal(state.currentReads,0);assert.equal(state.frozenReads,1)
 const ordinary=await(await call('nba','game=7&markets=rebounds')).json();assert.equal(ordinary.pickTotals,undefined);assert.equal(state.sourceReads,1)
})
