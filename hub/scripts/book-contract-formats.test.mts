import test from 'node:test'
import assert from 'node:assert/strict'
import { SPORTSBOOKS } from '../src/lib/sportsbooks'
import { bestbookNbaProps,bestbookNflPlayers,type BestBookView } from '../src/lib/bestbookProjection'
import { nbaFullBoardCells,nbaPackFullBoard,nbaUnpackFullBoard,nbaSelectPackedBoard } from '../src/lib/nbaFullOddsBoard'
import { nflOddsBoardQuotes } from '../src/lib/nflOddsBoard'
import { oddsContract,oddsFormat,oddsLineLabel,oddsContractResult } from '../src/lib/oddsContractFormat'
import type { PaintGame,PaintRoster } from '../src/lib/nbaPaint'
import type { NflOddsPlayer,SidelineOddsBoard } from '../src/lib/nflOddsTypes'

const at='2026-12-02T18:00:00Z',before='2026-12-02T17:00:00Z',cutoff='2026-12-03T01:00:00Z',now=Date.parse(at)
const roster=[{id:7,first_name:'Ajay',last_name:'Mitchell',position:'G',team:{id:25,abbreviation:'OKC',full_name:'Oklahoma City Thunder',name:'Thunder'}}] as PaintRoster[]
const game={id:1,date:'2026-12-02',datetime:cutoff,visitor_team:{id:2,abbreviation:'BKN'},home_team:roster[0].team} as PaintGame
function source(book:string,league:'nba'|'nfl',type:string,line:number):BestBookView {
  const id=`${book}:${type}:${line}`
  const prices=(['yes','no'] as const).map((side,index)=>({line:id,book,side,american:index?120:-130,decimal:index?2.2:1.7692,prob:index?.4545:.5652,fee:book==='px'?.01:null,size:book==='novig'?350:null,book_ts:now-1000,since:now-2000}))
  return {event:{id:'event',league,date:game.date,start:cutoff,away:{id:'BKN',name:'Brooklyn'},home:{id:'OKC',name:'Oklahoma City'}},observedAt:at,live:true,frozen:false,cutoff,lines:[{payload:{id,event:'event',type,period:'full',team:null,player:{id:'source7',name:'Ajay Mitchell',team:'OKC'},line,outcomes:[{side:'yes',name:`Over ${line}`},{side:'no',name:`Under ${line}`}],prices},observed_at:at,changed_at:at,first_observed_at:before,opening_prices:prices.map(price=>({...price,american:price.side==='yes'?-110:100,observed_at:before}))}]}
}

for(const book of SPORTSBOOKS.filter(item=>item.bestbook))test(`${book.label}: original NBA and NFL sides survive source → projection → board`,()=>{
  const input=source(book.bestbook!,'nba','player_rebounds',4.5)
  const props=bestbookNbaProps(input,game,roster,'pregame',book.key,now)
  assert.equal(props.length,2)
  assert.ok(props.every(prop=>prop.market.type==='over_under'&&prop.vendor===book.key&&prop.line_value==='4.5'))
  for(const side of ['over','under'] as const){
    const openings=props.flatMap(prop=>Object.entries(prop.opening??{}).map(([outcome,value])=>({game_id:1,player_id:7,vendor:book.key,market:'rebounds',market_type:'over_under' as const,line:4.5,side:outcome as 'over'|'under',odds:value!.odds,observed_at:value!.at})))
    const selection={contract:'over_under' as const,side}
    const cells=nbaFullBoardCells(1,'rebounds',props,[],openings,at,selection)
    assert.equal(cells.length,1)
    assert.equal(cells[0].current.odds,side==='over'?-130:120)
    assert.equal(cells[0].opening?.odds,side==='over'?-110:100)
    assert.equal(cells[0].current.at,at)
    assert.equal(cells[0].opening?.at,before)
    const packed=nbaPackFullBoard({date:game.date,games:[game],players:[],cells,failed:[],unavailable:[],complete:true,...selection})
    const unpacked=nbaUnpackFullBoard(nbaSelectPackedBoard(packed,book.key),'rebounds')
    assert.equal(unpacked.contract,'over_under');assert.equal(unpacked.side,side)
    assert.deepEqual(unpacked.cells,cells)
    assert.equal(nbaSelectPackedBoard(packed,'not_this_book').quotes.length,0)
  }
  assert.equal(nbaFullBoardCells(1,'rebounds',props,[],[]).length,0,'O/U does not prove native N+')
  const nflRoster=[{id:7,name:'Ajay Mitchell',team:'OKC',position:'WR',markets:[]}] as NflOddsPlayer[]
  const nfl=source(book.bestbook!,'nfl','player_rec_yds',49.5)
  // NFL team identities must be real NFL teams.
  nfl.lines[0].payload.player!.team='SEA';nflRoster[0].team='SEA'
  const players=bestbookNflPlayers(nfl,nflRoster,book.key,now)
  const board={bdlGameId:1,status:'ready',source:'snapshot',capturedAt:at,gameLines:[],players} as SidelineOddsBoard
  const frames=[[{capturedAt:at,board,typedOpeningSource:true}]]
  assert.equal(nflOddsBoardQuotes('game',['SEA','CHI'],cutoff,frames,now).length,0)
  for(const side of ['over','under'] as const){
    const [quote]=nflOddsBoardQuotes('game',['SEA','CHI'],cutoff,frames,now,false,{contract:'over_under',side})
    assert.ok(quote);assert.equal(quote.vendor,book.key);assert.equal(quote.line,49.5)
    assert.equal(quote.current,side==='over'?-130:120);assert.equal(quote.opening,side==='over'?-110:100)
    assert.equal(quote.updatedAt,at)
  }
})

test('format selection, line labels and final grading retain contract semantics',()=>{
  assert.deepEqual(oddsContract('auto',true),{contract:'milestone',side:'over'})
  assert.deepEqual(oddsContract('auto',false),{contract:'over_under',side:'over'})
  assert.deepEqual(oddsContract('under',true),{contract:'over_under',side:'under'})
  assert.equal(oddsFormat('invented'),null)
  assert.equal(oddsFormat(null),'milestone','older clients cannot receive O/U columns they would label N+')
  assert.equal(oddsFormat('auto'),'auto')
  assert.equal(oddsLineLabel(4.5,{contract:'over_under',side:'under'}),'U 4.5')
  assert.equal(oddsContractResult(5,5,{contract:'milestone',side:'over'}),'Hit')
  assert.equal(oddsContractResult(5,5,{contract:'over_under',side:'over'}),'Push')
  assert.equal(oddsContractResult(4,4.5,{contract:'over_under',side:'under'}),'Hit')
})

test('NBA under history cannot borrow an over, milestone or foreign-book opening',()=>{
  const props=bestbookNbaProps(source('novig','nba','player_rebounds',4.5),game,roster,'pregame','novig',now)
  const wrong=[{game_id:1,player_id:7,vendor:'novig',market:'rebounds',market_type:'over_under' as const,line:4.5,side:'over' as const,odds:-110,observed_at:before}]
  assert.equal(nbaFullBoardCells(1,'rebounds',props,[],wrong,at,{contract:'over_under',side:'under'})[0].opening,null)
  assert.equal(nbaFullBoardCells(1,'rebounds',props,props.map(prop=>({...prop,updated_at:before,market:{type:'milestone' as const,odds:100}})),[],at,{contract:'over_under',side:'under'})[0].previous,null)
})
