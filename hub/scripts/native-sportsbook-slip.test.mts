import assert from 'node:assert/strict'
import test from 'node:test'
import { completeSlipLink, generateSportsbookSlip, parseSlipSelections, verifySlipSelection } from '../src/lib/nativeSportsbookSlip'

const pick = {
  book: 'FanDuel', sport: 'NBA', game_pk: '123', game_date: '2026-11-29',
  player_id: 'bdl:415', prop_key: 'rebounds', numeric_line: 6, market_side: 'milestone',
}
const offer = { vendor: 'fanduel', side: 'milestone', odds: -140 }
const games = [{
  gamePk: '123', gameDate: '2026-11-29', awayTeam: 'Milwaukee Bucks', homeTeam: 'Boston Celtics',
  awayAbbr: 'MIL', homeAbbr: 'BOS',
  players: [{
    player_id: 'bdl:415', name: 'Giannis Antetokounmpo',
    markets: [4, 6, 8].map(line => ({ prop_type: 'rebounds', label: 'Rebounds', line, offers: [offer] })),
  }],
}]

function selection(fields: Partial<typeof pick> = {}) {
  const parsed = parseSlipSelections([{ ...pick, odds: +450, ...fields }])
  assert.ok(parsed)
  const verified = verifySlipSelection(parsed[0], games)
  assert.ok(verified)
  return verified
}

const url = 'https://sportsbook.fanduel.com/addToBetslip?fixture=example'
const bet = {
  player: 'Giannis Antetokounmpo', event: 'MIL at BOS', betType: 'Player Rebounds', periodType: 'Full Game',
  metadata: { league: 'NBA', timestamp: '2026-11-30T00:30:00Z' },
  odds: { points: '6+', type: 'over', value: '-170' },
}

function result(bets: unknown[], fields: Record<string, unknown> = {}) {
  return { status: 'Complete', betSlips: [{
    book: 'FanDuel', legsMatched: bets.length, legsRequested: bets.length, deepLink: url, betslipBets: bets, ...fields,
  }] }
}

test('slip identity accepts price changes and preserves sportsbook, side, and rung', () => {
  const leg = selection()
  assert.equal(leg.numeric_line, 6)
  assert.equal(leg.book, 'fanduel')
  assert.equal(Object.hasOwn(leg, 'odds'), false)
  assert.equal(verifySlipSelection({ ...leg, book: 'draftkings' }, games), null)
  assert.equal(verifySlipSelection({ ...leg, market_side: 'under' }, games), null)
  assert.equal(verifySlipSelection({ ...leg, numeric_line: 7 }, games), null)
  assert.equal(parseSlipSelections([pick, { ...pick, book: 'fd', odds: -170 }]), null)
  assert.equal(parseSlipSelections([pick, { ...pick, player_id: '2', book: 'DraftKings' }]), null)
})

test('a prefilled link requires every original selection and an approved destination', () => {
  const legs = [selection(), selection({ numeric_line: 8 })]
  const eight = { ...bet, odds: { ...bet.odds, points: '8+' } }
  assert.equal(completeSlipLink(result([eight, bet]), legs), url)
  assert.equal(completeSlipLink(result([bet, eight], { legsMatched: 1 }), legs), null)
  assert.equal(completeSlipLink(result([bet, bet]), legs), null)
  assert.equal(completeSlipLink(result([eight]), legs), null)
  assert.equal(completeSlipLink(result([bet, eight], { book: 'DraftKings' }), legs), null)
  assert.equal(completeSlipLink(result([bet, eight], { deepLink: 'https://sportsbook.fanduel.com/' }), legs), null)
  assert.equal(completeSlipLink(result([bet, eight], { deepLink: 'https://sportsbook.fanduel.com.bad.example/path' }), legs), null)
  assert.equal(completeSlipLink(result([bet, eight], {
    deepLink: 'https://www.gambly.com/deeplink/odds/example?utm_campaign=fixture',
  }), legs), 'https://www.gambly.com/deeplink/odds/example?utm_campaign=fixture')
})

test('provider suggestions with the wrong player, game, market, period, side, or rung are rejected', () => {
  const legs = [selection()]
  for (const wrong of [
    { player: 'Thanasis Antetokounmpo' }, { event: 'CHI at BOS' }, { betType: 'Points' }, { periodType: 'First Half' },
    { metadata: { ...bet.metadata, timestamp: '2026-11-30T21:00:00Z' } },
    { odds: { ...bet.odds, points: '4+' } }, { odds: { ...bet.odds, type: 'under' } },
    { odds: { ...bet.odds, points: '5.5' } }, { odds: { ...bet.odds, points: '6' } },
  ]) assert.equal(completeSlipLink(result([{ ...bet, ...wrong }]), legs), null)
})

test('the provider receives only canonical selections and returns a verified mobile link', async (context) => {
  const id = '00000000-0000-4000-8000-000000000001'
  const requests: { path: string; options: RequestInit }[] = []
  context.mock.method(globalThis, 'fetch', async (path: string, options: RequestInit) => {
    requests.push({ path, options })
    if (requests.length === 1) return Response.json({ status: 'pending', requestId: id })
    return Response.json(result([bet]))
  })
  const found = await generateSportsbookSlip('test-key', [selection()], new AbortController().signal)
  assert.equal(found, url)
  assert.equal(requests.length, 2)
  assert.equal(requests[0].path, 'https://data.unabated.com/api/v1/bet/generate')
  assert.equal(requests[0].options.redirect, 'error')
  assert.deepEqual(JSON.parse(String(requests[0].options.body)), {
    type: 'text',
    generateMobileLinks: true,
    content: {
      text: 'FanDuel only. Exact selections:\nNBA, Milwaukee Bucks at Boston Celtics, 2026-11-29: Giannis Antetokounmpo 6+ Rebounds',
    },
  })
  assert.equal(requests[1].path, 'https://data.unabated.com/api/v1/bet/status/' + id)
})
