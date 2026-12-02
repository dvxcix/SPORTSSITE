'use client';
import { createClient } from './supabase/client';
import type { BestBookLeague } from './bestbook';

const subscriptions = new Map<
  BestBookLeague,
  { listeners: Set<() => void>; close: () => void }
>();
function subscribe(league: BestBookLeague, listener: () => void) {
  let shared = subscriptions.get(league);
  if (!shared) {
    const client = createClient(),
      listeners = new Set<() => void>();
    const channel = client
      .channel('odds-updates:' + league)
      .on('broadcast', { event: 'changed' }, () => {
        for (const run of listeners) run();
      })
      .subscribe();
    shared = {
      listeners,
      close: () => {
        void client.removeChannel(channel);
      },
    };
    subscriptions.set(league, shared);
  }
  shared.listeners.add(listener);
  return () => {
    shared.listeners.delete(listener);
    if (!shared.listeners.size) {
      shared.close();
      subscriptions.delete(league);
    }
  };
}

/** Broadcasts carry invalidation only. Prices still pass authenticated APIs,
 * access redaction and the selected game's pregame/live boundary. */
export function watchBookUpdates(
  league: BestBookLeague,
  refresh: () => void | Promise<void>,
) {
  let stopped = false,
    busy = false,
    last = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const changed = () => {
    if (
      stopped ||
      timer ||
      document.visibilityState !== 'visible' ||
      navigator.onLine === false
    )
      return;
    // Small jitter spreads viewers across the shared five-second read cache.
    timer = setTimeout(
      async () => {
        timer = undefined;
        if (stopped || busy || document.visibilityState !== 'visible') return;
        busy = true;
        last = Date.now();
        try {
          await refresh();
        } catch {
          /* The owning tool retains its error state. */
        } finally {
          busy = false;
        }
      },
      Math.max(100 + Math.random() * 500, last + 5000 - Date.now()),
    );
  };
  try {
    const stop = subscribe(league, changed);
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      stop();
    };
  } catch {
    // Offline/private review retains the owning view's bounded polling fallback.
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
    };
  }
}
