import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { SPORTSBOOKS } from '../src/lib/sportsbooks';
import {
  LAUNCH_PAGES,
  validResearchPreferences,
  DEFAULT_RESEARCH_PREFERENCES,
} from '../src/lib/researchPreferences';
import { PGlite } from '@electric-sql/pglite';

test('BestBook storage is private, leased, ordered, withdrawal-aware and preserves real archive observations', async () => {
  const db = new PGlite();
  try {
    await db.exec(
      'create role anon;create role authenticated;create role service_role bypassrls;',
    );
    await db.exec(
      await readFile(
        'supabase/migrations/20261202125201_bestbook_odds_history.sql',
        'utf8',
      ),
    );
    await db.exec(
      await readFile(
        'supabase/migrations/20261202161801_bestbook_frame_receipt_order.sql',
        'utf8',
      ),
    );
    await db.exec(
      await readFile(
        'supabase/migrations/20261202163852_bestbook_stream_price_deltas.sql',
        'utf8',
      ),
    );
    await db.exec(
      await readFile(
        'supabase/migrations/20261202165829_bestbook_set_based_price_batches.sql',
        'utf8',
      ),
    );
    await db.exec(
      await readFile(
        'supabase/migrations/20261202170908_bestbook_group_price_state.sql',
        'utf8',
      ),
    );
    await db.exec(
      await readFile(
        'supabase/migrations/20261202170224_bestbook_shared_frame_batches.sql',
        'utf8',
      ),
    );
    await db.exec(
      await readFile(
        'supabase/migrations/20261202172443_bestbook_normalized_quote_state.sql',
        'utf8',
      ),
    );
    await db.exec(
      await readFile(
        'supabase/migrations/20261202172709_bestbook_delta_entrypoint.sql',
        'utf8',
      ),
    );
    await db.exec(
      await readFile(
        'supabase/migrations/20261202173654_bestbook_metadata_only_markets.sql',
        'utf8',
      ),
    );
    await db.exec(
      await readFile(
        'supabase/migrations/20261202174441_bestbook_stream_lease_renewal.sql',
        'utf8',
      ),
    );
    await db.exec(
      await readFile(
        'supabase/migrations/20261202180012_bestbook_snapshot_key_sets.sql',
        'utf8',
      ),
    );
    await db.exec(
      await readFile(
        'supabase/migrations/20261202185620_bestbook_snapshot_outcome_keys.sql',
        'utf8',
      ),
    );
    const owner = '11111111-1111-4111-8111-111111111111',
      other = '22222222-2222-4222-8222-222222222222';
    await db.exec('set role service_role');
    assert.equal(
      (
        await db.query<{ ok: boolean }>('select claim_bestbook_stream($1) ok', [
          owner,
        ])
      ).rows[0].ok,
      true,
    );
    assert.equal(
      (
        await db.query<{ ok: boolean }>('select claim_bestbook_stream($1) ok', [
          other,
        ])
      ).rows[0].ok,
      false,
    );
    const t0 = Date.now() - 10000,
      stamp = (offset: number) => new Date(t0 + offset).toISOString();
    const event = {
      id: 'opaque',
      league: 'nba',
      date: '2026-12-02',
      start: new Date(Date.now() + 3600000).toISOString(),
      away: { id: 'BKN', name: 'Brooklyn' },
      home: { id: 'OKC', name: 'Oklahoma' },
    };
    const quote = (odds: number) => ({
      id: 'line',
      event: 'opaque',
      type: 'player_points',
      period: 'full',
      player: null,
      team: null,
      line: 14.5,
      outcomes: [{ side: 'yes', name: 'Over' }],
      prices: [
        {
          line: 'line',
          book: 'fd',
          side: 'yes',
          american: odds,
          since: t0 - 100000,
          book_ts: null,
          decimal: 1.9,
          prob: 0.52,
          fee: null,
          size: null,
        },
      ],
    });
    const write = (
      seq: number,
      offset: number,
      lines: unknown[],
      complete = true,
      chosen = owner,
    ) =>
      db.query(
        "select record_bestbook_frame($1,$2,$3,$4,true,$5,'[]',$6) receipt",
        [chosen, event, seq, stamp(offset), JSON.stringify(lines), complete],
      );
    await write(1, 0, [quote(-110)]);
    await write(2, 1000, [quote(-110)]);
    assert.equal(
      (
        await db.query<{ n: number }>(
          'select count(*)::integer n from bestbook_line_history',
        )
      ).rows[0].n,
      1,
      'unchanged observations cannot invent movement',
    );
    const ticks = {
      ...quote(-110),
      prices: quote(-110).prices.map((p) => ({
        ...p,
        book_ts: t0 + 1000,
        size: 100,
      })),
    };
    await write(2, 1100, [ticks]);
    assert.equal(
      (
        await db.query<{ n: number }>(
          'select count(*)::integer n from bestbook_price_history',
        )
      ).rows[0].n,
      1,
      'book clocks and size updates are confirmations, not invented price movement',
    );
    await write(3, 2000, [quote(120)]);
    const history = await db.query<{
      payload: { prices: { american: number }[] };
      observed_at: string;
    }>('select payload,observed_at::text from read_bestbook_lines($1,$2)', [
      event.id,
      stamp(1500),
    ]);
    assert.equal(history.rows[0].payload.prices[0].american, -110);
    await write(4, 3000, []);
    assert.equal(
      (
        await db.query('select * from read_bestbook_lines($1,$2)', [
          event.id,
          stamp(3500),
        ])
      ).rows.length,
      0,
      'a withdrawal cannot revive the previous historical price',
    );
    await write(5, 4000, [quote(140)]);
    const restored = await db.query<{
      opening_prices: { american: number }[];
      first_observed_at: string;
    }>(
      "select opening_prices,first_observed_at::text from read_bestbook_lines('opaque')",
    );
    assert.equal(
      restored.rows[0].opening_prices[0].american,
      -110,
      'relisting keeps the original first observation',
    );
    assert.equal(Date.parse(restored.rows[0].first_observed_at), t0);
    await assert.rejects(write(99, 3500, [quote(150)]), /out of order/);
    await assert.rejects(
      write(6, 5000, [quote(150)], true, other),
      /lease unavailable/,
    );
    await write(4, 4500, [quote(140)], false);
    const corrected = { ...event, start: stamp(2500) };
    await db.query(
      "select record_bestbook_frame($1,$2,6,$3,true,'[]','[]',false)",
      [owner, corrected, stamp(5500)],
    );
    await write(7, 6000, [], false);
    const savedStart = (
      await db.query<{ start_at: string }>(
        'select start_at::text from bestbook_events',
      )
    ).rows[0].start_at;
    assert.equal(
      Date.parse(savedStart),
      t0 + 2500,
      'later schedule corrections never reopen the earlier cutoff',
    );
    await db.exec('set role anon');
    await assert.rejects(
      db.query('select * from bestbook_lines'),
      /permission denied/,
    );
    await assert.rejects(
      db.query('select claim_bestbook_stream($1)', [other]),
      /permission denied/,
    );
  } finally {
    await db.close();
  }
});

test('server and browser accept all book defaults and preserve every existing launch destination', async () => {
  const db = new PGlite();
  try {
    await db.exec(
      await readFile(
        'supabase/migrations/20261202125206_bestbook_member_book_preferences.sql',
        'utf8',
      ),
    );
    for (const page of LAUNCH_PAGES) {
      const value = {
        ...DEFAULT_RESEARCH_PREFERENCES,
        launchPage: page.id,
        books: SPORTSBOOKS.map((book) => book.key),
        primaryBook: 'novigprotected',
      };
      assert.equal(validResearchPreferences(value), true);
      assert.equal(
        (
          await db.query<{ ok: boolean }>(
            'select valid_member_research_preferences($1) ok',
            [value],
          )
        ).rows[0].ok,
        true,
      );
    }
    for (const books of [['unknown'], ['fanduel', 'fanduel']])
      assert.equal(
        (
          await db.query<{ ok: boolean }>(
            'select valid_member_research_preferences($1) ok',
            [{ ...DEFAULT_RESEARCH_PREFERENCES, books, primaryBook: books[0] }],
          )
        ).rows[0].ok,
        false,
      );
  } finally {
    await db.close();
  }
});
