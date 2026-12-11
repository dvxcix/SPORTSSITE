import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import ts from 'typescript'
import {nbaPublicMovementCoverage,publicPickCoverage,type PublicPickHealthRow} from '../src/lib/publicPickCoverage.ts'

test('watchdog schedules a real second observation while preserving NFL, clock, started and safe launch gates',()=>{
 const now=Date.parse('2027-12-15T00:36:00Z'),target=now-60_000
 const health:PublicPickHealthRow={sport:'nba',game_id:'4321',game_date:'2027-12-14',scheduled_at:'2027-12-15T01:00:00Z',cutoff_at:'2027-12-15T01:00:00Z',observed_at:'2027-12-15T00:20:00Z',started:false}
 const row=publicPickCoverage([health],now)[0]
 assert.equal(row.status,'current')
 const due=nbaPublicMovementCoverage(row,target,now)
 assert.equal(due.status,'stale');assert.equal(due.recoverable,true);assert.equal(due.overdue,true)
 assert.equal(due.targetAt,new Date(target).toISOString())
 for(const status of ['started','clock-unavailable','cutoff-conflict'] as const)assert.equal(nbaPublicMovementCoverage({...row,status},target,now).status,status)
 assert.equal(nbaPublicMovementCoverage({...row,sport:'nfl'},target,now).status,'current')
 assert.equal(nbaPublicMovementCoverage(row,now+1,now).status,'current')
 assert.equal(nbaPublicMovementCoverage(row,undefined,now).status,'current')
 assert.equal(nbaPublicMovementCoverage({...row,observedAt:new Date(now).toISOString()},target,now).status,'current')
 assert.equal(nbaPublicMovementCoverage(row,target,Date.parse(health.cutoff_at!)-300_000).recoverable,false)
})

test('movement progress uses one bounded service RPC and rejects ambiguous or invalid ledger responses',async()=>{
 let rows:unknown[]=[{game_id:4321,checkpoint_at:new Date(Date.now()-1000).toISOString()}],error:unknown=null,calls=0
 const admin={rpc:(name:string,args:unknown)=>{
  assert.equal(name,'nba_public_movement_checkpoints');assert.deepEqual(args,{p_game_ids:[4321]});calls++
  return{abortSignal:async(signal:AbortSignal)=>{assert.ok(signal instanceof AbortSignal);return{data:rows,error}}}
 }}
 const imports:Record<string,unknown>={'server-only':{},'./supabase/admin':{createAdminClient:()=>admin}}
 const code=ts.transpileModule(await readFile(new URL('../src/lib/nbaPublicMovementData.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
 const fixture={exports:{} as {readNbaPublicMovementCheckpoints:(ids:number[])=>Promise<Map<number,number>>}}
 new Function('require','module','exports',code)((name:string)=>{assert.ok(name in imports,name);return imports[name]},fixture,fixture.exports)
 const read=fixture.exports.readNbaPublicMovementCheckpoints
 assert.equal((await read([4321,4321])).size,1);assert.equal(calls,1)
 rows=[{game_id:4321,checkpoint_at:null}];assert.equal((await read([4321])).size,0)
 rows=[{game_id:4321,checkpoint_at:new Date(Date.now()+60_000).toISOString()}];assert.equal((await read([4321])).size,0)
 for(const invalid of [[],[{game_id:4321,checkpoint_at:'bad'}],[{game_id:999,checkpoint_at:null}],[{game_id:4321,checkpoint_at:null},{game_id:4321,checkpoint_at:null}]]){
  rows=invalid;await assert.rejects(read([4321]),/movement evidence/)
 }
 error={message:'fixture'};await assert.rejects(read([4321]),/movement evidence/)
 await assert.rejects(read([NaN]),/scope/)
 await assert.rejects(read(Array.from({length:101},(_,index)=>index+1)),/scope/)
})
