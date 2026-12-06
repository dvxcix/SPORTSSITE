import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {PGlite} from '@electric-sql/pglite'
const sql=readFileSync('docs/operations/repair-nfl-public-capacity-20261206.sql','utf8')
const capacity=sql.match(/select greatest\(12,least\(384,[\s\S]*?\) batch;/)![0].replace('into public_session_limit','').replaceAll('now_at','$1::timestamptz')
test('hourly NFL capacity covers kickoff groups and bounded retries, remains finite, and follows Eastern slate days',async()=>{
 const db=new PGlite()
 try{
  await db.exec('create table nfl_schedule(game_id text,gameday date,gametime text)')
  const limit=async(at='2026-12-06T17:00:00Z')=>Number(Object.values((await db.query(capacity,[at])).rows[0])[0])
  assert.equal(await limit(),12)
  const seed=async(date:string,time:string,count:number)=>{for(let i=0;i<count;i++)await db.query('insert into nfl_schedule values($1,$2,$3)',[`${date}:${time}:${i}`,date,time])}
  await seed('2026-12-06','13:00',7);await seed('2026-12-06','16:05',2);await seed('2026-12-06','16:25',2);await seed('2026-12-06','20:20',1);await seed('2026-12-07','20:15',1)
  assert.equal(await limit(),288,'six batches per hourly sweep, including next-day work, with one bounded retry')
  assert.equal(await limit('2026-12-07T04:59:59Z'),288,'UTC midnight does not reset the Eastern day')
  assert.equal(await limit('2026-12-07T05:00:00Z'),48,'Eastern midnight changes the slate, retaining Monday')
  await seed('2026-12-06','13:10',1000);assert.equal(await limit(),384,'dense schedules cannot create an unlimited quota')
  await db.exec('delete from nfl_schedule');await seed('2026-12-05','13:00',12);await seed('2026-12-08','13:00',12)
  assert.equal(await limit(),12,'past and outside-window games do not inflate capacity')
 }finally{await db.close()}
})
