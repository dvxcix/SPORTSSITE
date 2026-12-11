import assert from 'node:assert/strict'
import test from 'node:test'
import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import {build} from 'esbuild'

const fixture={denied:false,foreign:false,fail:false,renews:true,status:'active',queries:[] as Array<[string,string,unknown]>,calls:[] as Array<{path:string;body?:unknown;method?:string}>}
const db={from(table:string){let patch:unknown;const q={select(){return q},eq(k:string,v:unknown){fixture.queries.push([table,k,v]);return q},in(){return q},not(){return q},order(){return q},limit(){return q},update(v:unknown){patch=v;return q},async maybeSingle(){return {data:{membership_id:'mem_owned',offer_key:'plus-v1',grant_id:'owned-grant'},error:null}},async single(){return {data:{whop_account_id:'biz_slipsurge',whop_variant_id:'plan_volt',kind:'monthly'},error:null}},then(done:(v:unknown)=>unknown){assert.deepEqual(patch,{renews:false});return Promise.resolve({error:null}).then(done)}};return q}}
const remote=async(path:string,body?:unknown,_key?:string,method?:string)=>{fixture.calls.push({path,body,method});if(fixture.fail)throw Error('private upstream failure');if(body){assert.equal(method,'PATCH');assert.deepEqual(body,{cancel_at_period_end:true});fixture.renews=false}return {id:'mem_owned',account_id:fixture.foreign?'biz_other':'biz_slipsurge',variant_id:'plan_volt',status:fixture.status,manage_url:'https://whop.com/billing/manage/mber_owned',current_period_end:'2027-01-11T00:00:00Z',cancel_at_period_end:!fixture.renews}}
Object.assign(globalThis,{voltPlanFixture:{fixture,db,remote}})
const built=await build({stdin:{contents:"export {GET,POST} from './src/app/api/volt/plan/route'",loader:'ts',resolveDir:resolve('.')},bundle:true,write:false,platform:'node',format:'cjs',tsconfig:'tsconfig.json',plugins:[{name:'plan-fixture',setup(b){b.onResolve({filter:/^(?:server-only|\.\/commerce|@\/lib\/(?:supabase\/admin|volt\/access|volt\/commerce|serverRateLimit))$/},a=>({path:a.path,namespace:'stub'}));b.onLoad({filter:/.*/,namespace:'stub'},a=>({contents:a.path==='server-only'?'':a.path.includes('supabase')?'export const createAdminClient=()=>globalThis.voltPlanFixture.db':a.path.includes('/access')?'export const requireVoltAdmin=async()=>globalThis.voltPlanFixture.fixture.denied?{error:Response.json({error:"Private pilot"},{status:403})}:{userId:"owner"}':a.path.includes('/commerce')?'export const voltWhop=(...args)=>globalThis.voltPlanFixture.remote(...args)':'export const consumeServerRateLimit=async()=>({available:true,allowed:true})',loader:'js'}))}}]})
const target={exports:{} as {GET:(r:Request)=>Promise<Response>;POST:(r:Request)=>Promise<Response>}}
new Function('module','exports','require',built.outputFiles[0].text)(target,target.exports,createRequire(import.meta.url))
const reset=()=>{fixture.denied=false;fixture.foreign=false;fixture.fail=false;fixture.renews=true;fixture.queries=[];fixture.calls=[]}
const req=()=>new Request('https://www.slipsurge.com/api/volt/plan',{method:'POST',body:JSON.stringify({action:'stop_renewal',membershipId:'mem_someone_else'})})
test('plan management stays private and never uses a browser-provided membership identity',async()=>{
 reset();fixture.denied=true;assert.equal((await target.exports.POST(req())).status,403);assert.equal(fixture.calls.length,0)
 fixture.denied=false;const response=await target.exports.GET(new Request('https://www.slipsurge.com/api/volt/plan'));assert.equal(response.status,200);assert.deepEqual(await response.json(),{status:'active',renews:true,endsAt:'2027-01-11T00:00:00Z',manageUrl:'https://whop.com/billing/manage/mber_owned'})
 assert.ok(fixture.queries.some(q=>q[0]==='volt_purchases'&&q[1]==='user_id'&&q[2]==='owner'))
})
test('stopping renewal preserves paid access and retries without another provider mutation',async()=>{
 reset();assert.equal((await target.exports.POST(req())).status,200)
 assert.equal(fixture.calls.filter(c=>c.body).length,1);assert.ok(fixture.calls.every(c=>c.path==='/memberships/mem_owned'))
 assert.ok(fixture.queries.some(q=>q[0]==='volt_credit_buckets'&&q[1]==='user_id'&&q[2]==='owner'))
 assert.equal((await target.exports.POST(req())).status,200);assert.equal(fixture.calls.filter(c=>c.body).length,1)
})
test('foreign provider scope or outage cannot claim that cancellation succeeded',async()=>{
 for(const field of ['foreign','fail'] as const){reset();fixture[field]=true;const r=await target.exports.POST(req());assert.equal(r.status,503);assert.equal(fixture.calls.filter(c=>c.body).length,0);assert.doesNotMatch(JSON.stringify(await r.json()),/private upstream|biz_other/)}
})

test('past-due plan management remains available without exposing an arbitrary return URL',async()=>{reset();fixture.status='past_due';const response=await target.exports.GET(new Request('https://www.slipsurge.com/api/volt/plan'));const plan=await response.json();assert.equal(response.status,200);assert.equal(plan.renews,true);assert.equal(plan.manageUrl,'https://whop.com/billing/manage/mber_owned');assert.equal((await target.exports.POST(req())).status,200);fixture.status='active'})
