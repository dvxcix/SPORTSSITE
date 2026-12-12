import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'

const day = '2026-12-13'
const cutoff = day+'T18:00:00.000Z'
const games = Array.from({length:13},(_,i)=>({id:'g'+i,gameday:day,season:2026,away:{abbr:'SEA'},home:{abbr:'CHI'}}))
const clocks = games.map(g=>({id:g.id,cutoff}))
const player = {id:12,name:'Test Receiver',position:'WR',team:'SEA',availability:{active:true},
  markets:[{key:'receiving_yards:25',category:'receiving',propType:'receiving_yards',label:'Receiving yards',line:25,
    offers:[{vendor:'fanduel',type:'milestone',line:25,openingLine:25,current:{odds:115},opening:{odds:130},updatedAt:day+'T15:00:00.000Z'}]}]}
const board = {players:[player],gameLines:[],status:'ready',source:'live',availabilityObservedAt:day+'T15:00:00.000Z'}
const frame = (count:number,hour:string)=>({game_id:'g4',captured_at:day+'T'+hour+':00:00.000Z',
  snapshot:{gameId:'g4',gameDate:day,awayTeam:'SEA',homeTeam:'CHI',markets:[
    {propType:'receiving_yards',rawLabel:'Receiving yards',rawKey:'receiving_yards',label:'Receiving yards',
      players:[{team:'SEA',playerName:'Test Receiver',picks:count},{team:'SEA',playerName:'Other Receiver',picks:20}]},
  ]}})
const state = {
  batches:new Set<unknown>(), games,clocks,board,cache:new Map(),frames:[] as ReturnType<typeof frame>[],indexReads:0,publicReads:0,archiveReads:0,
  incomplete:false,rosters:0,books:0,peak:0,inFlight:0,overlap:false,historyStarted:false,rosterPending:0,
  async roster() {
    this.rosters++; this.rosterPending++
    await new Promise(resolve=>setTimeout(resolve,10))
    this.rosterPending--
    return {odds:board}
  },
  async book(batch:unknown) {
    this.batches.add(batch)
    this.books++; this.inFlight++; this.peak=Math.max(this.peak,this.inFlight)
    await new Promise(resolve=>setTimeout(resolve,3))
    this.inFlight--
    return null
  },
  from(table:string) {
    let ids:string[]=[],id='',through='',before='',limit=1000,asc=false
    const q = {
      select(){return q},
      eq(k:string,v:string){if(k==='game_id')id=v;return q},
      in(k:string,v:string[]){if(k==='game_id')ids=v;return q},
      lt(_:string,v:string){before=v;return q},lte(_:string,v:string){through=v;return q},
      order(_:string,options:{ascending:boolean}){asc=options.ascending;return q},
      limit(n:number){limit=n;return q},
      abortSignal:()=>{
        if(table==='nba_source_cache')return {data:[],maybeSingle:async()=>({data:null})}
        if(table==='nfl_pikkit_picks_snapshot_history'){
          if(ids.length){
            this.indexReads++
            const data=this.frames.filter(r=>ids.includes(r.game_id)).map(({game_id,captured_at})=>({game_id,captured_at}))
            return {data,count:data.length+Number(this.incomplete)}
          }
          this.publicReads++
          const data=this.frames.filter(r=>r.game_id===id&&r.captured_at<before&&r.captured_at<=through)
            .sort((a,b)=>(asc?1:-1)*a.captured_at.localeCompare(b.captured_at)).slice(0,limit)
          return {data,maybeSingle:async()=>({data:data[0]??null})}
        }
        if(table==='nfl_odds_snapshot_history'){
          if(!this.historyStarted)this.overlap=this.inFlight>0&&this.rosterPending>0
          this.historyStarted=true
          return {data:[{board,captured_at:day+'T15:00:00.000Z'}]}
        }
        if(table==='nfl_fanduel_capture_history')return {data:[]}
        throw Error('Unexpected read: '+table)
      },
    }
    return q
  },
  rpc(){this.archiveReads++; return {abortSignal:async()=>({data:null})}},
}
Object.assign(globalThis,{nflSlateFixture:state})
const stubs:Record<string,string>={
  'server-only':'',
  '@/lib/nflFanduel':'export const attachNflFanduel=base=>base',
  'next/server':'export const NextResponse=Response',
  '@/lib/nflAccess':'export const requireNflAccess=async()=>({userId:"member"})',
  '@/app/the-sideline/data':'export const getSidelineGames=async date=>({date,games:s.games});export const getSidelineOddsBundle=async()=>s.roster()',
  '@/lib/nflOddsBoardClock':'export const sharedNflOddsBoardClocks=async()=>({clocks:s.clocks});export const readNflOddsBoardClocks=async()=>s.clocks;export const nflOddsBoardHash=x=>x;export const nflOddsBoardSignature=()=> "proof"',
  '@/lib/nflOddsBoardResultsServer':'export const readNflBoardFinals=async()=>({finals:[],finalGames:[],resultsUnavailable:[]})',
  '@/lib/bestbookServer':'export const readBestBookView=async(_,options)=>s.book(options.eventReads)',
  '@/lib/supabase/admin':'export const createAdminClient=()=>s',
  '@/lib/nbaSharedCache':'export const nbaSharedCache=async(key,ttl,stale,load)=>{if(!s.cache.has(key))s.cache.set(key,await load());return {value:s.cache.get(key),stale:false}}',
}
stubs['./supabase/admin']=stubs['@/lib/supabase/admin']
stubs['./nbaSharedCache']=stubs['@/lib/nbaSharedCache']
const built=await build({entryPoints:['src/app/api/the-sideline/odds-board/route.ts'],absWorkingDir:resolve('.'),
  bundle:true,write:false,platform:'node',format:'cjs',tsconfig:'tsconfig.json',define:{'process.env.BESTBOOK_API_KEY':'true'},
  plugins:[{name:'fixture',setup(builder){
    builder.onResolve({filter:/.*/},args=>args.path in stubs?{path:args.path,namespace:'stub'}:undefined)
    builder.onLoad({filter:/.*/,namespace:'stub'},args=>({contents:'const s=globalThis.nflSlateFixture;'+stubs[args.path],loader:'js'}))
  }}]})
