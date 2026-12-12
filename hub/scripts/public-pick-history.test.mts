import assert from 'node:assert/strict'
import test from 'node:test'
import {
  publicPickHistory, publicPickShares, publicPickMarketResearch, publicShareMarketActivity,
  type PublicPickFrame, type PublicPickRow,
} from '../src/lib/publicPickShares'
import { publicPickTotals } from '../src/lib/publicPickTotals'

const at = (i: number) => new Date(Date.UTC(2026, 11, 12, 14, i)).toISOString()
const markets = ['points','rebounds','assists','threes','anytime_td','receiving_yards','receptions']
function sample() {
  return Array.from({length: 6}, (_, i): PublicPickFrame => ({
    game: 'a', at: at(i), complete: true, opening: i < 4,
    rows: Array.from({length: 8}, (_, p) => markets.map((market, j): PublicPickRow => ({
      player: String(p), team: p < 4 ? 'home' : 'away', market, at: at(i), picks: (p + i) * (j + 1),
    }))).flat(),
  }))
}

test('one multi-market read matches individual projections under duplicate, sparse and cross-phase input', () => {
  const frames = sample()
  frames[0].rows[0].picks = NaN
  frames[1].rows.splice(1,1)
  frames[2].rows[0].at = 'invalid'
  frames[3].rows[2].at = at(5)
  frames[4].rows[3].team = null
  frames[5].rows.push({...frames[5].rows[0]})
  frames[5].rows[1].at = at(6)
  frames[5].rows[3].team = null
  frames.push({...frames[5], at: at(6), game:'other'}, {...frames[0], at: at(7), complete:false})
  for (const window of [
    {game:'a', end:Date.parse(at(6)), asOf:Date.parse(at(8))},
    {game:'a', start:Date.parse(at(3)), end:Infinity, asOf:Date.parse(at(6))},
    {game:'a', end:Infinity, asOf:Date.parse(at(3))},
  ]) {
    const single = new Map(markets.map(key => [key, publicPickShares(frames,key,window)]))
    const history = publicPickHistory(frames,window)
    const totals = publicPickTotals(frames,window,true)
    const counts = publicPickTotals(frames,window,false)
    const keys = [...markets].sort()
    for (const key of keys) {
      assert.deepEqual(history(key), single.get(key))
      const market = publicPickMarketResearch(frames,key,window)
      for (const [player, point] of single.get(key)!) {
        const activity = keys.flatMap(k => {
          const series = single.get(k)?.get(player)
          return series && (series.current.picks || series.current.category || series.current.team)
            ? [publicShareMarketActivity(k,series)] : []
        })
        assert.deepEqual(market.get(player), {...point,markets:activity})
        const row = {market:key,current:point.current.picks,opening:point.opening?.picks??null}
        assert.deepEqual(counts[player]?.find(item=>item.market===key), row.current ? row : undefined)
        assert.deepEqual(totals[player]?.find(item=>item.market===key),
          row.current ? {...row,activity:publicShareMarketActivity(key,point)} : undefined)
      }
    }
    assert.equal(history('other').size,0)
  }
})

test('team denominators remain market-specific, category pools span markets and re-reading cannot leak state', () => {
  const frames = sample()
  const window = {game:'a',end:Date.parse(at(6)),asOf:Date.parse(at(8))}
  const history = publicPickHistory(frames,window)
  const points = history('points').get('1')!
  const assists = history('assists').get('1')!
  assert.equal(points.current.team?.total,26)
  assert.equal(assists.current.team?.total,78)
  assert.equal(assists.current.category?.total,168)
  assert.equal(points.current.category?.value,6/168)
  assert.equal(assists.current.category?.value,18/168)
  assert.equal(points.previous?.team?.total,22)
  assert.equal(assists.opening?.team?.total,18)
  assert.equal(assists.current.category?.at,at(5))
  assert.equal(assists.current.category?.coverage,[...markets].sort().join('|'))
  assert.deepEqual(history('points').get('1'),points)
  assert.equal(publicPickHistory([],window)('points').size,0)
})
