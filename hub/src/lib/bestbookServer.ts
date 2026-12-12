import 'server-only';
import { createAdminClient } from './supabase/admin';
import { bestbookViewCache } from './bestbookViewCache';
import { SPORTSBOOKS } from './sportsbooks';
import {
  bestbookEventMatches,
  validBestBookEvent,
  validBestBookLine,
  type BestBookEvent,
  type BestBookLeague,
  type BestBookStoredLine,
} from './bestbook';
import type { BestBookView } from './bestbookProjection';

export {
  bestbookGet,
  bestbookEvents,
  bestbookRestFrame,
} from './bestbookClient';

type GameScope = {
  league: BestBookLeague;
  date: string;
  away: string;
  home: string;
  cutoff: string | null;
};
async function eventRows(admin: ReturnType<typeof createAdminClient>, scope: GameScope) {
  const events = await admin
    .from('bestbook_events')
    .select('id,payload,start_at,received_at,live')
    .eq('league', scope.league)
    .eq('game_date', scope.date)
    .limit(100)
    .abortSignal(AbortSignal.timeout(10000));
  if (events.error) throw new Error('BestBook event state unavailable');
  return events.data ?? [];
}

export type BestBookEventReads = Map<string, ReturnType<typeof eventRows>>;

// Only the date lookup is identical across concurrent games. Keep the map
// local to one slate load and drop the promise before the next wave starts.
function readEvents(
  admin: ReturnType<typeof createAdminClient>,
  scope: GameScope,
  pending?: BestBookEventReads,
) {
  if (!pending) return eventRows(admin, scope);
  const key = JSON.stringify([scope.league, scope.date]);
  const existing = pending.get(key);
  if (existing) return existing;
  const read = eventRows(admin, scope).finally(() => pending.delete(key));
  pending.set(key, read);
  return read;
}

export async function readBestBookView(
  scope: GameScope,
  options: {
    book?: string;
    type?: string;
    mode?: 'pregame' | 'live';
    eventReads?: BestBookEventReads;
  } = {},
): Promise<BestBookView | null> {
  if (!process.env.BESTBOOK_API_KEY) return null;
  const now = Date.now(),
    cutoff = Date.parse(scope.cutoff ?? ''),
    closed = Number.isFinite(cutoff) && now >= cutoff,
    mode = options.mode ?? 'pregame';
  const rawBook = options.book
    ? SPORTSBOOKS.find((book) => book.key === options.book)?.bestbook
    : null;
  if (options.book && !rawBook) return null;
  const key = [
    'bestbook-view:v3',
    scope.league,
    scope.date,
    scope.away,
    scope.home,
    scope.cutoff,
    closed ? 'closed' : 'open',
    mode,
    rawBook ?? 'all',
    options.type ?? 'all',
  ].join(':');
  const cached = await bestbookViewCache<{ view: BestBookView | null }>(
    key,
    closed && mode === 'pregame' ? 3600 : 5,
    async () => {
      const admin = createAdminClient();
      const events = await readEvents(admin, scope, options.eventReads);
      const candidates = events.filter(
        (row) =>
          validBestBookEvent(row.payload) &&
          bestbookEventMatches(row.payload, scope),
      );
      if (candidates.length !== 1) return { view: null };
      const event = candidates[0],
        start = Date.parse(event.start_at ?? ''),
        stop =
          Number.isFinite(cutoff) && Number.isFinite(start)
            ? Math.min(cutoff, start)
            : Number.isFinite(cutoff)
              ? cutoff
              : start;
      if (!Number.isFinite(stop)) return { view: null };
      const checkedAt = Date.now();
      const frozen = mode === 'pregame' && checkedAt >= stop;
      const live =
        event.live &&
        Date.parse(event.received_at) <= checkedAt &&
        checkedAt - Date.parse(event.received_at) <= 45000;
      if (!frozen && !live) return { view: null };
      const result = await admin
        .rpc('read_bestbook_event', {
          p_event_id: event.id,
          p_before: frozen ? new Date(stop).toISOString() : null,
          p_book: rawBook ?? null,
          p_type: options.type ?? null,
        })
        .abortSignal(AbortSignal.timeout(15000));
      const lines = result.data?.lines as BestBookStoredLine[] | undefined;
      // The stream can commit a newer observation while this read is in flight.
      // Validate its time against read completion, retaining the strict cutoff.
      const verifiedAt = Date.now();
      if (
        result.error ||
        !Array.isArray(lines) ||
        lines.length > 15000 ||
        lines.some(
          (row) =>
            !validBestBookLine(row.payload, event.id) ||
            !Number.isFinite(Date.parse(row.observed_at)) ||
            Date.parse(row.observed_at) > verifiedAt ||
            (frozen && Date.parse(row.observed_at) >= stop),
        )
      )
        throw new Error('BestBook prices unavailable');
      const observedAt = frozen
        ? (lines
            .map((row) => row.observed_at)
            .sort()
            .at(-1) ?? null)
        : event.received_at;
      if (!observedAt) return { view: null };
      return {
        view: {
          event: event.payload as BestBookEvent,
          lines,
          observedAt,
          live,
          frozen,
          cutoff: new Date(stop).toISOString(),
        },
      };
    },
  );
  const view = cached.value.view;
  if (
    view &&
    !view.frozen &&
    (Date.now() - Date.parse(view.observedAt) > 45000 ||
      (mode === 'pregame' && Date.now() >= Date.parse(view.cutoff!)))
  )
    return null;
  return view;
}
