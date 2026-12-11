import test from 'node:test'
import assert from 'node:assert/strict'
import {encodeNbaOddsBoard,decodeNbaOddsBoard,NBA_ODDS_BOARD_RAW_LIMIT} from '../src/lib/nbaOddsBoardCacheCodec'
import {nbaPackFullBoard,nbaPackFullBoardWithinLimit,nbaSelectPackedBoard,nbaUnpackFullBoard} from '../src/lib/nbaFullOddsBoard'
import {packPublicMarketActivity,publicMarketActivityChange,publicMarketActivityRows,type PublicMarketActivity} from '../src/lib/publicPickShares'

const opening='2026-12-10T10:00:00.123456Z',latest='2026-12-10T23:00:00.654321Z'
const markets=['points','rebounds','assists','threes','points_rebounds_assists','points_rebounds','points_assists','rebounds_assists','double_double','triple_double','steals','blocks','field_goals','turnovers','steals_blocks','points_q1','rebounds_q1','assists_q1','points_first3min','rebounds_first3min','assists_first3min','first_score']
const players=Array.from({length:360},(_,i)=>({gameId:1+Math.floor(i/30),id:i+1,first_name:'Fixture',last_name:'Player '+i,position:'G',team:{id:1+Math.floor(i/15),abbreviation:'FIX',full_name:'Illustrative fixture team',name:'Fixture'},
 publicPicks:100+i,publicShares:packPublicMarketActivity({opening:{team:{value:.2,count:80,total:400,pool:10,at:opening,coverage:'points'},category:{value:.3,count:80,total:267,pool:12,at:opening,coverage:markets.join('|')}},
 previous:null,current:{team:{value:.1,count:100,total:1000,pool:10,at:latest,coverage:'points'},category:{value:.4,count:100,total:250,pool:12,at:latest,coverage:markets.join('|')},picks:{count:100+i,at:latest}},
 markets:markets.map((market,j):PublicMarketActivity=>[market,100+i+j,.4,.3,null,latest,opening,null,0,[.1,.2,null,latest,opening,null]])})}))
const cells=players.flatMap(player=>Array.from({length:18},(_,j)=>({gameId:player.gameId,playerId:player.id,vendor:['fanduel','draftkings','betmgm'][j%3],market:'points',line:5+5*Math.floor(j/3),current:{odds:110+j,at:latest},opening:{odds:100+j,at:opening},previous:null})))
const full=nbaPackFullBoard({date:'2026-12-10',games:[],players,cells,failed:[],unavailable:[],complete:true})

test('full-slate compression retains every player market, share, count and source time past the old 1MB cliff',()=>{
 assert.ok(Buffer.byteLength(JSON.stringify(full))>1_048_576)
 const old=nbaPackFullBoardWithinLimit({date:'2026-12-10',games:[],players,cells,failed:[],unavailable:[],complete:true})
 assert.equal(publicMarketActivityRows(old.players[0].publicShares).length,0,'reproduce missing under-name lists')
 const envelope=encodeNbaOddsBoard(full)
 assert.ok(Buffer.byteLength(JSON.stringify(envelope))<1_048_576)
 const restored=decodeNbaOddsBoard(JSON.parse(JSON.stringify(envelope)))
 assert.deepEqual(restored,JSON.parse(JSON.stringify(full)))
 for(const player of restored.players){
  const rows=publicMarketActivityRows(player.publicShares)
  assert.equal(rows.length,markets.length);assert.equal(player.publicShares?.current.picks?.at,latest)
  assert.ok(Math.abs(publicMarketActivityChange(rows[0])!-10)<1e-8)
  assert.equal(publicMarketActivityChange(rows[0],'opening','team'),-10)
 }
 for(const book of ['fanduel','draftkings','betmgm']){
  const scoped=nbaSelectPackedBoard(restored,book),board=nbaUnpackFullBoard(scoped,'points')
  assert.ok(board.cells.every(cell=>cell.vendor===book))
  assert.deepEqual(board.players,restored.players,'book selection cannot drop public activity')
 }
})
test('cache decoding rejects corruption, oversized expansion and falsified length',()=>{
 const good=encodeNbaOddsBoard(full)
 for(const invalid of [{...good,version:2},{...good,bytes:0},{...good,bytes:NBA_ODDS_BOARD_RAW_LIMIT+1},{...good,bytes:good.bytes-1},{...good,bytes:good.bytes+1},{...good,data:'not base64'},{...good,data:'AAAA'}]){
  assert.throws(()=>decodeNbaOddsBoard(invalid as never))
 }
})
test('a large board fails explicitly instead of silently removing required research',()=>{
 assert.throws(()=>encodeNbaOddsBoard({...full,players:[{...players[0],last_name:'x'.repeat(NBA_ODDS_BOARD_RAW_LIMIT)}]}),/exceeds capacity/)
})
