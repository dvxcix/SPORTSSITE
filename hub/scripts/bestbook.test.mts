import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyBestBookUpdate,
  bestbookEventMatches,
  bestbookSameEventIdentity,
  bestbookReconnectDelay,
  bestbookMarket,
  bestbookPlayer,
  bestbookPriceTime,
  bestbookLinePriceDelta,
  bestbookVendor,
  validBestBookEvent,
  validBestBookLine,
  type BestBookEvent,
  type BestBookLine,
  type BestBookPrice,
} from '../src/lib/bestbook';
import {
  bestbookGameLines,
  bestbookNbaGameLines,
  mergeBestBookNfl,
  bestbookNbaProps,
  bestbookNativeNbaMilestones,
  nbaIndependentMilestones,
  bestbookNflPlayers,
  type BestBookView,
} from '../src/lib/bestbookProjection';
import { canonicalSportsbook, SPORTSBOOKS } from '../src/lib/sportsbooks';
import type { PaintGame, PaintRoster } from '../src/lib/nbaPaint';
import type { NflOddsPlayer } from '../src/lib/nflOddsTypes';
import { nbaAttachOpenings } from '../src/lib/nbaOddsHistory';

test('provider reconnect cooldown respects a quiet retry and bounds the shared lease wait', () => {
  assert.equal(bestbookReconnectDelay('5'), 15000);
  assert.equal(bestbookReconnectDelay('25'), 26000);
  assert.equal(bestbookReconnectDelay(undefined), 30000);
  assert.equal(bestbookReconnectDelay('invalid'), 30000);
  assert.equal(bestbookReconnectDelay('900'), 60000);
});

test('immutable event identity blocks team reversals but permits schedule/name corrections', () => {
  const game: BestBookEvent = {
    id: 'opaque', league: 'cfb', date: '2026-12-05', start: null,
    away: { id: 'MER', name: 'Mercer' }, home: { id: 'UND', name: 'North Dakota' },
  };
  assert.equal(bestbookSameEventIdentity(game, { ...game, start: '2026-12-05T17:00:00Z', home: { ...game.home, name: 'North Dakota Fighting Hawks' } }), true);
  for (const changed of [
    { ...game, away: game.home, home: game.away },
    { ...game, date: '2026-12-06' },
    { ...game, league: 'nfl' as const },
    { ...game, id: 'different' },
  ]) assert.equal(bestbookSameEventIdentity(game, changed), false);
});

const now = Date.parse('2026-12-02T18:00:00Z'),
  at = new Date(now).toISOString(),
  start = '2026-12-03T01:00:00Z';
const event: BestBookEvent = {
  id: 'opaque-event-id',
  league: 'nba',
  date: '2026-12-02',
  start,
  away: { id: 'BKN', name: 'Brooklyn Nets' },
  home: { id: 'OKC', name: 'Oklahoma City Thunder' },
};
const price = (
  side: 'yes' | 'no' = 'yes',
  book = 'fd',
  odds = -110,
): BestBookPrice => ({
  line: 'opaque-line',
  book,
  side,
  american: odds,
  decimal: 1.9091,
  prob: 0.5238,
  fee: null,
  size: null,
  book_ts: null,
  since: now - 30000,
});
const line = (overrides: Partial<BestBookLine> = {}): BestBookLine => ({
  id: 'opaque-line',
  event: event.id,
  type: 'player_points',
  period: 'full',
  team: null,
  player: { id: 'source-person', name: 'Ajay Mitchell', team: 'OKC' },
  line: 14.5,
  outcomes: [
    { side: 'yes', name: 'Over 14.5' },
    { side: 'no', name: 'Under 14.5' },
  ],
  prices: [price(), price('no')],
  ...overrides,
});

test('repeated full lines retain economic, clock and liquidity changes as exact deltas', () => {
  const before = line();
  const after = line({
    prices: [
      { ...price(), american: 130, book_ts: now, size: 400 },
      price('yes', 'dk', 140),
    ],
  });
  const delta = bestbookLinePriceDelta(before, after);
  assert.ok(delta);
  assert.deepEqual(delta.prices, after.prices);
  assert.deepEqual(delta.removedPrices, [
    { line: before.id, book: 'fd', side: 'no' },
  ]);
  const state = new Map([[before.id, before]]);
  applyBestBookUpdate(state, {
    prices: delta.prices,
    removed_prices: delta.removedPrices,
  });
  assert.deepEqual(state.get(before.id), after);
  assert.deepEqual(bestbookLinePriceDelta(after, after), {
    prices: [],
    removedPrices: [],
  });
  assert.equal(bestbookLinePriceDelta(before, line({ line: 15.5 })), null);
  assert.equal(bestbookLinePriceDelta(undefined, after), null);
  assert.equal(bestbookLinePriceDelta(before, undefined), null);
});
const view = (lines: BestBookLine[]): BestBookView => ({
  event,
  observedAt: at,
  live: true,
  frozen: false,
  cutoff: start,
  lines: lines.map((payload) => ({
    payload,
    observed_at: at,
    changed_at: at,
    first_observed_at: at,
    opening_prices: payload.prices,
  })),
});
const roster = [
  {
    id: 7,
    first_name: 'Ajay',
    last_name: 'Mitchell',
    position: 'G',
    team: {
      id: 25,
      abbreviation: 'OKC',
      full_name: 'Oklahoma City Thunder',
      name: 'Thunder',
    },
  },
] as PaintRoster[];
const game = {
  id: 1,
  visitor_team: { id: 2, abbreviation: 'BKN' },
  home_team: roster[0].team,
  date: event.date,
  datetime: start,
} as PaintGame;

