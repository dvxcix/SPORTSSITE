import test from 'node:test'
import assert from 'node:assert/strict'
import { verifiedGameStart, easternGameStart } from '../src/lib/sportsGameTime.ts'
import { nbaGameStart, nbaPregameOpen } from '../src/lib/nbaOddsMode.ts'
import { easternKickoff } from '../src/lib/browserbaseRefresh.ts'
import { nflKickoffAt } from '../src/app/the-sideline/kickoff.ts'
import { publicPickCoverage, publicPickRecovery, type PublicPickHealthRow } from '../src/lib/publicPickCoverage.ts'
import { nbaNextPublicControl, nbaPublicControlsWithEvidence, nbaPublicGameControlKey, nbaPublicCaptureDecision } from '../src/lib/nbaPublicCaptureControl.ts'

const now = Date.parse('2026-12-08T23:30:00Z'), tip = '2026-12-09T00:00:00Z'
const health = (extra: Partial<PublicPickHealthRow> = {}):PublicPickHealthRow => ({sport:'nba',game_id:'1',game_date:'2026-12-08',scheduled_at:tip,cutoff_at:tip,observed_at:null,started:false,...extra})

test('NBA/NFL reject midnight Eastern placeholders, not midnight UTC evening starts', () => {
  for (const value of ['2026-12-08T05:00:00Z','2026-07-08T04:00:00Z','2026-12-08','2026-12-08T19:00:00','2026-02-30T23:00:00Z','TBD','2026-12-08T25:00:00Z']) assert.equal(verifiedGameStart(value),null,value)
  assert.equal(verifiedGameStart(tip),Date.parse(tip))
  assert.equal(nbaGameStart({datetime:null,status:'2026-12-09T00:00:00Z'}),Date.parse(tip))
  assert.equal(nbaPregameOpen({datetime:'2026-12-08',status:'Scheduled'},now),false)
  assert.equal(nbaGameStart({date:'2026-12-08',datetime:'2026-12-08T00:00:00Z',status:'Scheduled'}),null,'UTC date-only placeholder belongs to the previous Eastern day')
})
test('all NFL consumers share strict, DST-aware Eastern schedule conversion', () => {
  for (const [date,time,expected] of [
    ['2026-12-10','20:15','2026-12-11T01:15:00.000Z'],['2026-09-10','20:15','2026-09-11T00:15:00.000Z'],
    ['2026-12-10','9:30','2026-12-10T14:30:00.000Z'],['2026-12-10','00:00',null],
    ['2026-12-10','24:00',null],['2026-12-10','12:99',null],['2026-02-30','13:00',null],['2026-03-08','02:30',null],
  ] as const) {
    assert.equal(easternGameStart(date,time)?.toISOString()??null,expected)
    assert.equal(easternKickoff(date,time)?.toISOString()??null,expected)
    assert.equal(nflKickoffAt({gameday:date,gametime:time})?.toISOString()??null,expected)
  }
})
test('every excluded game is visible to coverage checks, and closed archives never reopen', () => {
  const result = publicPickCoverage([
    health({game_id:'1',scheduled_at:null,cutoff_at:null}),
    health({game_id:'2',cutoff_at:'2026-12-08T05:00:00Z'}),
    health({game_id:'3',started:true}),
    health({game_id:'4',scheduled_at:'2026-12-08T23:00:00Z',cutoff_at:'2026-12-08T23:00:00Z'}),
  ],now)
  assert.deepEqual(result.map(row=>row.status),['clock-unavailable','cutoff-conflict','started','started'])
  assert.ok(result.slice(0,2).every(row=>row.overdue&&!row.recoverable))
  assert.equal(publicPickRecovery(result),null)
})
test('NBA missing/stale checkpoints and NFL hourly gaps are measured against real observations', () => {
  const nba = publicPickCoverage([health(),health({game_id:'2',observed_at:'2026-12-08T22:30:00Z'}),health({game_id:'3',observed_at:'2026-12-08T23:10:00Z'})],now)
  assert.deepEqual(nba.map(row=>row.status),['missing','stale','current'])
  assert.deepEqual(publicPickRecovery(nba),{sport:'nba',games:['1','2']})
  const nfl = publicPickCoverage([health({sport:'nfl',observed_at:'2026-12-08T22:59:59Z'}),health({sport:'nfl',game_id:'2',observed_at:'2026-12-08T23:01:00Z'})],now)
  assert.deepEqual(nfl.map(row=>row.status),['stale','current'])
  assert.equal(nfl[0].overdue,true)
  assert.equal(publicPickCoverage([health({observed_at:'2026-12-09T00:00:01Z'})],now)[0].status,'missing')
})
test('capture safety margin, initial grace, future windows and per-league dispatch bounds hold', () => {
  assert.equal(publicPickCoverage([health()],Date.parse(tip)-300_000)[0].recoverable,false)
  const grace=publicPickCoverage([health({scheduled_at:'2026-12-09T00:25:00Z',cutoff_at:'2026-12-09T00:25:00Z'})],now)[0]
  assert.equal(grace.overdue,false);assert.equal(grace.recoverable,true)
  const future=publicPickCoverage([health({scheduled_at:'2026-12-10T00:00:00Z',cutoff_at:'2026-12-10T00:00:00Z'})],now)[0]
  assert.equal(future.status,'waiting');assert.equal(future.recoverable,false)
  assert.equal(publicPickRecovery(publicPickCoverage(Array.from({length:20},(_,i)=>health({game_id:String(i+1)})),now))?.games.length,12)
  assert.equal(publicPickRecovery(publicPickCoverage(Array.from({length:16},(_,i)=>health({sport:'nfl',game_id:String(i+1)})),now))?.games.length,4)
})
test('a cached success cannot suppress a missing durable capture; cooldowns and failure caps remain intact', () => {
  const game={id:1,datetime:tip,status:'Scheduled',status_state:'scheduled',period:0}
  const key=nbaPublicGameControlKey(game,'v5')
  const control=nbaNextPublicControl(undefined,'captured',now-60_000,Date.parse(tip),new Date(now-60_000).toISOString())
  const corrected=nbaPublicControlsWithEvidence(new Map([[key,control]]),[game],'v5',new Map([[1,null]])).get(key)!
  assert.equal(corrected.successAt,null)
  assert.equal(nbaPublicCaptureDecision(game,null,corrected,now).due,true)
  const retry=nbaNextPublicControl(undefined,'failed',now,Date.parse(tip))
  const retained=nbaPublicControlsWithEvidence(new Map([[key,retry]]),[game],'v5',new Map([[1,null]])).get(key)!
  assert.equal(retained.nextAttemptAt,retry.nextAttemptAt)
  assert.equal(nbaPublicCaptureDecision(game,null,retained,now).reason,'cooldown')
})
