import 'server-only';
import WebSocket from 'ws';
import { randomUUID } from 'node:crypto';
import { createAdminClient } from './supabase/admin';
import { bestbookEvents, bestbookGet } from './bestbookServer';
import {
  applyBestBookUpdate,
  BESTBOOK_LEAGUES,
  validBestBookLine,
  type BestBookEvent,
  type BestBookLine,
  type BestBookPrice,
} from './bestbook';

type Message = {
  type: string;
  sub?: string;
  seq: number;
  live?: boolean;
  done?: boolean;
  lines?: BestBookLine[];
  prices?: BestBookPrice[];
  removed?: string[];
  removed_prices?: Pick<BestBookPrice, 'line' | 'book' | 'side'>[];
};
type Job = {
  event: BestBookEvent;
  seq: number;
  at: string;
  live: boolean;
  lines: BestBookLine[];
  removed: string[];
  complete: boolean;
  bytes: number;
};

/** A single server-side subscription is shared by every member. Function
 * rotations retain the original source times and resume through fresh snapshots. */
export async function collectBestBookStream(durationMs = 235000) {
  if (!process.env.BESTBOOK_API_KEY)
    return { configured: false, skipped: true };
  const began = Date.now(),
    owner = randomUUID(),
    admin = createAdminClient();
  const claim = await admin
    .rpc('claim_bestbook_stream', { p_owner: owner })
    .abortSignal(AbortSignal.timeout(10000));
  if (claim.error) throw new Error('BestBook stream admission unavailable');
  if (claim.data !== true)
    return { configured: true, skipped: true, reason: 'already-running' };
  const pending = new Set<Promise<unknown>>();
  const track = (task: Promise<unknown>) => {
    pending.add(task);
    void task.finally(() => pending.delete(task)).catch(() => null);
    return task;
  };
  let socket: WebSocket | undefined,
    heartbeatTimer: ReturnType<typeof setInterval> | undefined;
  const report = {
    configured: true,
    skipped: false,
    events: 0,
    frames: 0,
    changed: 0,
    removed: 0,
    messages: 0,
    heartbeats: 0,
    failed: 0,
  };
  try {
    const [events, books, leagues, markets] = await Promise.all([
      bestbookEvents(),
      bestbookGet('/books'),
      bestbookGet('/leagues'),
      bestbookGet('/market-types'),
    ]);
    const catalogAt = new Date().toISOString();
    const saved = await admin
      .from('nba_source_cache')
      .upsert(
        [
          {
            key: 'bestbook:catalog:v1',
            payload: { books, leagues, markets },
            fetched_at: catalogAt,
            expires_at: new Date(Date.now() + 86400000).toISOString(),
          },
        ],
        { onConflict: 'key' },
      )
      .abortSignal(AbortSignal.timeout(10000));
    if (saved.error) throw new Error('BestBook catalog persistence failed');
    const eventMap = new Map(events.map((event) => [event.id, event])),
      lines = new Map<string, BestBookLine>(),
      lineEvents = new Map<string, string>();
    const snapshots = new Set<string>(),
      buffer: Message[] = [],
      jobs: Job[] = [],
      running = new Set<string>();
    let active = 0,
      queuedBytes = 0,
      feedLive = false,
      latestSeq = 0,
      failed: Error | null = null,
      stopping = false,
      lastMessage = Date.now(),
      lastHeartbeat = 0;
    let wake: (() => void) | undefined;
    const deadline = began + Math.min(Math.max(durationMs, 1000), 235000);
    const pump = () => {
      while (active < 4 && !failed) {
        const index = jobs.findIndex((job) => !running.has(job.event.id));
        if (index < 0) break;
        const job = jobs.splice(index, 1)[0];
        queuedBytes -= job.bytes;
        active++;
        running.add(job.event.id);
        void track(
          (async () => {
            const result = await admin
              .rpc('record_bestbook_frame', {
                p_owner: owner,
                p_event: job.event,
                p_seq: job.seq,
                p_received_at: job.at,
                p_live: job.live,
                p_lines: job.lines,
                p_removed: job.removed,
                p_complete: job.complete,
              })
              .abortSignal(AbortSignal.timeout(20000));
            if (result.error) {
              console.error('[bestbook-stream]',{stage:'frame-write',code:result.error.code,event:job.event.id});
              throw new Error('BestBook frame persistence failed');
            }
            report.frames++;
            report.changed += Number(result.data?.changed ?? 0);
            report.removed += Number(result.data?.removed ?? 0);
          })()
            .catch(() => {
              report.failed++;
              failed = new Error('BestBook stream storage failed');
              socket?.close();
            })
            .finally(() => {
              active--;
              running.delete(job.event.id);
              pump();
              wake?.();
            }),
        );
      }
    };
    const enqueue = (
      event: BestBookEvent,
      ids: string[],
      complete: boolean,
      at: string,
    ) => {
      const current = complete
        ? [...lines.values()].filter((line) => line.event === event.id)
        : ids.flatMap((id) => (lines.has(id) ? [lines.get(id)!] : []));
      const removed = complete ? [] : ids.filter((id) => !lines.has(id));
      if (!complete && !current.length && !removed.length) return;
      const bytes = Buffer.byteLength(JSON.stringify(current));
      if (
        current.length > 15000 ||
        bytes > 25000000 ||
        jobs.length > 4000 ||
        queuedBytes + bytes > 192 * 1024 * 1024
      )
        throw new Error('BestBook stream backlog exceeded');
      jobs.push({
        event,
        seq: latestSeq,
        at,
        live: feedLive,
        lines: current,
        removed,
        complete,
        bytes,
      });
      queuedBytes += bytes;
      pump();
    };
    const apply = (message: Message, at: string) => {
      const dirty = applyBestBookUpdate(lines, message),
        byEvent = new Map<string, string[]>();
      for (const line of message.lines ?? [])
        lineEvents.set(line.id, line.event);
      for (const id of dirty) {
        const event = lines.get(id)?.event ?? lineEvents.get(id);
        if (event) byEvent.set(event, [...(byEvent.get(event) ?? []), id]);
      }
      for (const [id, ids] of byEvent) {
        const event = eventMap.get(id);
        if (event) enqueue(event, ids, false, at);
      }
    };
    const heartbeat = async (live: boolean) => {
      const result = await admin
        .rpc('heartbeat_bestbook_stream', { p_owner: owner, p_live: live })
        .abortSignal(AbortSignal.timeout(10000));
      if (result.error) throw new Error('BestBook liveness persistence failed');
      report.heartbeats++;
    };
    await new Promise<void>((resolve, reject) => {
      let settled = false;
      const finish = (error?: Error) => {
        if (settled) return;
        settled = true;
        if (error) reject(error);
        else resolve();
      };
      socket = new WebSocket('wss://api.bestbook.app/v1/stream', {
        headers: { Authorization: 'Bearer ' + process.env.BESTBOOK_API_KEY },
        perMessageDeflate: true,
        maxPayload: 32 * 1024 * 1024,
        handshakeTimeout: 20000,
      });
      const stopTimer = setTimeout(
        () => {
          stopping = true;
          socket?.close();
          finish();
        },
        Math.max(1, deadline - Date.now()),
      );
      heartbeatTimer = setInterval(() => {
        if (Date.now() - lastMessage > 35000) {
          failed = new Error('BestBook heartbeat expired');
          socket?.close();
          return;
        }
        if (
          Date.now() - lastHeartbeat > 12000 &&
          snapshots.size === BESTBOOK_LEAGUES.length
        ) {
          lastHeartbeat = Date.now();
          void track(heartbeat(feedLive)).catch(() => {
            failed = new Error('BestBook heartbeat storage failed');
            socket?.close();
          });
        }
      }, 5000);
      socket.on('open', () => {
        for (const league of BESTBOOK_LEAGUES)
          socket!.send(JSON.stringify({ op: 'subscribe', id: league, league }));
      });
      socket.on('message', (raw) => {
        if (stopping || failed) return;
        try {
          const message = JSON.parse(raw.toString()) as Message,
            at = new Date().toISOString();
          if (!message || !Number.isSafeInteger(message.seq) || message.seq < 0)
            throw new Error('Invalid BestBook stream sequence');
          lastMessage = Date.now();
          latestSeq = message.seq;
          report.messages++;
          if (message.type === 'error')
            throw new Error('BestBook subscription refused');
          if (message.type === 'resync') {
            // A resync may restart sequence numbering. Reconnect under a fresh
            // lease epoch rather than mixing old queued frames with the new state.
            failed = new Error('BestBook stream requested a fresh snapshot');
            jobs.length = 0;
            socket?.close();
            return;
          }
          if (message.type === 'heartbeat') {
            if (typeof message.live !== 'boolean')
              throw new Error('Invalid BestBook heartbeat');
            feedLive = message.live;
            if (!feedLive)
              void track(heartbeat(false)).catch(() => {
                failed = new Error('BestBook stale-feed storage failed');
                socket?.close();
              });
            return;
          }
          if (message.type === 'snapshot') {
            if (
              !BESTBOOK_LEAGUES.includes(
                message.sub as (typeof BESTBOOK_LEAGUES)[number],
              ) ||
              !Array.isArray(message.lines) ||
              typeof message.live !== 'boolean'
            )
              throw new Error('Invalid BestBook snapshot');
            feedLive = message.live;
            for (const line of message.lines) {
              if (!validBestBookLine(line) || !eventMap.has(line.event))
                throw new Error('Unknown BestBook snapshot event');
              lines.set(line.id, line);
              lineEvents.set(line.id, line.event);
            }
            if (message.done) snapshots.add(message.sub!);
            if (snapshots.size === BESTBOOK_LEAGUES.length) {
              for (const update of buffer) applyBestBookUpdate(lines, update);
              buffer.length = 0;
              for (const line of lines.values())
                lineEvents.set(line.id, line.event);
              for (const event of events) enqueue(event, [], true, at);
              report.events = events.length;
            }
            return;
          }
          if (message.type === 'update') {
            if (snapshots.size !== BESTBOOK_LEAGUES.length) {
              if (buffer.length >= 4000)
                throw new Error('BestBook bootstrap backlog exceeded');
              buffer.push(message);
            } else apply(message, at);
          }
        } catch {
          failed = new Error('BestBook stream validation failed');
          socket?.close();
        }
      });
      socket.on('error', () => {
        clearTimeout(stopTimer);
        finish(new Error('BestBook stream connection failed'));
      });
      socket.on('close', () => {
        clearTimeout(stopTimer);
        finish(
          failed ??
            (!stopping ? new Error('BestBook stream disconnected') : undefined),
        );
      });
    });
    if (heartbeatTimer) clearInterval(heartbeatTimer);
    const drainUntil = began + 290000;
    while ((jobs.length || active) && !failed && Date.now() < drainUntil)
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, 100);
        wake = () => {
          clearTimeout(timer);
          resolve();
        };
      });
    if (
      failed ||
      jobs.length ||
      active ||
      snapshots.size !== BESTBOOK_LEAGUES.length
    )
      throw (
        failed ??
        new Error('BestBook stream did not finish storing its observations')
      );
    return report;
  } catch (cause) {
    console.error('[bestbook-stream]',{stage:'refresh',reason:cause instanceof Error?cause.message:'unknown'});
    if (heartbeatTimer) clearInterval(heartbeatTimer);
    socket?.terminate();
    await Promise.allSettled([...pending]);
    await Promise.resolve(
      admin
        .rpc('heartbeat_bestbook_stream', { p_owner: owner, p_live: false })
        .abortSignal(AbortSignal.timeout(5000)),
    ).catch(() => null);
    throw new Error(
      'BestBook stream refresh failed; last observations preserved',
    );
  } finally {
    if (heartbeatTimer) clearInterval(heartbeatTimer);
    socket?.terminate();
    await Promise.resolve(
      admin
        .rpc('release_bestbook_stream', { p_owner: owner })
        .abortSignal(AbortSignal.timeout(5000)),
    ).catch(() => null);
  }
}
