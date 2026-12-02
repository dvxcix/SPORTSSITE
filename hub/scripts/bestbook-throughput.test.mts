import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

test('normalized current state retains 8,192 economic revisions without rewriting market arrays', async (t) => {
  const db = new PGlite();
  try {
    await db.exec(
      'create role anon;create role authenticated;create role service_role bypassrls;',
    );
    for (const name of [
      '20261202125201_bestbook_odds_history',
      '20261202161801_bestbook_frame_receipt_order',
      '20261202163852_bestbook_stream_price_deltas',
      '20261202165829_bestbook_set_based_price_batches',
      '20261202170224_bestbook_shared_frame_batches',
      '20261202170908_bestbook_group_price_state',
      '20261202172443_bestbook_normalized_quote_state',
      '20261202172709_bestbook_delta_entrypoint',
      '20261202173654_bestbook_metadata_only_markets',
      '20261202174441_bestbook_stream_lease_renewal',
      '20261202180012_bestbook_snapshot_key_sets',
      '20261202185620_bestbook_snapshot_outcome_keys',
    ])
      await db.exec(
        await readFile('supabase/migrations/' + name + '.sql', 'utf8'),
      );
    const owner = '11111111-1111-4111-8111-111111111111',
      time = Date.now() - 20000,
      stamp = (n: number) => new Date(time + n).toISOString();
    const event = {
      id: 'scale',
      league: 'nba',
      date: '2026-12-02',
      start: new Date(Date.now() + 3600000).toISOString(),
      away: { id: 'BKN', name: 'Brooklyn' },
      home: { id: 'OKC', name: 'Oklahoma' },
    };
    const price = (i: number, book: string, american = 120) => ({
      line: 'line-' + i,
      book,
      side: 'yes',
      american,
      decimal: 2.2,
      prob: 0.4545,
      fee: null,
      size: null,
      book_ts: null,
      since: time,
    });
    const books = ['fd', 'dk', 'mgm', 'fan', 'brs', 'pin', 'novig', 'kalshi'];
    const lines = Array.from({ length: 2000 }, (_, i) => ({
      id: 'line-' + i,
      event: 'scale',
      type: 'player_points',
      period: 'full',
      team: null,
      player: null,
      line: 10.5,
      outcomes: [{ side: 'yes', name: 'Over' }],
      prices: books.map((book) => price(i, book)),
    }));
    await db.query('select claim_bestbook_stream($1)', [owner]);
    const opened = performance.now();
    await db.query(
      "select record_bestbook_frame($1,$2,1,$3,true,$4,'[]',true)",
      [owner, event, stamp(0), JSON.stringify(lines)],
    );
    t.diagnostic(
      'Synthetic 2,000-line opening write: ' +
        Math.round(performance.now() - opened) +
        'ms',
    );
    const repeat = performance.now();
    await db.query(
      "select record_bestbook_frame($1,$2,2,$3,true,$4,'[]',true)",
      [owner, event, stamp(100), JSON.stringify(lines)],
    );
    t.diagnostic(
      'Unchanged reconnect snapshot: ' +
        Math.round(performance.now() - repeat) +
        'ms',
    );
    assert.equal(
      (
        await db.query<{ n: number }>(
          'select count(*)::integer n from bestbook_price_history',
        )
      ).rows[0].n,
      16000,
    );
    // A complete line replaces its outcomes, but must not withdraw other lines.
    const partial = lines
      .slice(0, 1000)
      .map((line) => ({ ...line, prices: line.prices.slice(0, 4) }));
    await db.query(
      "select record_bestbook_frame($1,$2,3,$3,true,$4,'[]',false)",
      [owner, event, stamp(200), JSON.stringify(partial)],
    );
    assert.equal(
      (
        await db.query<{ n: number }>(
          'select count(*)::integer n from bestbook_current_prices where payload is null',
        )
      ).rows[0].n,
      4000,
    );
    assert.equal(
      (
        await db.query<{ n: number }>(
          'select count(*)::integer n from bestbook_price_history where payload is null',
        )
      ).rows[0].n,
      4000,
    );
    await db.query(
      "select record_bestbook_frame($1,$2,4,$3,true,$4,'[]',true)",
      [owner, event, stamp(300), JSON.stringify(lines)],
    );
    assert.equal(
      (
        await db.query<{ n: number }>(
          'select count(*)::integer n from bestbook_current_prices where payload is null',
        )
      ).rows[0].n,
      0,
    );
    assert.equal(
      (
        await db.query<{ n: number }>(
          "select count(*)::integer n from bestbook_current_prices where (opening_price->>'observed_at')::timestamptz=$1",
          [stamp(0)],
        )
      ).rows[0].n,
      16000,
      'relisting keeps original openings',
    );
    const frames = Array.from({ length: 64 }, (_, n) => ({
      event,
      seq: n + 5,
      at: stamp(1000 + n * 100),
      live: true,
      prices: Array.from({ length: 128 }, (_, k) =>
        price((n * 128 + k) % 2000, books[k % 8], 200 + n),
      ),
      removedPrices: [],
    }));
    const began = performance.now();
    await db.query('select record_bestbook_event_batches($1,$2)', [
      owner,
      JSON.stringify([{ frames }]),
    ]);
    t.diagnostic(
      'Synthetic 8,192-outcome batch: ' +
        Math.round(performance.now() - began) +
        'ms',
    );
    assert.equal(
      (
        await db.query<{ n: number }>(
          'select count(*)::integer n from bestbook_price_history',
        )
      ).rows[0].n,
      16000 + 4000 + 4000 + 8192,
    );
    assert.equal(
      (
        await db.query<{ n: number }>(
          'select count(*)::integer n from bestbook_current_prices',
        )
      ).rows[0].n,
      16000,
    );
    const snapshot = (
      await db.query<{ payload: { prices: { american: number }[] } }>(
        "select payload from bestbook_lines where line_id='line-0'",
      )
    ).rows[0];
    assert.deepEqual(
      snapshot.payload.prices,
      [],
      'a delta does not rewrite the opening market array',
    );
    const current = (
      await db.query<{ payload: { prices: { american: number }[] } }>(
        "select payload from read_bestbook_lines('scale',null,'fd') where payload->>'id'='line-0'",
      )
    ).rows[0];
    assert.ok(
      current.payload.prices[0].american >= 200,
      'API reader uses the current indexed outcomes',
    );
    await db.exec('set role anon');
    await assert.rejects(
      db.query('select * from bestbook_current_prices'),
      /permission denied/,
    );
  } finally {
    await db.close();
  }
});
