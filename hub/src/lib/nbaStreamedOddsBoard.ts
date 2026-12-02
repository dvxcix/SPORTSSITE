import 'server-only';
import { createHash } from 'node:crypto';
import { getBestBookNba } from './bestbookResearch';
import { bestbookViewCache } from './bestbookViewCache';
import { SPORTSBOOKS } from './sportsbooks';
import {
  nbaFullBoardCells,
  nbaPackFullBoardWithinLimit,
  nbaUnpackFullBoard,
  type NbaPackedBoard,
} from './nbaFullOddsBoard';
import { nbaGameStart, type NbaOddsMode } from './nbaOddsMode';
import type { PaintGame } from './nbaPaint';

/** Keep the expensive roster/history assembly cached. Streamed prices have
 * their own shared five-second view, never a provider request per viewer. */
export async function nbaStreamedOddsBoard(
  base: NbaPackedBoard,
  games: PaintGame[],
  market: string,
  book: string,
  mode: NbaOddsMode,
): Promise<NbaPackedBoard> {
  if (!process.env.BESTBOOK_API_KEY) return base;
  const key =
    'nba-streamed-board:v2-native-contracts:' +
    createHash('sha256')
      .update(JSON.stringify([base, games, market, book, mode]))
      .digest('hex');
  const result = await bestbookViewCache(key, 5, async () => {
    const board = nbaUnpackFullBoard(base, market);
    let expires = Infinity;
    for (let offset = 0; offset < games.length; offset += 3) {
      await Promise.all(
        games.slice(offset, offset + 3).map(async (game) => {
          const roster = board.players.filter(
            (player) => player.gameId === game.id,
          );
          if (!roster.length) return;
          const extra = await getBestBookNba(game, roster, mode, {
            book,
            market,
            full: true,
            nativeMilestones: board.cells.filter(cell => cell.gameId === game.id).map(cell => ({
              game_id: cell.gameId, player_id: cell.playerId, vendor: cell.vendor, prop_type: cell.market, line_value: String(cell.line),
            })),
          }).catch(() => null);
          if (!extra?.available) return;
          const known = new Set(roster.map((player) => player.id));
          const openings = extra.props.flatMap((quote) =>
            Object.entries(quote.opening ?? {}).flatMap(([side, value]) =>
              value
                ? [
                    {
                      game_id: game.id,
                      player_id: quote.player_id,
                      vendor: quote.vendor,
                      market: quote.prop_type,
                      market_type: quote.market.type,
                      line: Number(quote.line_value),
                      side: side as 'over' | 'under',
                      odds: value.odds,
                      observed_at: value.at,
                    },
                  ]
                : [],
            ),
          );
          const at = extra.props
            .map((quote) => quote.updated_at)
            .sort()
            .at(-1);
          const added = nbaFullBoardCells(
            game.id,
            market,
            extra.props,
            [],
            openings,
            at,
          ).filter((cell) => known.has(cell.playerId));
          const ids = new Set(
            added.map((cell) =>
              [
                cell.gameId,
                cell.playerId,
                cell.vendor,
                cell.market,
                cell.line,
              ].join(':'),
            ),
          );
          board.cells = board.cells
            .filter(
              (cell) =>
                !ids.has(
                  [
                    cell.gameId,
                    cell.playerId,
                    cell.vendor,
                    cell.market,
                    cell.line,
                  ].join(':'),
                ),
            )
            .concat(added);
          const start = nbaGameStart(game);
          if (mode === 'live' || (start != null && Date.now() < start))
            for (const quote of extra.props)
              expires = Math.min(expires, Date.parse(quote.updated_at) + 45000);
        }),
      );
    }
    const packed = nbaPackFullBoardWithinLimit(board);
    // Keep all shared book choices accessible even when a book has no current quote.
    packed.books = [
      ...new Set([...packed.books, ...SPORTSBOOKS.map((item) => item.key)]),
    ];
    return { packed, expires: Number.isFinite(expires) ? expires : null };
  }).catch(() => null);
  if (!result) return base;
  // Cache receipt time cannot extend source freshness. The caller rechecks the
  // exact phase after this read, including requests crossing kickoff.
  return result.value.expires != null && Date.now() >= result.value.expires
    ? base
    : result.value.packed;
}
