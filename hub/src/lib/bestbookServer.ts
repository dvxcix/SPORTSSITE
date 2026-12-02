import 'server-only';
import { createAdminClient } from './supabase/admin';
import { nbaSharedCache } from './nbaSharedCache';
import { SPORTSBOOKS } from './sportsbooks';
import {
  bestbookEventMatches,
  validBestBookEvent,
  validBestBookLine,
  type BestBookEvent,
  type BestBookFrame,
  type BestBookLeague,
  type BestBookStoredLine,
} from './bestbook';
import type { BestBookView } from './bestbookProjection';

const BASE = 'https://api.bestbook.app/v1';
export async function bestbookGet<T>(
  path: string,
  signal?: AbortSignal,
): Promise<T> {
  const key = process.env.BESTBOOK_API_KEY;
  if (!key) throw new Error('BestBook is not configured');
  if (
    !/^\/(books|leagues|market-types|events)(?:\?|\/|$)/.test(path) ||
    path.includes('..') ||
    path.includes('://')
  )
    throw new Error('Invalid BestBook request');
  const response = await fetch(BASE + path, {
    headers: { Authorization: 'Bearer ' + key },
    cache: 'no-store',
    signal: signal
      ? AbortSignal.any([signal, AbortSignal.timeout(20000)])
      : AbortSignal.timeout(20000),
  });
  if (!response.ok)
    throw new Error('BestBook request failed (' + response.status + ')');
  if (Number(response.headers.get('content-length') ?? 0) > 30_000_000)
    throw new Error('BestBook frame too large');
  const raw = await response.text();
  if (Buffer.byteLength(raw) > 30_000_000)
    throw new Error('BestBook frame too large');
  return JSON.parse(raw) as T;
}
export async function bestbookEvents(
  signal?: AbortSignal,
): Promise<BestBookEvent[]> {
  const data = await bestbookGet<{ events: unknown[] }>('/events', signal);
  if (
    !Array.isArray(data.events) ||
    data.events.length > 1000 ||
    !data.events.every(validBestBookEvent) ||
    new Set(data.events.map((event) => event.id)).size !== data.events.length
  )
    throw new Error('Invalid BestBook event catalog');
  return data.events;
}
export async function bestbookRestFrame(
  event: BestBookEvent,
): Promise<BestBookFrame> {
  const data = await bestbookGet<BestBookFrame>(
    '/events/' + encodeURIComponent(event.id) + '/lines',
  );
  if (
    !validBestBookEvent(data.event) ||
    !bestbookEventMatches(data.event, {
      league: event.league,
      date: event.date,
      away: event.away.id,
      home: event.home.id,
    }) ||
    typeof data.live !== 'boolean' ||
    !Number.isSafeInteger(data.seq) ||
    data.seq < 0 ||
    !Array.isArray(data.lines) ||
    data.lines.length > 15000 ||
    !data.lines.every((line) => validBestBookLine(line, event.id)) ||
    new Set(data.lines.map((line) => line.id)).size !== data.lines.length
  )
    throw new Error('Invalid BestBook event frame');
  return data;
}
type GameScope = {
  league: BestBookLeague;
  date: string;
  away: string;
  home: string;
  cutoff: string | null;
};
export async function readBestBookView(
  scope: GameScope,
  options: { book?: string; type?: string; mode?: 'pregame' | 'live' } = {},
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
    'bestbook-view:v2',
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
  const cached = await nbaSharedCache<{ view: BestBookView | null }>(
    key,
    closed && mode === 'pregame' ? 3600 : 5,
    0,
    async () => {
      const admin = createAdminClient();
      const events = await admin
        .from('bestbook_events')
        .select('id,payload,start_at,received_at,live')
        .eq('league', scope.league)
        .eq('game_date', scope.date)
        .limit(100)
        .abortSignal(AbortSignal.timeout(10000));
      if (events.error) throw new Error('BestBook event state unavailable');
      const candidates = (events.data ?? []).filter(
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
    20,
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
