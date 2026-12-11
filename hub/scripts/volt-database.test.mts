import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'
const db = new PGlite(), admin = '00000000-0000-4000-8000-000000000001', other = '00000000-0000-4000-8000-000000000002', member = '00000000-0000-4000-8000-000000000003', chat = '00000000-0000-4000-8000-000000000004'
test('private pilot schema, ownership, permissions, idempotency, budgets and recovery', async t => {
  try {
    await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create table public.users(id uuid primary key,account_type text);grant select on public.users to service_role;insert into users values('${admin}','admin'),('${other}','admin'),('${member}','user');`)
    await db.exec(await readFile('supabase/migrations/20261211095514_volt_private_pilot.sql', 'utf8'))
    await db.exec(await readFile('supabase/migrations/20261211105557_volt_opus_memory.sql', 'utf8'))
    await db.exec(await readFile('supabase/migrations/20261211121322_volt_efficiency_accounting.sql', 'utf8'))
    await t.test('anonymous and signed-in Data API roles have no table or RPC access', async () => {
      for (const role of ['anon', 'authenticated']) {
        await db.exec(`set role ${role}`)
        await assert.rejects(db.query('select * from volt_chats'), /permission denied/)
        await assert.rejects(db.query(`select volt_begin_run('${admin}','${chat}','${crypto.randomUUID()}','question')`), /permission denied/)
        await db.exec('reset role')
      }
      const result = await db.query<{ n: number }>(`select count(*)::int n from pg_class where relname in ('volt_sparks','volt_chats','volt_runs') and relrowsecurity`)
      assert.equal(result.rows[0].n, 3)
    })
    await db.exec(`set role service_role;insert into volt_sparks(id,user_id,name,color,jersey,number) values('${admin}','${admin}','VOLT','#b4f64a','nba',7),('${other}','${other}','Other','#b4f64a','nfl',8);insert into volt_chats(id,user_id,spark_id) values('${chat}','${admin}','${admin}');`)
    await t.test('cross-owner Spark references fail and non-admins cannot reserve runs', async () => {
      await assert.rejects(db.query(`insert into volt_chats(user_id,spark_id) values('${admin}','${other}')`), /foreign key/)
      await assert.rejects(db.query(`select volt_begin_run('${member}','${chat}','${crypto.randomUUID()}','question')`), /private pilot/)
      await assert.rejects(db.query(`select volt_begin_run('${other}','${chat}','${crypto.randomUUID()}','question')`), /chat not found/)
    })
    const id = crypto.randomUUID(), begin = (run: string, prompt = 'question') => db.query<{ result: string }>(`select volt_begin_run($1,$2,$3,$4) result`, [admin, chat, run, prompt])
    await t.test('one active run per owner, idempotent retries and changed-payload conflicts', async () => {
      assert.equal((await begin(id)).rows[0].result, 'started')
      assert.equal((await db.query<{model:string}>('select model from volt_runs where id=$1',[id])).rows[0].model,'claude-opus-5-5')
      await db.query("update volt_sparks set research_memory='Retain flagged players; check crossed teammates' where id=$1",[admin])
      assert.match((await db.query<{research_memory:string}>('select research_memory from volt_sparks where id=$1',[admin])).rows[0].research_memory,/crossed teammates/)
      await assert.rejects(db.query('update volt_sparks set research_memory=$1 where id=$2',['x'.repeat(3001),admin]),/check constraint/)
      assert.equal((await begin(id)).rows[0].result, 'duplicate')
      await assert.rejects(begin(id, 'changed'), /request conflict/)
      assert.equal((await begin(crypto.randomUUID())).rows[0].result, 'busy')
    })
    await t.test('expired workers retain an uncertain reservation and new runs can recover', async () => {
      await db.query(`update volt_runs set expires_at=now()-interval '1 second' where id=$1`, [id])
      const next = crypto.randomUUID(); assert.equal((await begin(next)).rows[0].result, 'started')
      const row = (await db.query<{ status: string; usage_uncertain: boolean; reserved_usd: string }>('select status,usage_uncertain,reserved_usd from volt_runs where id=$1', [id])).rows[0]
      assert.equal(row.status, 'interrupted'); assert.equal(row.usage_uncertain, true); assert.equal(Number(row.reserved_usd), 1)
      await db.query(`update volt_runs set status='complete',cost_usd=9 where id=$1`, [next])
      assert.equal((await begin(crypto.randomUUID())).rows[0].result, 'budget')
    })
    await t.test('Spark capacity is checked in the database, not just the client', async () => {
      for (let i = 0; i < 7; i++) await db.query(`insert into volt_sparks(user_id,name,color,jersey,number) values($1,'Spark','#b4f64a','nba',7)`, [admin])
      await assert.rejects(db.query(`insert into volt_sparks(user_id,name,color,jersey,number) values($1,'Overflow','#b4f64a','nba',7)`, [admin]), /spark capacity/)
    })
    await t.test('cache accounting and database-only model labels preserve prior costs and bounded JSON', async () => {
      await db.query(`update volt_runs set model='none',usage_details='{"version":1,"route":"direct","calls":[]}' where id=$1`, [id])
      assert.equal((await db.query<{ model: string }>('select model from volt_runs where id=$1', [id])).rows[0].model, 'none')
      await assert.rejects(db.query(`update volt_runs set model='invented-model' where id=$1`, [id]), /check constraint/)
      await assert.rejects(db.query(`update volt_runs set usage_details='[]' where id=$1`, [id]), /check constraint/)
      const def = await db.query<{ def: boolean }>(`select prosecdef def from pg_proc where proname='volt_begin_run'`)
      assert.equal(def.rows[0].def, false)
    })
  } finally { await db.close() }
})
