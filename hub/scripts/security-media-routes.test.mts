import assert from 'node:assert/strict'
import test from 'node:test'
import { createRequire } from 'node:module'
import { build } from 'esbuild'
import sharp from 'sharp'
const owner='11111111-1111-4111-8111-111111111111',id='22222222-2222-4222-8222-222222222222'
const state={user:owner as string|null,visible:false,asset:null as any,role:true,mfa:true,available:true,allowed:true,uploaded:[] as any[],registered:[] as any[],downloaded:0}
const client={auth:{getUser:async()=>({data:{user:state.user?{id:state.user}:null}})},from(table:string){const filters:any[]=[];return {select(){return this},eq(k:string,v:any){filters.push([k,v]);return this},contains(){return this},limit:async()=>({data:state.visible?[{id:'visible'}]:[],error:null}),maybeSingle:async()=>({data:table==='media_attachments'?state.asset:null,error:null}),insert:async(row:any)=>{state.registered.push(row);return {error:null}}}}}
const storage={from(bucket:string){return {upload:async(path:string,body:Buffer,options:any)=>{state.uploaded.push({bucket,path,body,options});return {error:null}},remove:async()=>({error:null}),download:async()=>{state.downloaded++;return {data:new Blob(['safe-image']),error:null}},getPublicUrl:(path:string)=>({data:{publicUrl:'https://fixture.invalid/media/'+path}})}}}
const admin={...client,storage}
Object.assign(globalThis,{mediaRouteFixture:{state,client,admin}})
const stubs:Record<string,string>={'server-only':'','next/server':'export const NextResponse=Response;',
 '@/lib/supabase/server':'export const createClient=async()=>globalThis.mediaRouteFixture.client;',
 '@/lib/supabase/admin':'export const createAdminClient=()=>globalThis.mediaRouteFixture.admin;',
 '@/lib/discordAdminActor':"export const discordAdminActor=async()=>globalThis.mediaRouteFixture.state.role&&globalThis.mediaRouteFixture.state.mfa?{id:'admin'}:{error:Response.json({}, {status:403})};",
 '@/lib/serverRateLimit':'export const consumeServerRateLimit=async()=>({available:globalThis.mediaRouteFixture.state.available,allowed:globalThis.mediaRouteFixture.state.allowed});',
 '@/lib/safeApiError':'export const safeApiError=()=>Response.json({}, {status:503});',
 '@/lib/supabase/ownOnboarding':'export const ownOnboardingComplete=async()=>true;',
 '@/lib/supabase/nativeAccount':'export const requireNativeAccount=async()=>({error:Response.json({}, {status:403})});'}
