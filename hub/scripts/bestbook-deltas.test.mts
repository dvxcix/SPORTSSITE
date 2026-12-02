import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

test('thin batches preserve every price change, withdrawal, relisting and opening; pending events cannot be freshened', async () => {
  const db = new PGlite();
  try {
    await db.exec(
      'create role anon;create role authenticated;create role service_role bypassrls;',
    );
    for (const file of [
      '20261202125201_bestbook_odds_history',
      '20261202161801_bestbook_frame_receipt_order',
      '20261202163852_bestbook_stream_price_deltas',
    ])
      await db.exec(
        await readFile('supabase/migrations/' + file + '.sql', 'utf8'),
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
    await db.exec('set role service_role');
    const owner = '11111111-1111-4111-8111-111111111111';
    await db.query('select claim_bestbook_stream($1)', [owner]);
    const time = Date.now() - 20000,
      stamp = (n: number) => new Date(time + n).toISOString();
    const event = {
      id: 'game',
      league: 'nfl',
      date: '2026-12-03',
      start: new Date(Date.now() + 3600000).toISOString(),
      away: { id: 'KC', name: 'Kansas City' },
      home: { id: 'LAR', name: 'Los Angeles' },
    };
    const price = (american: number, book = 'fd') => ({
      line: 'line',
      book,
      side: 'yes',
      american,
      decimal: 2.2,
      prob: 0.45,
      fee: null,
      size: null,
      since: time,
      book_ts: null,
    });
    const line = {
      id: 'line',
      event: 'game',
      type: 'player_rushing_yards',
      period: 'full',
      player: null,
      team: null,
      line: 10.5,
      outcomes: [{ side: 'yes', name: 'Over' }],
      prices: [price(120), price(130, 'dk')],
    };
    await db.query(
      "select record_bestbook_frame($1,$2,99,$3,true,$4,'[]',true)",
      [owner, event, stamp(0), JSON.stringify([line])],
    );
    await db.exec('reset role');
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
    await db.exec('set role service_role');
    const frame = (
      seq: number,
      n: number,
      prices: unknown[] = [],
      removedPrices: unknown[] = [],
    ) => ({ event, seq, at: stamp(n), live: true, prices, removedPrices });
    const removed = { line: 'line', book: 'fd', side: 'yes' };
    await db.query('select record_bestbook_price_batch($1,$2)', [
      owner,
      JSON.stringify([
        frame(98, 1000, [{ ...price(120), book_ts: time + 1000, size: 200 }]),
        frame(97, 2000, [price(140)]),
        frame(96, 3000, [], [removed]),
        frame(95, 4000, [price(160)]),
        frame(94, 5000, [
          price(170),
          price(180),
          { ...price(190), line: 'unknown' },
        ]),
      ]),
    ]);
    const saved = (
      await db.query<{
        payload: typeof line;
        opening_prices: ReturnType<typeof price>[];
        changed_at: string;
        observed_at: string;
      }>(
        "select payload,opening_prices,changed_at::text,observed_at::text from read_bestbook_lines('game')",
      )
    ).rows[0];
    assert.equal(
      saved.payload.prices.find((p) => p.book === 'fd')?.american,
      180,
    );
    assert.equal(
      saved.payload.prices.find((p) => p.book === 'dk')?.american,
      130,
      'other books survive thin deltas',
    );
    assert.equal(
      saved.opening_prices.find((p) => p.book === 'fd')?.american,
      120,
      'relisting retains the opening',
    );
    assert.equal(Date.parse(saved.changed_at), time + 5000);
    const history = (
      await db.query<{ payload: ReturnType<typeof price> | null }>(
        "select payload from bestbook_price_history where book='fd' order by observed_at,id",
      )
    ).rows.map((r) => r.payload?.american ?? null);
    assert.deepEqual(
      history,
      [120, 140, null, 160, 180],
      'clock/size confirmations do not invent movement; intermediate economic changes survive batching',
    );
    const archived = (
      await db.query<{ payload: typeof line }>(
        'select payload from read_bestbook_lines($1,$2)',
        ['game', stamp(3500)],
      )
    ).rows[0];
    assert.deepEqual(
      archived.payload.prices.map((p) => p.book),
      ['dk'],
      'withdrawn sides remain absent in an as-of archive',
    );
    const firstReceipt = (
      await db.query<{ received_at: string }>(
        'select received_at::text from bestbook_events',
      )
    ).rows[0].received_at;
    await db.query(
      "update bestbook_stream_lease set expires_at=clock_timestamp()+interval '30 seconds'",
    );
    await db.query('select heartbeat_bestbook_stream($1,true,$2)', [
      owner,
      JSON.stringify(['game']),
    ]);
    assert.ok(
      (
        await db.query<{ remaining: number }>(
          'select extract(epoch from expires_at-clock_timestamp())::integer remaining from bestbook_stream_lease',
        )
      ).rows[0].remaining > 250,
      'healthy owners renew a bounded lease',
    );
    assert.equal(
      (
        await db.query<{ received_at: string }>(
          'select received_at::text from bestbook_events',
        )
      ).rows[0].received_at,
      firstReceipt,
    );
    await db.query('select heartbeat_bestbook_stream($1,false)', [owner]);
    assert.equal(
      (await db.query<{ live: boolean }>('select live from bestbook_events'))
        .rows[0].live,
      false,
    );
    await assert.rejects(
      db.query('select record_bestbook_price_batch($1,$2)', [
        owner,
        JSON.stringify([frame(100, 4500, [price(200)])]),
      ]),
      /out of order/,
    );
    const large = Array.from({ length: 256 }, (_, i) =>
      frame(200 + i, 6000 + i * 10, [price(200 + i)]),
    );
    await db.query('select record_bestbook_price_batch($1,$2)', [
      owner,
      JSON.stringify(large),
    ]);
    const burst = (
      await db.query<{ n: number; last: number }>(
        "select count(*)::integer n,max((payload->>'american')::integer) last from bestbook_price_history where book='fd' and observed_at >= $1",
        [stamp(6000)],
      )
    ).rows[0];
    assert.equal(
      burst.n,
      256,
      'all intermediate economic revisions survive a full batch',
    );
    assert.equal(burst.last, 455);
    await db.query(
      "select record_bestbook_price_delta($1,$2,999,$3,true,$4,'[]')",
      [owner, event, stamp(12000), JSON.stringify([price(600)])],
    );
    assert.equal(
      (
        await db.query<{
          payload: { american: number };
          opening_price: { american: number };
        }>(
          "select payload,opening_price from bestbook_current_prices where book='fd'",
        )
      ).rows[0].payload.american,
      600,
    );
    await db.exec('set role anon');
    await assert.rejects(
      db.query('select record_bestbook_price_batch($1,$2)', [owner, '[]']),
      /permission denied/,
    );
  } finally {
    await db.close();
  }
});
