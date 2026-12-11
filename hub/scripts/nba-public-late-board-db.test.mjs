import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {createRequire} from 'node:module'
const require=createRequire(import.meta.url)
const {PGlite}=require(process.env.CUP_PGLITE_PATH??'@electric-sql/pglite')
const sql=await readFile(new URL('../supabase/migrations/20261211183746_nba_public_late_board_movement.sql',import.meta.url),'utf8')
const ddl=sql.slice(sql.indexOf('CREATE OR REPLACE FUNCTION'))

test('future Cup stages and regular games automatically get one real second observation after a late listing',async()=>{
 const db=new PGlite()
 try{
  await db.exec(`create role anon;create role authenticated;create role service_role;
   create table nba_games(id bigint primary key,game_date date,payload jsonb);
   create table nba_odds_phase_games(game_id bigint,tipoff_at timestamptz);
   create table nba_pregame_research(game_id bigint,resource text,version int,tipoff_at timestamptz);
   create table nba_public_captures(game_id bigint,game_date date,captured_at timestamptz,snapshot jsonb);
   create table nba_source_cache(key text primary key,payload jsonb,expires_at timestamptz);
   create function sports_verified_start(value text) returns timestamptz language sql immutable as 'select value::timestamptz';
   create function nba_phase_cutoff(id bigint,scheduled timestamptz) returns timestamptz language sql stable as
    'select least(scheduled,(select min(tipoff_at) from public.nba_odds_phase_games where game_id=id),(select min(tipoff_at) from public.nba_pregame_research where game_id=id))';`)
  await db.exec(ddl)
  const date='2027-12-14',tip='2027-12-15T01:00:00Z',first='2027-12-15T00:20:00Z'
  const checkpoint=async(id,at='2027-12-15T00:36:00Z')=>(await db.query('select checkpoint_at::text from nba_public_movement_checkpoints($1,$2)',[[id],at])).rows[0].checkpoint_at
  const due=async(id,at='2027-12-15T00:36:00Z')=>(await db.query('select nba_pregame_pick_admission_due($1,$2) due',[[id],at])).rows[0].due
  const capture=async(id,at,patch={},gameDate=date)=>db.query('insert into nba_public_captures values($1,$2,$3,$4)',[id,gameDate,at,{
   gameId:id,complete:true,unmatched:0,continuityVersion:1,normalizationVersion:'nba-public-v5',rows:[{playerId:99}],
   marketStates:['points','rebounds','assists','threes'].map(value=>({value,status:'captured',rows:1,observedAt:at})),...patch}])
  for(const [index,stage] of [null,'Group Play','Quarterfinals','Semifinals','Championship'].entries()){
   const id=index+1
   await db.query('insert into nba_games values($1,$2,$3)',[id,date,{datetime:tip,status_state:'scheduled',period:0,postseason:false,ist_stage:stage}])
   assert.equal(await checkpoint(id),null,'missing baseline uses normal capture')
   assert.equal(await due(id),true)
   await capture(id,first)
   assert.match(await checkpoint(id),/00:35:00/)
   assert.equal(await due(id,'2027-12-15T00:34:59Z'),false,'wait fifteen minutes without replaying missed checkpoints')
   assert.equal(await due(id),true,'database admission agrees with the automatic follow-up')
   await capture(id,'2027-12-15T00:36:00Z')
   assert.equal(await checkpoint(id),null,'two real observations finish the extra work')
   assert.equal(await due(id),false,'no continuous extra polling after movement becomes available')
  }
  await db.query('insert into nba_games values(6,$1,$2)',[date,{datetime:tip,status_state:'scheduled',period:0}])
  await capture(6,first)
  for(const patch of [{complete:false},{unmatched:1},{gameId:1},{continuityVersion:0},{normalizationVersion:'unknown'},{rows:[]}])await capture(6,'2027-12-15T00:30:00Z',patch)
  await capture(6,'2027-12-15T00:30:00Z',{},'2027-12-13')
  await capture(6,'2027-12-15T00:50:00Z')
  assert.match(await checkpoint(6),/00:35:00/,'partial, mismatched and future receipts cannot suppress the required second observation')
  assert.equal(await due(6),true)
  assert.equal(await checkpoint(6,'2027-12-15T00:55:00Z'),null,'no paid follow-up inside the safe launch margin')
  assert.equal(await checkpoint(6,tip),null,'tipoff closes the window')
  await db.query('insert into nba_odds_phase_games values(6,$1)',['2027-12-15T00:34:00Z'])
  assert.equal(await checkpoint(6),null,'the earliest persisted start wins')
  assert.equal(await due(6),false)
  await db.exec('delete from nba_odds_phase_games')
  await db.query('update nba_games set payload=payload||$1 where id=6',[{period:1,status_state:'in_progress'}])
  assert.equal(await checkpoint(6),null,'actual early starts close follow-ups')
  const privileges=(await db.query(`select has_function_privilege('anon','nba_public_movement_checkpoints(bigint[],timestamptz)','execute') anon,
   has_function_privilege('authenticated','nba_public_movement_checkpoints(bigint[],timestamptz)','execute') member,
   has_function_privilege('service_role','nba_public_movement_checkpoints(bigint[],timestamptz)','execute') service`)).rows[0]
  assert.deepEqual(privileges,{anon:false,member:false,service:true})
  assert.equal((await db.query('select nba_pregame_pick_admission_due($1,$2) due',[[1,1],'2027-12-15T00:36:00Z'])).rows[0].due,false)
 }finally{await db.close()}
})
