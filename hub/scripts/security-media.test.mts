import assert from 'node:assert/strict'
import test from 'node:test'
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { build } from 'esbuild'
import sharp from 'sharp'
import { PGlite } from '@electric-sql/pglite'
import { validateUploadImage } from '../src/lib/uploadImage'

const require = createRequire(import.meta.url)
async function load(entry: string, stubs: Record<string,string> = {}) {
 const bundle=await build({entryPoints:[entry],bundle:true,write:false,platform:'node',format:'cjs',external:['sharp'],plugins:[{name:'security-fixture',setup(p){p.onResolve({filter:/.*/},a=>Object.hasOwn(stubs,a.path)?{path:a.path,namespace:'stub'}:undefined);p.onLoad({filter:/.*/,namespace:'stub'},a=>({contents:stubs[a.path]}))}}]})
 const m={exports:{} as any};new Function('require','module','exports',bundle.outputFiles[0].text)(require,m,m.exports);return m.exports
}
const state={signed:true,role:'admin',assurance:{currentLevel:'aal2',nextLevel:'aal2'} as any,error:null as any,reads:[] as string[],rows:[] as unknown[],queryError:null as unknown}
const client={auth:{getUser:async()=>({data:{user:state.signed?{id:'owner'}:null}}),mfa:{getAuthenticatorAssuranceLevel:async()=>({data:state.assurance,error:state.error})}},from(table:string){state.reads.push(table);return {select(){return this},eq(){return this},contains(){return this},single:async()=>({data:{account_type:state.role}}),limit:async()=>({data:state.rows,error:state.queryError})}}}
Object.assign(globalThis,{securityClient:client})
const base={'server-only':'','next/server':'export const NextResponse=Response;','./supabase/server':'export const createClient=async()=>globalThis.securityClient;','./supabase/adminDecisionActor':'export const adminDecisionActor=async()=>({error:Response.json({}, {status:403})});'}
const actor=await load('src/lib/discordAdminActor.ts',base)
const creators=await load('src/lib/creatorAdminAuth.ts',{...base,'./supabase/admin':'export const createAdminClient=()=>({});'})
const attachments=await load('src/lib/attachments.ts',{'server-only':''})

