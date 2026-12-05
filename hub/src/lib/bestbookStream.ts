import 'server-only';
import WebSocket from 'ws';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { createAdminClient } from './supabase/admin';
import { bestbookEvents, bestbookGet } from './bestbookClient';
import {
  applyBestBookUpdate,
  bestbookLinePriceDelta,
  bestbookSameEventIdentity,
  bestbookReconnectDelay,
  BESTBOOK_LEAGUES,
  validBestBookEvent,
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
  prices?: BestBookPrice[];
  removedPrices?: Pick<BestBookPrice, 'line' | 'book' | 'side'>[];
  complete: boolean;
  bytes: number;
  ticks?: Job[];
};

// Database error messages may include request details. Log only known classes.
function bestbookWriteFailure(message?: string) {
  if (message?.includes('Invalid BestBook batch receipt order'))
    return 'batch-receipts';
  if (message?.includes('BestBook frame out of order')) return 'receipt-order';
  if (message?.includes('BestBook lease unavailable')) return 'lease';
  if (message?.includes('BestBook event identity changed'))
    return 'event-identity';
  if (message?.includes('Invalid BestBook price batch')) return 'batch-size';
  return 'storage';
}

/** A single server-side subscription is shared by every member. Function
 * rotations retain the original source times and resume through fresh snapshots. */
