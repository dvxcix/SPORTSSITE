import { createHash } from 'node:crypto';
import {
  bestbookMarket,
  bestbookPlayer,
  bestbookPriceTime,
  bestbookTeam,
  bestbookVendor,
  BESTBOOK_MARKETS,
  type BestBookEvent,
  type BestBookPrice,
  type BestBookStoredLine,
} from './bestbook';
import type {
  PaintGame,
  PaintGameOdds,
  PaintProp,
  PaintRoster,
} from './nbaPaint';
import type {
  NflGameLineBook,
  NflOddsPlayer,
  NflPlayerMarket,
  SidelineOddsBoard,
} from './nflOddsTypes';

export type BestBookSource = {
  provider: 'bestbook';
  lineId: string;
  period: string;
  observedAt: string;
  changedAt: string;
  firstObservedAt: string;
  priceSince: string;
  bookAt: string | null;
  fee: number | null;
  size: number | null;
  decimal: number;
  probability: number;
};
export type BestBookView = {
  event: BestBookEvent;
  lines: BestBookStoredLine[];
  observedAt: string;
  live: boolean;
  frozen: boolean;
  cutoff: string | null;
};
const id = (key: string) =>
  -8_000_000_000_000 -
  parseInt(createHash('sha256').update(key).digest('hex').slice(0, 12), 16);
export const bestbookQuoteId = id;
export function bestbookSource(
  row: BestBookStoredLine,
  price: BestBookPrice,
  view: BestBookView,
): BestBookSource {
  return {
    provider: 'bestbook',
    lineId: row.payload.id,
    period: row.payload.period,
    observedAt: view.frozen ? row.observed_at : view.observedAt,
    changedAt: row.changed_at,
    firstObservedAt: row.first_observed_at,
    priceSince: new Date(price.since).toISOString(),
    bookAt:
      price.book_ts == null ? null : new Date(price.book_ts).toISOString(),
    fee: price.fee,
    size: price.size,
    decimal: price.decimal,
    probability: price.prob,
  };
}
function usablePrice(
  price: BestBookPrice,
  view: BestBookView,
  mode: 'pregame' | 'live',
  now: number,
) {
  const sourceAt = bestbookPriceTime(price, now),
    cutoff = Date.parse(view.cutoff ?? '');
  if (
    sourceAt == null ||
    !bestbookVendor(price.book) ||
    !Number.isFinite(cutoff)
  )
    return false;
  if (mode === 'live') return sourceAt >= cutoff && !view.frozen && view.live;
  return (
    Date.parse(
      view.frozen ? (view.lines[0]?.observed_at ?? '') : view.observedAt,
    ) < cutoff
  );
}
function prices(
  row: BestBookStoredLine,
  view: BestBookView,
  mode: 'pregame' | 'live',
  now: number,
  book?: string,
) {
  return row.payload.prices.filter(
    (price) =>
      usablePrice(price, view, mode, now) &&
      (!book || bestbookVendor(price.book) === book),
  );
}
function opening(row: BestBookStoredLine, price: BestBookPrice) {
  return row.opening_prices.find(
    (item) => item.book === price.book && item.side === price.side,
  );
}
export function bestbookNbaProps(
  view: BestBookView,
  game: PaintGame,
  roster: PaintRoster[],
  mode: 'pregame' | 'live' = 'pregame',
  book?: string,
  now = Date.now(),
): PaintProp[] {
  const people = roster.map((player) => ({
    ...player,
    name: player.first_name + ' ' + player.last_name,
    teamCode: player.team.abbreviation,
    team: player.team.abbreviation,
    original: player,
  }));
  const output: PaintProp[] = [];
  for (const row of view.lines) {
    const line = row.payload,
      market = bestbookMarket(line, 'nba'),
      player = bestbookPlayer(line, people);
    if (
      !market ||
      !player ||
      line.line == null ||
      line.line < 0 ||
      !['full', '1q', 'm3'].includes(line.period)
    )
      continue;
    for (const price of prices(row, view, mode, now, book)) {
      const source = bestbookSource(row, price, view),
        vendor = bestbookVendor(price.book)!,
        first = opening(row, price),
        side = price.side === 'yes' ? 'over' : 'under';
      const quote: PaintProp = {
        id: id(line.id + ':' + price.book + ':' + price.side),
        game_id: game.id,
        player_id: player.original.id,
        vendor,
        prop_type: market,
        line_value: String(line.line),
        market: { type: 'over_under', [side + '_odds']: price.american },
        updated_at: source.observedAt,
        quoteSource: source,
        ...(first
          ? {
              opening: {
                [side]: {
                  odds: first.american,
                  at: first.observed_at ?? row.first_observed_at,
                },
              },
            }
          : {}),
      };
      output.push(quote);
    }
  }
  return output;
}

