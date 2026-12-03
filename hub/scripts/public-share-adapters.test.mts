import assert from 'node:assert/strict'
import test from 'node:test'
import { nbaBoardPublicShares } from '../src/lib/nbaBoardPublicShares'
import { nflBoardPublicShares, nflPublicShareMarket, nflPublicSharePlayer } from '../src/lib/nflBoardPublicShares'
import { publicShareChange } from '../src/lib/publicPickShares'

const first='2026-11-30T10:00:00Z',last='2026-11-30T17:00:00Z',tip=Date.parse('2026-11-30T20:00:00Z')
test('NFL original category labels keep passing TDs, personal TDs, periods and defensive interceptions separate',()=>{
  const market=(propType:string,rawKey:string,rawLabel:string)=>nflPublicShareMarket({propType,rawKey,rawLabel,label:rawLabel})
  assert.equal(market('anytime_td_1h','passing:anytime_td_1h','Pass TDs - 1st Half'),'passing_tds_1h')
  assert.equal(market('anytime_td_1h','player_touchdown:anytime_td_1h','TDs - 1st Half First TD Scorer'),'first_td_1h')
  assert.equal(market('interceptions','passing:interceptions','Interceptions'),'interceptions')
  assert.equal(market('interceptions','defensive:interceptions','Interceptions'),'defensive_interceptions')
  assert.equal(market('receiving_yards_1q','receiving_yards_1q','Receiving Yards 1st Quarter'),'receiving_yards_1q')
  assert.equal(market('anytime_td_1q','player_touchdown:anytime_td_1q','Anytime TD Scorer 1st Quarter'),'anytime_td_1q')
  assert.equal(market('passing_yards','passing_yards','Passing Yards 1st Quarter'),null)
})
test('NBA adapter retains unpriced source players in team denominator and original row clocks',()=>{
  const view=(at:string,picks:number)=>({captured_at:at,snapshot:{gameId:12,capturedAt:at,rows:[{playerId:7,market:'points',picks,capturedAt:at},{playerId:8,market:'points',picks:80,capturedAt:at},{playerId:7,market:'assists',picks:80,capturedAt:at}],markets:['points','assists'],complete:true,coverage:{},normalizationVersion:'nba-public-v5'}})
  const series=nbaBoardPublicShares([view(first,20),view(last,40)] as never,[{id:7,team:{id:1}},{id:8,team:{id:1}}],12,'points','pregame',tip,tip-1).get('7')!
  assert.equal(series.current.team?.total,120);assert.equal(series.current.team?.value,1/3)
  assert.equal(series.current.category?.total,120);assert.equal(series.current.category?.at,last)
})
test('NFL adapter uses canonical team/name identity and all raw public players, without a book or rung',()=>{
  const game={id:'game',gameday:'2026-11-30',away:{abbr:'LAR'},home:{abbr:'SEA'}}
  const capture=(at:string,picks:number)=>({captured_at:at,snapshot:{gameId:'game',gameDate:game.gameday,capturedAt:at,awayTeam:'LA',homeTeam:'SEA',markets:[{propType:'receiving_yards',label:'Receiving yards',rawKey:'receiving_yards',rawLabel:'Receiving Yards',players:[{playerName:'Actual Receiver Jr.',playerKey:'actualreceiverjr',team:'LAR',picks},{playerName:'Unpriced Player',team:'LA',picks:80}]},{propType:'receptions',label:'Receptions',rawKey:'receptions',rawLabel:'Receptions',players:[{playerName:'Actual Receiver Jr.',team:'LA',picks:80}]}]}})
  const series=nflBoardPublicShares([capture(first,20),capture(last,40)] as never,game,'receiving_yards',tip,tip-1).get(nflPublicSharePlayer('Actual Receiver Jr.','LA'))!
  assert.equal(series.current.team?.total,120);assert.equal(series.current.category?.total,120)
  assert.ok(publicShareChange(series,'team')!>0)
  const wrong={...capture(last,40),snapshot:{...capture(last,40).snapshot,gameId:'other'}}
  assert.equal(nflBoardPublicShares([wrong] as never,game,'receiving_yards',tip,tip-1).size,0)
})
