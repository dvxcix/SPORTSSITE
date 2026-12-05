import { SPORTSBOOKS } from './sportsbooks';

export const BESTBOOK_LEAGUES = ['nba', 'nfl', 'cbb', 'cfb', 'nhl'] as const;
export type BestBookLeague = (typeof BESTBOOK_LEAGUES)[number];
export type BestBookEvent = {
  id: string;
  league: BestBookLeague;
  date: string;
  start: string | null;
  away: { id: string; name: string };
  home: { id: string; name: string };
  lines?: number;
};
export type BestBookPrice = {
  line: string;
  book: string;
  side: 'yes' | 'no';
  american: number;
  decimal: number;
  prob: number;
  fee: number | null;
  size: number | null;
  book_ts: number | null;
  since: number;
  observed_at?: string;
};
export type BestBookLine = {
  id: string;
  event: string;
  type: string;
  period: string;
  team: string | null;
  player: { id: string; name: string; team: string | null } | null;
  line: number | null;
  outcomes: { side: 'yes' | 'no'; name: string }[];
  prices: BestBookPrice[];
};
export type BestBookStoredLine = {
  payload: BestBookLine;
  observed_at: string;
  changed_at: string;
  first_observed_at: string;
  opening_prices: BestBookPrice[];
};
export type BestBookFrame = {
  event: BestBookEvent;
  seq: number;
  live: boolean;
  lines: BestBookLine[];
};
export const bestbookVendor = (id: string) =>
  SPORTSBOOKS.find((book) => book.bestbook === id)?.key ?? null;

/** Match the recorder's immutable identity; names and start times may change. */
export function bestbookSameEventIdentity(a: BestBookEvent, b: BestBookEvent) {
  return (
    a.id === b.id &&
    a.league === b.league &&
    a.date === b.date &&
    a.away.id === b.away.id &&
    a.home.id === b.home.id
  );
}

/** Hold the shared lease through provider throttling, allowing a quiet retry. */
export function bestbookReconnectDelay(retryAfter?: string) {
  const seconds = Number(retryAfter);
  return Math.max(15000, Math.min(
    60000,
    Number.isFinite(seconds) && seconds >= 0 ? seconds * 1000 + 1000 : 30000,
  ));
}
const obj = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);
const txt = (value: unknown, max = 200): value is string =>
  typeof value === 'string' &&
  value.length > 0 &&
  value.length <= max &&
  !/[\u0000-\u001f]/.test(value);
const finite = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);
const nullableNumber = (value: unknown) => value === null || finite(value);
export function validBestBookEvent(value: unknown): value is BestBookEvent {
  if (
    !obj(value) ||
    !txt(value.id) ||
    !BESTBOOK_LEAGUES.includes(value.league as BestBookLeague) ||
    !txt(value.date) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value.date) ||
    !Number.isFinite(Date.parse(value.date))
  )
    return false;
  return (
    (value.start === null ||
      (typeof value.start === 'string' &&
        Number.isFinite(Date.parse(value.start)))) &&
    [value.away, value.home].every(
      (team) => obj(team) && txt(team.id, 24) && txt(team.name, 120),
    ) &&
    (value.away as { id: string }).id !== (value.home as { id: string }).id
  );
}
export function validBestBookPrice(
  value: unknown,
  line?: string,
): value is BestBookPrice {
  return (
    obj(value) &&
    txt(value.line, 400) &&
    (line == null || value.line === line) &&
    txt(value.book, 40) &&
    ['yes', 'no'].includes(String(value.side)) &&
    finite(value.american) &&
    Number.isInteger(value.american) &&
    Math.abs(value.american) >= 100 &&
    Math.abs(value.american) <= 1_000_000 &&
    finite(value.decimal) &&
    value.decimal > 1 &&
    finite(value.prob) &&
    value.prob > 0 &&
    value.prob < 1 &&
    nullableNumber(value.fee) &&
    (value.fee == null || (Number(value.fee) >= 0 && Number(value.fee) < 1)) &&
    nullableNumber(value.size) &&
    (value.size == null || Number(value.size) >= 0) &&
    nullableNumber(value.book_ts) &&
    Number.isSafeInteger(value.since) &&
    Number(value.since) > 0 &&
    (value.book_ts == null ||
      (Number.isSafeInteger(value.book_ts) && Number(value.book_ts) > 0))
  );
}
export function validBestBookLine(
  value: unknown,
  event?: string,
): value is BestBookLine {
  if (
    !obj(value) ||
    !txt(value.id, 400) ||
    !txt(value.event) ||
    (event != null && value.event !== event) ||
    !txt(value.type, 80) ||
    !txt(value.period, 24) ||
    !(value.team === null || txt(value.team, 24)) ||
    !nullableNumber(value.line) ||
    !Array.isArray(value.outcomes) ||
    value.outcomes.length < 1 ||
    value.outcomes.length > 2 ||
    !value.outcomes.every(
      (side) =>
        obj(side) &&
        ['yes', 'no'].includes(String(side.side)) &&
        txt(side.name, 200),
    ) ||
    new Set(value.outcomes.map((side) => side.side)).size !==
      value.outcomes.length ||
    !Array.isArray(value.prices) ||
    value.prices.length > 100 ||
    !value.prices.every((price) =>
      validBestBookPrice(price, value.id as string),
    )
  )
    return false;
  if (
    value.player !== null &&
    (!obj(value.player) ||
      !txt(value.player.id, 120) ||
      !txt(value.player.name, 120) ||
      !(value.player.team === null || txt(value.player.team, 24)))
  )
    return false;
  const outcomes = value.outcomes as { side: string }[];
  return (
    new Set(value.prices.map((price) => price.book + ':' + price.side)).size ===
      value.prices.length &&
    value.prices.every((price) =>
      outcomes.some((side) => side.side === price.side),
    )
  );
}
/** IDs are opaque. Match declared event fields against our independent schedule. */
export function bestbookTeam(value: string) {
  const id = value.toUpperCase();
  return (
    (
      {
        LA: 'LAR',
        JAC: 'JAX',
        WAS: 'WSH',
        BRK: 'BKN',
        PHO: 'PHX',
        CHO: 'CHA',
      } as Record<string, string>
    )[id] ?? id
  );
}
export function bestbookEventMatches(
  event: BestBookEvent,
  game: { league: string; date: string; away: string; home: string },
) {
  return (
    event.league === game.league &&
    event.date === game.date &&
    bestbookTeam(event.away.id) === bestbookTeam(game.away) &&
    bestbookTeam(event.home.id) === bestbookTeam(game.home)
  );
}
export const bestbookPlayerName = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\b(jr|sr|ii|iii|iv)\b/g, '')
    .replace(/[^a-z]/g, '');