export type BestBookNativeMilestone = Pick<PaintProp, 'game_id' | 'player_id' | 'vendor' | 'prop_type' | 'line_value'>;

/** A normalized O/U line proves its price, not the book's native N+ menu.
 * Refresh an equivalent milestone only when an independent source actually
 * lists that exact game/player/book/market/rung. Never use BestBook as its
 * own proof; retain every unconverted O/U quote in its original format. */
export function bestbookNativeNbaMilestones(quotes: PaintProp[], native: BestBookNativeMilestone[]): PaintProp[] {
  const key = (quote: BestBookNativeMilestone) => JSON.stringify([quote.game_id, quote.player_id, quote.vendor, quote.prop_type, Number(quote.line_value)]);
  const listed = new Set(native.map(key));
  return quotes.flatMap(quote => {
    const target = Number(quote.line_value) + 0.5;
    if (quote.market.type !== 'over_under' || quote.market.over_odds == null || !Number.isInteger(target)
      || ['double_double', 'triple_double'].includes(quote.prop_type) || !listed.has(key({ ...quote, line_value: String(target) }))) return [];
    return [{ ...quote, id: id(quote.id + ':native-milestone'), line_value: String(target), market: { type: 'milestone' as const, odds: quote.market.over_odds },
      opening: quote.opening?.over ? { over: quote.opening.over } : undefined }];
  });
}

export function nbaIndependentMilestones(quotes: PaintProp[]): BestBookNativeMilestone[] {
  return quotes.filter(quote => quote.market.type === 'milestone' && quote.oddsProvider !== 'bestbook' && quote.quoteSource?.provider !== 'bestbook');
}
const category = (market: string): NflPlayerMarket['category'] =>
  market.includes('td')
    ? 'touchdowns'
    : market.startsWith('passing') ||
        market === 'interceptions' ||
        market === 'longest_pass'
      ? 'passing'
      : market.startsWith('rushing') || market === 'longest_rush'
        ? 'rushing'
        : market.includes('receiv') || market === 'receptions'
          ? 'receiving'
          : market.includes('kicking') ||
              market === 'fg_made' ||
              market === 'extra_points'
            ? 'kicking'
            : 'defense';
