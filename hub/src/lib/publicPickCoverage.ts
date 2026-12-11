export type PublicPickHealthRow = {
  sport: 'nba' | 'nfl'; game_id: string; game_date: string
  scheduled_at: string | null; cutoff_at: string | null; observed_at: string | null; started: boolean
}
export type PublicPickCoverage = {
  sport: 'nba' | 'nfl'; gameId: string; scheduledAt: string | null; cutoffAt: string | null
  observedAt: string | null; targetAt: string | null
  status: 'started' | 'waiting' | 'current' | 'clock-unavailable' | 'cutoff-conflict' | 'missing' | 'stale'
  overdue: boolean; recoverable: boolean
}
const minute = 60_000, hour = 60 * minute

/** Coverage is measured against source receipts for every listed game, not
 * against which games happened to pass a dispatcher's eligibility filter. */
export function publicPickCoverage(rows: readonly PublicPickHealthRow[], now = Date.now()): PublicPickCoverage[] {
  if (!Number.isFinite(now) || rows.length > 100) throw new Error('Public capture health unavailable')
  const ids = new Set<string>()
  return rows.map(row => {
    const key = `${row.sport}:${row.game_id}`
    if (!['nba','nfl'].includes(row.sport) || !/^[A-Za-z0-9_-]{1,80}$/.test(row.game_id) || ids.has(key)
      || typeof row.started !== 'boolean') throw new Error('Invalid public capture health')
    ids.add(key)
    const schedule = Date.parse(row.scheduled_at ?? ''), cutoff = Date.parse(row.cutoff_at ?? ''), observed = Date.parse(row.observed_at ?? '')
    const report: PublicPickCoverage = { sport: row.sport, gameId: row.game_id, scheduledAt: row.scheduled_at,
      cutoffAt: row.cutoff_at, observedAt: row.observed_at, targetAt: null, status: 'waiting', overdue: false, recoverable: false }
    if (row.started) return { ...report, status: 'started' }
    if (!Number.isFinite(schedule) || !Number.isFinite(cutoff)) return { ...report, status: 'clock-unavailable',
      overdue: row.game_date <= new Intl.DateTimeFormat('en-CA', {timeZone:'America/New_York'}).format(new Date(now)) }
    // Never reopen an earlier archive because a provider moved the game later.
    if (cutoff < schedule) return { ...report, status: 'cutoff-conflict', overdue: true }
    if (cutoff <= now) return { ...report, status: 'started' }
    if (cutoff - now > 24 * hour) return report
    const target = row.sport === 'nfl' ? Math.max(cutoff - 24 * hour, Math.floor(now / hour) * hour)
      : [24,12,4,1].map(hours => cutoff - hours * hour).filter(at => at <= now).at(-1)!
    report.targetAt = new Date(target).toISOString()
    if (Number.isFinite(observed) && observed >= target && observed <= now && observed < cutoff) return { ...report, status: 'current' }
    const grace = (row.sport === 'nfl' ? 20 : 10) * minute
    return { ...report, status: Number.isFinite(observed) && observed < cutoff && observed <= now ? 'stale' : 'missing',
      overdue: now - target >= grace || cutoff - now <= 30 * minute,
      // Leave enough time for the existing bounded scraper; imports still
      // recheck the true phase under their lease and again before committing.
      recoverable: cutoff - now > 330_000 }
  })
}

export function publicPickRecovery(coverage: readonly PublicPickCoverage[]) {
  const due = coverage.filter(row => row.recoverable).sort((a,b) =>
    Date.parse(a.cutoffAt!) - Date.parse(b.cutoffAt!)
    || Number(b.status === 'missing') - Number(a.status === 'missing'))
  const sport = due[0]?.sport
  // Both leagues share one authenticated browser. Dispatch one bounded batch
  // per check, then verify receipts; the next check drains remaining games.
  return sport ? { sport, games: due.filter(row => row.sport === sport).slice(0, sport === 'nba' ? 12 : 4).map(row => row.gameId) } : null
}

/** Use the same one-time, ledger-derived late-board checkpoint as admission.
 * No per-game operator setting is needed, and NFL cadence is unchanged. */
export function nbaPublicMovementCoverage(row: PublicPickCoverage, target: number | undefined, now = Date.now()): PublicPickCoverage {
  const cutoff = Date.parse(row.cutoffAt ?? ''), observed = Date.parse(row.observedAt ?? '')
  if (row.sport !== 'nba' || ['started', 'clock-unavailable', 'cutoff-conflict'].includes(row.status)
    || target === undefined || !Number.isFinite(target) || target > now || target >= cutoff
    || !Number.isFinite(cutoff) || cutoff <= now) return row
  if (Number.isFinite(observed) && observed >= target && observed <= now) return row
  return { ...row, targetAt: new Date(target).toISOString(), status: Number.isFinite(observed) ? 'stale' : 'missing',
    overdue: now - target >= 10 * minute || cutoff - now <= 30 * minute, recoverable: cutoff - now > 330_000 }
}
