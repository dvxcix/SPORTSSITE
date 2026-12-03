import test from 'node:test'
import assert from 'node:assert/strict'
import type { NflOddsPlayer, NflPlayerMarket, SidelineOddsBoard } from '../src/lib/nflOddsTypes'
import { consistentNflYardagePlayer } from '../src/lib/nflYardageContracts'
import { nflPrimaryMarket } from '../src/lib/nflPrimaryMarket'
import { estimateLadderPicks, ladderMatrixValue, ladderOffers } from '../src/lib/nflLadders'
import { nflOddsBoardPicks } from '../src/lib/nflOddsBoardPicks'
import { canonicalizeNflPikkitMarket } from '../src/lib/nflPikkit'
import { nflFdMarket, normalizeNflSinglePlayContracts } from '../src/lib/scrapers/nflFanduelMarkets'

const at='2026-12-03T20:41:04.825Z', cutoff='2026-12-04T01:15:00.000Z'
function market(prop:string,line:number,odds:number,kind:'milestone'|'over_under'='milestone',vendor='fanduel'):NflPlayerMarket {
  return {key:`${prop}:${line}`,propType:prop,label:prop,category:'receiving',line,
    offers:[{vendor,type:kind,line,openingLine:line,opening:null,current:kind==='milestone'?{odds}:{over:odds,under:-113},updatedAt:at}]}
}
function player():NflOddsPlayer {
  return {id:463,name:'Kyren Williams',team:'LA',position:'RB',publicPicks:[
    ['receiving_yards',743],['rushing_yards',988],['rushing_receiving_yards',345],
  ].map(([prop,picks])=>({propType:prop as string,picks:picks as number,label:prop as string,rawMarket:prop as string,capturedAt:at})),markets:[
    ...[[5,-1100],[10,-400],[15,-220],[20,-130],[25,122],[30,178],[40,320],[50,550],[60,850],[70,1260],[80,1500]].map(([line,odds])=>market('receiving_yards',line,odds)),
    market('receiving_yards',20.5,-113,'over_under'),market('receiving_yards',63.5,-115,'over_under'),
    market('rushing_yards',40,-110),market('rushing_yards',60,250),
    market('rushing_receiving_yards',60,-140),market('rushing_receiving_yards',70,110),
    market('rushing_receiving_yards',64.5,-111,'over_under'),
  ]}
}
const board=(p=player()):SidelineOddsBoard=>({bdlGameId:1,status:'ready',source:'snapshot',capturedAt:at,picksCapturedAt:at,gameLines:[],players:[p]})

test('Kyren receiving anchors at an offered near-even rung, not the combined-yardage price',()=>{
  const p=player(),before=JSON.stringify(p)
  const estimates=estimateLadderPicks(p,'receiving_yards','fanduel','milestone')
  assert.equal([...estimates.values()].reduce((a,b)=>a+b,0),743)
  assert.equal([...estimates].sort((a,b)=>b[1]-a[1])[0][0],'receiving_yards:25')
  assert.ok(estimates.get('receiving_yards:25')!>estimates.get('receiving_yards:70')!)
  assert.equal(estimates.has('receiving_yards:20.5'),false)
  assert.equal(nflPrimaryMarket(p,'receiving_yards','fanduel')?.line,20.5)
  assert.equal(nflPrimaryMarket(p,'rushing_receiving_yards','fanduel')?.line,64.5)
  for(const [prop,total] of [['rushing_yards',988],['rushing_receiving_yards',345]] as const) {
    assert.equal([...estimateLadderPicks(p,prop,'fanduel','milestone').values()].reduce((a,b)=>a+b,0),total)
  }
  assert.equal(JSON.stringify(p),before,'reader correction must not rewrite source observations')
  const rows=nflOddsBoardPicks('game',['KC','LA'],board(p),cutoff,Date.parse(at)+1000).filter(row=>row[3]==='receiving_yards')
  assert.equal(rows.reduce((sum,row)=>sum+row[6],0),743)
  assert.equal([...rows].sort((a,b)=>b[6]-a[6])[0][5],25)
  assert.ok(rows.every(row=>row[7]),'parent totals remain estimates at rung level')
})

