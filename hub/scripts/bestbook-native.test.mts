import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { build } from 'esbuild';
import { act, createElement as h } from 'react';
import {
  nbaPackFullBoard,
  nbaUnpackFullBoard,
  type NbaFullOddsBoard,
} from '../src/lib/nbaFullOddsBoard';
const require = createRequire(import.meta.url);
const { JSDOM } = require('jsdom');
const fixture = {
  odds: -115,
  available: true,
  age: 0,
  unknown: false,
  ttl: 0,
  calls: 0,
  cacheDown: false,
  overUnder: false,
};
Object.assign(globalThis, { nativeOddsFixture: fixture });
const bundle = await build({
  stdin: {
    contents:
      "export{LiveOdds}from'./src/components/research/LiveOdds';export{nbaStreamedOddsBoard}from'./src/lib/nbaStreamedOddsBoard'",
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
      name: 'native-odds-fixtures',
      setup(b) {
        const stubs: Record<string, string> = {
          'server-only': '',
          './bestbookViewCache':
            'export const bestbookViewCache=async(key,ttl,load)=>{globalThis.nativeOddsFixture.ttl=ttl;if(globalThis.nativeOddsFixture.cacheDown)throw Error("cache unavailable");return{value:await load()}}',
            './bestbookResearch': `export const getBestBookNba=async(game,roster,mode,scope)=>{const f=globalThis.nativeOddsFixture;f.calls++;return{available:f.available,props:f.available?[{id:1,game_id:game.id,player_id:f.unknown?999:7,vendor:scope.book,prop_type:scope.market,line_value:['double_double','triple_double'].includes(scope.market)?'0.5':f.overUnder?'19.5':'20',market:f.overUnder?{type:'over_under',over_odds:f.odds,under_odds:120}:{type:'milestone',odds:f.odds},updated_at:new Date(Date.now()-f.age).toISOString(),opening:{over:{odds:-120,at:new Date(Date.now()-60000).toISOString()},...(f.overUnder?{under:{odds:110,at:new Date(Date.now()-60000).toISOString()}}:{})}}]:[]}}`,
        };
        b.onResolve({ filter: /\.css$/ }, () => ({
          path: 'css',
          namespace: 'fixture',
        }));
        b.onResolve({ filter: /.*/ }, (a) =>
          a.path in stubs ? { path: a.path, namespace: 'fixture' } : undefined,
        );
        b.onLoad({ filter: /.*/, namespace: 'fixture' }, (a) => ({
          contents:
            a.path === 'css'
              ? 'export default {value:"odds-value"}'
              : stubs[a.path],
          loader: 'tsx',
          resolveDir: resolve('.'),
        }));
      },
    },
  ],
});
const compiled = {
  exports: {} as {
    LiveOdds: typeof import('../src/components/research/LiveOdds').LiveOdds;
    nbaStreamedOddsBoard: typeof import('../src/lib/nbaStreamedOddsBoard').nbaStreamedOddsBoard;
  },
};
new Function('require', 'module', 'exports', bundle.outputFiles[0].text)(
  require,
  compiled,
  compiled.exports,
);

