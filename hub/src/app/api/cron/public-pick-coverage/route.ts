import { NextResponse } from 'next/server'
import { requireBrowserbaseCronAuth } from '@/lib/cron-auth'
import { withPipelineHealth } from '@/lib/pipelineHealth'
import { nbaSharedCache } from '@/lib/nbaSharedCache'
import { PLATFORM_URL } from '@/lib/platform'
import { publicPickRecovery } from '@/lib/publicPickCoverage'
import { readPublicPickCoverage } from '@/lib/publicPickCoverageData'

export const maxDuration = 300
async function run(request: Request) {
  const denied = requireBrowserbaseCronAuth(request); if (denied) return denied
  // Coalesce manual/scheduled races before dispatch. The existing per-game
  // attempts, browser lease, admission budgets and cutoff checks still apply.
  const result = await nbaSharedCache('public-pick-coverage:v1', 60, 0, async () => {
    let coverage = await readPublicPickCoverage()
    const recovery = publicPickRecovery(coverage)
    let dispatchStatus: number | null = null
    if (recovery) {
      const path = `/api/cron/poll-pikkit-${recovery.sport}-picks?games=${recovery.games.join(',')}`
      try {
        const response = await fetch(`${PLATFORM_URL}${path}`, {
          headers: { authorization: `Bearer ${process.env.CRON_SECRET}`, 'x-slipsurge-trigger': 'coverage-watchdog' },
          signal: AbortSignal.timeout(265_000), cache: 'no-store',
        })
        dispatchStatus = response.status
        // Consume completion before checking source receipts, never trust an
        // HTTP success or a reported row count as proof of a complete capture.
        await response.arrayBuffer()
      } catch { dispatchStatus = 502 }
      coverage = await readPublicPickCoverage()
    }
    const failed = coverage.filter(row => row.overdue)
    const pending = coverage.filter(row => ['missing','stale'].includes(row.status))
    if (failed.length) console.error('[public-pick-coverage] Pregame public data needs attention', {
      games: failed.map(({sport,gameId,status,observedAt,targetAt})=>({sport,gameId,status,observedAt,targetAt})),
    })
    return { checked: coverage.length, failed: failed.length, deferred: pending.length,
      recovery, dispatchStatus, coverage,
      reason: failed.length ? `Public-pick coverage needs attention: ${failed.map(row => `${row.sport.toUpperCase()} ${row.gameId} ${row.status}`).join('; ').slice(0,1200)}`
        : pending.length ? 'Public captures are awaiting the next verified observation' : null }
  }, 290)
  return NextResponse.json(result.value, { status: result.value.failed ? 503 : result.value.deferred ? 425 : 200 })
}
export const GET = withPipelineHealth('public-pick-coverage', run, { allowSecondarySecret: true })
