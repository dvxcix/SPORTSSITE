import assert from 'node:assert/strict'
import test from 'node:test'
import { inlinePickMarkets,nflInlinePickMarkets, publicPickTotals, publicPickTotalChange } from '../src/lib/publicPickTotals'
import { nbaBoardPublicPickTotals } from '../src/lib/nbaBoardPublicShares'
import { nflBoardPublicResearch,nflPublicSharePlayer,type NflShareCapture } from '../src/lib/nflBoardPublicShares'
import { publicMarketActivityChange } from '../src/lib/publicPickShares'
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

test('NFL market stories retain a pick gain alongside team/category share losses and gains elsewhere',()=>{
 const game={id:'nfl-game',gameday:'2026-12-10',away:{abbr:'NE'},home:{abbr:'MIN'}}
 const capture=(at:string,latest:boolean):NflShareCapture=>({captured_at:at,opening:!latest,snapshot:{gameId:game.id,gameDate:game.gameday,awayTeam:'NE',homeTeam:'MIN',capturedAt:at,markets:[
  ['anytime_td','Anytime TD Scorer',latest?120:100,latest?200:50],['receptions','Receptions',latest?200:10,latest?500:50],['receiving_yards','Receiving Yards',latest?80:20,latest?90:40],
 ].map(([propType,label,picks,other])=>({propType,rawKey:propType,label,rawLabel:label,players:[{playerName:'Actual Tight End',team:'NE',picks},{playerName:'Actual Teammate',team:'NE',picks:other}]}))} as never})
 const research=nflBoardPublicResearch([capture(first,false),capture(last,true)],game,['anytime_td'],tip,tip-1),key=nflPublicSharePlayer('Actual Tight End','NE'),rows=research.pickTotals[key]
 assert.deepEqual(Object.keys(research.series),['anytime_td'])
 const td=rows.find(row=>row.market==='anytime_td')!,rec=rows.find(row=>row.market==='receptions')!
 assert.equal(publicPickTotalChange(td),20)
 assert.ok(publicMarketActivityChange(td.activity!,'opening','team')!<0)
 assert.ok(publicMarketActivityChange(td.activity!)!<0)
 assert.ok(publicMarketActivityChange(rec.activity!)!>0)
 assert.ok(publicMarketActivityChange(rec.activity!,'opening','team')!>0)
 assert.equal(td.current.at,last);assert.equal(td.activity?.[5],last)
 assert.deepEqual(nflInlinePickMarkets(rows,'receptions'),['receptions','anytime_td','receiving_yards'])
 assert.equal(rows.some(row=>row.market==='rushing_yards'),false)
})
test('NFL counts honor replay/earliest kickoff and keep passing TDs separate from personal TDs',()=>{
 const game={id:'nfl-game',gameday:'2026-12-10',away:{abbr:'NE'},home:{abbr:'MIN'}}
 const capture=(at:string,picks:number)=>({captured_at:at,opening:at===first,snapshot:{gameId:game.id,gameDate:game.gameday,awayTeam:'NE',homeTeam:'MIN',markets:[
  {propType:'anytime_td',rawKey:'player_touchdown:anytime_td',label:'Anytime TD Scorer',rawLabel:'Anytime TD Scorer',players:[{playerName:'Actual QB',team:'NE',picks}]},
  {propType:'passing_tds',rawKey:'passing:passing_tds',label:'Pass TDs',rawLabel:'Pass TDs',players:[{playerName:'Actual QB',team:'NE',picks:500}]},
 ]}})
 const key=nflPublicSharePlayer('Actual QB','NE'),frames=[capture(first,10),capture(last,30),capture(new Date(tip).toISOString(),999)]
 const rows=nflBoardPublicResearch(frames as never,game,['anytime_td'],tip,tip+1000).pickTotals[key]
 assert.equal(rows.find(row=>row.market==='anytime_td')?.current.count,30)
 assert.equal(rows.find(row=>row.market==='passing_tds')?.current.count,500)
 const replay=nflBoardPublicResearch(frames as never,game,['anytime_td'],tip,Date.parse(first)).pickTotals[key]
 assert.equal(replay.find(row=>row.market==='anytime_td')?.current.count,10)
 assert.equal(publicPickTotalChange(replay.find(row=>row.market==='anytime_td')),null)
 assert.deepEqual(nflInlinePickMarkets(rows,'anytime_td'),['anytime_td','passing_tds'])
})

test('NFL inline priorities follow the player role while every recorded market remains available',()=>{
 const rows=['anytime_td','receiving_yards','receptions','rushing_yards','passing_yards','passing_tds','first_td'].map(market=>({market,current:{count:10,at:last},opening:null}))
 assert.deepEqual(nflInlinePickMarkets(rows,'anytime_td','QB'),['anytime_td','passing_yards','passing_tds','rushing_yards'])
 assert.deepEqual(nflInlinePickMarkets(rows,'anytime_td','RB'),['anytime_td','rushing_yards','receiving_yards','receptions'])
 assert.deepEqual(nflInlinePickMarkets(rows,'anytime_td','WR'),['anytime_td','receiving_yards','receptions','first_td'])
 assert.deepEqual(nflInlinePickMarkets(rows,'receptions','QB'),['receptions','anytime_td','passing_yards','passing_tds'])
 assert.equal(rows.length,7)
})
