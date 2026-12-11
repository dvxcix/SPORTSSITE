import type { PublicPickCoverage } from './publicPickCoverage'

/** Service-owned, temporary cadence for an explicitly authorized game. */
export type NbaPublicRecovery = { version: 1; gameId: number; startsAt: string; endsAt: string }
export function nbaPublicRecovery(value: unknown, gameId: number): NbaPublicRecovery | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const row = value as NbaPublicRecovery, start = Date.parse(row.startsAt), end = Date.parse(row.endsAt)
  return row.version === 1 && row.gameId === gameId && Number.isSafeInteger(gameId) && gameId > 0
    && typeof row.startsAt === 'string' && typeof row.endsAt === 'string'
    && Number.isFinite(start) && Number.isFinite(end) && end > start && end - start <= 24 * 3600000 ? row : null
}
export function nbaPublicRecoveryCheckpoint(recovery: NbaPublicRecovery | undefined, tip: number, now = Date.now()): number | undefined {
  if (!recovery || !nbaPublicRecovery(recovery, recovery.gameId) || !Number.isFinite(tip) || !Number.isFinite(now)) return undefined
  const start = Date.parse(recovery.startsAt), end = Math.min(tip, Date.parse(recovery.endsAt))
  if (now < start || now >= end) return undefined
  const nearTip = Math.max(start, end - 30 * 60000), interval = now >= nearTip ? 5 * 60000 : 15 * 60000
  const anchor = now >= nearTip ? nearTip : start
  return anchor + Math.floor((now - anchor) / interval) * interval
}
export function nbaPublicRecoveryCoverage(row: PublicPickCoverage, recovery: NbaPublicRecovery | undefined, now = Date.now()): PublicPickCoverage {
  if (row.sport !== 'nba' || row.status === 'started' || row.status === 'clock-unavailable' || row.status === 'cutoff-conflict'
    || recovery?.gameId !== Number(row.gameId)) return row
  const cutoff = Date.parse(row.cutoffAt ?? ''), target = nbaPublicRecoveryCheckpoint(recovery, cutoff, now)
  if (target === undefined) return row
  const observed = Date.parse(row.observedAt ?? ''), current = Number.isFinite(observed) && observed >= target && observed <= now && observed < cutoff
  return { ...row, targetAt: new Date(target).toISOString(), status: current ? 'current' : Number.isFinite(observed) && observed < cutoff && observed <= now ? 'stale' : 'missing',
    overdue: !current && now - target >= 10 * 60000, recoverable: !current && cutoff - now > 120000 }
}
