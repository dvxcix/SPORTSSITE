import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'

const moduleUrl=process.env.PGLITE_MODULE?pathToFileURL(process.env.PGLITE_MODULE).href
  :new URL('../node_modules/@electric-sql/pglite/dist/index.js',import.meta.url).href
const {PGlite}=await import(moduleUrl)
const migration=await readFile(new URL('../supabase/migrations/20261209013602_sports_start_guards_and_public_capture_watchdog.sql',import.meta.url),'utf8')
const postgres=new PGlite()
await postgres.exec("create function public.fixture_now() returns timestamptz language sql as $$select '2026-12-08T23:30:00Z'::timestamptz$$")
// Freeze only this isolated fixture's clock; never connect these tests to a
// live database. The checked-in migration retains its actual database clocks.
const fixed=sql=>sql.replace(/\bclock_timestamp\(\)/g,'public.fixture_now()').replace(/\bnow\(\)/g,'public.fixture_now()')
const db={exec:sql=>postgres.exec(fixed(sql)),query:(sql,...args)=>postgres.query(fixed(sql),...args),close:()=>postgres.close()}
await db.exec(`
 create role anon; create role authenticated; create role service_role bypassrls;
 create table nba_games(id bigint primary key,game_date date,payload jsonb);
 create table nba_odds_phase_games(game_id bigint primary key,tipoff_at timestamptz,updated_at timestamptz);
 create table nba_pregame_research(game_id bigint,resource text,tipoff_at timestamptz,observed_at timestamptz,payload jsonb);
 create table nfl_schedule(game_id text primary key,gameday date,gametime text,away_score int,home_score int);
 create table nfl_pregame_research(game_id text,resource text,kickoff_at timestamptz,observed_at timestamptz,payload jsonb);
 create table nfl_game_feeds(game_id text,reconciled bool,payload jsonb);
 create table nba_public_captures(game_id bigint,game_date date,captured_at timestamptz,snapshot jsonb);
 create table nfl_pikkit_picks_current(game_id text,captured_at timestamptz,snapshot jsonb);
 create table nfl_pikkit_picks_snapshot_history(game_id text,captured_at timestamptz,snapshot jsonb);
 create function nba_phase_cutoff(p_game_id bigint,p_tipoff timestamptz) returns timestamptz language sql stable set search_path='' as $$
   select case when p_tipoff is null then null else least(p_tipoff,
   (select tipoff_at from public.nba_odds_phase_games where game_id=p_game_id),
   (select min(tipoff_at) from public.nba_pregame_research where game_id=p_game_id)) end$$;
 create function nfl_research_kickoff(p_game_id text,p_kickoff timestamptz) returns timestamptz language sql stable set search_path='' as $$
   select least(p_kickoff,(select (s.gameday::text||' '||s.gametime)::timestamp at time zone 'America/New_York' from public.nfl_schedule s where s.game_id=p_game_id and s.gametime is not null),
   (select min(r.kickoff_at) from public.nfl_pregame_research r where r.game_id=p_game_id))$$;
 grant select,insert,update on all tables in schema public to service_role;
 -- An old frozen row is retained byte-for-byte, even if its old clock was bad.
 insert into nba_odds_phase_games values(99,'2020-12-01T05:00:00Z','2020-12-01T01:00:00Z');
 insert into nba_pregame_research values(99,'board:v1','2020-12-01T05:00:00Z','2020-12-01T01:00:00Z','{"original":true}');
`)

