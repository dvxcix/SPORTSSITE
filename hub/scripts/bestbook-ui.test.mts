import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { build } from 'esbuild';
import { act, createElement as h, type ComponentType } from 'react';
const require = createRequire(import.meta.url),
  { JSDOM } = require('jsdom');
const win = new JSDOM('<!doctype html><html><body></body></html>', {
  url: 'https://test.invalid/markets',
}).window;
Object.assign(globalThis, {
  window: win,
  document: win.document,
  HTMLElement: win.HTMLElement,
  IS_REACT_ACT_ENVIRONMENT: true,
});
Object.defineProperty(document, 'visibilityState', {
  configurable: true,
  value: 'visible',
});
const { createRoot } = await import('react-dom/client');
const stubs: Record<string, string> = {
  'next/navigation': `export const useSearchParams=()=>new URLSearchParams('?league=nba')`,
  'next/link': `import{createElement as h}from'react';export default({children,...props})=>h('a',props,children)`,
  '@/components/ui/SafeImage': `import{createElement as h}from'react';export const SafeImage=({fallback,...props})=>h('img',props)`,
};
const bundle = await build({
  stdin: {
    contents: "export {MarketsClient} from './src/app/markets/MarketsClient'",
    resolveDir: resolve('.'),
    loader: 'tsx',
  },
  bundle: true,
  write: false,
  format: 'cjs',
  platform: 'node',
  jsx: 'automatic',
  external: ['react', 'react-dom'],
  plugins: [
    {
      name: 'market-ui-fixtures',
      setup(b) {
        b.onResolve({ filter: /\.css$/ }, () => ({
          path: 'styles',
          namespace: 'css',
        }));
        b.onLoad({ filter: /.*/, namespace: 'css' }, () => ({
          contents: 'export default new Proxy({},{get:(_,k)=>k})',
          loader: 'js',
        }));
        b.onResolve({ filter: /.*/ }, (args) =>
          args.path in stubs
            ? { path: args.path, namespace: 'fixture' }
            : undefined,
        );
        b.onLoad({ filter: /.*/, namespace: 'fixture' }, (args) => ({
          contents: stubs[args.path],
          loader: 'tsx',
          resolveDir: resolve('.'),
        }));
      },
    },
  ],
});
const compiled = { exports: {} as { MarketsClient: ComponentType } };
new Function('require', 'module', 'exports', bundle.outputFiles[0].text)(
  require,
  compiled,
  compiled.exports,
);
const nativeFetch = globalThis.fetch;
const at = '2026-12-02T13:00:00Z';
const calls: string[] = [];
globalThis.fetch = async (input: RequestInfo | URL) => {
  const url = new URL(String(input), 'https://test.invalid');
  calls.push(url.pathname + '?' + url.searchParams);
  const league = url.searchParams.get('league') ?? 'nba',
    book = url.searchParams.get('book') ?? 'novig',
    event = {
      id: 'game',
      league,
      date: '2026-12-02',
      start: '2026-12-03T01:00:00Z',
      away: { id: 'BOS', name: 'Celtics' },
      home: { id: 'NYK', name: 'Knicks' },
    };
  if (league === 'cbb') return new Response(JSON.stringify({ events: [] }));
  const prices = [
    {
      line: 'line',
      book: 'novig',
      side: 'yes',
      american: 125,
      decimal: 2.25,
      prob: 0.444,
      fee: 0.01,
      size: 500,
      since: Date.parse(at) - 1000,
      book_ts: Date.parse(at) - 1000,
    },
  ];
  if (url.searchParams.has('history'))
    return Response.json({ history: [{ at, removed: false, prices }] });
  if (!url.searchParams.has('event')) return Response.json({ events: [event] });
  return Response.json({
    event,
    rows: [
      {
        id: 'line:' + book,
        lineId: 'line',
        vendor: book === 'all' ? 'novig' : book,
        type: 'player_points',
        period: 'full',
        player: 'Jayson Tatum',
        team: 'BOS',
        line: 25.5,
        outcomes: [
          { side: 'yes', name: 'Over' },
          { side: 'no', name: 'Under' },
        ],
        prices,
        observedAt: at,
        changedAt: at,
        firstObservedAt: at,
      },
    ],
    types: ['player_points'],
    periods: ['full'],
    total: 1,
    pageSize: 100,
    available: true,
    mode: url.searchParams.get('mode'),
    observedAt: at,
  });
};
for (const [width, theme] of [
  [1440, 'light'],
  [1440, 'dark'],
  [390, 'light'],
  [390, 'dark'],
] as const)
  test(
    'markets flow remains usable at ' +
      width +
      ' in ' +
      theme +
      ' component state',
    async () => {
      Object.defineProperty(window, 'innerWidth', {
        configurable: true,
        value: width,
      });
      document.documentElement.dataset.theme = theme;
      const host = document.createElement('div');
      document.body.append(host);
      const root = createRoot(host);
      const flush = () =>
        act(async () => {
          await new Promise((resolve) => setTimeout(resolve, 10));
        });
      try {
        await act(async () => root.render(h(compiled.exports.MarketsClient)));
        await flush();
        assert.match(host.textContent ?? '', /Jayson Tatum/);
        const books = [...host.querySelectorAll('label')]
          .find((label) => label.textContent?.startsWith('Sportsbook'))!
          .querySelector('select')!;
        assert.equal(books.options.length, 29);
        await act(async () => {
          books.value = 'novigprotected';
          books.dispatchEvent(new win.Event('change', { bubbles: true }));
        });
        await flush();
        assert.ok(calls.at(-1)?.includes('book=novigprotected'));
        const details = host.querySelector('details')!;
        details.open = true;
        assert.match(details.textContent ?? '', /Book timestamp/);
        const history = [...host.querySelectorAll('button')].find(
          (button) => button.textContent === 'History',
        )!;
        await act(async () => history.click());
        await flush();
        assert.ok(host.querySelector('[aria-label="Selected price history"]'));
        assert.ok(
          host.querySelector(
            'figure[aria-label="Observed implied probability"]',
          ),
        );
        const live = [...host.querySelectorAll('button')].find(
          (button) => button.textContent === 'Live',
        )!;
        await act(async () => live.click());
        await flush();
        assert.ok(calls.at(-1)?.includes('mode=live'));
        const leagues = host.querySelector<HTMLSelectElement>('label select')!;
        await act(async () => {
          leagues.value = 'nfl';
          leagues.dispatchEvent(new win.Event('change', { bubbles: true }));
        });
        await flush();
        assert.ok(calls.some((call) => call.includes('league=nfl')));
        await act(async () => {
          leagues.value = 'cbb';
          leagues.dispatchEvent(new win.Event('change', { bubbles: true }));
        });
        await flush();
        const refresh = host.querySelector<HTMLButtonElement>(
          '[aria-label="Refresh markets"]',
        );
        assert.ok(
          refresh && !refresh.disabled,
          'an empty slate can be refreshed after changing leagues',
        );
      } finally {
        await act(async () => root.unmount());
        host.remove();
      }
    },
  );
test.after(() => {
  globalThis.fetch = nativeFetch;
  win.close();
});