test('native quote updates animate in place, preserve the node, and respect reduced motion', async () => {
  const win = new JSDOM('<!doctype html><body><div id="root"></div>').window;
  Object.assign(globalThis, {
    window: win,
    document: win.document,
    HTMLElement: win.HTMLElement,
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  let reduced = false,
    animations = 0,
    cancellations = 0;
  win.matchMedia = (() => ({ matches: reduced })) as typeof win.matchMedia;
  win.HTMLElement.prototype.animate = (() => {
    animations++;
    return {
      cancel() {
        cancellations++;
      },
    };
  }) as typeof win.HTMLElement.prototype.animate;
  const { createRoot } = await import('react-dom/client');
  const host = win.document.getElementById('root')!;
  const root = createRoot(host);
  const render = async (
    value: number | null,
    identity = 'game:player:book:market:line',
  ) =>
    act(async () =>
      root.render(h(compiled.exports.LiveOdds, { value, identity })),
    );
  try {
    await render(-110);
    const node = host.firstChild;
    assert.equal(animations, 0, 'initial paint is not a price change');
    await render(-120);
    assert.equal(
      host.firstChild,
      node,
      'price updates do not remount the quote',
    );
    assert.equal(host.textContent, '-120');
    assert.equal(animations, 1);
    assert.equal(
      host
        .querySelector('[data-odds-change]')
        ?.getAttribute('data-odds-change'),
      'shortened',
    );
    await render(-120);
    assert.equal(animations, 1, 'unchanged heartbeats do not flash');
    await render(110);
    assert.equal(animations, 2);
    assert.equal(
      host
        .querySelector('[data-odds-change]')
        ?.getAttribute('data-odds-change'),
      'lengthened',
    );
    await render(130, 'other-book');
    assert.equal(animations, 2, 'switching a contract is not a market move');
    await render(null, 'other-book');
    assert.equal(host.textContent, '—');
    await render(-130, 'other-book');
    assert.equal(
      animations,
      2,
      'unavailable to available is not a fabricated move',
    );
    reduced = true;
    await render(-140, 'other-book');
    assert.equal(animations, 2);
    assert.equal(host.textContent, '-140');
    assert.ok(cancellations >= 2);
  } finally {
    await act(async () => root.unmount());
    win.close();
  }
});

const game = {
  id: 1,
  date: new Date(Date.now()+3600000).toLocaleDateString('en-CA',{timeZone:'America/New_York'}),
  datetime: new Date(Date.now() + 3600000).toISOString(),
  status: 'Scheduled',
  status_state: 'scheduled',
  period: 0,
  home_team: { id: 2, abbreviation: 'DET', full_name: 'Pistons' },
  visitor_team: { id: 1, abbreviation: 'MEM', full_name: 'Grizzlies' },
} as NbaFullOddsBoard['games'][number];
const base = nbaPackFullBoard({
  date: game.date,
  games: [game],
  players: [
    {
      id: 7,
      gameId: 1,
      first_name: 'Ty',
      last_name: 'Jerome',
      position: 'G',
      team: game.visitor_team,
    },
  ],
  cells: [
    {
      gameId: 1,
      playerId: 7,
      vendor: 'fanduel',
      market: 'points',
      line: 20,
      current: { odds: -110, at: new Date().toISOString() },
      opening: null,
      previous: null,
    },
  ],
  failed: [],
  unavailable: [],
  complete: true,
});
const configured = process.env.BESTBOOK_API_KEY;
test('streamed double/triple-double preserve original Yes/No openings and same-side native fallback',async()=>{
  process.env.BESTBOOK_API_KEY='fixture';fixture.overUnder=true;fixture.available=true;fixture.unknown=false;fixture.age=0
  try{for(const market of ['double_double','triple_double']){
    const binaryBase=nbaPackFullBoard({...nbaUnpackFullBoard(base,'points'),cells:[],contract:'over_under',side:'over'})
    const yes=nbaUnpackFullBoard(await compiled.exports.nbaStreamedOddsBoard(binaryBase,[game],market,'fanduel','pregame','milestone'),market)
    assert.equal(yes.contract,'over_under');assert.equal(yes.side,'over');assert.equal(yes.cells[0].line,.5);assert.equal(yes.cells[0].current.odds,-115);assert.equal(yes.cells[0].opening?.odds,-120)
    const no=nbaUnpackFullBoard(await compiled.exports.nbaStreamedOddsBoard(binaryBase,[game],market,'fanduel','pregame','under'),market)
    assert.equal(no.side,'under');assert.equal(no.cells[0].current.odds,120);assert.equal(no.cells[0].opening?.odds,110)
    fixture.available=false
    const native=nbaPackFullBoard({...no,cells:no.cells.map(c=>({...c,current:{...c.current,odds:-300}}))})
    const retained=nbaUnpackFullBoard(await compiled.exports.nbaStreamedOddsBoard(native,[game],market,'fanduel','pregame','under'),market)
    assert.equal(retained.cells[0].current.odds,-300)
    const missing=nbaUnpackFullBoard(await compiled.exports.nbaStreamedOddsBoard(native,[game],market,'fanduel','pregame','over'),market)
    assert.deepEqual(missing.cells,[],'No prices cannot become a Yes fallback')
    fixture.available=true
  }}finally{fixture.overUnder=false;fixture.available=true;if(configured==null)delete process.env.BESTBOOK_API_KEY;else process.env.BESTBOOK_API_KEY=configured}
})
test('an exchange without native milestones automatically displays real O/U and keeps the requested side',async()=>{
  process.env.BESTBOOK_API_KEY='fixture';fixture.overUnder=true;fixture.available=true;fixture.unknown=false;fixture.age=0
  try{
    const over=nbaUnpackFullBoard(await compiled.exports.nbaStreamedOddsBoard(base,[game],'points','novig','pregame'),'points')
    assert.equal(over.contract,'over_under');assert.equal(over.side,'over')
    assert.equal(over.cells.length,1);assert.equal(over.cells[0].vendor,'novig');assert.equal(over.cells[0].line,19.5)
    const under=nbaUnpackFullBoard(await compiled.exports.nbaStreamedOddsBoard(base,[game],'points','prophetx','pregame','under'),'points')
    assert.equal(under.contract,'over_under');assert.equal(under.side,'under');assert.equal(under.cells[0].current.odds,120);assert.equal(under.cells[0].opening?.odds,110)
    fixture.available=false
    const unavailable=nbaUnpackFullBoard(await compiled.exports.nbaStreamedOddsBoard(base,[game],'points','prophetx','pregame','under'),'points')
    assert.equal(unavailable.contract,'over_under');assert.equal(unavailable.cells.length,0,'a missing under source cannot fall back to milestone prices')
  }finally{fixture.overUnder=false;fixture.available=true;if(configured==null)delete process.env.BESTBOOK_API_KEY;else process.env.BESTBOOK_API_KEY=configured}
})
test('a cached native NBA roster receives fresh streamed prices without rewriting research', async () => {
  process.env.BESTBOOK_API_KEY = 'fixture';
  try {
    fixture.age = 0;
    fixture.available = true;
    fixture.unknown = false;
    fixture.odds = -115;
    const first = await compiled.exports.nbaStreamedOddsBoard(
      base,
      [game],
      'points',
      'kalshi',
      'pregame',
    );
    fixture.odds = -125;
    const next = await compiled.exports.nbaStreamedOddsBoard(
      base,
      [game],
      'points',
      'kalshi',
      'pregame',
    );
    assert.equal(
      nbaUnpackFullBoard(first, 'points').cells.find(
        (c) => c.vendor === 'kalshi',
      )?.current.odds,
      -115,
    );
    assert.equal(
      nbaUnpackFullBoard(next, 'points').cells.find(
        (c) => c.vendor === 'kalshi',
      )?.current.odds,
      -125,
    );
    assert.equal(
      base.quotes.length,
      1,
      'the heavy cache does not acquire streamed prices',
    );
    assert.deepEqual(first.players, base.players);
    assert.equal(fixture.ttl, 5, 'viewers share the short price cache');
    assert.ok(first.books.includes('novigprotected'));
  } finally {
    if (configured == null) delete process.env.BESTBOOK_API_KEY;
    else process.env.BESTBOOK_API_KEY = configured;
  }
});
test('a large slate keeps all player market activity through a streamed quote update',async()=>{
  process.env.BESTBOOK_API_KEY='fixture';fixture.age=0;fixture.available=true;fixture.unknown=false
  const at=new Date().toISOString(),before=new Date(Date.now()-3600000).toISOString()
  const players=Array.from({length:360},(_,i)=>({...base.players[0],id:7+i,gameId:game.id+Math.floor(i/30),
    publicShares:{opening:null,previous:null,current:{team:null,category:null,picks:{count:100+i,at}},
      markets:Array.from({length:24},(_,j)=>['market_'+j,100+i,.123456789012345,.234567890123456,null,at,before,null,0,[.234567890123456,.345678901234567,null,at,before,null]])}}))
  const full=nbaPackFullBoard({...nbaUnpackFullBoard(base,'points'),players} as NbaFullOddsBoard)
  assert.ok(Buffer.byteLength(JSON.stringify(full))>1_048_576)
  try{
    const updated=await compiled.exports.nbaStreamedOddsBoard(full,[game],'points','kalshi','pregame')
    assert.deepEqual(updated.players,full.players,'streaming must never reapply the lossy 1MB packer')
    assert.ok(nbaUnpackFullBoard(updated,'points').cells.some(cell=>cell.vendor==='kalshi'))
  }finally{if(configured==null)delete process.env.BESTBOOK_API_KEY;else process.env.BESTBOOK_API_KEY=configured}
})

test('withdrawn, expired and unmatched streamed quotes cannot survive in native NBA cells', async () => {
  process.env.BESTBOOK_API_KEY = 'fixture';
  try {
    fixture.available = false;
    let next = await compiled.exports.nbaStreamedOddsBoard(
      base,
      [game],
      'points',
      'kalshi',
      'pregame',
    );
    assert.equal(nbaUnpackFullBoard(next, 'points').cells.length, 1);
    fixture.available = true;
    fixture.age = 45001;
    next = await compiled.exports.nbaStreamedOddsBoard(
      base,
      [game],
      'points',
      'kalshi',
      'pregame',
    );
    assert.deepEqual(
      next,
      base,
      'cache receipt cannot extend stale source time',
    );
    fixture.age = 0;
    fixture.unknown = true;
    next = await compiled.exports.nbaStreamedOddsBoard(
      base,
      [game],
      'points',
      'kalshi',
      'pregame',
    );
    assert.equal(
      nbaUnpackFullBoard(next, 'points').cells.length,
      1,
      'only the existing roster is eligible',
    );
    fixture.cacheDown = true;
    assert.deepEqual(await compiled.exports.nbaStreamedOddsBoard(base,[game],'points','kalshi','pregame'),base,'optional source read failure preserves the native board');
    fixture.cacheDown = false;
  } finally {
    fixture.unknown = false;
    fixture.cacheDown = false;
    if (configured == null) delete process.env.BESTBOOK_API_KEY;
    else process.env.BESTBOOK_API_KEY = configured;
  }
});
