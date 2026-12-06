import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {PGlite} from '@electric-sql/pglite'
const sql=readFileSync('docs/operations/repair-nfl-public-today-refresh-20261206.sql','utf8')
const condition=sql.match(/\)>=12 and not \(([\s\S]*?)\n    \) then/)![1]
test('urgent NFL allowance admits only today’s slate, no more than eight extra attempts, and expires automatically',async()=>{
 const db=new PGlite(),batch='00000000-0000-4000-8000-000000000001',at='2026-12-06T17:30:00Z'
 try{
  await db.exec(`create table browserbase_shared_budget_reservations(project_id text,nfl_public_pick_cutoff timestamptz,created_at timestamptz);create table nba_source_cache(key text,payload jsonb,expires_at timestamptz);
   create function extra_allowed(p_project text,p_id uuid,p_timeout_seconds integer,now_at timestamptz) returns boolean language sql as $test$ select ${condition} $test$;`)
  const seed=async(games:unknown[]=[{gameId:'2026_13_WAS_TEN'},{gameId:'2026_13_JAX_CHI'}],expires='2026-12-06T19:00:00Z')=>{
   await db.exec('delete from nba_source_cache');await db.query('insert into nba_source_cache values($1,$2,$3)',['nfl:browser:v1:public-batch:'+batch,JSON.stringify({games}),expires])
  }
  const allowed=async(time=at,timeout=300)=>(await db.query<{ok:boolean}>('select extra_allowed($1,$2,$3,$4) ok',['project',batch,timeout,time])).rows[0].ok
  for(let i=0;i<12;i++)await db.query('insert into browserbase_shared_budget_reservations values($1,$2,$3)',['project','2026-12-06T18:00:00Z','2026-12-06T05:10:00Z'])
  await seed();assert.equal(await allowed(),true);assert.equal(await allowed(at,301),false)
  assert.equal(await allowed('2026-12-06T16:59:59Z'),false);assert.equal(await allowed('2026-12-07T05:00:00Z'),false)
  for(const games of [[],Array.from({length:5},()=>({gameId:'2026_13_WAS_TEN'})),[{gameId:'2026_13_DAL_BAL'}],[{}],[{gameId:'2026_13_WAS_TEN'},{}]]){await seed(games);assert.equal(await allowed(),false,JSON.stringify(games))}
  await seed(undefined,'2026-12-06T17:29:59Z');assert.equal(await allowed(),false)
  await seed();for(let i=0;i<7;i++)await db.query('insert into browserbase_shared_budget_reservations values($1,$2,$3)',['project','2026-12-06T18:00:00Z','2026-12-06T17:25:00Z'])
  assert.equal(await allowed(),true,'the eighth extra attempt can be admitted')
  await db.query('insert into browserbase_shared_budget_reservations values($1,$2,$3)',['project','2026-12-06T18:00:00Z','2026-12-06T17:25:00Z'])
  assert.equal(await allowed(),false,'the ninth extra attempt cannot be admitted')
 }finally{await db.close()}
})
