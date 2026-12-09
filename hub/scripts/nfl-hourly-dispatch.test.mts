import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import ts from 'typescript'
import * as policy from '../src/lib/nflBrowserCapturePolicy'
const code=ts.transpileModule(readFileSync('src/app/api/cron/poll-pikkit-nfl-picks/route.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
function fixture(mode:'ok'|'denied'|'uncertain'='ok'){
 const kickoff=Date.now()+4*3600000,observed=new Map<string,number>(),claims=new Map<string,Array<{attempt:0|1;at:number}>>()
 const date=new Date().toLocaleDateString('en-CA',{timeZone:'America/New_York'})
 const games=Array.from({length:6},(_,i)=>({gameId:'game'+i,gameDate:date,gameTime:'23:59'}))
 let requested:string[]=[],calls=0,released=0
 const mocks:Record<string,unknown>={
  'next/server':{NextResponse:{json:Response.json}},'@/lib/pipelineHealth':{withPipelineHealth:(_:string,fn:unknown)=>fn},
  '@/lib/cron-auth':{requireBrowserbaseCronAuth:()=>null},'@/lib/platform':{PLATFORM_URL:'https://fixture.test'},
  '@/lib/supabase/admin':{createAdminClient:()=>({})},'@/lib/nflNov8BrowserRecovery':{nextNflRecoveryBatch:async()=>null},
  '@/lib/nflPikkitSchedule':{getUpcomingNflPikkitGames:async()=>games},'@/lib/browserbaseRefresh':{easternKickoff:()=>new Date(kickoff)},
  '@/lib/nflBrowserCapturePolicy':policy,
  '@/lib/nflBrowserCaptureControls':{
   getNflBrowserScope:async(_:unknown,source:string,g:{gameId:string})=>({gameId:g.gameId,kickoff,observed:observed.get(g.gameId)??Date.now()-3600000}),
   readNflBrowserAttempts:async()=>claims,
   reserveNflBrowserAttempt:async(_:unknown,source:string,scope:{gameId:string;observed:number},now:number)=>{
    const slot=policy.nflPublicBrowserSlot(now),key=scope.gameId+':'+slot,decision=policy.nflPublicBrowserDecision(kickoff,scope.observed,claims.get(key)??[],now)
    if(!decision.due)return null
    claims.set(key,[...(claims.get(key)??[]),{attempt:decision.attempt!,at:now}]);return{key,fetchedAt:new Date(now).toISOString(),reservationId:'owned'}
   },
   reserveNflPublicLateRefresh:async(_:unknown,scope:{gameId:string;observed:number},now:number)=>{
    const slot=policy.nflPublicBrowserSlot(now),key=scope.gameId+':'+slot,prior=claims.get(key)??[]
    if(!prior.length||prior.some(item=>item.attempt===1))return null
    claims.set(key,[...prior,{attempt:1,at:now}]);return{key,fetchedAt:new Date(now).toISOString(),reservationId:'owned'}
   },
   registerNflBrowserBatch:async(_:unknown,source:string,ids:string[])=>{requested=ids;return'owned-batch'},
   releaseNflBrowserAttempt:async(_:unknown,row:{key:string})=>{claims.delete(row.key);released++;return true},recordNflPublicSourceEmpty:async()=>{},
  },
 }
 const module={exports:{} as {GET:(r:Request)=>Promise<Response>}}
 new Function('require','module','exports',code)((id:string)=>{assert.ok(id in mocks,id);return mocks[id]},module,module.exports)
 const fetcher=async()=>{
  calls++
  if(mode==='denied')return Response.json({error:'NFL browser capture deferred',reason:'context-busy',browserSessions:0},{status:423})
  if(mode==='uncertain')throw Error('unknown dispatch result')
  for(const id of requested)observed.set(id,Date.now())
  return Response.json({browserSessions:1,results:requested.map(gameId=>({gameId,marketCount:26}))})
 }
 return{run:(manual=false,search='')=>module.exports.GET(new Request('https://fixture.test/poll'+search,{headers:manual?{'X-SlipSurge-Trigger':'manual-retry'}:{}})),fetcher,claims,get calls(){return calls},get released(){return released}}
}

test('only an authenticated manual trigger routes cooling-down games through verified admin retry admission',async()=>{
 const before=globalThis.fetch,f=fixture(),now=Date.now(),slot=policy.nflPublicBrowserSlot(now)
 for(let i=0;i<6;i++)f.claims.set(`game${i}:${slot}`,[{attempt:0,at:now-120000}])
 globalThis.fetch=f.fetcher
 try{
  assert.equal((await f.run()).status,425);assert.equal(f.calls,0)
  const first=await(await f.run(true)).json();assert.equal(first.succeeded,4)
  const second=await(await f.run(true)).json();assert.equal(second.succeeded,2)
  assert.ok([...f.claims.values()].every(claims=>claims.length===2&&claims[1].attempt===1))
  assert.equal((await(await f.run(true)).json()).attempted,0);assert.equal(f.calls,2)
 }finally{globalThis.fetch=before}
})
test('hourly dispatcher drains a six-game slate in bounded batches and skips games already observed this hour',async()=>{
 const before=globalThis.fetch,f=fixture();globalThis.fetch=f.fetcher
 try{const first=await(await f.run()).json();assert.equal(first.succeeded,4);const second=await(await f.run()).json();assert.equal(second.succeeded,2);const third=await(await f.run()).json();assert.equal(third.attempted,0);assert.equal(f.calls,2);assert.equal(f.claims.size,6)}finally{globalThis.fetch=before}
})

test('watchdog selection captures only its exact bounded NFL games and rejects ambiguous input',async()=>{
 const before=globalThis.fetch,f=fixture();globalThis.fetch=f.fetcher
 try{
  const selected=await(await f.run(false,'?games=game4,game5')).json()
  assert.deepEqual(selected.results.map((result:{gameId:string})=>result.gameId),['game4','game5'])
  for(const query of ['?games=game1,game1','?games=game0,game1,game2,game3,game4','?games=bad%2Fid','?games='])assert.equal((await f.run(false,query)).status,400)
  assert.equal(f.calls,1)
 }finally{globalThis.fetch=before}
})
test('verified no-create releases only owned hour claims; uncertainty retains them without launching again',async()=>{
 const before=globalThis.fetch
 try{
  const denied=fixture('denied');globalThis.fetch=denied.fetcher;assert.equal((await denied.run()).status,425);assert.equal(denied.released,4);assert.equal(denied.claims.size,0)
  const uncertain=fixture('uncertain');globalThis.fetch=uncertain.fetcher;assert.equal((await uncertain.run()).status,502);assert.equal(uncertain.released,0);assert.equal(uncertain.claims.size,4)
  await uncertain.run();assert.equal(uncertain.claims.size,6,'Only unvisited games receive a later first attempt')
  const pending=await uncertain.run();assert.equal(pending.status,425);assert.equal((await pending.json()).deferred,6,'A stale, cooling-down slate cannot report a successful refresh')
 }finally{globalThis.fetch=before}
})
