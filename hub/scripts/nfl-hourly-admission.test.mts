import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {PGlite} from '@electric-sql/pglite'
const sql=readFileSync('docs/operations/repair-nfl-public-hourly-admission-20261203.sql','utf8')
const old=readFileSync('supabase/migrations/20261115130600_nfl_pregame_pick_capture_admission.sql','utf8').match(/create function public\.nfl_public_pick_batch_cutoff[\s\S]*?\$scope\$;/)![0]
test('hourly admission requires fresh owned markers, exact hour, unique pregame games and preserves revoked privileges',async()=>{
 const db=new PGlite(),batch='00000000-0000-4000-8000-000000000001',id='00000000-0000-4000-8000-000000000002',stamp='2026-12-03T17:59:59Z',now='2026-12-03T18:00:01Z',tip='2026-12-04T01:15:00Z'
 try{
  await db.exec(`create role anon;create role authenticated;create role service_role;create table nfl_schedule(game_id text primary key,gametime text,kickoff timestamptz);create table nba_source_cache(key text primary key,payload jsonb,fetched_at timestamptz,expires_at timestamptz);create function nfl_research_kickoff(text,timestamptz) returns timestamptz language sql stable as 'select kickoff from public.nfl_schedule where game_id=$1';insert into nfl_schedule values('game','20:15','${tip}');`)
  await db.exec(old);await db.exec('revoke all on function nfl_public_pick_batch_cutoff(uuid,timestamptz) from public,anon,authenticated,service_role')
  const hash=(await db.query<{hash:string}>("select md5(pg_get_functiondef('nfl_public_pick_batch_cutoff(uuid,timestamptz)'::regprocedure)) hash")).rows[0].hash
  // PGlite may format the legacy definition differently from production.
  const reviewed=sql.replace('c1c44494d68d37ff365610800c02fe2c',hash)
  await db.exec('begin;'+reviewed+'commit;')
  const slot='hourly-'+Math.floor(Date.parse(stamp)/3600000),key='nfl:browser:v1:public:game:'+slot+':0'
  async function seed(options:{slot?:string;key?:string;owner?:string;source?:string;at?:string;games?:number;legacy?:boolean}={}){
   await db.exec('delete from nba_source_cache')
   const marker=options.key??(options.legacy?'nfl:browser:v1:public:game:two-hours:0':key),at=options.at??stamp
   await db.query('insert into nba_source_cache values($1,$2,$3,$4)',[marker,JSON.stringify({version:1,gameId:'game',source:options.source??'public',slot:options.slot??slot,attempt:0,reservationId:id}),at,tip])
   await db.query('insert into nba_source_cache values($1,$2,$3,$4)',['nfl:browser:v1:public-batch:'+batch,JSON.stringify({games:Array.from({length:options.games??1},()=>({gameId:'game',key:marker,reservationId:options.owner??id}))}),at,tip])
  }
  const cutoff=async(at=now)=>(await db.query<{cutoff:string|null}>('select nfl_public_pick_batch_cutoff($1,$2)::text cutoff',[batch,at])).rows[0].cutoff
  await seed();assert.equal(Date.parse((await cutoff())!),Date.parse(tip),'A real launch crossing an hour boundary stays valid')
  for(const options of [{slot:'hourly-0'},{owner:batch},{source:'fanduel'},{at:'2026-12-03T17:50:00Z'},{games:2},{games:5}]){await seed(options);assert.equal(await cutoff(),null,JSON.stringify(options))}
  await seed();assert.equal(await cutoff(tip),null,'No admission at kickoff')
  await db.exec("update nfl_schedule set kickoff='2026-12-03T17:59:00Z'");assert.equal(await cutoff(),null,'An earlier real cutoff cannot reopen')
  await db.exec(`update nfl_schedule set kickoff='${tip}'`);await seed({legacy:true});assert.equal(Date.parse((await cutoff())!),Date.parse(tip),'Legacy in-flight captures remain admitted')
  const access=(await db.query<{allowed:boolean}>("select has_function_privilege('authenticated','nfl_public_pick_batch_cutoff(uuid,timestamptz)','execute') allowed")).rows[0]
  assert.equal(access.allowed,false)
  await assert.rejects(db.exec('begin;'+reviewed),/Unexpected NFL public admission baseline/);await db.exec('rollback')
 }finally{await db.close()}
})