export function bestbookNflPlayers(
  view: BestBookView,
  roster: NflOddsPlayer[],
  book?: string,
  now = Date.now(),
): NflOddsPlayer[] {
  const people = new Map<number, NflOddsPlayer>();
  for (const row of view.lines) {
    const line = row.payload,
      propType = bestbookMarket(line, 'nfl'),
      player = bestbookPlayer(line, roster);
    if (!player || !propType || line.period !== 'full') continue;
    const scorer = propType === 'anytime_td' || propType === 'first_td',
      multiple = /^(two|three|four)_plus_td$/.test(propType);
    const lineValue = scorer
      ? 0.5
      : multiple
        ? Number(line.line) + 0.5
        : line.line;
    if (lineValue == null || lineValue < 0) continue;
    for (const price of prices(row, view, 'pregame', now, book)) {
      if ((scorer || multiple) && price.side !== 'yes') continue;
      const source = bestbookSource(row, price, view),
        vendor = bestbookVendor(price.book)!,
        first = opening(row, price);
      const current = people.get(player.id) ?? { ...player, markets: [] },
        markets = new Map(
          current.markets.map((market) => [market.key, market]),
        );
      const add = (
        type: 'milestone' | 'over_under',
        target: number,
        value: Record<string, number>,
      ) => {
        const key =
          propType +
          ':' +
          target +
          (type === 'over_under' ? ':over_under' : '');
        const market = markets.get(key) ?? {
          key,
          propType,
          label: BESTBOOK_MARKETS[line.type]?.label ?? line.type,
          category: category(propType),
          line: target,
          offers: [],
        };
        const field =
          type === 'milestone'
            ? 'odds'
            : price.side === 'yes'
              ? 'over'
              : 'under';
        market.offers.push({
          vendor,
          line: target,
          openingLine: target,
          type,
          current: value,
          opening: first ? { [field]: first.american } : null,
          updatedAt: source.observedAt,
          quoteSource: source,
        });
        markets.set(key, market);
      };
      if (scorer || multiple)
        add('milestone', lineValue, { odds: price.american });
      else {
        add('over_under', lineValue, {
          [price.side === 'yes' ? 'over' : 'under']: price.american,
        });
        if (price.side === 'yes' && Number.isInteger(lineValue + 0.5) && player.markets.some(market =>
          market.propType === propType && market.line === lineValue + 0.5 && market.offers.some(offer =>
            offer.vendor === vendor && offer.type === 'milestone' && offer.oddsProvider !== 'bestbook' && offer.quoteSource?.provider !== 'bestbook')))
          add('milestone', lineValue + 0.5, { odds: price.american });
      }
      people.set(player.id, { ...current, markets: [...markets.values()] });
    }
  }
  // Coalesce sides only when their independently stored observations agree.
  return [...people.values()].map((player) => ({
    ...player,
    markets: player.markets.map((market) => {
      const offers = new Map<string, (typeof market.offers)[number]>();
      for (const offer of market.offers) {
        const key = offer.vendor + ':' + offer.type + ':' + offer.updatedAt;
        const prior = offers.get(key);
        offers.set(
          key,
          prior
            ? {
                ...prior,
                current: { ...prior.current, ...offer.current },
                opening:
                  prior.opening || offer.opening
                    ? { ...prior.opening, ...offer.opening }
                    : null,
              }
            : offer,
        );
      }
      return { ...market, offers: [...offers.values()] };
    }),
  }));
}
export function bestbookGameLines(
  view: BestBookView,
  mode: 'pregame' | 'live' = 'pregame',
  book?: string,
  now = Date.now(),
): NflGameLineBook[] {
  const books = new Map<string, NflGameLineBook>(),
    chosen = new Map<string, { score: number; id: string }>();
  for (const row of view.lines) {
    const line = row.payload;
    if (
      line.period !== 'full' ||
      !['moneyline', 'spread', 'total'].includes(line.type)
    )
      continue;
    const vendors = [
      ...new Set(prices(row, view, mode, now, book).map((price) => price.book)),
    ];
    for (const rawBook of vendors) {
      const vendor = bestbookVendor(rawBook)!,
        sides = prices(row, view, mode, now, book).filter(
          (price) => price.book === rawBook,
        ),
        yes = sides.find((price) => price.side === 'yes'),
        no = sides.find((price) => price.side === 'no');
      const score =
          sides.reduce((sum, price) => sum + Math.abs(price.prob - 0.5), 0) +
          (sides.length < 2 ? 2 : 0),
        key = vendor + ':' + line.type,
        prior = chosen.get(key);
      if (
        prior &&
        (prior.score < score || (prior.score === score && prior.id < line.id))
      )
        continue;
      if (
        line.type === 'spread' &&
        (line.line == null ||
          !line.team ||
          ![view.event.away.id, view.event.home.id].some(
            (team) => bestbookTeam(team) === bestbookTeam(line.team!),
          ))
      )
        continue;
      chosen.set(key, { score, id: line.id });
      const current = books.get(vendor) ?? {
        vendor,
        spreadHome: null,
        spreadHomeOdds: null,
        spreadAway: null,
        spreadAwayOdds: null,
        moneylineHome: null,
        moneylineAway: null,
        total: null,
        totalOverOdds: null,
        totalUnderOdds: null,
        opening: null,
        updatedAt: view.observedAt,
      };
      const old = current.opening ?? {
        spreadHome: null,
        spreadHomeOdds: null,
        spreadAway: null,
        spreadAwayOdds: null,
        moneylineHome: null,
        moneylineAway: null,
        total: null,
        totalOverOdds: null,
        totalUnderOdds: null,
      };
      const firstYes = yes ? opening(row, yes) : null,
        firstNo = no ? opening(row, no) : null;
      const firstAt = (p: BestBookPrice | null | undefined) =>
        p?.observed_at ?? row.first_observed_at;
      const times = current.openingObservedAt ?? {};
      if (line.type === 'moneyline') {
        old.moneylineAway = firstYes?.american ?? null;
        old.moneylineHome = firstNo?.american ?? null;
        times.moneyline_away = firstAt(firstYes);
        times.moneyline_home = firstAt(firstNo);
      }
      if (line.type === 'total') {
        old.total = line.line;
        old.totalOverOdds = firstYes?.american ?? null;
        old.totalUnderOdds = firstNo?.american ?? null;
        times.total_over = firstAt(firstYes);
        times.total_under = firstAt(firstNo);
      }
      if (line.type === 'spread') {
        const away =
          bestbookTeam(line.team!) === bestbookTeam(view.event.away.id);
        old.spreadAway = away ? line.line : -line.line!;
        old.spreadHome = -old.spreadAway!;
        old.spreadAwayOdds = (away ? firstYes : firstNo)?.american ?? null;
        old.spreadHomeOdds = (away ? firstNo : firstYes)?.american ?? null;
        times.spread_away = firstAt(away ? firstYes : firstNo);
        times.spread_home = firstAt(away ? firstNo : firstYes);
      }
      current.opening = old;
      current.openingObservedAt = times;
      if (line.type === 'moneyline') {
        current.moneylineAway = yes?.american ?? null;
        current.moneylineHome = no?.american ?? null;
      }
      if (line.type === 'total' && line.line != null) {
        current.total = line.line;
        current.totalOverOdds = yes?.american ?? null;
        current.totalUnderOdds = no?.american ?? null;
      }
      if (line.type === 'spread') {
        const away =
          bestbookTeam(line.team!) === bestbookTeam(view.event.away.id);
        current.spreadAway = away ? line.line : -line.line!;
        current.spreadHome = -current.spreadAway!;
        current.spreadAwayOdds = (away ? yes : no)?.american ?? null;
        current.spreadHomeOdds = (away ? no : yes)?.american ?? null;
      }
      books.set(vendor, current);
    }
  }
  return [...books.values()];
}
export function bestbookNbaGameLines(
  view: BestBookView,
  game: PaintGame,
  mode: 'pregame' | 'live' = 'pregame',
  book?: string,
  now = Date.now(),
): PaintGameOdds[] {
  return bestbookGameLines(view, mode, book, now).map((line) => ({
    id: id(view.event.id + ':' + line.vendor),
    game_id: game.id,
    vendor: line.vendor,
    oddsProvider: 'bestbook',
    spread_home_value: line.spreadHome == null ? null : String(line.spreadHome),
    spread_away_value: line.spreadAway == null ? null : String(line.spreadAway),
    spread_home_odds: line.spreadHomeOdds,
    spread_away_odds: line.spreadAwayOdds,
    moneyline_home_odds: line.moneylineHome,
    moneyline_away_odds: line.moneylineAway,
    total_value: line.total == null ? null : String(line.total),
    total_over_odds: line.totalOverOdds,
    total_under_odds: line.totalUnderOdds,
    updated_at: view.observedAt,
    opening: Object.fromEntries(
      Object.entries({
        spread_home: [line.opening?.spreadHomeOdds, line.opening?.spreadHome],
        spread_away: [line.opening?.spreadAwayOdds, line.opening?.spreadAway],
        moneyline_home: [line.opening?.moneylineHome, null],
        moneyline_away: [line.opening?.moneylineAway, null],
        total_over: [line.opening?.totalOverOdds, line.opening?.total],
        total_under: [line.opening?.totalUnderOdds, line.opening?.total],
      }).flatMap(([key, [odds, value]]) =>
        odds == null
          ? []
          : [
              [
                key,
                {
                  odds,
                  line: value ?? null,
                  at: line.openingObservedAt?.[key] ?? view.observedAt,
                },
              ],
            ],
      ),
    ),
  }));
}
/** Replace complete source scopes, instead of reviving a withdrawn old offer. */
export function mergeBestBookNfl(
  base: SidelineOddsBoard,
  view: BestBookView,
  book?: string,
  now = Date.now(),
): SidelineOddsBoard {
  const projected = bestbookNflPlayers(view, base.players, book, now),
    byId = new Map(projected.map((player) => [player.id, player]));
  const gameLines = bestbookGameLines(view, 'pregame', book, now);
  const hasQuotes =
    projected.some((player) =>
      player.markets.some((market) => market.offers.length),
    ) || gameLines.length > 0;
  return {
    ...base,
    ...(hasQuotes
      ? {
          status: 'ready' as const,
          source: view.frozen ? ('snapshot' as const) : ('live' as const),
        }
      : {}),
    capturedAt:
      [base.capturedAt, view.observedAt]
        .filter((at): at is string => !!at)
        .sort()
        .at(-1) ?? base.capturedAt,
    gameLines: [
      ...base.gameLines.filter(
        (line) =>
          !gameLines.some((other) => other.vendor === line.vendor),
      ),
      ...gameLines,
    ],
    players: base.players.map((player) => {
      const extra = byId.get(player.id);
      if (!extra) return player;
      const markets = new Map(
        player.markets.map((market) => [market.key, market]),
      );
      for (const market of extra.markets) {
        const prior = markets.get(market.key);
        markets.set(market.key, {
          ...market,
          offers: [
            ...(prior?.offers ?? []).filter(
              (offer) =>
                !market.offers.some((other) => other.vendor === offer.vendor),
            ),
            ...market.offers,
          ],
        });
      }
      return { ...player, markets: [...markets.values()] };
    }),
  };
}

