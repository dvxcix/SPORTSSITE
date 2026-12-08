// Isolated PostgreSQL fixtures; never contacts production or replays history.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'

const moduleUrl = process.env.PGLITE_MODULE
  ? pathToFileURL(process.env.PGLITE_MODULE).href
  : new URL('../../work/db-repair-tools/node_modules/@electric-sql/pglite/dist/index.js', import.meta.url).href
const { PGlite } = await import(moduleUrl)
const original = await readFile(new URL('../supabase/migrations/20261208235311_repair_bos_atl_placeholder_cutoff_20261208.sql', import.meta.url), 'utf8')
// Freeze only the fixture clock, so the historical production guard remains testable.
const repair = original.replaceAll('clock_timestamp()', 'public.fixture_clock()')
const db = new PGlite()
await db.exec(`
  create function fixture_clock() returns timestamptz language sql as $$select '2026-12-08T23:53:00Z'::timestamptz$$;
  create table nba_games(id bigint primary key,game_date date,home_team_id int,visitor_team_id int,payload jsonb);
  create table nba_odds_phase_games(game_id bigint primary key,tipoff_at timestamptz,updated_at timestamptz);
  create table nba_pregame_research(game_id bigint,resource text,version int,tipoff_at timestamptz,observed_at timestamptz,stored_at timestamptz,payload jsonb);
  create table nba_source_cache(key text primary key,payload jsonb,fetched_at timestamptz,expires_at timestamptz);
  create function nba_phase_cutoff(p_game_id bigint,p_tipoff timestamptz) returns timestamptz language sql as $$
    select least(p_tipoff,(select tipoff_at from nba_odds_phase_games where game_id=p_game_id),
      (select min(tipoff_at) from nba_pregame_research where game_id=p_game_id))$$;
  insert into nba_games values(25173183,'2026-12-08',1,2,'{"status_state":"scheduled","datetime":"2026-12-09T00:00:00Z","period":0,"home_team_score":0,"visitor_team_score":0}');
  insert into nba_odds_phase_games values(25173183,'2026-12-08T05:00:00Z','2026-12-08T04:58:00Z'),(25175305,'2026-12-09T02:30:00Z','2026-12-08T22:00:00Z');
  insert into nba_pregame_research values(25173183,'board:v1',1,'2026-12-08T05:00:00Z','2026-12-08T04:50:00Z','2026-12-08T04:50:01Z','{"players":[{"id":1,"picks":23}]}');
`)

test('one-off cutoff repair preserves observations, unrelated games and real-tip boundaries', async t => {
  try {
    await t.test('repairs only the verified pre-tip fixture and saves audit evidence', async () => {
      const before = (await db.query('select observed_at,stored_at,payload from nba_pregame_research')).rows
      const other = (await db.query('select * from nba_odds_phase_games where game_id=25175305')).rows
      await db.exec('begin')
      await db.exec(repair)
      assert.deepEqual((await db.query('select observed_at,stored_at,payload from nba_pregame_research')).rows, before)
      assert.deepEqual((await db.query('select * from nba_odds_phase_games where game_id=25175305')).rows, other)
      assert.equal((await db.query("select nba_phase_cutoff(25173183,'2026-12-09T00:00:00Z')::text tip")).rows[0].tip, '2026-12-09 00:00:00+00')
      assert.equal((await db.query('select count(*)::int n from nba_source_cache')).rows[0].n, 1)
      await assert.rejects(db.exec(repair), /Unexpected cutoff state/)
      await db.exec('rollback')
    })
    for (const [label, change, error] of [
      ['rejects a game that has begun', "update nba_games set payload=jsonb_set(payload,'{period}','1')", /schedule preflight mismatch/],
      ['rejects another matchup', 'update nba_games set home_team_id=3', /schedule preflight mismatch/],
      ['rejects an unexpected stored boundary', "update nba_odds_phase_games set tipoff_at='2026-12-08T06:00:00Z' where game_id=25173183", /Unexpected cutoff state/],
      ['refuses operation at the real tipoff', "create or replace function fixture_clock() returns timestamptz language sql as $$select '2026-12-09T00:00:00Z'::timestamptz$$", /Real tipoff passed/],
    ]) await t.test(label, async () => {
      await db.exec('begin')
      await db.exec(change)
      await assert.rejects(db.exec(repair), error)
      await db.exec('rollback')
      assert.equal((await db.query('select count(*)::int n from nba_source_cache')).rows[0].n, 0)
    })
  } finally { await db.close() }
})