test('all 28 documented provider IDs resolve to distinct stable book IDs and local artwork', () => {
  const offered = SPORTSBOOKS.filter((book) => book.bestbook);
  assert.equal(offered.length, 28);
  assert.equal(new Set(offered.map((book) => book.bestbook)).size, 28);
  for (const book of offered) {
    assert.equal(bestbookVendor(book.bestbook!), book.key);
    assert.equal(canonicalSportsbook(book.bestbook!), book.key);
    assert.match(book.logo, /^\/sportsbooks\//);
  }
  assert.equal(canonicalSportsbook('888sport'), '888sport');
  assert.equal(canonicalSportsbook('b105'), 'bet105');
  assert.equal(canonicalSportsbook('williamhill_us'), 'caesars');
});
test('event matching reads fields, accepts exact schedule aliases and rejects swapped teams or dates', () => {
  assert.ok(validBestBookEvent(event));
  assert.ok(
    bestbookEventMatches(event, {
      league: 'nba',
      date: event.date,
      away: 'BRK',
      home: 'OKC',
    }),
  );
  assert.equal(
    bestbookEventMatches(event, {
      league: 'nba',
      date: event.date,
      away: 'OKC',
      home: 'BKN',
    }),
    false,
  );
  assert.equal(
    bestbookEventMatches(event, {
      league: 'nba',
      date: '2026-12-03',
      away: 'BKN',
      home: 'OKC',
    }),
    false,
  );
  assert.equal(
    bestbookEventMatches(event, {
      league: 'nfl',
      date: event.date,
      away: 'BKN',
      home: 'OKC',
    }),
    false,
  );
});
test('malformed, duplicate, foreign and zero-filled source outcomes are rejected', () => {
  assert.ok(validBestBookLine(line(), event.id));
  for (const bad of [
    line({ event: 'other' }),
    line({ prices: [price(), price()] }),
    line({ prices: [{ ...price(), american: 0 }] }),
    line({ prices: [{ ...price(), line: 'other' }] }),
    line({ outcomes: [{ side: 'no', name: 'Under' }], prices: [price()] }),
  ])
    assert.equal(validBestBookLine(bad, event.id), false);
});
test('stream applies removals, replacements, individual prices and side withdrawals in documented order', () => {
  const state = new Map([['opaque-line', line()]]);
  applyBestBookUpdate(state, {
    removed: ['opaque-line'],
    lines: [line()],
    prices: [price('yes', 'fd', 120)],
    removed_prices: [{ line: 'opaque-line', book: 'fd', side: 'no' }],
  });
  assert.deepEqual(
    state.get('opaque-line')!.prices.map((p) => [p.side, p.american]),
    [['yes', 120]],
  );
  applyBestBookUpdate(state, { removed: ['opaque-line'] });
  assert.equal(state.size, 0);
});
test('exchange freshness uses book timestamp, never an approximate since value or a future clock', () => {
  assert.equal(
    bestbookPriceTime(
      { ...price(), since: now - 999999, book_ts: now - 10 },
      now,
    ),
    now - 10,
  );
  assert.equal(bestbookPriceTime({ ...price(), book_ts: now + 1 }, now), null);
});
test('player identity needs one exact game-roster match, never a first-name fragment or an ambiguous teammate', () => {
  assert.equal(
    bestbookPlayer(line(), [{ id: 1, name: 'Ajay Mitchell', team: 'OKC' }])?.id,
    1,
  );
  assert.equal(bestbookPlayer(line(), [{ name: 'Ajay', team: 'OKC' }]), null);
  assert.equal(
    bestbookPlayer(line(), [{ name: 'Ajay Mitchell', team: 'BKN' }]),
    null,
  );
  assert.equal(
    bestbookPlayer(
      line({ player: { id: 'ajay', name: 'Ajay Mitchell', team: null } }),
      [
        { name: 'Ajay Mitchell', team: 'OKC' },
        { name: 'Ajay Mitchell', team: 'BKN' },
      ],
    ),
    null,
  );
});
test('NBA retains source O/U sides without inventing native N+ markets', () => {
  const quotes = bestbookNbaProps(
    view([line()]),
    game,
    roster,
    'pregame',
    undefined,
    now,
  );
  assert.equal(quotes.length, 2);
  assert.ok(quotes.every(quote => quote.market.type === 'over_under'));
  assert.equal(
    quotes.find((q) => q.market.under_odds != null)!.line_value,
    '14.5',
  );
  const integer = bestbookNbaProps(
    view([line({ line: 14 })]),
    game,
    roster,
    'pregame',
    undefined,
    now,
  );
  assert.ok(integer.every((q) => q.market.type === 'over_under'));
  for (const quote of quotes) {
    assert.equal(
      quote.quoteSource?.priceSince,
      new Date(now - 30000).toISOString(),
    );
    assert.equal(quote.quoteSource?.observedAt, at);
  }
});

test('Circa quotes retain their own clocks, exact sides and withdrawals without inventing rungs', () => {
  const payload = line({ prices: [price('yes', 'circa', 126), price('no', 'circa', -148)] });
  const frame = view([payload]);
  const quotes = bestbookNbaProps(frame, game, roster, 'pregame', 'circa', now);
  assert.equal(quotes.length, 2);
  assert.ok(quotes.every(quote => quote.vendor === 'circa' && quote.line_value === '14.5'));
  assert.equal(quotes.find(quote => quote.market.over_odds != null)?.market.over_odds, 126);
  assert.equal(quotes[0].quoteSource?.observedAt, at);
  assert.equal(quotes[0].quoteSource?.priceSince, new Date(now - 30000).toISOString());
  assert.deepEqual(bestbookNativeNbaMilestones(quotes, []), []);
  assert.deepEqual(bestbookNbaProps(frame, game, roster, 'pregame', 'fanduel', now), []);
  const state = new Map([[payload.id, payload]]);
  applyBestBookUpdate(state, { removed_prices: payload.prices.map(({ line, book, side }) => ({ line, book, side })) });
  assert.deepEqual(bestbookNbaProps(view([...state.values()]), game, roster, 'pregame', 'circa', now), []);
  const player = { id: 10, name: 'Patrick Mahomes', team: 'KC', position: 'QB', markets: [] } as NflOddsPlayer;
  const td = line({ type: 'player_tds', line: 0.5, player: { id: 'qb', name: player.name, team: player.team }, prices: [price('yes', 'circa', 500)] });
  const nfl = bestbookNflPlayers(view([td]), [player], 'circa', now);
  assert.equal(nfl[0].markets[0].propType, 'anytime_td');
  assert.equal(nfl[0].markets[0].offers[0].vendor, 'circa');
  const money = line({ type: 'moneyline', player: null, line: null, prices: payload.prices });
  const books = bestbookGameLines(view([money]), 'pregame', 'circa', now);
  assert.equal(books[0].moneylineAway, 126);
  assert.equal(books[0].moneylineHome, -148);
});
test('NBA full, quarter and opening-minutes contracts remain separate', () => {
  assert.equal(bestbookMarket(line({ period: '1q' }), 'nba'), 'points_1q');
  assert.equal(
    bestbookMarket(line({ period: 'm3' }), 'nba'),
    'points_first3min',
  );
  assert.equal(
    bestbookNbaProps(
      view([line({ period: '2h' })]),
      game,
      roster,
      'pregame',
      undefined,
      now,
    ).length,
    0,
  );
});
test('live NBA never promotes an unchanged pregame quote into a live observation', () => {
  const after = Date.parse(start) + 1000,
    live = { ...view([line()]), observedAt: new Date(after).toISOString() };
  assert.equal(
    bestbookNbaProps(live, game, roster, 'live', undefined, after).length,
    0,
  );
  live.lines[0].payload.prices = live.lines[0].payload.prices.map((p) => ({
    ...p,
    since: after - 100,
  }));
  assert.equal(
    bestbookNbaProps(live, game, roster, 'live', undefined, after).length,
    2,
  );
});
test('a FanDuel N+ price requires the exact independently listed book/player/market/rung', () => {
  const raw = bestbookNbaProps(view([line({ line: 3.5 })]), game, roster, 'pregame', undefined, now);
  const proof = { game_id: game.id, player_id: roster[0].id, vendor: 'fanduel', prop_type: 'points', line_value: '4' };
  assert.deepEqual(bestbookNativeNbaMilestones(raw, []), []);
  for (const different of [
    { vendor: 'draftkings' }, { prop_type: 'rebounds' }, { line_value: '5' }, { player_id: roster[0].id + 1 }, { game_id: game.id + 1 },
  ]) assert.deepEqual(bestbookNativeNbaMilestones(raw, [{ ...proof, ...different }]), []);
  const listed = bestbookNativeNbaMilestones(raw, [proof]);
  assert.equal(listed.length, 1);
  assert.equal(listed[0].line_value, '4');
  assert.deepEqual(listed[0].market, { type: 'milestone', odds: raw.find(quote => quote.market.over_odds != null)!.market.over_odds });
  assert.equal(listed[0].updated_at, at);
  assert.equal(nbaIndependentMilestones(listed).length, 0, 'streamed equivalence cannot certify itself');
  assert.equal(raw.length, 2, 'original over/under selections remain available');
});
test('quarterback passing TD markets stay separate from actual scorer TDs', () => {
  const qb = {
    id: 10,
    name: 'Patrick Mahomes',
    team: 'KC',
    position: 'QB',
    markets: [],
  } as NflOddsPlayer;
  const td = line({
    type: 'player_tds',
    line: 0.5,
    player: { id: 'qb', name: qb.name, team: qb.team },
  });
  const pass = line({
    id: 'passing',
    type: 'player_pass_tds',
    line: 1.5,
    player: td.player,
    prices: [],
  });
  assert.equal(bestbookMarket(pass, 'nfl'), 'passing_tds');
  assert.equal(bestbookMarket(td, 'nfl'), 'anytime_td');
  const players = bestbookNflPlayers(view([td]), [qb], undefined, now);
  assert.equal(players[0].markets[0].propType, 'anytime_td');
  assert.equal(players[0].markets[0].line, 0.5);
  assert.equal(
    bestbookMarket(line({ type: 'player_tds', line: 2.5 }), 'nfl'),
    'three_plus_td',
  );
});
test('moneyline is away/home, spread sign follows declared team, and total remains over/under', () => {
  const money = line({
    type: 'moneyline',
    player: null,
    line: null,
    prices: [price('yes', 'fd', 150), price('no', 'fd', -180)],
  });
  const spread = line({
    id: 'spread',
    type: 'spread',
    player: null,
    team: 'OKC',
    line: -3.5,
    prices: [
      { ...price('yes', 'fd', -115), line: 'spread' },
      { ...price('no', 'fd', -105), line: 'spread' },
    ],
  });
  const total = line({
    id: 'total',
    type: 'total',
    player: null,
    line: 224.5,
    prices: [
      { ...price('yes', 'fd', -112), line: 'total' },
      { ...price('no', 'fd', -108), line: 'total' },
    ],
  });
  const books = bestbookGameLines(
    view([money, spread, total]),
    'pregame',
    undefined,
    now,
  );
  assert.equal(books[0].moneylineAway, 150);
  assert.equal(books[0].moneylineHome, -180);
  assert.equal(books[0].spreadHome, -3.5);
  assert.equal(books[0].spreadAway, 3.5);
  assert.equal(books[0].spreadHomeOdds, -115);
  assert.equal(books[0].totalOverOdds, -112);
  assert.equal(books[0].totalUnderOdds, -108);
});

test('a healthy additional source recovers market readiness without inventing public picks', () => {
  const frame = view([line({ type: 'moneyline', player: null, line: null })]);
  const base = {
    bdlGameId: 1,
    status: 'unavailable' as const,
    capturedAt: null,
    source: 'none' as const,
    players: [],
    gameLines: [],
    picksCapturedAt: null,
  };
  const merged = mergeBestBookNfl(base, frame, undefined, now);
  assert.equal(merged.status, 'ready');
  assert.equal(merged.source, 'live');
  assert.equal(merged.gameLines.length, 1);
  assert.equal(merged.picksCapturedAt, null);
});


test('NBA game markets retain verified source openings without crossing thresholds or future clocks', () => {
  const payload = line({type:'total',player:null,line:214.5});
  const quotes = bestbookNbaGameLines(view([payload]), game, 'pregame', undefined, now);
  const attached = nbaAttachOpenings(game.id, [], quotes, []).gameOdds[0];
  assert.equal(attached.opening?.total_over?.odds, -110);
  assert.equal(attached.opening?.total_over?.line, 214.5);
  assert.equal(attached.opening?.total_over?.at, at);
  const mismatch = {...quotes[0],opening:{total_over:{odds:-120,line:215.5,at}}};
  assert.equal(nbaAttachOpenings(game.id, [], [mismatch], []).gameOdds[0].opening, undefined);
  const future = {...quotes[0],opening:{total_over:{odds:-120,line:214.5,at:new Date(now+1000).toISOString()}}};
  assert.equal(nbaAttachOpenings(game.id, [], [future], []).gameOdds[0].opening, undefined);
});
