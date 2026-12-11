import assert from 'node:assert/strict'
import test from 'node:test'
import { nbaPublicRecovery, nbaPublicRecoveryCheckpoint, nbaPublicRecoveryCoverage } from '../src/lib/nbaPublicRecovery.ts'
import { nbaPublicCaptureDecision, nbaNextPublicControl, nbaValidPublicControl } from '../src/lib/nbaPublicCaptureControl.ts'
import { publicPickCoverage, publicPickRecovery } from '../src/lib/publicPickCoverage.ts'

const tip = Date.parse('2026-12-12T01:00:00Z'), start = Date.parse('2026-12-11T18:00:00Z'), minute = 60000
const policy = { version: 1 as const, gameId: 25248214, startsAt: new Date(start).toISOString(), endsAt: new Date(tip).toISOString() }
const game = { id: policy.gameId, datetime: policy.endsAt, status: 'Scheduled', status_state: 'scheduled', period: 0 }
test('only a bounded service window for the exact game is valid', () => {
  assert.deepEqual(nbaPublicRecovery(policy, game.id), policy)
  for (const bad of [null, {}, { ...policy, gameId: 2 }, { ...policy, version: 2 }, { ...policy, endsAt: 'bad' },
    { ...policy, endsAt: policy.startsAt }, { ...policy, startsAt: '2026-12-10T00:00:00Z' }]) assert.equal(nbaPublicRecovery(bad, game.id), null)
})
test('fifteen-minute captures become five-minute captures in the last half-hour and expire at the earliest cutoff', () => {
  const at = (now: number, cutoff = tip) => nbaPublicRecoveryCheckpoint(policy, cutoff, now)
  assert.equal(at(start - 1), undefined); assert.equal(at(start), start)
  assert.equal(at(start + 14 * minute), start); assert.equal(at(start + 15 * minute), start + 15 * minute)
  assert.equal(at(tip - 30 * minute), tip - 30 * minute)
  assert.equal(at(tip - 24 * minute), tip - 25 * minute)
  assert.equal(at(tip - 1), tip - 5 * minute)
  assert.equal(at(tip), undefined); assert.equal(at(tip + minute), undefined)
  assert.equal(at(tip - 10 * minute, tip - 10 * minute), undefined, 'an early tip stops captures')
  assert.equal(at(tip + minute, tip + 60 * minute), undefined, 'a later schedule cannot extend owner authorization')
})
test('recovery bypasses an already satisfied ordinary checkpoint while retaining cooldown, attempt, evidence and started gates', () => {
  const previous = new Date(start - 30 * minute).toISOString()
  assert.equal(nbaPublicCaptureDecision(game, previous, undefined, start).due, false)
  assert.equal(nbaPublicCaptureDecision(game, previous, undefined, start, start).due, true)
  const captured = nbaNextPublicControl(undefined, 'captured', start + minute, tip, new Date(start + minute).toISOString(), start, start)
  assert.ok(nbaValidPublicControl(captured)); assert.equal(captured.checkpointAt, start)
  assert.equal(nbaPublicCaptureDecision(game, captured.successAt, captured, start + 2 * minute, start).due, false)
  const target = start + 15 * minute
  assert.equal(nbaPublicCaptureDecision(game, captured.successAt, captured, target, target).due, true)
  for (const outcome of ['running', 'auth', 'failed'] as const) {
    const state = nbaNextPublicControl(captured, outcome, target, tip, undefined, target, target)
    assert.ok(nbaValidPublicControl(state)); assert.equal(nbaPublicCaptureDecision(game, previous, state, target + minute, target).reason, 'cooldown')
  }
  const limited = { ...captured, outcome: 'failed' as const, checkpointAttempts: 2, checkpointAt: target }
  assert.equal(nbaPublicCaptureDecision(game, previous, limited, target, target).reason, 'checkpoint-attempt-limit')
  assert.equal(nbaPublicCaptureDecision({ ...game, period: 1 }, previous, undefined, start, start).due, false)
  assert.equal(nbaPublicCaptureDecision(game, previous, undefined, tip, tip - minute).due, false)
})
test('the existing watchdog dispatches one recovery game without altering other games, NFL, or ended windows', () => {
  const rows = publicPickCoverage([
    { sport: 'nba', game_id: String(game.id), game_date: '2026-12-11', scheduled_at: policy.endsAt, cutoff_at: policy.endsAt, observed_at: new Date(start - minute).toISOString(), started: false },
    { sport: 'nba', game_id: '123', game_date: '2026-12-11', scheduled_at: policy.endsAt, cutoff_at: policy.endsAt, observed_at: new Date(start - minute).toISOString(), started: false },
  ], start)
  assert.ok(rows.every(row => row.status === 'current'))
  const recovery = nbaPublicRecoveryCoverage(rows[0], policy, start)
  assert.equal(recovery.status, 'stale'); assert.equal(recovery.recoverable, true)
  assert.deepEqual(publicPickRecovery([recovery, rows[1]]), { sport: 'nba', games: [String(game.id)] })
  assert.equal(nbaPublicRecoveryCoverage(rows[1], policy, start), rows[1])
  assert.equal(nbaPublicRecoveryCoverage({ ...rows[0], sport: 'nfl' }, policy, start).sport, 'nfl')
  assert.equal(nbaPublicRecoveryCoverage(rows[0], policy, tip), rows[0])
  const last = nbaPublicRecoveryCoverage(rows[0], policy, tip - 3 * minute)
  assert.equal(last.recoverable, true, 'the final watchdog tick can capture before tip')
  assert.equal(nbaPublicRecoveryCoverage(rows[0], policy, tip - minute).recoverable, false)
  assert.equal(nbaPublicRecoveryCoverage({ ...rows[0], observedAt: new Date(start).toISOString() }, policy, start).status, 'current')
})
