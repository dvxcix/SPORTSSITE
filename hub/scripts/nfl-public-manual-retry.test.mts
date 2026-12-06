import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import ts from 'typescript'
import * as policy from '../src/lib/nflBrowserCapturePolicy'
const code=ts.transpileModule(readFileSync('src/lib/nflBrowserCaptureControls.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
test('admin can expedite only one confirmed empty-source retry; uncertain/running/other-game receipts cannot reopen a launch',async()=>{
 const now=Date.parse('2026-12-06T17:30:00Z'),firstAt=now-120000,gameId='2026_13_SF_NYG',slot=policy.nflPublicBrowserSlot(now)
 const initial={key:policy.nflBrowserReservationKey('public',gameId,slot,0),fetched_at:new Date(firstAt).toISOString(),payload:{version:1,source:'public',gameId,slot,attempt:0,reservationId:'00000000-0000-4000-8000-000000000001'}}
 let claims=[initial],receipts:unknown[]=[],inserts=0
 const admin={from(table:string){let insert:typeof initial|null=null;const q={select(){return q},in(){return q},eq(){return q},gte(column:string){assert.equal(column,'finished_at');return q},order(){return q},limit(){return q},abortSignal(){return q},insert(value:typeof initial){insert=value;return q},async maybeSingle(){inserts++;claims.push(insert!);return{data:{key:insert!.key},error:null}},then(resolve:(value:{data:unknown[];error:null})=>unknown){return Promise.resolve({data:table==='pipeline_runs'?receipts:claims,error:null}).then(resolve)}};return q}}
 const mocks:Record<string,unknown>={'server-only':{},'node:crypto':{randomUUID:()=> '00000000-0000-4000-8000-000000000002'},'./browserbaseRefresh':{easternKickoff:()=>null},'./nflCaptureDispatch':{nflCaptureIsIncomplete:()=>false},'./nflBrowserCapturePolicy':policy}
 const module={exports:{} as {reserveNflPublicLateRefresh:(admin:unknown,scope:unknown,now:number)=>Promise<unknown>}}
 new Function('require','module','exports',code)((id:string)=>{assert.ok(id in mocks,id);return mocks[id]},module,module.exports)
 const scope={gameId,kickoff:Date.parse('2026-12-06T18:00:00Z'),observed:now-3600000}
 const reserve=()=>module.exports.reserveNflPublicLateRefresh(admin,scope,now)
 for(const receipt of [null,{finished_at:null,details:{results:[{gameId,skipped:true,error:'No NFL public-pick markets found'}]}},{finished_at:new Date(now-1).toISOString(),details:{results:[{gameId:'other',skipped:true,error:'No NFL public-pick markets found'}]}},{finished_at:new Date(now-1).toISOString(),details:{results:[{gameId,skipped:true,error:'Unknown dispatch result'}]}}]){receipts=receipt?[receipt]:[];assert.equal(await reserve(),null)}
 receipts=[{finished_at:new Date(now-1).toISOString(),details:{results:[{gameId,skipped:true,error:'No NFL public-pick markets found'}]}}]
 const result=await reserve();assert.ok(result);assert.equal(inserts,1);assert.equal(claims[0].fetched_at,new Date(firstAt).toISOString());assert.equal(claims[1].payload.attempt,1)
 assert.equal(await reserve(),null);assert.equal(inserts,1,'confirmed retry cannot create a third attempt')
 claims=[initial];assert.equal(await module.exports.reserveNflPublicLateRefresh(admin,{...scope,observed:now-1},now),null,'fresh source cannot be recaptured')
 assert.equal(await module.exports.reserveNflPublicLateRefresh(admin,{...scope,kickoff:now},now),null,'kickoff remains closed')
})
