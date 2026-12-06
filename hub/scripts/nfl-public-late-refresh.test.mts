import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {PGlite} from '@electric-sql/pglite'
const sql=readFileSync('docs/operations/repair-nfl-late-refresh-20261206.sql','utf8')
const ceiling=sql.match(/\$ceiling\$([\s\S]*?)\$ceiling\$/)![1]
test('late refresh is limited to five games, four admissions, and a thirty-minute window',async()=>{
 const db=new PGlite(),batch='00000000-0000-4000-8000-000000000001'
 try{
  await db.exec(`create table public.nba_source_cache(key text,payload jsonb,expires_at timestamptz);
   create function extra_allowed(p_id uuid,p_timeout_seconds integer,now_at timestamptz,used integer) returns boolean language sql as $test$ select p_timeout_seconds<=300 and used>=20 and used<(${ceiling}) $test$;`)
  const seed=async(games:unknown=[{gameId:'2026_13_MIA_DEN'},{gameId:'2026_13_PHI_ARI'}],expires='2026-12-06T21:05:00Z')=>{
   await db.exec('delete from public.nba_source_cache')
   await db.query('insert into public.nba_source_cache values($1,$2,$3)',['nfl:browser:v1:public-batch:'+batch,JSON.stringify({games}),expires])
  }
  const allowed=async(at='2026-12-06T20:30:00Z',used=20,timeout=300)=>(await db.query<{ok:boolean}>('select extra_allowed($1,$2,$3,$4) ok',[batch,timeout,at,used])).rows[0].ok
  await seed();assert.equal(await allowed(),true);assert.equal(await allowed(undefined,23),true);assert.equal(await allowed(undefined,24),false)
  assert.equal(await allowed('2026-12-06T20:29:59Z'),false);assert.equal(await allowed('2026-12-06T21:00:00Z'),false);assert.equal(await allowed(undefined,20,301),false)
  for(const game of ['MIA_DEN','PHI_ARI','BUF_NE','CAR_MIN','HOU_PIT']){await seed([{gameId:'2026_13_'+game}]);assert.equal(await allowed(),true,game)}
  for(const games of [[],[{gameId:'2026_13_CIN_CLE'}],[{gameId:'2026_13_MIA_DEN'},{gameId:'2026_13_GB_NO'}],[{}],Array.from({length:5},()=>({gameId:'2026_13_MIA_DEN'}))]){await seed(games);assert.equal(await allowed(),false,JSON.stringify(games))}
  await seed(undefined,'2026-12-06T20:29:59Z');assert.equal(await allowed(),false)
  await db.exec('delete from public.nba_source_cache');assert.equal(await allowed(),false)
 }finally{await db.close()}
})
test('repair guards the inspected definition and changes only the existing exception ceiling',()=>{
 assert.match(sql,/md5\(before_def\)/);assert.match(sql,/execute replace\(before_def,'< 20'/)
 assert.ok(!/delete from|truncate|update public\.|drop function|create or replace function/i.test(sql))
})
