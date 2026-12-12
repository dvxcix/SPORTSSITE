import assert from 'node:assert/strict'
import test from 'node:test'
import fs from 'node:fs/promises'
import { createRequire } from 'node:module'
import { build } from 'esbuild'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { NextRequest, NextResponse } from 'next/server'
import { reviewHttp } from '../review/http'
import { REVIEW_MLB_PLAYER_ID, reviewMlbPlayer } from '../review/mlb'
import { seedReviewSports } from '../review/seed-sports'
import { table, tables } from '../review/database'
import { createClient } from '../review/supabase'
import { groupByBook, computeLiveSettlement } from '../packages/core/src/allStarMarkets'
import { reviewMlbData } from '../review/mlb'

const request=(path:string,method='GET')=>new NextRequest('http://127.0.0.1:3100'+path,{method,headers:{cookie:'ss_ui_review_role=admin'}})
async function local(path:string) {
  const response=await reviewHttp(request(path))
  assert.equal(response.status,200,path)
  assert.equal(response.headers.get('x-slipsurge-review'),'local-fixtures-only')
  const body=await response.json()
  assert.equal(body.reviewOnly,true,path)
  assert.equal(body.illustrative,true,path)
  return body
}

test('private creator relations and actual query responses serialize without a profile-product back-reference',async()=>{
  assert.doesNotThrow(()=>JSON.stringify(tables),'review table persistence must be serializable')
  const creator=table('users').find(user=>user.username==='jordan-review')!
  const product=table('creator_products').find(product=>product.creator_id===creator.id)!
  assert.ok(creator.creator_products.some((offer:{id:string;price:number;status:string})=>offer.id===product.id&&offer.price===product.price&&offer.status===product.status),'creator directory retains its offer data')
  for(const role of ['member','admin','creator']) {
    const client=createClient(undefined,undefined,{cookies:{getAll:()=>[{name:'ss_ui_review_role',value:role}]}})
    for(const name of ['users','creator_products','creator_storefronts','creator_entitlements','creator_profiles','posts','messages','comments','group_members']) {
      const result=await client.from(name).select('*')
      assert.equal(result.error,null,`${role} ${name}`)
      // Exercise the real Next response serializer, not a circular-value replacer.
      const response=NextResponse.json(result)
      assert.equal(response.status,200)
      const parsed=await response.json()
      assert.equal(parsed.data.length,result.data.length,`${role} ${name}`)
    }
  }
})

test('actual private profile and VOLT HTTP responses serialize while retaining isolated access gates',async()=>{
  for(const path of ['/api/admin/nfl-access','/api/account/me','/api/creator/members','/api/volt','/api/volt/preferences','/api/admin/volt']) {
    const response=await reviewHttp(request(path))
    assert.equal(response.status,200,path)
    assert.equal(response.headers.get('x-slipsurge-review'),'local-fixtures-only')
    const body=await response.json()
    assert.doesNotThrow(()=>JSON.stringify(body),path)
    if(path==='/api/admin/nfl-access')assert.ok(body.users.find((user:{username:string})=>user.username==='jordan-review'))
    if(path==='/api/volt'){assert.ok(body.chats.length&&body.sparks.length);assert.equal(body.providerReady,true)}
  }
  for(const [role,status] of [['guest',401],['member',403]] as const) {
    const response=await reviewHttp(new NextRequest('http://127.0.0.1:3100/api/volt',{headers:{cookie:'ss_ui_review_role='+role}}))
    assert.equal(response.status,status)
    assert.equal((await response.json()).error,'Private pilot')
  }
})

test('numeric MLB audit route and seeded metadata resolve the same actual fixture identity',async()=>{
  const catalog=JSON.parse(await fs.readFile('review/catalog.json','utf8'))
  assert.equal(catalog.find((row:{source:string})=>row.source==='src/app/players/[id]/page.tsx').href,'/players/'+REVIEW_MLB_PLAYER_ID)
  seedReviewSports()
  assert.equal(table('players').find(player=>player.mlb_id===REVIEW_MLB_PLAYER_ID)?.full_name,reviewMlbPlayer.full_name)
  const player=await local('/api/players/'+REVIEW_MLB_PLAYER_ID)
  assert.equal(player.player.mlb_id,REVIEW_MLB_PLAYER_ID)
  assert.equal(player.player.full_name,reviewMlbPlayer.full_name)
  assert.equal(player.isBatter,true)
  assert.ok(player.statcastSeason.hitting&&player.statcastSeason.pitching)
  assert.deepEqual(player.pitchArsenal,{batter:[],pitcher:[]})
  assert.deepEqual((await local('/api/players/'+REVIEW_MLB_PLAYER_ID+'/pitch-log')).sprayRows,[])
})

