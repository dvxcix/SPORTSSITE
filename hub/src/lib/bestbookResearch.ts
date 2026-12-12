import 'server-only';
import { readBestBookView, type BestBookEventReads } from './bestbookServer';
import { bestbookMarket, BESTBOOK_MARKETS } from './bestbook';
import {
  bestbookNbaProps,
  bestbookNbaGameLines,
  mergeBestBookNfl,
  bestbookReferenceProps,
  bestbookNativeNbaMilestones,
  nbaIndependentMilestones,
  type BestBookNativeMilestone,
} from './bestbookProjection';
import type { PaintBoard, PaintGame, PaintProp, PaintRoster } from './nbaPaint';
import type { NbaOddsMode } from './nbaOddsMode';
import type { SidelineOddsBoard } from './nflOddsTypes';
import { nbaGameStart, nbaQuoteInMode } from './nbaOddsMode';
import { nbaMarketRoster } from './nbaMarketAvailability';
import { nbaMergePropSources } from './nbaSupplementalProps';

export async function getBestBookNba(
  game: PaintGame,
  roster: PaintRoster[],
  mode: NbaOddsMode = 'pregame',
  scope: {
    book?: string;
    market?: string;
    full?: boolean;
    nativeMilestones?: BestBookNativeMilestone[];
    eventReads?: BestBookEventReads;
  } = {},
) {
  const start = nbaGameStart(game);
  if (start == null || !process.env.BESTBOOK_API_KEY)
    return { props: [] as PaintProp[], gameOdds: [], available: false };
  const sourceType = scope.market
    ? Object.entries(BESTBOOK_MARKETS).find(
        ([, value]) =>
          value.nba === scope.market?.replace(/_(?:1q|first3min)$/, ''),
      )?.[0]
    : undefined;
  const view = await readBestBookView(
    {
      league: 'nba',
      date: game.date,
      away: game.visitor_team.abbreviation,
      home: game.home_team.abbreviation,
      cutoff: new Date(start).toISOString(),
    },
    {
      book: scope.book === 'all' ? undefined : scope.book,
      type: sourceType,
      eventReads: scope.eventReads,
      mode,
    },
  );
  if (!view)
    return { props: [] as PaintProp[], gameOdds: [], available: false };
  const filtered = scope.market
    ? {
        ...view,
        lines: view.lines.filter(
          (row) => bestbookMarket(row.payload, 'nba') === scope.market,
        ),
      }
    : view;
  const raw = bestbookNbaProps(
    filtered,
    game,
    roster,
    mode,
    scope.book === 'all' ? undefined : scope.book,
  );
  const exact = [...raw, ...bestbookNativeNbaMilestones(raw, scope.nativeMilestones ?? [])];
  const props = scope.full ? exact : bestbookReferenceProps(exact);
  return {
    props: props.filter((quote) => nbaQuoteInMode(quote, game, mode)),
    gameOdds: scope.market
      ? []
      : bestbookNbaGameLines(
          view,
          game,
          mode,
          scope.book === 'all' ? undefined : scope.book,
        ),
    available: true,
  };
}
export async function withBestBookNbaDetails(
  board: PaintBoard,
  scope: { book?: string; market?: string },
) {
  if (!process.env.BESTBOOK_API_KEY || !scope.market) return board;
  const extra = await getBestBookNba(
    board.game,
    nbaMarketRoster(board.game, board.players),
    board.oddsMode ?? 'pregame',
    { ...scope, full: true, nativeMilestones: nbaIndependentMilestones(board.players.flatMap(player => player.props)) },
  ).catch(() => null);
  if (!extra?.available) return board;
  const props = nbaMergePropSources(
    board.players
      .flatMap((player) => player.props)
      .filter(
        (quote) =>
          !(
            (quote.oddsProvider === 'bestbook' ||
              quote.quoteSource?.provider === 'bestbook') &&
            quote.prop_type === scope.market &&
            (!scope.book || scope.book === 'all' || quote.vendor === scope.book)
          ),
      ),
    extra.props,
  );
  return {
    ...board,
    players: board.players.map((player) => ({
      ...player,
      props: props.filter((quote) => quote.player_id === player.id),
    })),
  };
}
type NflGame = {
  id: string;
  gameday: string;
  away: { abbr: string };
  home: { abbr: string };
};
export async function withBestBookNfl(
  game: NflGame,
  base: SidelineOddsBoard,
  cutoff: string,
  scope: {
    book?: string;
    market?: string;
    full?: boolean;
    players?: string[];
  } = {},
) {
  if (!process.env.BESTBOOK_API_KEY) return base;
  const view = await readBestBookView(
    {
      league: 'nfl',
      date: game.gameday,
      away: game.away.abbr,
      home: game.home.abbr,
      cutoff,
    },
    { book: scope.book === 'all' ? undefined : scope.book },
  ).catch((cause) => {
    const reason =
      cause instanceof Error &&
      [
        'BestBook view cache expired',
        'BestBook view cache unavailable',
        'BestBook view cache size exceeded',
        'BestBook prices unavailable',
        'BestBook event state unavailable',
        'NBA shared cache refresh unavailable',
        'NBA shared cache unavailable',
        'NBA shared refresh unavailable',
        'NBA shared refresh could not commit',
        'NBA shared refresh missing',
        'NBA source temporarily unavailable; retry shortly',
        'NBA research is warming; retry shortly',
      ].includes(cause.message)
        ? cause.message
        : 'Additional quote view unavailable';
    console.warn('[bestbook-research]', { league: 'nfl', reason });
    return null;
  });
  if (!view)
    return {
      ...base,
      players: base.players.map((player) => ({
        ...player,
        markets: player.markets
          .map((market) => ({
            ...market,
            offers: market.offers.filter(
              (offer) =>
                offer.oddsProvider !== 'bestbook' &&
                offer.quoteSource?.provider !== 'bestbook',
            ),
          }))
          .filter((market) => market.offers.length),
      })),
    };
  const identities = [
    ...new Map(
      [...(base.availabilityPlayers ?? []), ...base.players].map((player) => [
        player.id,
        player,
      ]),
    ).values(),
  ];
  base = { ...base, players: identities };
  const input = scope.market
    ? {
        ...view,
        lines: view.lines.filter(
          (row) => bestbookMarket(row.payload, 'nfl') === scope.market,
        ),
      }
    : view;
  const selected = scope.players?.length
    ? new Set(
        base.players
          .filter(
            (player) =>
              scope.players!.includes(player.gsisId ?? '') ||
              scope.players!.includes('bdl-' + player.id) ||
              scope.players!.includes('bdl:' + player.id) ||
              scope.players!.includes(String(player.id)),
          )
          .map((player) => player.id),
      )
    : null;
  const scoped = {
    ...base,
    players: base.players
      .filter((player) => !selected || selected.has(player.id))
      .map((player) => ({
        ...player,
        markets: player.markets
          .map((market) => ({
            ...market,
            offers: market.offers.filter(
              (offer) =>
                !(
                  (offer.quoteSource?.provider === 'bestbook' ||
                    offer.oddsProvider === 'bestbook') &&
                  (!scope.market || market.propType === scope.market) &&
                  (!scope.book ||
                    scope.book === 'all' ||
                    offer.vendor === scope.book)
                ),
            ),
          }))
          .filter((market) => market.offers.length),
      })),
  };
  const extra = mergeBestBookNfl(
    scoped,
    input,
    scope.book === 'all' ? undefined : scope.book,
  );
  const merged = {
    ...extra,
    gameLines: scope.market || selected ? base.gameLines : extra.gameLines,
    players: base.players.map(
      (player) => extra.players.find((item) => item.id === player.id) ?? player,
    ),
  };
  if (scope.full) return merged;
  const players = merged.players.map((player) => {
    const references = new Map<string, { key: string; score: number }>();
    for (const market of player.markets)
      for (const offer of market.offers) {
        if (!offer.quoteSource && offer.oddsProvider !== 'bestbook') continue;
        const odds =
          offer.current.odds ?? offer.current.over ?? offer.current.under;
        if (odds == null) continue;
        const prob = odds > 0 ? 100 / (odds + 100) : -odds / (-odds + 100),
          key = market.propType + ':' + offer.vendor + ':' + offer.type,
          score = Math.abs(prob - 0.5),
          prior = references.get(key);
        if (!prior || score < prior.score)
          references.set(key, { key: market.key, score });
      }
    return {
      ...player,
      markets: player.markets
        .map((market) => ({
          ...market,
          offers: market.offers.filter(
            (offer) =>
              (!offer.quoteSource && offer.oddsProvider !== 'bestbook') ||
              references.get(
                market.propType + ':' + offer.vendor + ':' + offer.type,
              )?.key === market.key,
          ),
        }))
        .filter((market) => market.offers.length)
        .map((market) => ({
          ...market,
          offers: market.offers.map((offer) =>
            offer.quoteSource
              ? {
                  ...offer,
                  quoteSource: undefined,
                  oddsProvider: 'bestbook' as const,
                }
              : offer,
          ),
        })),
    };
  });
  return { ...merged, players };
}