test('contradictory O/U is withheld only against same-book, same-market, newer native evidence',()=>{
  const p=player(),clean=consistentNflYardagePlayer(p)
  assert.equal(clean.markets.some(m=>m.key==='receiving_yards:63.5'),false)
  assert.equal(ladderOffers(p,'receiving_yards','fanduel').some(entry=>entry.line===63.5),false)
  assert.equal(ladderMatrixValue(p,{id:'regression',category:'market',field:'market',operator:'gte',value:1,window:'season',propType:'receiving_yards',vendor:'fanduel',marketLine:63.5,marketKind:'over_under',marketSide:'over',marketValue:'current'}),null)
  assert.equal(clean.markets.some(m=>m.key==='rushing_receiving_yards:64.5'),true)
  const otherBook=player();otherBook.markets.find(m=>m.key==='receiving_yards:63.5')!.offers[0].vendor='draftkings'
  assert.equal(consistentNflYardagePlayer(otherBook).markets.some(m=>m.key==='receiving_yards:63.5'),true)
  const newer=player();newer.markets.find(m=>m.key==='receiving_yards:63.5')!.offers[0].updatedAt='2026-12-03T20:42:00.000Z'
  assert.equal(consistentNflYardagePlayer(newer).markets.some(m=>m.key==='receiving_yards:63.5'),true)
  const one=player();one.markets=one.markets.filter(m=>m.line===63.5||m.line===60)
  assert.equal(consistentNflYardagePlayer(one).markets.some(m=>m.line===63.5),true,'one rung cannot adjudicate a conflicting source')
})

test('duplicate contracts, opening-only and another book cannot distort the allocation',()=>{
  const p=player(),expected=estimateLadderPicks(p,'receiving_yards','fanduel','milestone')
  const duplicate=structuredClone(p.markets.find(m=>m.key==='receiving_yards:25')!);duplicate.key+=':alias';p.markets.push(duplicate)
  const opening=market('receiving_yards',65,100);opening.offers[0].isOpeningOnly=true;p.markets.push(opening)
  p.markets.push(market('receiving_yards',75,100,'milestone','draftkings'))
  assert.deepEqual(estimateLadderPicks(p,'receiving_yards','fanduel','milestone'),expected)
  duplicate.offers[0].current.odds=130
  assert.equal(estimateLadderPicks(p,'receiving_yards','fanduel','milestone').size,0,'ambiguous same-time prices fail closed')
})

test('abbreviated or reversed combo labels stay separate from individual yards and broad tabs',()=>{
  for(const label of ['Rush + Rec. Yards','Receiving + Rushing Yards','Rush + Rec Yds']) {
    assert.equal(nflFdMarket(label)?.prop,'rushing_receiving_yards')
    assert.equal(canonicalizeNflPikkitMarket('receiving',label),'rushing_receiving_yards')
  }
  assert.equal(canonicalizeNflPikkitMarket('rushing:receiving_yards','Rec. Yards'),'receiving_yards')
  assert.equal(canonicalizeNflPikkitMarket('receiving:rushing_yards','Rush Yards'),'rushing_yards')
  assert.equal(nflFdMarket('Rush + Pass Yards')?.prop,'passing_rushing_yards')
  assert.equal(canonicalizeNflPikkitMarket('receiving','Rec.'),'receptions')
  assert.equal(nflFdMarket('Rec.')?.prop,'receptions')
  const captured=board();captured.players[0].markets=[{...market('rushing_yards',64.5,-111,'over_under'),label:'Rush + Rec. Yards'}]
  assert.equal(normalizeNflSinglePlayContracts(captured).players[0].markets[0].propType,'rushing_receiving_yards')
})
