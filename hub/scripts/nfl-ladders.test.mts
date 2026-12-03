import test from 'node:test'
import assert from 'node:assert/strict'
import { estimateLadderPicks, ladderMatrixValue, contractPicks } from '../src/lib/nflLadders'
import { validateNflMatrixDefinition, type NflMatrixFactor } from '../src/lib/nflMatrix'
import type { NflOddsPlayer } from '../src/lib/nflOddsTypes'
import { packSidelineBoard, unpackSidelineBoard } from '../src/lib/sidelineWire'
import type { SidelineOddsBoard } from '../src/lib/nflOddsTypes'
import type { SidelineGame } from '../src/app/the-sideline/types'
import { nativeNflLadders } from '../src/lib/nativeNflResearch'
test('wire format preserves every contract and null through JSON transport',()=>{
 const board={players:Array.from({length:20},(_,id)=>({...player(),id})),capturedAt:null} as unknown as SidelineOddsBoard
 const packed=packSidelineBoard(board)
 assert.deepEqual(unpackSidelineBoard(JSON.parse(JSON.stringify(packed))),board)
 assert.ok(JSON.stringify(packed).length<JSON.stringify(board).length)
 assert.equal(unpackSidelineBoard(board),board)
})
const player=():NflOddsPlayer=>({id:1,name:'Receiver',team:'SEA',position:'WR',publicPicks:[{propType:'receptions',label:'Receptions',rawMarket:'Receptions',picks:1000,capturedAt:'2026-09-09'}],markets:[2,3,4,5,6,7,8].map(line=>({key:'receptions:'+line,propType:'receptions',category:'receiving',label:'Receptions',line,offers:[{vendor:'fanduel',line,openingLine:line,type:line===4?'over_under':'milestone',current:line===4?{over:-110,under:-110}:{odds:line*100},opening:line===4?{over:-120,under:100}:{odds:line*100+50},updatedAt:'2026-09-09'}]}))})
test('milestone distribution conserves its total without allocating to the O/U family',()=>{
 const p=player(),estimated=estimateLadderPicks(p,'receptions','fanduel','milestone')
 assert.equal([...estimated.values()].reduce((a,b)=>a+b,0),1000)
 assert.equal(estimated.has('receptions:4'),false)
 assert.equal(estimateLadderPicks(p,'receptions','fanduel','over_under').get('receptions:4'),1000)
 assert.ok(estimated.get('receptions:5')!>=estimated.get('receptions:6')!)
 assert.ok(estimated.get('receptions:6')!>=estimated.get('receptions:7')!)
 assert.deepEqual(estimateLadderPicks(p,'receptions','fanduel','milestone'),estimated)
 assert.equal(estimateLadderPicks({...p,publicPicks:[]},'receptions','fanduel').size,0)
})
test('observed rung counts are not overwritten or counted twice',()=>{
 const p=player();p.publicPicks!.push({propType:'receptions',label:'5+',rawMarket:'5+',picks:80,capturedAt:'today',line:5,side:'over',kind:'milestone'})
 const estimated=estimateLadderPicks(p,'receptions','fanduel','milestone')
 assert.equal(estimated.has('receptions:5'),false)
 assert.equal([...estimated.values()].reduce((a,b)=>a+b,0)+80,1000)
 assert.equal(contractPicks(p,'receptions',5,'under','milestone'),null)
})
test('matrix preserves exact contract, side and estimate opt-in through validation',()=>{
 const factor:NflMatrixFactor={id:'a',category:'market',field:'market',operator:'gte',value:1,window:'season',vendor:'fanduel',propType:'receptions',marketValue:'current',marketLine:4,marketKind:'over_under',marketSide:'under'}
 const validated=validateNflMatrixDefinition('classic',{factors:[factor]})!.factors![0]
 assert.equal(ladderMatrixValue(player(),validated),-110)
 assert.equal(ladderMatrixValue(player(),{...factor,marketLine:99}),null)
 assert.equal(ladderMatrixValue(player(),{...factor,marketValue:'estimated_picks'}),null)
 assert.equal(ladderMatrixValue(player(),{...factor,marketSide:'over',marketValue:'estimated_picks'}),1000)
 const p=player();p.markets[2].offers[0].openingLine=3.5
 assert.equal(ladderMatrixValue(p,{...factor,marketValue:'move'}),null)
 assert.equal(ladderMatrixValue(p,{...factor,marketValue:'probability_move'}),null)
})

test('native ladders retain exact sides, opening lines, and observed counts without turning open-only quotes into picks', () => {
 const sample = player()
 sample.publicPicks!.push({ propType: 'receptions', label: 'Under 4', rawMarket: 'Under 4', picks: 27,
  capturedAt: '2026-09-09', line: 4, side: 'under', kind: 'over_under' })
 sample.markets[2].offers[0].openingLine = 4.5
 sample.markets[3].offers[0].isOpeningOnly = true
 const game = { id: 'nfl-fixture', gameday: '2026-09-09' } as SidelineGame
 const board = { players: [sample] } as SidelineOddsBoard
 const under = nativeNflLadders(game, board, [], 'receptions', 'fanduel', 'over_under', 'under').rows[0].contracts[0]
 assert.equal(under.current, -110)
 assert.equal(under.openingLine, 4.5)
 assert.equal(under.movement, null)
 assert.equal(under.picks, 27)
 assert.equal(under.estimated, false)
 assert.equal(under.leg?.market_side, 'under')
 const milestones = nativeNflLadders(game, board, [], 'receptions', 'fanduel', 'milestone', 'over').rows[0].contracts
 const open = milestones.find(contract => contract.line === 5)!
 assert.equal(open.openingOnly, true)
 assert.equal(open.current, null)
 assert.equal(open.leg, null)
})
