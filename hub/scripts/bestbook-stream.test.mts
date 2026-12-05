import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

const require = createRequire(import.meta.url);
const bridge = {
  scenario: 'normal',
  db: null as PGlite | null,
  subscriptions: [] as string[],
  priceFrames: [] as { seq: number }[],
};
(
  globalThis as typeof globalThis & { bestbookFixture: typeof bridge }
).bestbookFixture = bridge;
const stubs: Record<string, string> = {
  'server-only': '',
  './supabase/admin': `export const createAdminClient=()=>({from:()=>{const q={upsert:()=>({abortSignal:async()=>({error:null})}),select:()=>q,in:(key,ids)=>{q.ids=ids;return q},limit:()=>q,abortSignal:async()=>{if(globalThis.bestbookFixture.scenario==='identity-read-failure')return{data:null,error:{code:'timeout'}};const db=globalThis.bestbookFixture.db;const r=await db.query('select id,payload from bestbook_events where id=any($1)',[q.ids]);return{data:r.rows,error:null}}};return q},rpc:(name,args)=>({abortSignal:async()=>{const fixture=globalThis.bestbookFixture;const db=fixture.db;if(name==='record_bestbook_event_batches'&&fixture.scenario==='burst'){for(const b of args.p_batches){if(b.frames)fixture.priceFrames.push(...b.frames);else await db.query('select record_bestbook_frame($1,$2,$3,$4,$5,$6,$7,$8)',[args.p_owner,b.event,b.seq,b.at,b.live,JSON.stringify(b.lines),JSON.stringify(b.removed),b.complete])}return{data:{changed:0},error:null}}try{let result;if(name==='claim_bestbook_stream'||name==='release_bestbook_stream')result=await db.query('select '+name+'($1) value',[args.p_owner]);else if(name==='heartbeat_bestbook_stream')result=await db.query('select heartbeat_bestbook_stream($1,$2,$3) value',[args.p_owner,args.p_live,JSON.stringify(args.p_pending??[])]);else if(name==='record_bestbook_event_batches')result=await db.query('select record_bestbook_event_batches($1,$2) value',[args.p_owner,JSON.stringify(args.p_batches)]);else if(name==='record_bestbook_price_batch')result=await db.query('select record_bestbook_price_batch($1,$2) value',[args.p_owner,JSON.stringify(args.p_frames)]);else result=await db.query('select record_bestbook_frame($1,$2,$3,$4,$5,$6,$7,$8) value',[args.p_owner,args.p_event,args.p_seq,args.p_received_at,args.p_live,JSON.stringify(args.p_lines),JSON.stringify(args.p_removed),args.p_complete]);return{data:result.rows[0].value,error:null}}catch(cause){console.error(cause);return{data:null,error:{code:'failed'}}}}})})`,
  './bestbookClient': `export const events=['nba','nfl','cbb','cfb','nhl'].map(league=>({id:league,league,date:'2026-12-02',start:'2026-12-03T23:00:00Z',away:{id:'AAA',name:'Away'},home:{id:'BBB',name:'Home'}}));export const bestbookEvents=async()=>events;export const bestbookGet=async()=>({})`,
  ws: `import {EventEmitter} from 'node:events';export default class Socket extends EventEmitter{constructor(){super();queueMicrotask(()=>{if(globalThis.bestbookFixture.scenario==='throttled')this.emit('unexpected-response',{}, {statusCode:429,headers:{'retry-after':'5'},resume(){}});else this.emit('open')})}send(raw){const message=JSON.parse(raw);globalThis.bestbookFixture.subscriptions.push(message.id);const line={id:'line-'+message.id,event:message.id,type:'total',period:'full',team:null,player:null,line:200.5,outcomes:[{side:'yes',name:'Over'},{side:'no',name:'Under'}],prices:[{line:'line-'+message.id,book:'fd',side:'yes',american:-110,decimal:1.91,prob:.524,fee:null,size:null,since:Date.now()-1000,book_ts:null}]};if(globalThis.bestbookFixture.scenario==='identity-conflict')line.prices.push(...['kalshi','polymarket','novig','px'].map(book=>({...line.prices[0],book,book_ts:Date.now()-500,fee:0.01,size:20})));queueMicrotask(()=>{this.emit('message',Buffer.from(JSON.stringify({type:'snapshot',sub:message.id,seq:1,live:true,done:true,lines:[line]})));if(message.id==='nhl')setTimeout(()=>{if(globalThis.bestbookFixture.scenario==='burst'){for(let i=0;i<13050;i++)this.emit('message',Buffer.from(JSON.stringify({type:'update',seq:i+2,prices:[{...line.prices[0],line:'line-nba',american:120,decimal:2.2,prob:.4545}]})));return}if(globalThis.bestbookFixture.scenario==='resync'){this.emit('message',Buffer.from(JSON.stringify({type:'resync'})));return}this.emit('message',Buffer.from(JSON.stringify(globalThis.bestbookFixture.scenario==='full-lines'?{type:'update',seq:2,lines:[{...line,id:'line-nba',event:'nba',prices:[{...line.prices[0],line:'line-nba',american:120,decimal:2.2,prob:.4545}]}]}:{type:'update',seq:2,prices:[{...line.prices[0],line:'line-nba',american:120,decimal:2.2,prob:.4545}]})));this.emit('message',Buffer.from(JSON.stringify({type:'update',seq:3,removed_prices:[{line:'line-nba',book:'fd',side:'yes'}]})))},25)})}close(){queueMicrotask(()=>this.emit('close'))}terminate(){}}`,
};
const bundle = await build({
  stdin: {
    contents: "export {collectBestBookStream} from './src/lib/bestbookStream'",
    resolveDir: resolve('.'),
    loader: 'ts',
  },
  bundle: true,
  write: false,
  platform: 'node',
  format: 'cjs',
  plugins: [
    {
      name: 'fixtures',
      setup(builder) {
        builder.onResolve({ filter: /.*/ }, (args) =>
          args.path in stubs
            ? { path: args.path, namespace: 'fixture' }
            : undefined,
        );
        builder.onLoad({ filter: /.*/, namespace: 'fixture' }, (args) => ({
          contents: stubs[args.path],
          loader: 'ts',
          resolveDir: resolve('.'),
        }));
      },
    },
  ],
});
const target = {
  exports: {} as {
    collectBestBookStream: (
      duration: number,
      options?: { continuous?: boolean; signal?: AbortSignal },
    ) => Promise<{ frames: number }>;
  },
};
new Function('require', 'module', 'exports', bundle.outputFiles[0].text)(
  require,
  target,
  target.exports,
);
for (const scenario of [
  'normal', 'full-lines', 'resync', 'burst', 'shutdown',
  'identity-conflict', 'identity-read-failure', 'throttled',
])
  test(
    'shared stream persists ordered snapshots and ' +
      scenario +
      ' without stale quote resurrection',
    { timeout: 30000 },
    async () => {
      const db = new PGlite();
      bridge.db = db;
      bridge.scenario = scenario;
      bridge.subscriptions = [];
      bridge.priceFrames = [];
      const oldKey = process.env.BESTBOOK_API_KEY;
      process.env.BESTBOOK_API_KEY = 'local-fixture';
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
            'supabase/migrations/20261202170224_bestbook_shared_frame_batches.sql',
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
        if (scenario === 'throttled') {
          const began = Date.now();
          const run = target.exports.collectBestBookStream(1000);
          await new Promise((resolve) => setTimeout(resolve, 100));
          assert.equal((await db.query('select 1 from bestbook_stream_lease where owner is not null and expires_at>clock_timestamp()')).rows.length, 1, 'shared lease stays held during provider cooldown');
          assert.equal((await db.query('select 1 from bestbook_events where live')).rows.length, 0, 'cooldown cannot freshen quotes');
          await assert.rejects(run, /last observations preserved/);
          assert.ok(Date.now() - began >= 15000);
        } else if (scenario === 'identity-conflict') {
          const prior = {
            id: 'cfb', league: 'cfb', date: '2026-12-02',
            start: '2026-12-03T23:00:00Z',
            away: { id: 'BBB', name: 'Home' },
            home: { id: 'AAA', name: 'Away' },
          };
          await db.query(
            "insert into bestbook_events(id,league,game_date,start_at,payload,received_at,live,epoch,seq,frame_at) values($1,$2,$3,$4,$5,now(),false,'11111111-1111-4111-8111-111111111111',1,now())",
            [prior.id, prior.league, prior.date, prior.start, JSON.stringify(prior)],
          );
          const receipt = await target.exports.collectBestBookStream(1000) as {
            frames: number; quarantinedEvents: number;
          };
          assert.equal(receipt.quarantinedEvents, 1);
          assert.ok(receipt.frames >= 6, 'unrelated snapshots and NBA changes persist');
          const kept = await db.query<{ payload: unknown; live: boolean }>(
            "select payload,live from bestbook_events where id='cfb'",
          );
          assert.deepEqual(kept.rows[0].payload, prior);
          assert.equal(kept.rows[0].live, false);
          assert.equal((await db.query("select 1 from bestbook_lines where event_id='cfb'")).rows.length, 0);
          assert.equal((await db.query("select 1 from bestbook_events where id in ('nba','nfl','cbb','nhl') and live")).rows.length, 4);
          assert.equal((await db.query("select 1 from bestbook_price_history where event_id='nba'")).rows.length, 7);
          assert.deepEqual((await db.query<{ book: string }>("select book from bestbook_current_prices where event_id='nfl' and payload is not null order by book")).rows.map((row) => row.book), ['fd','kalshi','novig','polymarket','px']);
        } else if (scenario === 'burst') {
          const receipt = (await target.exports.collectBestBookStream(
            1000,
          )) as { frames: number; peakQueuedFrames: number };
          assert.equal(bridge.priceFrames.length, 13050);
          assert.deepEqual(
            bridge.priceFrames.map((frame) => frame.seq),
            Array.from({ length: 13050 }, (_, i) => i + 2),
          );
          assert.ok(
            receipt.peakQueuedFrames < 100,
            'burst observations share bounded queue nodes',
          );
          assert.equal(receipt.frames, 13055);
        } else if (
          scenario === 'normal' ||
          scenario === 'full-lines' ||
          scenario === 'shutdown'
        ) {
          const shutdown = new AbortController();
          const timer =
            scenario === 'shutdown'
              ? setTimeout(() => shutdown.abort(), 300)
              : undefined;
          const receipt = await target.exports.collectBestBookStream(
            1000,
            scenario === 'shutdown'
              ? { continuous: true, signal: shutdown.signal }
              : undefined,
          );
          clearTimeout(timer);
          assert.ok(receipt.frames >= 7);
          const rows = await db.query<{ payload: { prices: unknown[] } }>(
            "select jsonb_build_object('prices',coalesce(jsonb_agg(payload) filter(where payload is not null),'[]')) payload from bestbook_current_prices where event_id='nba'",
          );
          assert.equal(rows.rows[0].payload.prices.length, 0);
          assert.equal(
            (
              await db.query<{ n: number }>(
                "select count(*)::integer n from bestbook_price_history where event_id='nba'",
              )
            ).rows[0].n,
            3,
          );
        } else {
          await assert.rejects(
            target.exports.collectBestBookStream(1000),
            /last observations preserved/,
          );
          assert.equal(
            (await db.query('select 1 from bestbook_events where live')).rows
              .length,
            0,
          );
        }
        assert.deepEqual(bridge.subscriptions, ['identity-read-failure','throttled'].includes(scenario) ? [] : [
          'nba',
          'nfl',
          'cbb',
          'cfb',
          'nhl',
        ]);
        assert.equal(
          (
            await db.query(
              'select 1 from bestbook_stream_lease where expires_at>clock_timestamp()',
            )
          ).rows.length,
          0,
        );
      } finally {
        if (oldKey == null) delete process.env.BESTBOOK_API_KEY;
        else process.env.BESTBOOK_API_KEY = oldKey;
        bridge.db = null;
        await db.close();
      }
    },
  );
