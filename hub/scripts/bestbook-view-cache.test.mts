import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { build } from 'esbuild';

const bridge = {
  remote: new Map<string, unknown>(),
  receipts: [] as unknown[],
  failed: false,
  receiptDelayMs: 0,
  advance: (ms: number) => { void ms; },
};
(
  globalThis as typeof globalThis & { bestbookCacheFixture: typeof bridge }
).bestbookCacheFixture = bridge;
const stubs: Record<string, string> = {
  'server-only': '',
  '@vercel/functions': `export const getCache=()=>({get:async k=>{const f=globalThis.bestbookCacheFixture;if(f.failed)throw Error('cache offline');return f.remote.get(k)??null},set:async(k,v)=>{if(Buffer.byteLength(JSON.stringify(v))>2*1024*1024)throw Error('cache item too large');globalThis.bestbookCacheFixture.remote.set(k,v)},delete:async k=>{globalThis.bestbookCacheFixture.remote.delete(k)}})`,
  './nbaSharedCache': `export const nbaSharedCache=async(k,t,s,load)=>{const value=await load();const f=globalThis.bestbookCacheFixture;f.receipts.push(value);if(Buffer.byteLength(JSON.stringify(value))>1024)throw Error('quote payload reached Postgres cache');const expires=Date.now()+t*1000;f.advance(f.receiptDelayMs);if(expires<=Date.now())throw Error('NBA shared refresh missing');return{value}}`,
};
const bundle = await build({
  stdin: {
    contents: "export {bestbookViewCache} from './src/lib/bestbookViewCache'",
    resolveDir: resolve('.'),
    loader: 'ts',
  },
  bundle: true,
  write: false,
  platform: 'node',
  format: 'cjs',
  plugins: [
    {
      name: 'cache-fixtures',
      setup(b) {
        b.onResolve({ filter: /.*/ }, (a) =>
          a.path in stubs ? { path: a.path, namespace: 'fixture' } : undefined,
        );
        b.onLoad({ filter: /.*/, namespace: 'fixture' }, (a) => ({
          contents: stubs[a.path],
          loader: 'ts',
          resolveDir: resolve('.'),
        }));
      },
    },
  ],
});
type Cache = {
  bestbookViewCache: <T>(
    key: string,
    ttl: number,
    load: () => Promise<T>,
  ) => Promise<{ value: T }>;
};
function instance() {
  const fixtureModule = { exports: {} as Cache };
  new Function('require', 'module', 'exports', bundle.outputFiles[0].text)(
    createRequire(import.meta.url),
    fixtureModule,
    fixtureModule.exports,
  );
  return fixtureModule.exports.bestbookViewCache;
}

test('regional quote cache chunks large payloads, shares readers and keeps only small database receipts', async () => {
  const old = process.env.VERCEL;
  process.env.VERCEL = '1';
  bridge.remote.clear();
  bridge.receipts = [];
  bridge.failed = false;
  try {
    const value = {
      view: { quotes: randomBytes(2 * 1024 * 1024).toString('base64') },
    };
    let loads = 0;
    const load = async () => {
      loads++;
      await new Promise((r) => setTimeout(r, 5));
      return value;
    };
    const first = instance();
    const results = await Promise.all(
      Array.from({ length: 20 }, () => first('quotes', 5, load)),
    );
    assert.equal(loads, 1);
    assert.deepEqual(results[0].value, value);
    assert.equal(bridge.receipts.length, 1);
    assert.ok(Buffer.byteLength(JSON.stringify(bridge.receipts[0])) < 1024);
    const manifest = [...bridge.remote.values()].find(
      (v) => typeof v === 'object' && v != null,
    ) as { id: string; parts: number };
    assert.ok(
      manifest.parts > 1,
      'large incompressible payload uses bounded parts',
    );
    const cold = await instance()('quotes', 5, load);
    assert.deepEqual(cold.value, value);
    assert.equal(
      loads,
      1,
      'another function instance reads the regional cache',
    );
    bridge.remote.delete(manifest.id + ':0');
    await assert.rejects(instance()('quotes', 5, load), /cache unavailable/);
    assert.equal(
      loads,
      1,
      'an evicted payload is never returned as a partial or stale view',
    );
    assert.deepEqual((await instance()('quotes', 5, load)).value, value);
    assert.equal(loads, 2, 'deleted manifest permits a bounded rebuild');
    bridge.failed = true;
    await assert.rejects(instance()('uncached', 5, load), /cache offline/);
    assert.equal(
      loads,
      2,
      'cache failure does not fan out direct database reads',
    );
  } finally {
    bridge.failed = false;
    if (old == null) delete process.env.VERCEL;
    else process.env.VERCEL = old;
  }
});

test('a slow SQL receipt round trip does not expire a fresh quote view during commit', async () => {
  const old = process.env.VERCEL,
    realNow = Date.now;
  let clock = realNow(),
    loads = 0;
  Date.now = () => clock;
  bridge.advance = (ms) => {
    clock += ms;
  };
  bridge.receiptDelayMs = 1200;
  bridge.remote.clear();
  process.env.VERCEL = '1';
  try {
    const cache = instance();
    const load = async () => ({ revision: ++loads, observedAt: clock });
    assert.equal((await cache('slow-receipt', 5, load)).value.revision, 1);
    clock += 5000;
    assert.equal(
      (await cache('slow-receipt', 5, load)).value.revision,
      2,
      'receipt timing cannot extend the quote view lifetime',
    );
  } finally {
    Date.now = realNow;
    bridge.receiptDelayMs = 0;
    bridge.advance = () => {};
    if (old == null) delete process.env.VERCEL;
    else process.env.VERCEL = old;
  }
});

test('expired quote entries re-read instead of extending source freshness', async () => {
  const old = process.env.VERCEL,
    realNow = Date.now;
  process.env.VERCEL = '1';
  bridge.remote.clear();
  let clock = realNow(),
    loads = 0;
  Date.now = () => clock;
  try {
    const cache = instance(),
      load = async () => ({ revision: ++loads, observedAt: clock });
    const a = await cache('expiring', 5, load);
    clock += 6000;
    const b = await cache('expiring', 5, load);
    assert.equal(b.value.revision, 2);
    assert.notEqual(a.value.observedAt, b.value.observedAt);
  } finally {
    Date.now = realNow;
    if (old == null) delete process.env.VERCEL;
    else process.env.VERCEL = old;
  }
});