export async function collectBestBookStream(
  durationMs = process.env.BESTBOOK_STREAM_WINDOW_MS === '235000'
    ? 235000
    : 775000,
  options: {
    continuous?: boolean;
    signal?: AbortSignal;
    onProgress?: () => void;
  } = {},
) {
  if (process.env.BESTBOOK_STREAM_PAUSED === 'true')
    return {
      configured: !!process.env.BESTBOOK_API_KEY,
      skipped: true,
      reason: 'operator-paused',
    };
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
    reconnectDelay = 0,
    catalogController: AbortController | undefined,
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
    quarantinedEvents: 0,
    peakQueuedBytes: 0,
    peakQueuedFrames: 0,
    broadcasts: 0,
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
    const identities = new Map<string, BestBookEvent>();
    const quarantined = new Set<string>();
    const checkCatalog = async (current: BestBookEvent[]) => {
      const restored = new Set<string>();
      if (!current.length) return restored;
      // Bounded private reads per catalog refresh, never per member. A
      // corrected provider event must not rewrite a different stored matchup.
      const chunks = Array.from(
        { length: Math.ceil(current.length / 80) },
        (_, i) => current.slice(i * 80, (i + 1) * 80).map((event) => event.id),
      );
      const stored = await Promise.all(
        chunks.map((ids) =>
          admin
            .from('bestbook_events')
            .select('id,payload')
            .in('id', ids)
            .limit(ids.length)
            .abortSignal(AbortSignal.timeout(10000)),
        ),
      );
      if (stored.some((result) => result.error || !Array.isArray(result.data)))
        throw new Error('BestBook event identities unavailable');
      const recorded = new Map(
        stored
          .flatMap((result) => result.data ?? [])
          .map((row) => [row.id as string, row.payload as unknown]),
      );
      for (const event of current) {
        const prior = identities.get(event.id) ?? recorded.get(event.id);
        if (
          prior != null &&
          (!validBestBookEvent(prior) || !bestbookSameEventIdentity(prior, event))
        ) {
          if (!quarantined.has(event.id))
            console.warn('[bestbook-stream]', {
              stage: 'event-quarantine',
              reason: 'event-identity',
              event: event.id,
            });
          quarantined.add(event.id);
        } else {
          identities.set(event.id, event);
          if (quarantined.delete(event.id)) restored.add(event.id);
        }
      }
      report.quarantinedEvents = quarantined.size;
      return restored;
    };
    await checkCatalog(events);
    const snapshots = new Set<string>(),
      buffer: Message[] = [],
      jobs: Job[] = [],
      tails = new Map<string, Job>(),
      running = new Set<string>();
    let active = 0,
      queuedBytes = 0,
      feedLive = false,
      latestSeq = 0,
      failed: Error | null = null,
      stopping = false,
      lastMessage = Date.now(),
      lastHeartbeat = 0;
    let lastProgress = Date.now(),
      lastCatalog = Date.now(),
      catalogLoading = false;
    const changedLeagues = new Set<string>();
    let wake: (() => void) | undefined;
    let preferPrices = false;
    const deadline = options.continuous
      ? Infinity
      : began + Math.min(Math.max(durationMs, 1000), 775000);
    const pump = () => {
      while (active < (options.continuous ? 2 : 4) && !failed) {
        const seen = new Set(running);
        const eligible: number[] = [];
        for (let i = 0; i < jobs.length; i++) {
          const id = jobs[i].event.id;
          if (seen.has(id)) continue;
          seen.add(id);
          eligible.push(i);
        }
        if (!eligible.length) break;
        if (preferPrices)
          eligible.sort(
            (a, b) => Number(!!jobs[b].prices) - Number(!!jobs[a].prices),
          );
        preferPrices = !preferPrices;
        const chosen: number[] = [];
        let bytes = 0;
        for (const index of eligible) {
          if (chosen.length >= 8) break;
          if (chosen.length && bytes + jobs[index].bytes > 4000000) continue;
          chosen.push(index);
          bytes += jobs[index].bytes;
        }
        const batch = chosen.map((index) => jobs[index]);
        for (const index of [...chosen].sort((a, b) => b - a))
          jobs.splice(index, 1);
        for (const job of batch) {
          if (tails.get(job.event.id) === job) tails.delete(job.event.id);
          running.add(job.event.id);
          queuedBytes -= job.bytes;
        }
        active++;
        void track(
          (async () => {
            const writeBegan = Date.now();
            // Large startup snapshots have a single atomic recorder already.
            // Avoid wrapping/copying their JSON through a second SQL function.
            // The request budget also covers uploading the snapshot; the SQL
            // recorder retains its independent 18-second execution limit.
            const snapshot =
              batch.length === 1 && !batch[0].prices ? batch[0] : null;
            const request = snapshot
              ? admin.rpc('record_bestbook_frame', {
                  p_owner: owner,
                  p_event: snapshot.event,
                  p_seq: snapshot.seq,
                  p_received_at: snapshot.at,
                  p_live:
                    snapshot.live &&
                    feedLive &&
                    Date.now() - Date.parse(snapshot.at) < 15000,
                  p_lines: snapshot.lines,
                  p_removed: snapshot.removed,
                  p_complete: snapshot.complete,
                })
              : admin.rpc('record_bestbook_event_batches', {
                  p_owner: owner,
                  p_batches: batch.map((job) =>
                    job.prices
                      ? {
                          frames: (job.ticks ?? [job]).map((frame) => ({
                            event: frame.event,
                            seq: frame.seq,
                            at: frame.at,
                            live:
                              frame.live &&
                              feedLive &&
                              Date.now() - Date.parse(frame.at) < 15000,
                            prices: frame.prices,
                            removedPrices: frame.removedPrices,
                          })),
                        }
                      : {
                          event: job.event,
                          seq: job.seq,
                          at: job.at,
                          live:
                            job.live &&
                            feedLive &&
                            Date.now() - Date.parse(job.at) < 15000,
                          lines: job.lines,
                          removed: job.removed,
                          complete: job.complete,
                        },
                  ),
                });
            const result = await request.abortSignal(
              AbortSignal.timeout(snapshot ? 40000 : 20000),
            );
            if (result.error) {
              console.error('[bestbook-stream]', {
                stage: 'frame-write',
                code: result.error.code,
                reason: bestbookWriteFailure(result.error.message),
                events: batch.length,
                bytes,
                elapsedMs: Date.now() - writeBegan,
                snapshot: !!snapshot,
              });
              throw new Error('BestBook frame persistence failed');
            }
            report.frames += batch.reduce(
              (count, job) => count + (job.ticks?.length ?? 1),
              0,
            );
            report.changed += Number(result.data?.changed ?? 0);
            report.removed += Number(result.data?.removed ?? 0);
            for (const job of batch) changedLeagues.add(job.event.league);
          })()
            .catch(() => {
              report.failed++;
              failed = new Error('BestBook stream storage failed');
              socket?.close();
            })
            .finally(() => {
              active--;
              for (const job of batch) running.delete(job.event.id);
              pump();
              wake?.();
            }),
        );
      }
    };
    const queue = (job: Job) => {
      // A bad event cannot poison an atomic batch containing unrelated games.
      if (quarantined.has(job.event.id)) return;
      if (jobs.length >= 12000 || queuedBytes + job.bytes > 512 * 1024 * 1024)
        throw new Error('BestBook stream backlog exceeded');
      const tail = tails.get(job.event.id);
      if (
        job.prices &&
        tail?.prices &&
        tail.event === job.event &&
        tail.bytes + job.bytes <= 1000000 &&
        (tail.ticks?.length ?? 1) < 256
      ) {
        // Keep every observation while avoiding thousands of tiny queue nodes
        // during bootstrap. Never append into an already-running RPC.
        tail.ticks ??= [{ ...tail }];
        tail.ticks.push(job);
        tail.bytes += job.bytes;
        queuedBytes += job.bytes;
        report.peakQueuedBytes = Math.max(report.peakQueuedBytes, queuedBytes);
        return;
      }
      jobs.push(job);
      tails.set(job.event.id, job);
      queuedBytes += job.bytes;
      report.peakQueuedBytes = Math.max(report.peakQueuedBytes, queuedBytes);
      report.peakQueuedFrames = Math.max(report.peakQueuedFrames, jobs.length);
      pump();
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
      if (current.length > 15000 || bytes > 25000000)
        throw new Error('BestBook stream backlog exceeded');
      queue({
        event,
        seq: latestSeq,
        at,
        live: feedLive,
        lines: current,
        removed,
        complete,
        bytes,
      });
    };
    const apply = (message: Message, at: string) => {
      const previous = new Map(
        (message.lines ?? []).map((line) => [line.id, lines.get(line.id)]),
      );
      const dirty = applyBestBookUpdate(lines, message),
        byEvent = new Map<string, string[]>();
      for (const line of message.lines ?? [])
        lineEvents.set(line.id, line.event);
      for (const id of dirty) {
        const event = lines.get(id)?.event ?? lineEvents.get(id);
        if (event) byEvent.set(event, [...(byEvent.get(event) ?? []), id]);
      }
      const fullIds = new Set([
        ...(message.removed ?? []),
        ...(message.lines ?? []).map((line) => line.id),
      ]);
      let tickPrices = message.prices ?? [],
        tickRemovals = message.removed_prices ?? [];
      for (const [id, prior] of previous) {
        // Explicit withdrawal/relisting retains the full-line history boundary.
        if (message.removed?.includes(id)) continue;
        const delta = bestbookLinePriceDelta(prior, lines.get(id));
        if (!delta) continue;
        fullIds.delete(id);
        tickPrices = tickPrices
          .filter((price) => price.line !== id)
          .concat(delta.prices);
        tickRemovals = tickRemovals
          .filter((price) => price.line !== id)
          .concat(delta.removedPrices);
      }
      for (const [id, ids] of byEvent) {
        const event = eventMap.get(id);
        if (!event) continue;
        enqueue(
          event,
          ids.filter((line) => fullIds.has(line)),
          false,
          at,
        );
        const priceIds = new Set(ids.filter((line) => !fullIds.has(line)));
        const prices = tickPrices.filter((price) => priceIds.has(price.line));
        const removedPrices = tickRemovals.filter((price) =>
          priceIds.has(price.line),
        );
        if (prices.length || removedPrices.length)
          queue({
            event,
            seq: latestSeq,
            at,
            live: feedLive,
            lines: [],
            removed: [],
            complete: false,
            prices,
            removedPrices,
            bytes: Buffer.byteLength(JSON.stringify([prices, removedPrices])),
          });
      }
      // A continuous process must not retain every withdrawn line ID forever.
      // Removal jobs already carry their event identity and receipt time.
      for (const id of dirty) if (!lines.has(id)) lineEvents.delete(id);
    };
    const heartbeat = async (live: boolean) => {
      const result = await admin
        .rpc('heartbeat_bestbook_stream', {
          p_owner: owner,
          p_live: live,
          p_pending: [
            ...new Set([
              ...jobs.map((job) => job.event.id),
              ...running,
              ...quarantined,
            ]),
          ],
        })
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
      const stop = () => {
        stopping = true;
        catalogController?.abort();
        socket?.close();
        finish();
      };
      const stopTimer = Number.isFinite(deadline)
        ? setTimeout(stop, Math.max(1, deadline - Date.now()))
        : undefined;
      options.signal?.addEventListener('abort', stop, { once: true });
      if (options.signal?.aborted) stop();
      heartbeatTimer = setInterval(() => {
        options.onProgress?.();
        if (
          !catalogLoading &&
          !stopping &&
          !failed &&
          snapshots.size === BESTBOOK_LEAGUES.length &&
          Date.now() - lastCatalog >= 30000
        ) {
          catalogLoading = true;
          lastCatalog = Date.now();
          catalogController = new AbortController();
          void track(
            bestbookEvents(catalogController.signal)
              .then(async (current) => {
                const restored = await checkCatalog(current);
                if (stopping || failed) return;
                const at = new Date().toISOString();
                for (const event of current) {
                  const previous = eventMap.get(event.id);
                  eventMap.set(event.id, event);
                  if (!previous || restored.has(event.id))
                    enqueue(event, [], true, at);
                  else if (previous.start !== event.start)
                    queue({
                      event,
                      seq: latestSeq,
                      at,
                      live: feedLive,
                      lines: [],
                      removed: [],
                      complete: false,
                      bytes: 512,
                    });
                }
                const currentIds = new Set(current.map((event) => event.id));
                const retainedIds = new Set(
                  [...lines.values()].map((line) => line.event),
                );
                for (const id of eventMap.keys()) {
                  if (
                    !currentIds.has(id) &&
                    !retainedIds.has(id) &&
                    !running.has(id) &&
                    !jobs.some((job) => job.event.id === id)
                  )
                    eventMap.delete(id);
                }
                report.events = eventMap.size;
              })
              .catch(() => {
                if (!stopping)
                  console.warn('[bestbook-stream]', {
                    stage: 'catalog-refresh',
                    reason: 'catalog unavailable',
                  });
              })
              .finally(() => {
                catalogLoading = false;
              }),
          );
        }
        if (Date.now() - lastProgress >= 30000) {
          lastProgress = Date.now();
          console.info('[bestbook-stream]', {
            stage: 'progress',
            queued: jobs.length,
            queuedBytes,
            active,
            stored: report.frames,
            oldestQueuedMs: jobs.length
              ? Date.now() - Math.min(...jobs.map((job) => Date.parse(job.at)))
              : 0,
          });
        }
        // No odds payload or provider credentials are broadcast to browsers.
        // A bounded signal asks visible tools to re-read their authorized view.
        for (const league of changedLeagues) {
          changedLeagues.delete(league);
          const channel = admin.channel('odds-updates:' + league);
          void track(
            channel
              .httpSend('changed', { at: Date.now() }, { timeout: 5000 })
              .then(() => {
                report.broadcasts++;
              })
              .catch(() => null)
              .finally(() => {
                void admin.removeChannel(channel);
              }),
          );
        }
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
        let messageType = 'unknown';
        try {
          const message = JSON.parse(raw.toString()) as Message,
            at = new Date().toISOString();
          if (
            [
              'snapshot',
              'update',
              'heartbeat',
              'resync',
              'error',
              'pong',
              'unsubscribed',
            ].includes(message?.type)
          )
            messageType = message.type;
          if (message?.type === 'error')
            throw new Error('BestBook subscription refused');
          if (message?.type === 'resync') {
            // A resync may restart sequence numbering. Reconnect under a fresh
            // lease epoch rather than mixing old queued frames with the new state.
            failed = new Error('BestBook stream requested a fresh snapshot');
            jobs.length = 0;
            socket?.close();
            return;
          }
          if (message?.type === 'pong') return;
          if (!message || !Number.isSafeInteger(message.seq) || message.seq < 0)
            throw new Error('Invalid BestBook stream sequence');
          if (!['snapshot', 'update', 'heartbeat'].includes(message.type))
            throw new Error('Invalid BestBook stream message');
          lastMessage = Date.now();
          latestSeq = message.seq;
          report.messages++;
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
              const priority = (event: BestBookEvent) =>
                event.league === 'nfl' || event.league === 'nba' ? 0 : 1;
              for (const event of [...events].sort(
                (a, b) => priority(a) - priority(b),
              ))
                enqueue(event, [], true, at);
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
        } catch (cause) {
          const reason =
            cause instanceof Error &&
            /^(BestBook|Invalid BestBook|Unknown BestBook)/.test(cause.message)
              ? cause.message
              : 'Invalid BestBook message';
          console.error('[bestbook-stream]', {
            stage: 'message',
            type: messageType,
            reason,
            queuedFrames: jobs.length,
            queuedBytes,
          });
          failed = new Error('BestBook stream validation failed');
          socket?.close();
        }
      });
      socket.on('error', () => {
        clearTimeout(stopTimer);
        finish(new Error('BestBook stream connection failed'));
      });
      socket.on('unexpected-response', (_request, response) => {
        clearTimeout(stopTimer);
        if (response.statusCode === 429) {
          reconnectDelay = bestbookReconnectDelay(
            response.headers['retry-after'],
          );
          console.warn('[bestbook-stream]', {
            stage: 'connection-throttle',
            status: 429,
            retryMs: reconnectDelay,
          });
        }
        response.resume();
        finish(new Error('BestBook stream connection refused'));
      });
      socket.on('close', () => {
        clearTimeout(stopTimer);
        options.signal?.removeEventListener('abort', stop);
        finish(
          failed ??
            (!stopping ? new Error('BestBook stream disconnected') : undefined),
        );
      });
    });
    if (heartbeatTimer) clearInterval(heartbeatTimer);
    const drainUntil = options.continuous
      ? Date.now() + 60000
      : Math.min(began + 790000, deadline + 55000);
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
    await Promise.allSettled([...pending]);
    if (failed) throw failed;
    return report;
  } catch (cause) {
    console.error('[bestbook-stream]', {
      stage: 'refresh',
      reason: cause instanceof Error ? cause.message : 'unknown',
    });
    if (heartbeatTimer) clearInterval(heartbeatTimer);
    socket?.terminate();
    catalogController?.abort();
    await Promise.allSettled([...pending]);
    await Promise.resolve(
      admin
        .rpc('heartbeat_bestbook_stream', { p_owner: owner, p_live: false })
        .abortSignal(AbortSignal.timeout(5000)),
    ).catch(() => null);
    // Keep ownership while the key rests, so the daemon and cron cannot
    // alternate rapid handshakes. No source receipt is freshened while waiting.
    if (reconnectDelay && !options.signal?.aborted)
      await delay(reconnectDelay, undefined, {
        signal: options.signal,
      }).catch(() => null);
    throw new Error(
      'BestBook stream refresh failed; last observations preserved',
    );
  } finally {
    if (heartbeatTimer) clearInterval(heartbeatTimer);
    socket?.terminate();
    catalogController?.abort();
    await Promise.resolve(
      admin
        .rpc('release_bestbook_stream', { p_owner: owner })
        .abortSignal(AbortSignal.timeout(5000)),
    ).catch(() => null);
  }
}
