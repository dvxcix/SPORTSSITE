import 'server-only';
import {
  bestbookEventMatches,
  validBestBookEvent,
  validBestBookLine,
  type BestBookEvent,
  type BestBookFrame,
} from './bestbook';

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
