import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {PGlite} from '@electric-sql/pglite'
const sql=readFileSync('docs/operations/repair-nfl-snf-refresh-20261207.sql','utf8'),ceiling=sql.match(/\$new\$([\s\S]*?)\$new\$/)![1]
const db=new PGlite(),batch='00000000-0000-4000-8000-000000000001'
await db.exec(`create table public.nba_source_cache(key text,payload jsonb,expires_at timestamptz);create function allowed(p_id uuid,now_at timestamptz,used int,timeout int) returns boolean language sql as $$select timeout<=300 and used<(${ceiling})$$;`)
const seed=async(games:unknown=[{gameId:'2026_13_HOU_PIT'}],expiry='2026-12-07T01:11:00Z')=>{await db.exec('delete from public.nba_source_cache');await db.query('insert into public.nba_source_cache values($1,$2,$3)',['nfl:browser:v1:public-batch:'+batch,JSON.stringify({games}),expiry])}
const check=async(at='2026-12-07T00:50:00Z',used=23,timeout=300)=>(await db.query<{ok:boolean}>('select allowed($1,$2,$3,$4) ok',[batch,at,used,timeout])).rows[0].ok
await seed();assert.equal(await check(),true);assert.equal(await check(undefined,24),false);assert.equal(await check(undefined,23,301),false);assert.equal(await check('2026-12-07T00:44:59Z'),false);assert.equal(await check('2026-12-07T01:10:00Z'),false)
for(const games of [[],[{}],[{gameId:'2026_13_BUF_NE'}],[{gameId:'2026_13_HOU_PIT'},{gameId:'2026_13_BUF_NE'}],[{gameId:'2026_13_HOU_PIT'},{gameId:'2026_13_HOU_PIT'}]]){await seed(games);assert.equal(await check(),false)}
await seed(undefined,'2026-12-07T00:49:59Z');assert.equal(await check(),false);await seed([{gameId:'2026_13_BUF_NE'}],'2026-12-06T21:05:00Z');assert.equal(await check('2026-12-06T20:35:00Z'),true)
assert.match(sql,/md5\(before_def\)/);assert.equal((sql.match(/execute replace/g)||[]).length,1);console.log('PASS: exact game, one session, timeout, time boundaries, expiry, mixed batches, prior allowance and guarded mutation');await db.close()