export function bestbookPlayer<T extends { name: string; team: string }>(
  line: BestBookLine,
  roster: T[],
) {
  if (!line.player) return null;
  const candidates = roster.filter(
    (player) =>
      bestbookPlayerName(player.name) ===
        bestbookPlayerName(line.player!.name) &&
      (line.player!.team == null ||
        bestbookTeam(player.team) === bestbookTeam(line.player!.team)),
  );
  return candidates.length === 1 ? candidates[0] : null;
}
export const BESTBOOK_MARKETS: Record<
  string,
  { nba?: string; nfl?: string; label: string }
> = {
  player_pass_yds: { nfl: 'passing_yards', label: 'Passing yards' },
  player_pass_tds: { nfl: 'passing_tds', label: 'Passing touchdowns' },
  player_pass_completions: {
    nfl: 'passing_completions',
    label: 'Passing completions',
  },
  player_pass_attempts: { nfl: 'passing_attempts', label: 'Passing attempts' },
  player_interceptions_thrown: {
    nfl: 'interceptions',
    label: 'Interceptions thrown',
  },
  player_longest_completion: {
    nfl: 'longest_pass',
    label: 'Longest completion',
  },
  player_rush_yds: { nfl: 'rushing_yards', label: 'Rushing yards' },
  player_rush_attempts: { nfl: 'rushing_attempts', label: 'Rushing attempts' },
  player_longest_rush: { nfl: 'longest_rush', label: 'Longest rush' },
  player_rec_yds: { nfl: 'receiving_yards', label: 'Receiving yards' },
  player_receptions: { nfl: 'receptions', label: 'Receptions' },
  player_longest_reception: {
    nfl: 'longest_reception',
    label: 'Longest reception',
  },
  player_rush_rec_yds: {
    nfl: 'rushing_receiving_yards',
    label: 'Rushing + receiving yards',
  },
  player_pass_rush_yds: {
    nfl: 'passing_rushing_yards',
    label: 'Passing + rushing yards',
  },
  player_tds: { nfl: 'anytime_td', label: 'Touchdowns scored' },
  player_first_td: { nfl: 'first_td', label: 'First touchdown scorer' },
  player_kicking_points: { nfl: 'kicking_points', label: 'Kicking points' },
  player_extra_points: { nfl: 'extra_points', label: 'Extra points made' },
  player_field_goals: {
    nfl: 'fg_made',
    nba: 'field_goals',
    label: 'Field goals made',
  },
  player_sacks: { nfl: 'sacks', label: 'Sacks' },
  player_tackles_assists: {
    nfl: 'tackles_assists',
    label: 'Tackles + assists',
  },
  player_def_interceptions: {
    nfl: 'defensive_interceptions',
    label: 'Defensive interceptions',
  },
  player_points: { nba: 'points', label: 'Points' },
  player_rebounds: { nba: 'rebounds', label: 'Rebounds' },
  player_assists: { nba: 'assists', label: 'Assists' },
  player_threes: { nba: 'threes', label: 'Threes made' },
  player_points_rebounds_assists: {
    nba: 'points_rebounds_assists',
    label: 'Points + rebounds + assists',
  },
  player_points_rebounds: {
    nba: 'points_rebounds',
    label: 'Points + rebounds',
  },
  player_points_assists: { nba: 'points_assists', label: 'Points + assists' },
  player_rebounds_assists: {
    nba: 'rebounds_assists',
    label: 'Rebounds + assists',
  },
  player_steals: { nba: 'steals', label: 'Steals' },
  player_blocks: { nba: 'blocks', label: 'Blocks' },
  player_steals_blocks: { nba: 'steals_blocks', label: 'Steals + blocks' },
  player_turnovers: { nba: 'turnovers', label: 'Turnovers' },
  player_double_double: { nba: 'double_double', label: 'Double-double' },
  player_triple_double: { nba: 'triple_double', label: 'Triple-double' },
};
export function bestbookMarket(line: BestBookLine, league: 'nba' | 'nfl') {
  let market = BESTBOOK_MARKETS[line.type]?.[league];
  if (!market) return null;
  if (league === 'nfl' && line.type === 'player_tds') {
    if (line.period === 'full' && line.line === 1.5) market = 'two_plus_td';
    else if (line.period === 'full' && line.line === 2.5)
      market = 'three_plus_td';
    else if (line.period === 'full' && line.line === 3.5)
      market = 'four_plus_td';
    else if (line.line !== 0.5) return null;
  }
  if (line.period === 'full') return market;
  if (
    line.period === 'm3' &&
    league === 'nba' &&
    ['points', 'rebounds', 'assists'].includes(market)
  )
    return market + '_first3min';
  // Unknown/non-box-score periods stay available under their exact source label.
  if (/^[1-4]q$|^[12]h$/.test(line.period)) return market + '_' + line.period;
  return null;
}
export function bestbookPriceTime(price: BestBookPrice, now = Date.now()) {
  const at = price.book_ts ?? price.since;
  return Number.isSafeInteger(at) && at > 0 && at <= now ? at : null;
}
export function bestbookPriceKey(price: Pick<BestBookPrice, 'book' | 'side'>) {
  return price.book + ':' + price.side;
}

