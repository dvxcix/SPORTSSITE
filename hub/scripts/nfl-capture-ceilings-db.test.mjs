import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {PGlite} from '@electric-sql/pglite'

// Isolated PostgreSQL only. No production connection, browser or paid API calls.
const old=await readFile(new URL('./fixtures/browserbase-before-nfl-ceiling-removal.sql',import.meta.url),'utf8')
const repair=await readFile(new URL('../supabase/migrations/20261210233006_remove_nfl_daily_capture_ceilings.sql',import.meta.url),'utf8')
const period='10000000-0000-4000-8000-000000000001'
const request='20000000-0000-4000-8000-000000000001'
test('NFL daily ceilings are removed without changing other admission guards',async t=>{
 const db=new PGlite()
 try{
  await db.exec(`
   create role anon;create role authenticated;create role service_role;
   create table browserbase_shared_budget_state(project_id text,period_id uuid,starts_at timestamptz,ends_at timestamptz,
    baseline_bytes bigint,baseline_minutes numeric,last_bytes bigint,last_minutes numeric,last_observed_at timestamptz,reserved_cents bigint,ceiling_cents int);
   create table browserbase_shared_budget_reservations(reservation_id uuid,project_id text,period_id uuid,reserved_cents int,timeout_seconds int,
    nba_pregame_pick_admission bool default false,nfl_public_pick_cutoff timestamptz,nfl_fanduel_cutoff timestamptz,
    nba_enabled bool default false,nba_workflow text,nba_public_headroom bool default false,status text default 'pending',
    created_at timestamptz default now(),closed_at timestamptz);
   create table nba_source_cache(key text,payload jsonb,expires_at timestamptz);
   create table nba_games(id bigint,payload jsonb);
   create table nfl_pikkit_picks_snapshot_history(game_id text,captured_at timestamptz);
   create function nba_pregame_pick_admission_due(bigint[],timestamptz) returns bool language sql as 'select true';
   create function nfl_nov8_browserbase_plans() returns table(id uuid) language sql as 'select null::uuid where false';
   create function nfl_nov8_browserbase_cutoff(uuid,int) returns timestamptz language sql as 'select null::timestamptz';
   -- The batch functions model the existing owned-batch verifier's output.
   -- Its actual ownership/hour/cutoff implementation has separate regression tests.
   create function nfl_public_pick_batch_cutoff(uuid,timestamptz) returns timestamptz language sql as $f$
    select (payload->>'cutoff')::timestamptz from public.nba_source_cache
     where key='nfl:browser:v1:public-batch:'||$1::text and expires_at>$2 $f$;
   create function nfl_fanduel_batch_cutoff(uuid,timestamptz) returns timestamptz language sql as $f$
    select (payload->>'cutoff')::timestamptz from public.nba_source_cache
     where key='nfl:browser:v1:fanduel-batch:'||$1::text and expires_at>$2 $f$;
  `)
  await db.exec(old.replace(/\r\n/g,'\n'))
  const signature='apply_browserbase_shared_budget(text,uuid,uuid,integer,numeric,bigint,timestamptz,uuid,bigint[])'
  await db.exec(`revoke all on function ${signature} from public,anon,authenticated;grant execute on function ${signature} to service_role;`)
  const before=(await db.query('select proacl::text acl from pg_proc where oid=$1::regprocedure',[signature])).rows[0].acl
  async function seed(kind='public',cutoffSeconds=3600){
   await db.exec('truncate browserbase_shared_budget_state,browserbase_shared_budget_reservations,nba_source_cache,nba_games')
   await db.query("insert into browserbase_shared_budget_state values('fixture',$1,now()-interval '1 day',now()+interval '1 day',0,0,0,0,now()-interval '1 hour',100000,1)",[period])
   await db.query(`insert into browserbase_shared_budget_reservations(reservation_id,project_id,period_id,status,nfl_public_pick_cutoff,nfl_fanduel_cutoff)
    select ('30000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,'fixture',$1,'closed',
     case when $2='public' then now()+interval '1 hour' end,case when $2='fanduel' then now()+interval '1 hour' end
     from generate_series(1,30)i`,[period,kind])
   await db.query("insert into nba_source_cache values($1,jsonb_build_object('cutoff',now()+make_interval(secs=>$2)),now()+interval '1 hour')",['nfl:browser:v1:'+kind+'-batch:'+request,cutoffSeconds])
  }
  async function admit({timeout=300,id=request,observedAge=0,bytes=0,games=null,monitor=null}={}){
   return (await db.query("select apply_browserbase_shared_budget('fixture',$1,$2,$3,0,$4,clock_timestamp()-make_interval(secs=>$5),$6,$7) result",
    [period,id,timeout,bytes,observedAge,monitor,games])).rows[0].result
  }
  await t.test('reproduces the old 12-public and 16-FanDuel daily cliff',async()=>{
   for(const kind of ['public','fanduel']){await seed(kind);assert.equal((await admit({timeout:kind==='public'?300:450})).reason,'daily-session-limit')}
  })
  await db.exec(repair.replace(/\r\n/g,'\n'))
  await t.test('both NFL workflows admit after 30 launches and retain accounting',async()=>{
   for(const kind of ['public','fanduel']){
    await seed(kind)
    const result=await admit({timeout:kind==='public'?300:450})
    assert.equal(result.allowed,true);assert.equal(result.reason,'reserved')
    assert.equal((await db.query('select count(*)::int n from browserbase_shared_budget_reservations')).rows[0].n,31)
    assert.ok((await db.query('select reserved_cents from browserbase_shared_budget_state')).rows[0].reserved_cents>100000)
   }
  })
  await t.test('kickoff and insufficient execution windows still deny either workflow',async()=>{
   for(const kind of ['public','fanduel'])for(const seconds of [-1,0,100]){
    await seed(kind,seconds);assert.equal((await admit()).allowed,false)
   }
   await seed('public');assert.equal((await admit({timeout:450})).allowed,false)
  })
  await t.test('unresolved sessions and duplicate reservation IDs remain blocked',async()=>{
   await seed();await db.exec("update browserbase_shared_budget_reservations set status='active' where reservation_id='30000000-0000-4000-8000-000000000001'")
   assert.equal((await admit()).reason,'session-unverified')
   await seed();assert.equal((await admit({id:'30000000-0000-4000-8000-000000000001'})).reason,'duplicate')
  })
  await t.test('stale usage and unrelated browser spending remain protected',async()=>{
   await seed();assert.equal((await admit({observedAge:31})).reason,'usage-unavailable')
   await seed();await db.exec('truncate nba_source_cache');assert.equal((await admit()).reason,'spend-limit')
  })
  await t.test('NBA policy and service-only privileges remain unchanged',async()=>{
   await seed();await db.exec("update browserbase_shared_budget_reservations set nba_pregame_pick_admission=true,nba_enabled=true,nba_workflow='public'")
   assert.equal((await admit({games:[1]})).reason,'daily-session-limit')
   assert.equal((await db.query('select proacl::text acl from pg_proc where oid=$1::regprocedure',[signature])).rows[0].acl,before)
   for(const role of ['anon','authenticated'])assert.equal((await db.query('select has_function_privilege($1,$2,\'execute\') allowed',[role,signature])).rows[0].allowed,false)
  })
  await t.test('a repaired source cannot accidentally replay the one-time migration',async()=>{
   await assert.rejects(db.exec(repair.replace(/\r\n/g,'\n')),/source changed/)
  })
 }finally{await db.close()}
})
