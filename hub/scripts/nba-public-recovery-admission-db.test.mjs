import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {createRequire} from 'node:module'
const require=createRequire(import.meta.url)
const {PGlite}=require(process.env.CUP_PGLITE_PATH??'@electric-sql/pglite')
const sql=await readFile(new URL('../supabase/migrations/20261211181551_nba_public_recovery_admission.sql',import.meta.url),'utf8')
const ddl=sql.match(/CREATE OR REPLACE FUNCTION[\s\S]*?\$function\$;/)[0]
test('database admission honors the same expiring per-game cadence and retains real source/cutoff guards',async()=>{
 const db=new PGlite()
 try{
  await db.exec(`create table nba_games(id bigint primary key,payload jsonb);
   create table nba_odds_phase_games(game_id bigint,tipoff_at timestamptz);
   create table nba_pregame_research(game_id bigint,resource text,version int,tipoff_at timestamptz);
   create table nba_public_captures(game_id bigint,captured_at timestamptz,snapshot jsonb);
   create table nba_source_cache(key text primary key,payload jsonb,expires_at timestamptz);`)
  await db.exec(ddl)
  for(const id of [1,2])await db.query('insert into nba_games values($1,$2)',[id,{datetime:'2026-12-12T01:00:00Z',status_state:'scheduled'}])
  const capture=async(id,at)=>db.query('insert into nba_public_captures values($1,$2,$3)',[id,at,{marketStates:['points','rebounds','assists','threes'].map(value=>({value,status:'captured',rows:1,observedAt:at}))}])
  const due=async(at,ids=[1])=>(await db.query('select nba_pregame_pick_admission_due($1,$2) as due',[ids,at])).rows[0].due
  await capture(1,'2026-12-11T17:32:00Z');await capture(2,'2026-12-11T17:32:00Z')
  assert.equal(await due('2026-12-11T18:12:00Z'),false,'ordinary checkpoint is already satisfied')
  await db.query('insert into nba_source_cache values($1,$2,$3)',['public-recovery:v1:1',{version:1,gameId:1,startsAt:'2026-12-11T18:00:00.000Z',endsAt:'2026-12-12T01:00:00.000Z'},'2026-12-12T01:00:00Z'])
  assert.equal(await due('2026-12-11T18:12:00Z'),true)
  assert.equal(await due('2026-12-11T18:12:00Z',[2]),false,'other games retain their ordinary checkpoint')
  await capture(1,'2026-12-11T18:12:00Z')
  assert.equal(await due('2026-12-11T18:13:00Z'),false)
  assert.equal(await due('2026-12-11T18:15:00Z'),true)
  assert.equal(await due('2026-12-11T18:15:00Z',[1,1]),false)
  assert.equal(await due('2026-12-11T18:15:00Z',[99]),false)
  assert.equal(await due('2026-12-12T01:00:00Z'),false)
  await capture(1,'2026-12-12T00:51:00Z')
  assert.equal(await due('2026-12-12T00:53:00Z'),false)
  assert.equal(await due('2026-12-12T00:55:00Z'),true)
  await db.query('insert into nba_odds_phase_games values(1,$1)',['2026-12-11T18:10:00Z'])
  assert.equal(await due('2026-12-11T18:12:00Z'),false,'earlier persisted tip closes the window')
  await db.exec('delete from nba_odds_phase_games')
  await db.query('update nba_source_cache set expires_at=$1',['2026-12-11T18:05:00Z'])
  assert.equal(await due('2026-12-11T18:15:00Z'),false,'expired opt-in cannot authorize extra captures')
  await db.query('update nba_source_cache set expires_at=$1,payload=$2',['2026-12-12T01:00:00Z',{version:1,gameId:2,startsAt:'2026-12-11T18:00:00.000Z',endsAt:'2026-12-12T01:00:00.000Z'}])
  assert.equal(await due('2026-12-11T18:15:00Z'),false,'a mismatched payload cannot authorize this game')
 }finally{await db.close()}
})