/** A repeated whole line can carry only quote changes. Keep every changed
 * field, including liquidity and source clocks, without rewriting its metadata. */
export function bestbookLinePriceDelta(
  previous: BestBookLine | undefined,
  current: BestBookLine | undefined,
) {
  if (!previous || !current) return null;
  const { prices: oldPrices, ...oldMetadata } = previous;
  const { prices: newPrices, ...newMetadata } = current;
  if (JSON.stringify(oldMetadata) !== JSON.stringify(newMetadata)) return null;
  const old = new Map(
    oldPrices.map((price) => [bestbookPriceKey(price), price]),
  );
  const next = new Set(newPrices.map(bestbookPriceKey));
  return {
    prices: newPrices.filter(
      (price) =>
        JSON.stringify(old.get(bestbookPriceKey(price))) !==
        JSON.stringify(price),
    ),
    removedPrices: oldPrices
      .filter((price) => !next.has(bestbookPriceKey(price)))
      .map(({ line, book, side }) => ({ line, book, side })),
  };
}

/** Four ordered parts of a delta. An absent side is a withdrawal, never zero odds. */
export function applyBestBookUpdate(
  lines: Map<string, BestBookLine>,
  message: {
    removed?: string[];
    lines?: BestBookLine[];
    prices?: BestBookPrice[];
    removed_prices?: Pick<BestBookPrice, 'line' | 'book' | 'side'>[];
  },
) {
  const dirty = new Set<string>();
  for (const id of message.removed ?? []) {
    lines.delete(id);
    dirty.add(id);
  }
  for (const line of message.lines ?? []) {
    if (!validBestBookLine(line)) throw new Error('Invalid BestBook line');
    lines.set(line.id, line);
    dirty.add(line.id);
  }
  for (const price of message.prices ?? []) {
    if (!validBestBookPrice(price)) throw new Error('Invalid BestBook price');
    const line = lines.get(price.line);
    if (!line) continue;
    lines.set(line.id, {
      ...line,
      prices: line.prices
        .filter((old) => bestbookPriceKey(old) !== bestbookPriceKey(price))
        .concat(price),
    });
    dirty.add(line.id);
  }
  for (const price of message.removed_prices ?? []) {
    const line = lines.get(price.line);
    if (!line) continue;
    lines.set(line.id, {
      ...line,
      prices: line.prices.filter(
        (old) => bestbookPriceKey(old) !== bestbookPriceKey(price),
      ),
    });
    dirty.add(line.id);
  }
  return dirty;
}
