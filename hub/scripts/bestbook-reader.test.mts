import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const fixture = {
  clock: Date.now(),
  delay: 200,
  future: false,
  eventQueries: 0,
  failEvents: false,
  lineQueries: [] as [string, string | null][],
  stale: false,
  cutoff: 0,
  before: null as string | null,
};
(
  globalThis as typeof globalThis & { bestbookReaderFixture: typeof fixture }
).bestbookReaderFixture = fixture;
const stubs: Record<string, string> = {
  'server-only': '',
  './bestbookViewCache':
    'export const bestbookViewCache=async(k,t,load)=>{const value=await load();if(value==null)throw new Error("Null is not a shared cache hit");return{value}}',
  './supabase/admin': `const f=()=>globalThis.bestbookReaderFixture;
    const event=()=>({id:'game',league:'nba',date:'2026-12-02',start:new Date(f().cutoff).toISOString(),away:{id:'BKN',name:'Brooklyn'},home:{id:'OKC',name:'Oklahoma'}});
    export const createAdminClient=()=>({from:()=>{const q={select:()=>q,eq:()=>q,limit:()=>q,abortSignal:async()=>{
      const x=f();
      x.eventQueries++;
      if(x.failEvents)return {error:true};
      const other={...event(),id:'other',away:{id:'NYK',name:'New York'},home:{id:'BOS',name:'Boston'}};
      return {data:[event(),other].map(payload=>({id:payload.id,payload,start_at:payload.start,received_at:new Date(x.clock-1000).toISOString(),live:!x.stale}))};
    }};return q},rpc:(name,args)=>({abortSignal:async()=>{const x=f();x.before=args.p_before;x.lineQueries.push([args.p_event_id,args.p_before]);x.clock+=x.delay;const observed=new Date(args.p_before?Date.parse(args.p_before)-1:x.clock+(x.future?10000:0)).toISOString();return{data:{lines:[{payload:{id:'line',event:args.p_event_id,type:'total',period:'full',team:null,player:null,line:200.5,outcomes:[{side:'yes',name:'Over'}],prices:[{line:'line',book:'fd',side:'yes',american:-110,decimal:1.9091,prob:.5238,fee:null,size:null,since:x.clock-1000,book_ts:null}]},observed_at:observed,changed_at:observed,first_observed_at:observed,opening_prices:[]}]}}}})})`,
};
const bundle = await build({
  stdin: {
    contents: "export {readBestBookView} from './src/lib/bestbookServer'",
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
    readBestBookView: (scope: unknown, options?: unknown) => Promise<{ frozen: boolean } | null>;
  },
};
new Function('require', 'module', 'exports', bundle.outputFiles[0].text)(
  createRequire(import.meta.url),
  target,
  target.exports,
);

for (const scenario of [
  'in-flight',
  'future',
  'crossed-start',
  'frozen',
  'stale',
])
  test(
    'BestBook read validates ' +
      scenario +
      ' observations at completion and preserves kickoff',
    async () => {
      const realNow = Date.now,
        priorKey = process.env.BESTBOOK_API_KEY;
      fixture.clock = realNow();
      fixture.delay = 200;
      fixture.future = scenario === 'future';
      fixture.stale = scenario === 'stale';
      fixture.cutoff =
        fixture.clock +
        (scenario === 'frozen'
          ? -1000
          : scenario === 'crossed-start'
            ? 100
            : 3600000);
      fixture.before = null;
      Date.now = () => fixture.clock;
      process.env.BESTBOOK_API_KEY = 'test';
      try {
        const read = () =>
          target.exports.readBestBookView({
            league: 'nba',
            date: '2026-12-02',
            away: 'BKN',
            home: 'OKC',
            cutoff: new Date(fixture.cutoff).toISOString(),
          });
        if (scenario === 'future')
          await assert.rejects(read, /prices unavailable/);
        else {
          const view = await read();
          if (scenario === 'crossed-start' || scenario === 'stale')
            assert.equal(view, null);
          else {
            assert.ok(view);
            assert.equal(view.frozen, scenario === 'frozen');
          }
          assert.equal(
            fixture.before,
            scenario === 'frozen'
              ? new Date(fixture.cutoff).toISOString()
              : null,
          );
        }
      } finally {
        Date.now = realNow;
        if (priorKey == null) delete process.env.BESTBOOK_API_KEY;
        else process.env.BESTBOOK_API_KEY = priorKey;
      }
    },
  );

test('one NBA overlay coalesces only matching in-flight event reads, never game prices or cutoffs', async () => {
  const priorKey = process.env.BESTBOOK_API_KEY;
  const eventReads = new Map();
  const scope = {
    league: 'nba', date: '2026-12-02', away: 'BKN', home: 'OKC',
    cutoff: new Date(Date.now() + 3600000).toISOString(),
  };
  const earlier = new Date(Date.now() - 60000).toISOString();
  const read = (game = scope, pending = eventReads) =>
    target.exports.readBestBookView(game, { eventReads: pending });
  fixture.clock = Date.now() - 1000;
  fixture.cutoff = Date.parse(scope.cutoff);
  fixture.stale = fixture.future = false;
  fixture.eventQueries = 0;
  fixture.lineQueries = [];
  process.env.BESTBOOK_API_KEY = 'test';
  try {
    const results = await Promise.all([
      read(),
      read({ ...scope, away: 'NYK', home: 'BOS', cutoff: earlier }),
      read({ ...scope, away: 'SAS' }),
    ]);
    assert.deepEqual(results.map(view => view?.frozen ?? null), [false, true, null]);
    assert.equal(fixture.eventQueries, 1);
    assert.deepEqual(fixture.lineQueries, [['game', null], ['other', earlier]]);
    assert.equal(eventReads.size, 0);
    await Promise.all([
      read(), read({ ...scope, date: '2026-12-03' }),
      read({ ...scope, league: 'nfl' }), read(scope, new Map()),
    ]);
    assert.equal(fixture.eventQueries, 5);
    fixture.failEvents = true;
    const failed = await Promise.allSettled([read(), read()]);
    assert.ok(failed.every(result => result.status === 'rejected'));
    assert.equal(fixture.eventQueries, 6);
    assert.equal(eventReads.size, 0);
    fixture.failEvents = false;
    assert.ok(await read());
    assert.equal(fixture.eventQueries, 7);
  } finally {
    fixture.failEvents = false;
    if (priorKey == null) delete process.env.BESTBOOK_API_KEY;
    else process.env.BESTBOOK_API_KEY = priorKey;
  }
});
