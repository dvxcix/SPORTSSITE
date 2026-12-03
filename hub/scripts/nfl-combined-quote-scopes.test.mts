import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { resolve } from 'node:path'
import { createRequire } from 'node:module'
import { applyNflQuoteScopes, nflExtraQuoteScopes } from '../src/lib/nflQuoteScopes'
import type { BestBookView } from '../src/lib/bestbookProjection'
import type { SidelineOddsBoard } from '../src/lib/nflOddsTypes'

const now=Date.now(),at=new Date(now).toISOString(),cutoff=new Date(now+3600000).toISOString()
const names=['Blake Corum','CJ Daniels','Colby Parkinson','Cyrus Allen','Emmett Johnson','Josh Downs','Kenneth Walker III','Konata Mumpfield','Kyren Williams','Max Klare','Noah Gray','Rashee Rice','Travis Kelce','Tutu Atwell','Tyler Higbee','Xavier Smith','Xavier Worthy']
const roster=names.map((name,index)=>({id:index+1,gsisId:`player-${index+1}`,name,team:'KC',position:'WR',markets:[],publicPicks:[]}))
const view={event:{id:'nfl:event',league:'nfl',date:at.slice(0,10),start:cutoff,away:{id:'KC',name:'Kansas City Chiefs'},home:{id:'LAR',name:'Los Angeles Rams'}},observedAt:at,live:true,frozen:false,cutoff,lines:roster.flatMap(player=>['player_rec_yds','player_tds'].map((type,index)=>{const line=`${player.id}:${type}`,book=index?'fd':'novig',threshold=index?.5:49.5;return{payload:{id:line,event:'nfl:event',type,period:'full',team:null,player:{id:player.gsisId,name:player.name,team:'KC'},line:threshold,outcomes:[{side:'yes',name:`Over ${threshold}`}],prices:[{line,book,side:'yes',american:-130,decimal:1.7692,prob:.5652,fee:null,size:null,book_ts:now,since:now}]},observed_at:at,changed_at:at,first_observed_at:at,opening_prices:[]}}))} as BestBookView
;(globalThis as any).combinedNflView=view
const built=await build({stdin:{contents:"export {withBestBookNfl} from './src/lib/bestbookResearch'",resolveDir:resolve('.'),loader:'ts'},bundle:true,write:false,outfile:'nfl-scope-fixture.cjs',platform:'node',format:'cjs',tsconfig:'tsconfig.json',plugins:[{name:'scoped-source',setup(builder){builder.onResolve({filter:/^(server-only|\.\/bestbookServer)$/},args=>({path:args.path,namespace:'fixture'}));builder.onLoad({filter:/.*/,namespace:'fixture'},args=>({contents:args.path==='server-only'?'':`export async function readBestBookView(){return globalThis.combinedNflView}`,loader:'js'}))}}]})
const module={exports:{} as {withBestBookNfl:(game:any,base:SidelineOddsBoard,cutoff:string,scope?:any)=>Promise<SidelineOddsBoard>}}
new Function('module','exports','require',built.outputFiles[0].text)(module,module.exports,createRequire(import.meta.url))

test('a two-player comparison cannot shrink the selected-book ladder from 17 source players',async()=>{
  const previous=process.env.BESTBOOK_API_KEY;process.env.BESTBOOK_API_KEY='fixture-only'
  try{
    const base={players:roster,gameLines:[],capturedAt:at,status:'ready'} as unknown as SidelineOddsBoard
    const scopes=nflExtraQuoteScopes(['player-12','player-13'],'receiving_yards','novig')
    const game={gameday:at.slice(0,10),away:{abbr:'KC'},home:{abbr:'LA'}}
    const result=await applyNflQuoteScopes(base,scopes,(board,scope)=>module.exports.withBestBookNfl(game,board,cutoff,scope))
    const quoted=result.players.filter(player=>player.markets.some(market=>market.propType==='receiving_yards'&&market.offers.some(offer=>offer.vendor==='novig')))
    assert.equal(quoted.length,17)
    for(const id of [12,13])assert.ok(result.players.find(player=>player.id===id)?.markets.some(market=>market.offers.some(offer=>offer.vendor==='fanduel')),'comparison retains full other-book depth')
    assert.ok(result.players.filter(player=>![12,13].includes(player.id)).every(player=>!player.markets.some(market=>market.propType==='anytime_td')),'full all-book depth remains bounded to the selected players')
  }finally{if(previous===undefined)delete process.env.BESTBOOK_API_KEY;else process.env.BESTBOOK_API_KEY=previous}
})

test('single scopes and a failed additional detail preserve existing board data',async()=>{
  assert.equal(nflExtraQuoteScopes([]),undefined)
  assert.deepEqual(nflExtraQuoteScopes(['p']),{players:['p'],full:true})
  assert.deepEqual(nflExtraQuoteScopes([],'receiving_yards','novig'),{book:'novig',market:'receiving_yards',full:true})
  const result=await applyNflQuoteScopes({players:17},[{market:'receiving_yards'},{players:['p']}],async(base,scope)=>{if(scope?.players)throw Error('detail unavailable');return{players:base.players+1}})
  assert.equal(result.players,18)
})

test('an explicit empty scope keeps verified availability without an all-book quote read',async()=>{
  const board={players:roster,availabilityObservedAt:at}
  let reads=0
  const result=await applyNflQuoteScopes(board,[],async()=>{reads++;throw Error('All-book read must not run')})
  assert.equal(result,board)
  assert.equal(reads,0)
})
