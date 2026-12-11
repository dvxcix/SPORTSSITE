import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {randomUUID} from 'node:crypto'
import ts from 'typescript'
import {NbaPikkitStartupError,openNbaPikkitStartup,nbaPikkitStartupKind} from '../src/lib/nbaPikkitStartup.ts'

test('one verified closed startup gets one ordinary resume after the context sync gap, without parallel opens',async()=>{
 const calls:string[]=[],identity='same-saved-context',failure=new NbaPikkitStartupError('connection',true,'connection')
 let attempts=0,active=false
 const result=await openNbaPikkitStartup({
  open:async()=>{assert.equal(active,false);active=true;calls.push('open:'+identity);attempts++;if(attempts===1){active=false;throw failure}return{identity}},
  pause:async()=>{assert.equal(active,false);calls.push('sync-gap')},canRetry:()=>true,
  onRetry:error=>{assert.equal(error,failure);calls.push('verified-closed')},
 })
 assert.deepEqual(calls,['open:'+identity,'verified-closed','sync-gap','open:'+identity]);assert.equal(result.identity,identity)
})

test('unknown creates/releases, budgets, usage stops and exhausted deadlines never retry',async()=>{
 for(const [failure,time] of [[new Error('uncertain create'),true],[new NbaPikkitStartupError('connection',false,'connection'),true],[new NbaPikkitStartupError('connection',true,'usage-stop'),true],[new NbaPikkitStartupError('context',true,'context-unavailable'),false]] as const){
  let opens=0
  await assert.rejects(openNbaPikkitStartup({open:async()=>{opens++;throw failure},pause:async()=>assert.fail('unexpected wait'),canRetry:()=>time,onRetry:()=>assert.fail('unexpected retry')}),error=>error===failure)
  assert.equal(opens,1)
 }
})

test('a second startup failure ends the bounded attempt and tip crossing during sync prevents a new session',async()=>{
 const failure=new NbaPikkitStartupError('page',true,'setup');let opens=0,retries=0,time=true
 await assert.rejects(openNbaPikkitStartup({open:async()=>{opens++;throw failure},pause:async()=>{},canRetry:()=>true,onRetry:()=>{retries++}}),error=>error===failure)
 assert.equal(opens,2);assert.equal(retries,1)
 opens=0
 await assert.rejects(openNbaPikkitStartup({open:async()=>{opens++;throw failure},pause:async()=>{time=false},canRetry:()=>time,onRetry:()=>{}}),error=>error===failure)
 assert.equal(opens,1)
})

test('startup diagnostics contain only fixed categories',()=>{
 assert.equal(nbaPikkitStartupKind(new Error('WebSocket failure with private URL'),'connection'),'connection')
 assert.equal(nbaPikkitStartupKind(new Error('Timeout'),'page'),'timeout')
 assert.equal(nbaPikkitStartupKind(new Error('private context detail'),'context'),'context-unavailable')
 assert.equal(nbaPikkitStartupKind(new Error('usage limit'),'page'),'usage-stop')
 const error=new NbaPikkitStartupError('context',false,'context-unavailable')
 assert.doesNotMatch(error.message,/private|https|token/)
})

test('pipeline receipts retain startup recovery on successful, failed and budget-deferred captures',async()=>{
 const writes:Record<string,any>[]=[]
 const q:any={update:(patch:Record<string,any>)=>{writes.push(patch);return q},eq:()=>q,lt:async()=>({error:null}),insert:async()=>({error:null}),then:(resolve:(value:unknown)=>unknown)=>Promise.resolve(resolve({error:null}))}
 const imports:Record<string,unknown>={'node:crypto':{randomUUID},'@/lib/supabase/admin':{createAdminClient:()=>({from:()=>q})},'@/lib/cron-auth':{isCronRequestAuthorized:()=>true},'@/lib/safeApiError':{safeErrorMetadata:()=>({})},'@/lib/mlbOffseason':{isMlbCronPaused:()=>false},'@/lib/whopReconcileHealth':{whopReconciliationMetadata:()=>({})}}
 const code=ts.transpileModule(await readFile(new URL('../src/lib/pipelineHealth.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
 const fixture={exports:{} as {withPipelineHealth:(name:string,handler:()=>Promise<Response>)=>(request:Request)=>Promise<Response>}}
 new Function('require','module','exports',code)((name:string)=>{assert.ok(name in imports,name);return imports[name]},fixture,fixture.exports)
 for(const status of [200,503,425]){
  const startupRecovery={phase:'connection',kind:'connection',retried:true}
  const handler=fixture.exports.withPipelineHealth('poll-pikkit-nba-picks',async()=>Response.json({results:[],startupRecovery,startupClosedSessions:1,browserSessions:2},{status}))
  await handler(new Request('https://fixture.test/api/cron/poll-pikkit-nba-picks'))
  const recorded=writes.findLast(row=>row.http_status===status)!
  assert.deepEqual(recorded.details.startupRecovery,startupRecovery)
  assert.equal(recorded.details.startupClosedSessions,1);assert.equal(recorded.details.browserSessions,2)
 }
})
