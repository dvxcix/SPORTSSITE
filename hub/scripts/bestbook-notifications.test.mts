import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';

test('odds invalidation shares one channel, coalesces bursts, ignores hidden/offline views and cleans up', async () => {
  const fixture = {
    handler: null as null | (() => void),
    channels: 0,
    closed: 0,
  };
  Object.assign(globalThis, { bookNotificationsFixture: fixture });
  const bundled = await build({
    stdin: {
      contents: "export{watchBookUpdates}from'./src/lib/watchBookUpdates'",
      resolveDir: resolve('.'),
      loader: 'ts',
    },
    bundle: true,
    write: false,
    platform: 'node',
    format: 'cjs',
    plugins: [
      {
        name: 'client-fixture',
        setup(b) {
          b.onResolve({ filter: /supabase\/client$/ }, () => ({
            path: 'client',
            namespace: 'fixture',
          }));
          b.onLoad({ filter: /.*/, namespace: 'fixture' }, () => ({
            contents: `export const createClient=()=>({channel:()=>{globalThis.bookNotificationsFixture.channels++;const channel={on:(_type,_filter,handler)=>{globalThis.bookNotificationsFixture.handler=handler;return channel},subscribe:()=>channel};return channel},removeChannel:async()=>{globalThis.bookNotificationsFixture.closed++}})`,
            loader: 'js',
          }));
        },
      },
    ],
  });
  const target = {
    exports: {} as {
      watchBookUpdates: (league: string, refresh: () => void) => () => void;
    },
  };
  new Function('require', 'module', 'exports', bundled.outputFiles[0].text)(
    createRequire(import.meta.url),
    target,
    target.exports,
  );
  const nativeSet = globalThis.setTimeout,
    nativeClear = globalThis.clearTimeout;
  const previousDocument = Object.getOwnPropertyDescriptor(
      globalThis,
      'document',
    ),
    previousNavigator = Object.getOwnPropertyDescriptor(
      globalThis,
      'navigator',
    );
  const document = { visibilityState: 'visible' },
    navigator = { onLine: true };
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: document,
  });
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: navigator,
  });
  const timers = new Map<number, () => Promise<void>>();
  let id = 0,
    a = 0,
    b = 0;
  globalThis.setTimeout = ((callback: () => Promise<void>) => {
    timers.set(++id, callback);
    return id;
  }) as unknown as typeof setTimeout;
  globalThis.clearTimeout = ((timer: number) => {
    timers.delete(timer);
  }) as unknown as typeof clearTimeout;
  const fire = async () => {
    const pending = [...timers.values()];
    timers.clear();
    for (const callback of pending) await callback();
  };
  try {
    const stopA = target.exports.watchBookUpdates('nba', () => {
        a++;
      }),
      stopB = target.exports.watchBookUpdates('nba', () => {
        b++;
      });
    assert.equal(fixture.channels, 1);
    for (let i = 0; i < 100; i++) fixture.handler!();
    assert.equal(timers.size, 2, 'one scheduled refresh per visible consumer');
    await fire();
    assert.equal(a, 1);
    assert.equal(b, 1);
    assert.equal(
      timers.size,
      2,
      'one trailing read crosses the shared cache TTL',
    );
    await fire();
    assert.equal(a, 2);
    assert.equal(b, 2);
    assert.equal(
      timers.size,
      0,
      'no refresh loop without another source update',
    );
    document.visibilityState = 'hidden';
    fixture.handler!();
    assert.equal(timers.size, 0);
    document.visibilityState = 'visible';
    navigator.onLine = false;
    fixture.handler!();
    assert.equal(timers.size, 0);
    navigator.onLine = true;
    stopA();
    assert.equal(fixture.closed, 0);
    fixture.handler!();
    await fire();
    assert.equal(a, 2);
    assert.equal(b, 3);
    fixture.handler!();
    stopB();
    assert.equal(fixture.closed, 1);
    assert.equal(timers.size, 0);
  } finally {
    globalThis.setTimeout = nativeSet;
    globalThis.clearTimeout = nativeClear;
    if (previousDocument)
      Object.defineProperty(globalThis, 'document', previousDocument);
    else Reflect.deleteProperty(globalThis, 'document');
    if (previousNavigator)
      Object.defineProperty(globalThis, 'navigator', previousNavigator);
    else Reflect.deleteProperty(globalThis, 'navigator');
  }
});
