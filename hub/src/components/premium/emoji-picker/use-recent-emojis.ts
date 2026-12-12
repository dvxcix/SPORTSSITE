"use client";

import { useCallback, useEffect, useState } from "react";
import { DEFAULT_RECENTS } from "./emoji-data";

const LIMIT = 16;

function read(key: string) {
  try {
    const value = JSON.parse(window.localStorage.getItem(key) ?? "null");
    return Array.isArray(value) ? (value as string[]) : null;
  } catch {
    return null;
  }
}

/**
 * Recently picked emoji ids, newest first, remembered per browser. Storage
 * failures (private windows, blocked storage) fall back to memory.
 */
export function useRecentEmojis(storageKey: string | null) {
  const [recent, setRecent] = useState<string[]>(DEFAULT_RECENTS);

  useEffect(() => {
    if (!storageKey) return;
    const stored = read(storageKey);
    if (stored?.length) setRecent(stored);
  }, [storageKey]);

  const remember = useCallback(
    (id: string) =>
      setRecent((current) => {
        const next = [id, ...current.filter((item) => item !== id)].slice(
          0,
          LIMIT,
        );
        if (storageKey) {
          try {
            window.localStorage.setItem(storageKey, JSON.stringify(next));
          } catch {
            // Memory only.
          }
        }
        return next;
      }),
    [storageKey],
  );

  return [recent, remember] as const;
}
