import assert from 'node:assert/strict'
import test from 'node:test'
import { inlinePickMarkets, publicPickTotals, publicPickTotalChange } from '../src/lib/publicPickTotals'
import { nbaBoardPublicPickTotals } from '../src/lib/nbaBoardPublicShares'
import type { PublicPickFrame } from '../src/lib/publicPickShares'

const first='2026-12-10T18:00:00Z',last='2026-12-10T19:00:00Z',tip=Date.parse('2026-12-11T00:00:00Z')
const frame=(at:string,counts:Record<string,number>,opening=false):PublicPickFrame=>({game:'12',at,complete:true,opening,rows:Object.entries(counts).map(([market,picks])=>({player:'7',team:'1',market,picks,at}))})
const window={game:'12',end:tip,asOf:tip-1}
test('each market has its own recorded opening/latest count and count delta, independent of price or share',()=>{
  const rows=publicPickTotals([frame(first,{points:120,rebounds:40,assists:0,threes:10},true),frame(last,{points:180,rebounds:35,assists:0,threes:24})],window)['7']
  assert.equal(rows.length,4)
  assert.deepEqual(Object.fromEntries(rows.map(row=>[row.market,[row.opening?.count,row.current.count,publicPickTotalChange(row)]])),{assists:[0,0,0],points:[120,180,60],rebounds:[40,35,-5],threes:[10,24,14]})
  assert.equal(rows[0].opening?.at,first);assert.equal(rows[0].current.at,last)
})
test('no opening observation, missing market, zero and duplicate counts stay distinct',()=>{
  const current=frame(last,{points:0,rebounds:25,assists:10})
  current.rows.push({...current.rows[2],picks:11})
  const rows=publicPickTotals([frame(first,{points:0},true),current],window)['7']
  assert.equal(rows.find(row=>row.market==='points')?.current.count,0)
  assert.equal(publicPickTotalChange(rows.find(row=>row.market==='points')),0)
  assert.equal(publicPickTotalChange(rows.find(row=>row.market==='rebounds')),null)
  assert.equal(rows.some(row=>row.market==='assists'),false)
  assert.equal(rows.some(row=>row.market==='threes'),false)
  assert.equal(publicPickTotalChange({...rows[0],opening:rows[0].current}),null)
})
test('counts preserve game/phase cutoffs and reject incomplete, future and invalid source rows',()=>{
  const before=frame(first,{points:10},true),atTip=frame(new Date(tip).toISOString(),{points:99}),after=frame(new Date(tip+1000).toISOString(),{points:101})
  const wrong={...frame(last,{points:500}),game:'other'},partial={...frame(last,{points:999}),complete:false}
  assert.equal(publicPickTotals([before,atTip,after,wrong,partial],window)['7'][0].current.count,10)
  assert.equal(publicPickTotals([before,atTip,after],{...window,start:tip,end:Infinity,asOf:tip+1})['7'][0].current.count,99)
  const invalid=frame(last,{points:NaN,rebounds:-1,assists:1.5,threes:10_000_001})
  assert.deepEqual(publicPickTotals([invalid],window),{})
})
test('NBA totals accept verified normalization only, retain raw observation times and include unpriced markets',()=>{
  const capture=(at:string,version:string,picks:number)=>({captured_at:at,opening:at===first,snapshot:{gameId:12,complete:true,normalizationVersion:version,rows:[{playerId:7,market:'points',picks,capturedAt:at},{playerId:7,market:'first_score',picks:4,capturedAt:at}]}})
  const players=[{id:7,team:{id:1}}]
  const rows=nbaBoardPublicPickTotals([capture(first,'nba-public-v5',10),capture(last,'nba-public-v5',20)] as never,players,12,'pregame',tip,tip-1)['7']
  assert.equal(rows.find(row=>row.market==='points')?.opening?.at,first)
  assert.equal(rows.find(row=>row.market==='first_score')?.current.count,4)
  assert.deepEqual(nbaBoardPublicPickTotals([capture(last,'old-invalid',20)] as never,players,12,'pregame',tip,tip-1),{})
})
test('inline markets put the selected category first without hiding the four core categories',()=>{
  assert.deepEqual(inlinePickMarkets('rebounds'),['rebounds','points','assists','threes'])
  assert.deepEqual(inlinePickMarkets('steals'),['steals','points','rebounds','assists','threes'])
})