/** Reference contracts keep all books represented without shipping every
 * alternative threshold into every research row. Full ladders are read by scope. */
export function bestbookReferenceProps(quotes: PaintProp[]) {
  const groups = new Map<string, PaintProp[]>();
  for (const quote of quotes) {
    const key = [
      quote.player_id,
      quote.vendor,
      quote.prop_type,
      quote.market.type,
    ].join(':');
    const group = groups.get(key);
    if (group) group.push(quote);
    else groups.set(key, [quote]);
  }
  const selected: PaintProp[] = [];
  const probability = (odds: number) =>
    odds > 0 ? 100 / (odds + 100) : -odds / (-odds + 100);
  for (const group of groups.values()) {
    const odds = (quote: PaintProp) =>
      quote.market.odds ?? quote.market.over_odds ?? quote.market.under_odds;
    const ordered = [...group].sort(
      (a, b) =>
        Math.abs(probability(odds(a)!) - 0.5) -
          Math.abs(probability(odds(b)!) - 0.5) ||
        Number(a.line_value) - Number(b.line_value) ||
        a.id - b.id,
    );
    const line = ordered[0].line_value;
    selected.push(
      ...group
        .filter((quote) => quote.line_value === line)
        .map((quote) => ({
          ...quote,
          quoteSource: undefined,
          oddsProvider: 'bestbook' as const,
        })),
    );
  }
  return selected;
}