test('admin cookies require fresh role and available MFA assurance',async()=>{
 const req=new Request('https://fixture.invalid/api/admin/discord/config')
 state.signed=false;assert.equal((await actor.discordAdminActor(req)).error.status,401)
 state.signed=true;state.role='member';assert.equal((await actor.discordAdminActor(req)).error.status,403)
 state.role='admin';state.assurance={currentLevel:'aal1',nextLevel:'aal2'};assert.equal((await actor.discordAdminActor(req)).error.status,403)
 state.assurance={currentLevel:'aal2',nextLevel:'aal2'};assert.equal((await actor.discordAdminActor(req)).id,'owner')
 state.assurance=null;assert.equal((await actor.discordAdminActor(req)).error.status,503);assert.equal((await creators.creatorAdminAuth()).status,503)
 state.assurance={currentLevel:'aal2',nextLevel:'aal2'};state.error=new Error('outage');assert.equal((await actor.discordAdminActor(req)).error.status,503)
 state.error=null;assert.equal((await actor.discordAdminActor(new Request(req.url,{headers:{authorization:'Bearer invalid'}}))).error.status,403)
})
test('attachment authorization uses current row access and the original author',async()=>{
 const asset={id:'asset',user_id:'owner',kind:'messages',storage_path:'messages/owner/a.jpg',content_type:'image/jpeg',url:'https://www.slipsurge.com/api/attachments/owner/a.jpg'}
 state.rows=[];state.reads=[];assert.equal(await attachments.canReadAttachment(client,'owner',asset),true);assert.equal(state.reads.length,0)
 state.queryError=new Error('Anonymous message helper denied');assert.equal(await attachments.canReadAttachment(client,null,asset),false);assert.equal(state.reads.length,0);state.queryError=null
 assert.equal(await attachments.canReadAttachment(client,'stranger',asset),false);assert.deepEqual(state.reads,['messages','group_messages'])
 state.rows=[{id:'visible-message'}];assert.equal(await attachments.canReadAttachment(client,'recipient',asset),true)
 state.rows=[];assert.equal(await attachments.canReadAttachment(client,'removed-member',asset),false)
 state.queryError=new Error('RLS outage');await assert.rejects(attachments.canReadAttachment(client,'recipient',asset));state.queryError=null
 assert.equal(await attachments.canReadAttachment(client,null,{...asset,kind:'posts'}),false)
 state.rows=[{id:'public-post'}];assert.equal(await attachments.canReadAttachment(client,null,{...asset,kind:'posts'}),true)
})
test('image decoder rejects SVG, forged MIME, corrupt bytes and excessive decoded dimensions',async()=>{
 const svg=Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><script>alert(1)</script></svg>')
 await assert.rejects(validateUploadImage(svg,'image/png',8*1024*1024))
 await assert.rejects(validateUploadImage(Buffer.from('not an image'),'image/png',8*1024*1024))
 const png=await sharp({create:{width:12,height:12,channels:4,background:'#B4FF4D'}}).png().toBuffer()
 await assert.rejects(validateUploadImage(png,'image/jpeg',8*1024*1024))
 const result=await validateUploadImage(Buffer.concat([png,Buffer.from('<script>trailer</script>')]),'image/png',8*1024*1024)
 assert.equal(result.contentType,'image/png');assert.equal(result.buffer.includes(Buffer.from('<script>')),false)
 assert.equal((await sharp(result.buffer).metadata()).width,12)
 const huge=await sharp({create:{width:12001,height:1,channels:3,background:'#fff'}}).png().toBuffer()
 await assert.rejects(validateUploadImage(huge,'image/png',8*1024*1024))
 await assert.rejects(validateUploadImage(png,'image/png',1))
})
test('valid animated images retain their frames after safe re-encoding',async()=>{
 const pixels=Buffer.concat([Buffer.alloc(4*4*3,40),Buffer.alloc(4*4*3,220)])
 const gif=await sharp(pixels,{raw:{width:4,height:8,channels:3,pageHeight:4}}).gif({delay:[100,100]}).toBuffer()
 const result=await validateUploadImage(gif,'image/gif',8*1024*1024)
 assert.equal(result.contentType,'image/webp');assert.ok((await sharp(result.buffer,{animated:true}).metadata()).pages!>=2)
})
test('database enforces private registry, direct-write closure, guarded rewrite and safe forwarding',async()=>{
 const db=new PGlite()
 try{
 await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create schema storage;create schema private;
 create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.user',true),'')::uuid $$;
 create table public.users(id uuid primary key);create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 create table storage.objects(id uuid,bucket_id text,name text,metadata jsonb);alter table storage.objects enable row level security;
 create policy media_own_folder_insert on storage.objects for insert to authenticated with check(true);
 create policy media_own_folder_update on storage.objects for update to authenticated using(true);
 create table public.messages(id uuid primary key,sender_id uuid,dm_recipient_id uuid,media_urls text[],forwarded_from_id uuid,is_deleted boolean default false);
 create table public.group_messages(id uuid,sender_id uuid,media_urls text[]);create table public.posts(id uuid,author_id uuid,media_urls text[]);create table public.stories(id uuid,author_id uuid,media_url text);
 create function private.can_access_message(message_id uuid,user_id uuid) returns boolean language sql as $$select exists(select 1 from public.messages where id=message_id and (sender_id=user_id or dm_recipient_id=user_id))$$;`)
 await db.exec(readFileSync('supabase/migrations/20261211163556_secure_media_attachments.sql','utf8'))
 const privileges=await db.query<{can_read:boolean,can_write:boolean}>("select has_table_privilege('authenticated','public.media_attachments','SELECT') can_read, has_function_privilege('authenticated','public.migrate_media_attachment_references(uuid,text)','EXECUTE') can_write")
 assert.deepEqual(privileges.rows[0],{can_read:false,can_write:false})
 assert.equal((await db.query<{public:boolean}>("select public from storage.buckets where id='private-attachments'")).rows[0].public,false)
 assert.equal((await db.query("select * from pg_policies where policyname in ('media_own_folder_insert','media_own_folder_update')")).rows.length,0)
 await db.exec("grant usage on schema storage to authenticated; grant insert,select,update on storage.objects to authenticated; create policy fixture_allow_all on storage.objects for all to authenticated using(true) with check(true); set role authenticated;")
 await assert.rejects(db.exec("insert into storage.objects values(gen_random_uuid(),'media','avatars/forged.png','{}')"))
 await assert.rejects(db.exec("insert into storage.objects values(gen_random_uuid(),'private-attachments','messages/forged.png','{}')"))
 await db.exec('reset role')
 const owner='11111111-1111-4111-8111-111111111111',recipient='22222222-2222-4222-8222-222222222222',asset='33333333-3333-4333-8333-333333333333',source='44444444-4444-4444-8444-444444444444'
 await db.query('insert into public.users values ($1),($2)',[owner,recipient])
 const url='https://www.slipsurge.com/api/attachments/'+owner+'/'+asset+'.jpg'
 await db.query("insert into public.media_attachments(id,user_id,kind,storage_path,content_type,url) values ($1,$2,'messages','messages/owner/a.jpg','image/jpeg',$3)",[asset,owner,url])
 await db.query('insert into public.messages(id,sender_id,dm_recipient_id,media_urls) values ($1,$2,$3,$4)',[source,owner,recipient,[url]])
 await db.query("select set_config('test.user',$1,false)",[recipient])
 await db.query('insert into public.messages(id,sender_id,dm_recipient_id,media_urls,forwarded_from_id) values(gen_random_uuid(),$1,$2,$3,$4)',[recipient,owner,[url],source])
 const cloned=await db.query<{user_id:string,url:string}>("select user_id,url from public.media_attachments where user_id=$1",[recipient])
 assert.equal(cloned.rows.length,1);assert.notEqual(cloned.rows[0].url,url)
 await assert.rejects(db.query('insert into public.messages(id,sender_id,media_urls,forwarded_from_id) values(gen_random_uuid(),$1,$2,$3)',[recipient,['https://other.invalid/private.jpg'],source]))
 await assert.rejects(db.query('select public.migrate_media_attachment_references($1,$2)',[asset,'https://evil.invalid/image']))
 }finally{await db.close()}
})