const compiled={exports:{} as {GET:(req:{nextUrl:URL})=>Promise<Response>}}
new Function('module','exports','require',built.outputFiles[0].text)(compiled,compiled.exports,createRequire(import.meta.url))
const load=async(market='receiving_yards')=>{
  const response=await compiled.exports.GET({nextUrl:new URL('https://slipsurge.com/api/the-sideline/odds-board?date='+day+'&market='+market)})
  assert.equal(response.status,200)
  return response.json()
}
test.beforeEach(()=>{
  state.cache.clear()
  state.batches.clear()
  Object.assign(state,{indexReads:0,publicReads:0,archiveReads:0,frames:[],incomplete:false,rosters:0,
    books:0,peak:0,inFlight:0,overlap:false,historyStarted:false,rosterPending:0})
})
test('early slate reports the first public window per game and removes it when due',async t=>{
  let time=Date.parse(cutoff)-24*3600_000-60000
  t.mock.method(Date,'now',()=>time)
  const early=await load()
  assert.equal(early.games[0].publicPicksOpenAt,'2026-12-12T18:00:00.000Z')
  time+=60000
  assert.ok((await load()).games.every((game:{publicPicksOpenAt?:string})=>!game.publicPicksOpenAt))
})
test('upcoming 13-game slate overlaps independent reads, checks rosters and skips proven-empty public history',async t=>{
  t.mock.method(Date,'now',()=>Date.parse(day+'T15:00:00.000Z'))
  const result=await load()
  assert.equal(result.quotes.length,13)
  assert.equal(state.indexReads,1)
  assert.equal(state.publicReads,0)
  assert.equal(state.archiveReads,0)
  assert.equal(state.overlap,true)
  assert.equal(state.rosters,13)
  assert.equal(state.books,13)
  assert.equal(state.batches.size,1)
  assert.ok([...state.batches][0] instanceof Map)
  assert.ok(state.peak<=4)
  assert.deepEqual(result.publicShares,{})
  await load('unknown_market')
  assert.equal(state.books,13,'unmapped selections never request the whole book')
  assert.equal(state.rosters,26,'a cached price pool is never fresh roster proof')
})
test('overlapping books share only pending roster reads, with no reuse once the work finishes',async t=>{
  t.mock.method(Date,'now',()=>Date.parse(day+'T15:00:00.000Z'))
  const [first,second]=await Promise.all([load(),load('receptions')])
  assert.equal(first.quotes.length,13)
  assert.equal(second.quotes.length,0)
  assert.equal(state.rosters,13,'one concurrent roster lookup per game')
  assert.equal(state.batches.size,2,'event reads never cross request boundaries')
  assert.equal(state.books,26,'each selection still reads its actual prices')
  await load()
  assert.equal(state.rosters,26,'no completed eligibility is cached')
})

test('new public observations surface immediately on a warm pool, without fetching unrelated games or crossing cutoff',async t=>{
  t.mock.method(Date,'now',()=>Date.parse(day+'T15:00:00.000Z'))
  await load()
  state.frames=[frame(10,'09'),frame(20,'12'),frame(500,'18')]
  const key=JSON.stringify(['g4','12','SEA'])
  const first=await load()
  assert.deepEqual(Object.keys(first.publicShares),[key])
  assert.equal(first.publicShares[key].opening.picks.count,10)
  assert.equal(first.publicShares[key].current.picks.count,20)
  const reads=state.publicReads
  await load()
  assert.equal(state.publicReads,reads,'known latest capture reuses the derived cache directly')
  state.frames.push(frame(30,'14'))
  const next=await load()
  assert.equal(next.publicShares[key].current.picks.count,30)
  assert.equal(next.publicShares[key].previous.picks.count,20)
  assert.equal(state.publicReads-reads,2)
})
test('truncated index reverts to per-game reads instead of asserting an empty slate',async t=>{
  t.mock.method(Date,'now',()=>Date.parse(day+'T15:00:00.000Z'))
  state.incomplete=true;state.frames=[frame(10,'09')];state.publicReads=0
  const result=await load()
  assert.equal(result.publicShares[JSON.stringify(['g4','12','SEA'])].current.picks.count,10)
  assert.ok(state.publicReads>=26)
})