test('research fixtures satisfy the entire slate/mechanics/market/history request chain without external fetches',async()=>{
  const original=globalThis.fetch
  let external=0
  globalThis.fetch=async()=>{external++;throw Error('A private fixture must not fetch a live source')}
  try {
    const date='2030-11-20',slate=await local('/api/slate/games?date='+date+'&research=1'),game=slate.games[0]
    assert.equal(game.gamePk,990001)
    assert.equal(game.gameDate,date+'T23:00:00Z')
    assert.equal(game.locked,false)
    assert.equal(game.homeLineup[0].mlb_id,REVIEW_MLB_PLAYER_ID)
    const mechanics=await local('/api/research/mechanics?date='+date+'&gamePk='+game.gamePk+'&window=3')
    assert.equal(mechanics.gamePk,game.gamePk)
    assert.equal(mechanics.gameKey,game.gameKey)
    assert.equal(mechanics.window,3)
    assert.equal(mechanics.players[0].playerId,REVIEW_MLB_PLAYER_ID)
    assert.equal(mechanics.sourceThroughDate,null,'illustrative data never claims archived observations')
    assert.match(mechanics.calibration.limitation,/not a measured model output/)
    const dugout=await local('/api/dugout/data?date='+date+'&research=1')
    assert.equal(dugout.games[0].gamePk,game.gamePk)
    assert.deepEqual(dugout.communityPicks,[])
    const history=await local('/api/odds-terminal?date='+date+'&gamePk='+game.gamePk)
    assert.deepEqual(history.snapshots,[])
    assert.equal(history.sourceCount,0,'no invented price captures')
    assert.equal(external,0)
  } finally {globalThis.fetch=original}
})

test('All-Star review data and live payload retain production shape and work with the actual market helpers',async()=>{
  const data=await local('/api/allstar/data'),live=await local('/api/allstar/live')
  assert.ok(Array.isArray(data.rosters.AL)&&Array.isArray(data.rosters.NL))
  assert.equal(data.rosters.AL[0].mlb_id,REVIEW_MLB_PLAYER_ID)
  for(const key of ['statSplits','timingSplits','pitcherSplits','batterPitchRecent','pitcherPitchRecent','markets'])assert.ok(Array.isArray(data[key]),key)
  assert.match(data.venue,/Illustrative private/)
  const grouped=groupByBook(data.markets)
  assert.equal(grouped.fanduel.length,1)
  assert.equal(grouped.betmgm.length,1)
  assert.equal(grouped.caesars.length,1)
  assert.equal(live.gameState,'Preview')
  assert.ok(computeLiveSettlement(data.markets,live) instanceof Map)
  assert.equal(live.currentPitcherId,null)
})

test('ordinary Daily Recap date reads resolve a complete empty-outcome board without the research query flag',async()=>{
  const original=globalThis.fetch
  let external=0
  globalThis.fetch=async()=>{external++;throw Error('Daily Recap review must not fetch a live source')}
  try {
    const today=new Date().toLocaleDateString('en-CA',{timeZone:'America/New_York'})
    for(const date of [today,'2026-07-14']) {
      const body=await local('/api/dugout/data?date='+date)
      assert.equal(body.date,date)
      assert.equal(body.games[0].gameDate,date+'T23:00:00Z')
      for(const field of ['statSplits','timingSplits','pitcherSplits','fhrAvg','saAvg','communityPicks','openingSaRbi','hrFeed','nearHr'])assert.deepEqual(body[field],[],field)
      assert.equal((await local('/api/odds-terminal?date='+date+'&gamePk='+body.games[0].gamePk)).sourceCount,0)
    }
    const write=await reviewHttp(request('/api/dugout/data?date='+today,'POST'))
    assert.equal(write.status,409)
    assert.equal(external,0)
  }finally{globalThis.fetch=original}
})

test('the actual recap table renders the empty-outcome fixture and its actual date field has an accessible name',async()=>{
  const require=createRequire(import.meta.url)
  const bundle=await build({stdin:{contents:'export{DailyRecapTable}from"./src/components/dugout/DugoutClient";export{DailyRecapClient}from"./src/components/daily-recap/DailyRecapClient"',resolveDir:process.cwd(),loader:'tsx'},bundle:true,write:false,platform:'node',format:'cjs',jsx:'automatic',tsconfig:'tsconfig.json',packages:'external',plugins:[{name:'css-in-node-fixture',setup(builder){builder.onLoad({filter:/\.css$/},()=>({contents:'export default {}',loader:'js'}))}}],logLevel:'silent'})
  const compiledModule={exports:{} as {DailyRecapTable:typeof import('../src/components/dugout/DugoutClient').DailyRecapTable;DailyRecapClient:typeof import('../src/components/daily-recap/DailyRecapClient').DailyRecapClient}}
  // Only stylesheet loading is supplied for Node. Both product components,
  // scoring/map helpers and their empty-state branch are the actual source.
  new Function('require','module','exports',bundle.outputFiles[0].text)(require,compiledModule,compiledModule.exports)
  const table=renderToStaticMarkup(createElement(compiledModule.exports.DailyRecapTable,{data:reviewMlbData('/api/dugout/data',new URLSearchParams('date=2026-07-14')),date:'2026-07-14'}))
  assert.match(table,/No confirmed home runs that day\./)
  assert.doesNotMatch(table,/Recap unavailable|Application error/)
  const client=renderToStaticMarkup(createElement(compiledModule.exports.DailyRecapClient))
  assert.match(client,/<input[^>]*aria-label="Recap date"[^>]*type="date"/)
})

test('new fixture paths retain the adapter read-only gate and unknown requests never fall through',async()=>{
  for(const path of ['/api/slate/games','/api/dugout/data','/api/players/'+REVIEW_MLB_PLAYER_ID,'/api/allstar/data','/api/allstar/live']) {
    const response=await reviewHttp(request(path,'POST'))
    assert.equal(response.status,409,path)
    assert.equal((await response.json()).code,'PRIVATE_REVIEW_ONLY')
  }
  const unknown=await reviewHttp(request('/api/players/00000000-0000-4000-8000-000000000101'))
  assert.equal(unknown.status,503)
  assert.match((await unknown.json()).error,/private design review/)
})
