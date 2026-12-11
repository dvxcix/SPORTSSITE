import assert from 'node:assert/strict'
import test from 'node:test'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { build } from 'esbuild'

const row={user_id:'member',provider_status:'pending',provider_profile_id:null as string|null}
const db={from(){
 let patch:Record<string,unknown>|null=null;const filters:Array<[string,unknown]>=[]
 const result=()=>{const match=filters.every(([k,v])=>row[k as keyof typeof row]===v);if(patch&&match)Object.assign(row,patch);return {data:match?{...row}:null,error:null}}
 const q={select(){return q},update(v:Record<string,unknown>){patch=v;return q},eq(k:string,v:unknown){filters.push([k,v]);return q},async single(){return result()},async maybeSingle(){return result()},then(done:(v:unknown)=>unknown){return Promise.resolve(result()).then(done)}};return q
}}
Object.assign(globalThis,{voltProfileFixture:db})
const built=await build({stdin:{contents:"export {registerVoltProviderProfile} from './src/lib/volt/profile'",loader:'ts',resolveDir:resolve('.')},bundle:true,write:false,platform:'node',format:'cjs',tsconfig:'tsconfig.json',plugins:[{name:'database-fixture',setup(b){b.onResolve({filter:/^(server-only|@\/lib\/supabase\/admin)$/},a=>({path:a.path,namespace:'stub'}));b.onLoad({filter:/.*/,namespace:'stub'},a=>({contents:a.path==='server-only'?'':'export const createAdminClient=()=>globalThis.voltProfileFixture',loader:'js'}))}}]})
const target={exports:{} as {registerVoltProviderProfile:(id:string,f:typeof fetch)=>Promise<string>}}
new Function('module','exports','require','process',built.outputFiles[0].text)(target,target.exports,createRequire(import.meta.url),{env:{ANTHROPIC_API_KEY:'synthetic-test-key'}})
const reset=()=>{row.provider_status='pending';row.provider_profile_id=null}

test('concurrent registration creates one opaque provider customer and reuses the saved profile',async()=>{
 reset();let posts=0
 const fetcher=(async(_url,init)=>{posts++;const body=JSON.parse(String(init?.body));assert.equal(body.access_type,'application');assert.match(body.external_user_details.reference_id,/^[a-f0-9]{64}$/);assert.doesNotMatch(JSON.stringify(body),/"member"|email|display_name/);await new Promise(r=>setTimeout(r,5));return Response.json({id:'uprof_test123'})}) as typeof fetch
 const result=await Promise.allSettled([target.exports.registerVoltProviderProfile('member',fetcher),target.exports.registerVoltProviderProfile('member',fetcher)])
 assert.equal(posts,1);assert.equal(result.filter(r=>r.status==='fulfilled').length,1);assert.equal(row.provider_status,'ready');assert.equal(await target.exports.registerVoltProviderProfile('member',fetcher),'uprof_test123');assert.equal(posts,1)
})
test('an unknown creation outcome is quarantined instead of silently creating another customer',async()=>{
 reset();let posts=0;const fetcher=(async()=>{posts++;throw Error('connection lost')}) as typeof fetch
 await assert.rejects(target.exports.registerVoltProviderProfile('member',fetcher),/connection lost/);assert.equal(row.provider_status,'review')
 await assert.rejects(target.exports.registerVoltProviderProfile('member',fetcher),/needs review/);assert.equal(posts,1)
})
test('a provider permission failure cannot be displayed as a connected profile',async()=>{
 reset();await assert.rejects(target.exports.registerVoltProviderProfile('member',(async()=>new Response('',{status:403})) as typeof fetch),/developer credential/)
 assert.equal(row.provider_profile_id,null);assert.equal(row.provider_status,'review')
})