test('database clock guards and complete capture evidence',async t=>{
 try{
  const before=(await db.query('select * from nba_pregame_research')).rows
  const cutoffBefore=(await db.query("select pg_get_functiondef('nba_phase_cutoff(bigint,timestamptz)'::regprocedure) nba,pg_get_functiondef('nfl_research_kickoff(text,timestamptz)'::regprocedure) nfl")).rows
  await db.exec(migration)
  await t.test('installation preserves archived facts and original monotonic cutoff functions',async()=>{
   assert.deepEqual((await db.query('select * from nba_pregame_research')).rows,before)
   assert.deepEqual((await db.query("select pg_get_functiondef('nba_phase_cutoff(bigint,timestamptz)'::regprocedure) nba,pg_get_functiondef('nfl_research_kickoff(text,timestamptz)'::regprocedure) nfl")).rows,cutoffBefore)
   assert.equal((await db.query("select nba_phase_cutoff(99,'2030-01-01T00:00Z')::text tip")).rows[0].tip,'2020-12-01 05:00:00+00')
  })
  await t.test('strict time parser matches the application and functions remain service-only',async()=>{
   for(const at of ['2026-12-08T05:00:00Z','2026-07-08T04:00:00Z','2026-12-08T05:00:00.500Z','2026-12-08','2026-12-08T19:00:00','2026-02-30T23:00:00Z','2026-12-08T24:00:00Z'])
    assert.equal((await db.query('select sports_verified_start($1) v',[at])).rows[0].v,null,at)
   assert.ok((await db.query("select sports_verified_start('2026-12-09T00:00:00Z') v")).rows[0].v)
   for(const fn of ['read_public_pick_capture_health()','nba_public_capture_evidence(bigint[])','sports_verified_start(text)','nfl_public_capture_evidence(text)','nfl_public_snapshot_complete(jsonb)']){
    for(const role of ['anon','authenticated'])assert.equal((await db.query('select has_function_privilege($1,$2,\'execute\') allowed',[role,fn])).rows[0].allowed,false)
    assert.equal((await db.query("select has_function_privilege('service_role',$1,'execute') allowed",[fn])).rows[0].allowed,true)
   }
  })
  await t.test('all NBA/NFL phase writers reject midnight placeholders',async()=>{
   await assert.rejects(db.exec("insert into nba_odds_phase_games values(1,'2026-12-08T05:00Z',now())"),/Unverified/)
   await assert.rejects(db.exec("insert into nba_pregame_research values(1,'board:v1','2026-07-08T04:00Z',now(),'{}')"),/Unverified/)
   await assert.rejects(db.exec("insert into nfl_pregame_research values('g','board:v1','2026-12-08T05:00Z',now(),'{}')"),/Unverified/)
   await db.exec("update nba_pregame_research set tipoff_at=tipoff_at where game_id=99")
   assert.deepEqual((await db.query('select * from nba_pregame_research')).rows,before)
  })
  await t.test('missing/partial/foreign-game/future/after-cutoff NBA captures do not certify a checkpoint',async()=>{
   await db.exec(`insert into nba_games values(1,(now() at time zone 'America/New_York')::date,
    jsonb_build_object('datetime',to_char(now()+interval '2 hours','YYYY-MM-DD"T"HH24:MI:SS"Z"'),'status_state','scheduled','period',0));`)
   const snapshot={gameId:1,complete:true,unmatched:0,continuityVersion:1,normalizationVersion:'nba-public-v5',rows:[{playerId:1,picks:10}]}
   const insert=async(at,snap)=>db.query('insert into nba_public_captures values(1,(now() at time zone \'America/New_York\')::date,now()+$1::interval,$2)',[at,snap])
   for(const [at,snap] of [['-10 minutes',{...snapshot,complete:false}],['-9 minutes',{...snapshot,gameId:2}],['1 minute',snapshot],['3 hours',snapshot]])await insert(at,snap)
   assert.equal((await db.query('select * from nba_public_capture_evidence(array[1::bigint])')).rows[0].captured_at,null)
   await insert('-5 minutes',snapshot)
   const evidence=(await db.query('select * from nba_public_capture_evidence(array[1::bigint,2::bigint])')).rows
   assert.ok(evidence[0].captured_at);assert.equal(evidence[1].captured_at,null)
   await db.exec('set role service_role')
   assert.ok((await db.query('select * from read_public_pick_capture_health() where sport=\'nba\' and game_id=\'1\'')).rows[0].observed_at)
   await db.exec('reset role')
  })
  await t.test('a later corrected schedule cannot advance an earlier persisted cutoff',async()=>{
   await db.exec("insert into nba_odds_phase_games values(1,now()-interval '30 minutes',now())")
   const health=(await db.query("select * from read_public_pick_capture_health() where game_id='1'")).rows[0]
   assert.ok(new Date(health.cutoff_at)<new Date(health.scheduled_at))
   assert.equal(health.observed_at,null)
  })
  await t.test('NFL imports reject kickoff-crossing, unknown clocks, future facts and early actual starts',async()=>{
   await db.exec("insert into nfl_schedule values('g',(now() at time zone 'America/New_York')::date+1,'13:00',null,null)")
   await db.exec("insert into nfl_pikkit_picks_current values('g',now()-interval '1 minute','{\"markets\":[{}]}')")
   assert.equal((await db.query("select nfl_public_capture_evidence('g') v")).rows[0].v.captured_at,null)
   const complete={markets:['anytime_td','first_td','passing_yards','rushing_yards','receiving_yards','receptions'].map(propType=>({propType,players:[{picks:0}]}))}
   await db.query('update nfl_pikkit_picks_current set snapshot=$1 where game_id=\'g\'',[complete])
   assert.ok((await db.query("select nfl_public_capture_evidence('g') v")).rows[0].v.captured_at)
   await assert.rejects(db.exec("update nfl_pikkit_picks_current set snapshot='{\"markets\":[{}]}' where game_id='g'"),/Incomplete NFL/)
   await db.exec('set role service_role')
   await db.query('insert into nfl_pikkit_picks_snapshot_history values(\'g\',now()-interval \'1 minute\',$1)',[complete])
   await db.exec('reset role')
   await assert.rejects(db.exec("insert into nfl_pikkit_picks_snapshot_history values('g',now()+interval '1 minute','{}')"),/outside/)
   await db.exec("update nfl_schedule set gametime='00:00' where game_id='g'")
   await assert.rejects(db.exec("insert into nfl_pikkit_picks_current values('g',now(),'{}')"),/kickoff required/)
   await db.exec("update nfl_schedule set gametime='13:00' where game_id='g'; insert into nfl_game_feeds values('g',true,'{\"game\":{\"status_state\":\"in_progress\"}}')")
   await assert.rejects(db.exec("insert into nfl_pikkit_picks_current values('g',now(),'{}')"),/outside/)
   await db.exec("delete from nfl_game_feeds; insert into nfl_pregame_research values('g','board:v1',now()-interval '1 minute',now()-interval '2 minutes','{}')")
   await assert.rejects(db.exec("insert into nfl_pikkit_picks_snapshot_history values('g',now()-interval '3 minutes','{}')"),/outside/)
  })
  await t.test('NBA date/time disagreement and unconfirmed games remain visible to the watchdog',async()=>{
   await db.exec("insert into nba_games values(2,(now() at time zone 'America/New_York')::date,'{\"datetime\":\"TBD\",\"status_state\":\"scheduled\",\"period\":0}')")
   const health=(await db.query("select * from read_public_pick_capture_health() where game_id='2'")).rows[0]
   assert.equal(health.scheduled_at,null);assert.equal(health.started,false)
   await assert.rejects(db.exec("insert into nba_odds_phase_games values(2,now()+interval '5 days',now())"),/date and start do not match/)
  })
 }finally{await db.close()}
})
