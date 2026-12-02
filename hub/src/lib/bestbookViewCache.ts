import 'server-only';
import { createHash, randomUUID } from 'node:crypto';
import { gzip, gunzip } from 'node:zlib';
import { promisify } from 'node:util';
import { getCache } from '@vercel/functions';
import { nbaSharedCache } from './nbaSharedCache';

const compress = promisify(gzip),
  decompress = promisify(gunzip);
const MAX_RAW = 64 * 1024 * 1024,
  CHUNK = 720 * 1024,
  LOCAL_BUDGET = 32 * 1024 * 1024;
type Manifest = { id: string; parts: number; expires: number };
const local = new Map<
  string,
  { value: unknown; until: number; bytes: number }
>();
const pending = new Map<string, Promise<unknown>>();
let localBytes = 0;
function remember(key: string, value: unknown, until: number, bytes: number) {
  const old = local.get(key);
  if (old) {
    local.delete(key);
    localBytes -= old.bytes;
  }
  if (bytes > LOCAL_BUDGET) return;
  local.set(key, { value, until, bytes });
  localBytes += bytes;
  while (local.size > 128 || localBytes > LOCAL_BUDGET) {
    const first = local.keys().next().value!;
    localBytes -= local.get(first)!.bytes;
    local.delete(first);
  }
}
function isManifest(value: unknown): value is Manifest {
  if (!value || typeof value !== 'object') return false;
  const item = value as Manifest;
  return (
    typeof item.id === 'string' &&
    /^[a-f0-9]{64}:[a-f0-9-]{36}$/.test(item.id) &&
    Number.isInteger(item.parts) &&
    item.parts > 0 &&
    item.parts <= 64 &&
    Number.isFinite(item.expires)
  );
}

/** Quote payloads belong in the regional app cache. Postgres stores only a
 * small refresh receipt, while its existing lease prevents cold-read stampedes.
 * This cache is disposable; durable observations and archive rules stay in SQL. */
export async function bestbookViewCache<T>(
  key: string,
  ttl: number,
  load: () => Promise<T>,
): Promise<{ value: T }> {
  const hit = local.get(key);
  if (hit && hit.until > Date.now()) return { value: hit.value as T };
  if (hit) {
    local.delete(key);
    localBytes -= hit.bytes;
  }
  const running = pending.get(key);
  if (running) return { value: (await running) as T };
  const task = (async () => {
    if (process.env.VERCEL !== '1') {
      const value = await load(),
        raw = JSON.stringify(value);
      remember(key, value, Date.now() + ttl * 1000, Buffer.byteLength(raw));
      return value;
    }
    const cache = getCache({
        namespace: 'bestbook-views-v1',
        keyHashFunction: (key) => key,
      }),
      hash = createHash('sha256').update(key).digest('hex');
    const decode = async (manifest: Manifest): Promise<T> => {
      if (manifest.expires <= Date.now())
        throw new Error('BestBook view cache expired');
      const parts = await Promise.all(
        Array.from({ length: manifest.parts }, (_, i) =>
          cache.get(manifest.id + ':' + i),
        ),
      );
      if (
        parts.some(
          (part) => typeof part !== 'string' || part.length > CHUNK * 2,
        )
      )
        throw new Error('BestBook view cache unavailable');
      const packed = Buffer.concat(
        parts.map((part) => Buffer.from(part as string, 'base64')),
      );
      const raw = await decompress(packed, { maxOutputLength: MAX_RAW });
      if (manifest.expires <= Date.now())
        throw new Error('BestBook view cache expired');
      const value = JSON.parse(raw.toString()) as T;
      remember(key, value, manifest.expires, raw.length);
      return value;
    };
    const available = await cache.get(hash);
    if (isManifest(available) && available.expires > Date.now()) {
      try {
        return await decode(available);
      } catch (cause) {
        // An evicted part cannot strand a frozen view behind a long manifest TTL.
        // A failed request stays unavailable; the next cold owner can rebuild.
        await cache.delete(hash).catch(() => null);
        throw cause;
      }
    }
    const receipt = await nbaSharedCache<{ manifest: Manifest }>(
      'bestbook-view-receipt:v1:' + hash,
      // A one-second SQL receipt can expire during its own commit/read trip.
      // Leave a margin before the payload's expiry, without extending the view.
      Math.max(1, Math.min(20, ttl - 1)),
      0,
      async () => {
        const value = await load(),
          raw = Buffer.from(JSON.stringify(value));
        if (raw.length > MAX_RAW)
          throw new Error('BestBook view cache size exceeded');
        const packed = await compress(raw),
          parts = Math.ceil(packed.length / CHUNK);
        if (parts > 64) throw new Error('BestBook view cache size exceeded');
        const manifest = {
          id: hash + ':' + randomUUID(),
          parts,
          expires: Date.now() + ttl * 1000,
        };
        await Promise.all(
          Array.from({ length: parts }, (_, i) =>
            cache.set(
              manifest.id + ':' + i,
              packed.subarray(i * CHUNK, (i + 1) * CHUNK).toString('base64'),
              { ttl: ttl + 30, name: 'BestBook quote view part' },
            ),
          ),
        );
        // Publish the manifest only after every immutable part exists.
        await cache.set(hash, manifest, { ttl, name: 'BestBook quote view' });
        remember(key, value, manifest.expires, raw.length);
        return { manifest };
      },
      20,
    );
    const warm = local.get(key);
    return warm && warm.until > Date.now()
      ? (warm.value as T)
      : decode(receipt.value.manifest);
  })();
  pending.set(key, task);
  try {
    return { value: await task };
  } finally {
    if (pending.get(key) === task) pending.delete(key);
  }
}