async function load(path:string){const r=await build({entryPoints:[path],bundle:true,write:false,platform:'node',format:'cjs',external:['sharp'],plugins:[{name:'fixture',setup(p){p.onResolve({filter:/.*/},a=>Object.hasOwn(stubs,a.path)?{path:a.path,namespace:'fixture'}:undefined);p.onLoad({filter:/.*/,namespace:'fixture'},a=>({contents:stubs[a.path]}))}}]});const m={exports:{} as any};new Function('require','module','exports',r.outputFiles[0].text)(createRequire(import.meta.url),m,m.exports);return m.exports}
const upload=await load('src/app/api/upload/route.ts'),read=await load('src/app/api/attachments/[owner]/[file]/route.ts')
const png=await sharp({create:{width:10,height:10,channels:4,background:'#B4FF4D'}}).png().toBuffer()
function request(kind='messages',bytes:Uint8Array=png,type='image/png',expected?:string){const form=new FormData();form.append('file',new Blob([bytes as BlobPart],{type}),'file.png');form.append('kind',kind);if(expected)form.append('expectedUserId',expected);return new Request('https://www.slipsurge.com/api/upload',{method:'POST',body:form})}
test('upload API rejects unsigned, wrong-account, forged-image and weak-admin requests before storage writes',async()=>{
 state.user=null;assert.equal((await upload.POST(request())).status,401);state.user=owner
 assert.equal((await upload.POST(request('messages',png,'image/png','another-account'))).status,409)
 assert.equal((await upload.POST(request('messages',Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>')))).status,400)
 state.mfa=false;assert.equal((await upload.POST(request('badges'))).status,403);state.mfa=true
 state.available=false;assert.equal((await upload.POST(request())).status,503);state.available=true
 state.allowed=false;assert.equal((await upload.POST(request())).status,429);state.allowed=true
 assert.equal(state.uploaded.length,0)
})
test('messages, posts and stories return protected URLs; public identity images still work',async()=>{
 for(const kind of ['messages','posts','stories']){
 const response=await upload.POST(request(kind));assert.equal(response.status,200)
 const body=await response.json();assert.match(body.publicUrl,new RegExp('^https://www.slipsurge.com/api/attachments/'+owner+'/'))
 const stored=state.uploaded.at(-1);assert.equal(stored.bucket,'private-attachments');assert.equal(stored.options.cacheControl,'0');assert.equal(state.registered.at(-1).user_id,owner)
 }
 assert.equal((await upload.POST(request('avatars'))).status,200);assert.equal(state.uploaded.at(-1).bucket,'media')
})
const context=()=>({params:Promise.resolve({owner,file:id+'.jpg'})})
test('attachment API denies strangers, removed members and forged owners without downloading bytes',async()=>{
 state.asset={id,user_id:owner,kind:'messages',storage_path:'messages/owner/a.jpg',content_type:'image/jpeg',url:'https://www.slipsurge.com/api/attachments/'+owner+'/'+id+'.jpg'}
 state.user='33333333-3333-4333-8333-333333333333';state.visible=false
 const req=new Request(state.asset.url)
 assert.equal((await read.GET(req,context())).status,404);assert.equal(state.downloaded,0)
 state.visible=true;let response=await read.GET(req,context());assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'private, no-store');assert.equal(response.headers.get('x-content-type-options'),'nosniff')
 state.visible=false;assert.equal((await read.GET(req,context())).status,404)
 state.user=null;assert.equal((await read.GET(req,context())).status,404)
 state.asset={...state.asset,kind:'posts'};state.visible=true;response=await read.GET(req,context());assert.equal(response.status,200,'anonymous public-post reads retain the post RLS decision')
})

const repairEvents:string[]=[]
const repairState={badCopy:false}
const repairAdmin={
 rpc:async(name:string)=>{repairEvents.push(name);return {data:name==='pending_legacy_media_attachments'?[{path:'posts/'+owner+'/legacy-upload.JPG',content_type:'image/png'}]:null,error:null}},
 from(){return {select(){return this},eq(){return this},maybeSingle:async()=>({data:null,error:null}),insert:async()=>{repairEvents.push('register');return {error:null}}}},
 storage:{from(bucket:string){return {download:async()=>({data:new Blob([bucket==='media'||!repairState.badCopy?png:Buffer.from('bad copy')]),error:null}),upload:async()=>{repairEvents.push('upload');return {error:null}},remove:async()=>{repairEvents.push('remove');return {error:null}}}}}
}
Object.assign(globalThis,{repairAdmin})
const repair=await (async()=>{const original=stubs['@/lib/supabase/admin'];stubs['@/lib/supabase/admin']='export const createAdminClient=()=>globalThis.repairAdmin;';stubs['@/lib/adminAudit']='export const writeAdminAudit=async()=>null;';try{return await load('src/app/api/admin/media-privacy/route.ts')}finally{stubs['@/lib/supabase/admin']=original}})()
test('legacy repair verifies the private copy and rewrites references before removing the public original',async()=>{
 repairState.badCopy=true;repairEvents.length=0
 const req=()=>new Request('https://www.slipsurge.com/api/admin/media-privacy',{method:'POST'})
 assert.equal((await repair.POST(req())).status,503)
 assert.equal(repairEvents.includes('remove'),false);assert.equal(repairEvents.includes('migrate_media_attachment_references'),false)
 repairState.badCopy=false;repairEvents.length=0
 const response=await repair.POST(req());assert.equal(response.status,200);assert.equal((await response.json()).remaining,0)
 assert.ok(repairEvents.indexOf('migrate_media_attachment_references')<repairEvents.indexOf('remove'))
 state.mfa=false;repairEvents.length=0;assert.equal((await repair.POST(req())).status,403);assert.equal(repairEvents.length,0);state.mfa=true
})
