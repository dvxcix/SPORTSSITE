import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createRequire } from 'node:module'
const require = createRequire(new URL('../package.json', import.meta.url))
const ts = require('typescript')
function load(file, mocks) {
  const source = fs.readFileSync(new URL('../src/' + file, import.meta.url), 'utf8')
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
  const module = { exports: {} }
  new Function('require', 'module', 'exports', code)(id => id === '@/lib/nflBrowserCapturePolicy' && mocks[id]
    ? { nflVerifiedNoCreateDenial: realNflPolicy.nflVerifiedNoCreateDenial,
        nflPublicBrowserDecision: mocks[id].nflPublicBrowserDecision ?? mocks[id].nflBrowserDecision ?? realNflPolicy.nflPublicBrowserDecision,
        ...mocks[id] }
    : mocks[id] ?? (id === '@/lib/mlbOffseason' ? { MLB_HIBERNATING: false, isMlbCronPaused: () => false } : new Proxy({}, { get: (_, key) => () => { throw Error(`Unexpected dependency ${id}.${String(key)}`) } })), module, module.exports)
  return module.exports
}
const realNflPolicy = load('lib/nflBrowserCapturePolicy.ts', {})
const next = { NextResponse: { json: (data, init) => Response.json(data, init) } }
const pipeline = { withPipelineHealth: (_, handler) => handler }

test('model fitting uses prior-date archives without fetching today’s Pikkit board', async () => {
  const writes = [], filters = []
  const prior = Array.from({length:900}, (_,i)=>({game_date:'2026-10-16',game_pk:1,mlb_id:i,feature_vector:{},updated_at:'2026-10-17T00:00:00Z'}))
  const admin = { from(table) {
    return { select(){return this}, lt(key,value){filters.push([table,key,value]);return this}, order(){return this},
      range(){return Promise.resolve({data:prior,error:null})}, eq(){return this}, maybeSingle(){return Promise.resolve({data:null,error:null})},
      upsert(row){writes.push(row);return Promise.resolve({error:null})} }
  } }
  const model = load('lib/marketDna.ts', {
    '@/lib/supabase/admin': {createAdminClient:()=>admin},
    '@/lib/marketDnaRanker': {trainMarketDnaRanker:(rows,date)=>{
      assert.equal(rows.length,900);assert.equal(date,'2026-10-17')
      return {version:'game-first-gbdt-v5',trainingRows:900,trainedThrough:'2026-10-16'}
    }},
  })
  const result = await model.fitMarketDnaModel('2026-10-17')
  assert.equal(result.trainedThrough,'2026-10-16')
  assert.deepEqual(filters,[['market_dna_profile_archive','game_date','2026-10-17']])
  assert.equal(writes[0].target_date,'2026-10-17')
})

test('model cron fits archives and reports missing training evidence as deferred', async () => {
  let artifact=null
  const route=load('app/api/cron/market-dna-maintenance/route.ts', {
    'next/server':next,'@/lib/pipelineHealth':pipeline,'@/lib/cron-auth':{requireCronAuth:()=>null},
    '@/lib/marketDna':{fitMarketDnaModel:async()=>artifact},
  })
  const request=new Request('https://fixture.test/api/cron/market-dna-maintenance?fitOnly=1')
  const deferred=await route.GET(request);assert.equal(deferred.status,425)
  artifact={version:'game-first-gbdt-v5',trainingRows:900,trainedThrough:'2026-10-16',validation:null}
  const fitted=await route.GET(request);assert.equal(fitted.status,200)
  assert.equal((await fitted.json()).trainingRows,900)
})

test('daily slate queues one digest and never invokes Discord directly', async () => {
  const originalFetch=globalThis.fetch,queued=[]
  let duplicate=false
  globalThis.fetch=async (url,init)=>{
    assert.match(String(url),/statsapi\.mlb\.com\/api\/v1\/schedule/)
    assert.ok(init.signal)
    return Response.json({dates:[{games:[{gameDate:'2026-10-17T23:00:00Z',teams:{away:{team:{name:'Away'},probablePitcher:{fullName:'Away Pitcher'}},home:{team:{name:'Home'}}}}]}]})
  }
  try {
    const route=load('app/api/cron/slate-drop/route.ts',{
      'next/server':next,'@/lib/pipelineHealth':pipeline,'@/lib/cron-auth':{requireCronAuth:()=>null},
      '@/lib/platform':{PLATFORM_URL:'https://fixture.test'},
      '@/lib/discord':{getDiscordConfig:async()=>({enabled:true,alert_channels:{slate:'123456789'}})},
      '@/lib/supabase/admin':{createAdminClient:()=>({rpc:async(name,args)=>{assert.equal(name,'queue_daily_slate_alert');queued.push(args);return{data:!duplicate,error:null}}})},
    })
    const first=await(await route.GET(new Request('https://fixture.test/slate'))).json()
    assert.equal(first.queued,true);assert.match(queued[0].p_payload.embeds[0].description,/Away Pitcher vs TBD/)
    duplicate=true
    const second=await(await route.GET(new Request('https://fixture.test/slate'))).json()
    assert.equal(second.alreadyQueued,true)
  } finally {globalThis.fetch=originalFetch}
})

test('slate upstream failure cannot masquerade as an empty successful schedule', async () => {
  const originalFetch=globalThis.fetch
  globalThis.fetch=async()=>new Response('',{status:503})
  try {
    const route=load('app/api/cron/slate-drop/route.ts',{
      'next/server':next,'@/lib/pipelineHealth':pipeline,'@/lib/cron-auth':{requireCronAuth:()=>null},
      '@/lib/supabase/admin':{createAdminClient:()=>({})},
      '@/lib/discord':{getDiscordConfig:async()=>({enabled:true,alert_channels:{slate:'123456789'}})},
    })
    await assert.rejects(route.GET(new Request('https://fixture.test/slate')),/HTTP 503/)
  } finally {globalThis.fetch=originalFetch}
})

test('incomplete NFL captures cannot produce a successful dispatcher status',()=>{
  const helper=load('lib/nflCaptureDispatch.ts',{})
  assert.equal(helper.nflCaptureResultStatus([{ok:true,incomplete:true}]),502)
  assert.equal(helper.nflCaptureResultStatus([{ok:false,deferred:true}]),425)
  assert.equal(helper.nflCaptureResultStatus([{ok:true}]),200)
  assert.equal(helper.nflCaptureIsIncomplete([{incomplete:true}]),true)
  assert.equal(helper.nflCaptureIsIncomplete([{incomplete:false}]),false)
})

test('NFL Pikkit accepts a flat single-game success and matches batch results by identity',async()=>{
  const originalFetch=globalThis.fetch
  let games=[{gameId:'a',gameDate:'2026-11-01',gameTime:'13:00'}]
  let payload={gameId:'a',marketCount:8},status=200
  globalThis.fetch=async()=>Response.json(payload,{status})
  try {
    const route=load('app/api/cron/poll-pikkit-nfl-picks/route.ts',{
      'next/server':next,'@/lib/pipelineHealth':pipeline,'@/lib/cron-auth':{requireBrowserbaseCronAuth:()=>null},
      '@/lib/platform':{PLATFORM_URL:'https://fixture.test'},
      '@/lib/nflPikkitSchedule':{getUpcomingNflPikkitGames:async()=>games},
      '@/lib/nflBrowserCapturePolicy':{nflBrowserDecision:()=>({due:true,slot:'day-before',attempt:0})},
      '@/lib/nflBrowserCaptureControls':{getNflBrowserScope:async(_admin,_source,game)=>({gameId:game.gameId,kickoff:Date.now()+23*3600000,observed:null}),readNflBrowserAttempts:async()=>new Map(),reserveNflBrowserAttempt:async()=>true},
      '@/lib/browserbaseRefresh':{easternKickoff:()=>new Date(Date.now()+23*3600000)},
      '@/lib/supabase/admin':{createAdminClient:()=>({from:()=>({select(){return this},in:async()=>({data:[],error:null})})})},
    })
    let response=await route.GET(new Request('https://fixture.test/poll'))
    assert.equal(response.status,200);assert.equal((await response.json()).succeeded,1)
    games=[...games,{gameId:'b',gameDate:'2026-11-01',gameTime:'16:00'}]
    payload={results:[{gameId:'b',error:'upstream failed'},{gameId:'a',marketCount:8}]};status=502
    response=await route.GET(new Request('https://fixture.test/poll'))
    const summary=await response.json()
    assert.equal(response.status,502);assert.equal(summary.succeeded,1);assert.equal(summary.failed,1)
    assert.equal(summary.results[0].gameId,'a');assert.equal(summary.results[0].ok,true)
  } finally {globalThis.fetch=originalFetch}
})

test('an unconfirmed daily slate send is not blindly retried beyond its nonce window',async()=>{
  const updates=[],recoveryCutoffs=[]
  const item={id:'fixture',provider:'discord',operation:'post_channel_message',attempts:0,max_attempts:5,payload:{channelId:'123456789',payload:{nonce:'slate-2026-10-17',embeds:[]}}}
  const admin={from(table){
    let updating=false
    const q={update(value){updates.push(value);updating=true;return this},select(){return this},eq(){return this},lt(key,value){if(table==='operational_retry_queue'&&key==='updated_at')recoveryCutoffs.push(value);return this},like(){return this},neq(){return this},lte(){return this},order(){return this},limit(){return this},
      maybeSingle:async()=>({data:{id:'fixture'},error:null}),
      then(resolve,reject){return Promise.resolve({data:!updating&&table==='operational_retry_queue'?[item]:null,error:null,count:0}).then(resolve,reject)}}
    return q
  }}
  const route=load('app/api/cron/replay-operational-retries/route.ts',{
    'next/server':next,'@/lib/pipelineHealth':pipeline,'@/lib/cron-auth':{requireCronAuth:()=>null},
    '@/lib/supabase/admin':{createAdminClient:()=>admin},
    '@/lib/discord':{postToChannelChecked:async()=>({ok:false,error:'Request failed'})},
  })
  const result=await(await route.GET(new Request('https://fixture.test/retry'))).json()
  assert.equal(result.failed,1)
  assert.equal(updates.at(-1).status,'failed')
  assert.match(updates.at(-1).last_error,/inspect Discord before manual retry/)
  assert.equal(recoveryCutoffs.length,2)
  assert.equal(recoveryCutoffs[0],recoveryCutoffs[1],'uncertain daily items cannot fall through a recovery cutoff gap')
})

test('the tracked-pick API forwards a strict spoiler boolean into the atomic transaction',async()=>{
  const flags=[]
  const route=load('app/api/posts/pick/route.ts',{
    'next/server':next,
    '@/lib/supabase/server':{createClient:async()=>({auth:{getUser:async()=>({data:{user:{id:'fixture-user'}}})}})},
    '@/lib/supabase/admin':{createAdminClient:()=>({rpc:async(name,args)=>{
      assert.equal(name,'create_tracked_pick_post');flags.push(args.p_post.is_spoiler)
      return {data:{id:'fixture-post',picksTracked:true},error:null}
    }})},
    '@slipsurge/core/mlbSchedule':{getTodaysMatchups:async()=>[{gamePk:1,status:'Preview'}],isPregame:()=>true},
    '@/lib/watchlist':{PROP_META:{}},
    '@/lib/pickGrading':{supportsMlbPick:()=>true},'@/lib/nflPickGrading':{supportsNflPick:()=>true},'@/lib/mlbCaptureWindow':{mlbCaptureOpen:()=>true},
    '@/lib/mentions':{notifyMentions:async()=>{}},'@/lib/notify':{notifyFollowers:async()=>{}},
  })
  for(const isSpoiler of [true,undefined,'true']) {
    const request=new Request('https://fixture.test/api/posts/pick',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({isSpoiler,legs:[{game_pk:'1',game_date:'2026-10-17',mlb_id:1,prop_key:'hits1',odds:-110,player_name:'Fixture'}]})})
    assert.equal((await route.POST(request)).status,200)
  }
  assert.deepEqual(flags,[true,false,false])
})

test('browser spending pause blocks all session entry points before provider or lease calls',async()=>{
  const oldKey=process.env.BROWSERBASE_API_KEY,oldProject=process.env.BROWSERBASE_PROJECT_ID
  process.env.BROWSERBASE_API_KEY='fixture';process.env.BROWSERBASE_PROJECT_ID='fixture-project'
  const requests=[],releases=[],leases=[]
  try {
    const bb=load('lib/browserbase.ts',{
      '@browserbasehq/sdk':{default:class {sessions={create:async(params)=>{requests.push(params);return{id:'fixture-session',connectUrl:'fixture-connect'}},update:async(...args)=>{releases.push(args)}}}},
      'playwright-core':{chromium:{connectOverCDP:async()=>({contexts:()=>[{pages:()=>[{}]}],close:async()=>{}})}},
      '@/lib/nbaBrowserBudget':{NbaBrowserBudgetError:class extends Error {constructor(reason){super(reason)}}},
      '@/lib/pikkitBrowserLease':{acquirePikkitBrowserLease:async()=>{leases.push(true)}},
    })
    await assert.rejects(bb.openSession(),/paused for the spending limit/)
    await assert.rejects(bb.openSession({timeoutSeconds:450}),/paused for the spending limit/)
    await assert.rejects(bb.openSession({metadata:{sport:'nba'}}),/spend-limit/)
    await assert.rejects(bb.openPikkitSession('fixture-context'),/paused for the spending limit/)
    await assert.rejects(bb.createPersistentContext(),/paused for the spending limit/)
    assert.deepEqual(requests,[]);assert.deepEqual(releases,[]);assert.deepEqual(leases,[])
    // Retain a source-level reminder while the spend pause intentionally
    // prevents exercising the original timeout and release behavior.
    const source=fs.readFileSync(new URL('../src/lib/browserbase.ts',import.meta.url),'utf8')
    assert.match(source,/AUTOMATED_SESSION_TIMEOUT_SECONDS\s*=\s*5\s*\*\s*60/)
    assert.match(source,/between 60 and 450 seconds/)
    assert.match(source,/REQUEST_RELEASE/)
  } finally {
    if(oldKey===undefined)delete process.env.BROWSERBASE_API_KEY;else process.env.BROWSERBASE_API_KEY=oldKey
    if(oldProject===undefined)delete process.env.BROWSERBASE_PROJECT_ID;else process.env.BROWSERBASE_PROJECT_ID=oldProject
  }
})

test('slate preview builds the real payload without queuing or recording a delivery run', async () => {
  const originalFetch=globalThis.fetch
  let recorded=0
  globalThis.fetch=async()=>Response.json({dates:[{games:[{gameDate:'2026-10-18T00:00:00Z',teams:{away:{team:{name:'Away'}},home:{team:{name:'Home'}}}}]}]})
  try {
    const route=load('app/api/cron/slate-drop/route.ts',{
      'next/server':next,'@/lib/pipelineHealth':{withPipelineHealth:(_,handler)=>async req=>{recorded++;return handler(req)}},
      '@/lib/cron-auth':{requireCronAuth:()=>null},'@/lib/platform':{PLATFORM_URL:'https://fixture.test'},
      '@/lib/discord':{getDiscordConfig:async()=>({enabled:true,alert_channels:{slate:'123456789'}})},
      '@/lib/supabase/admin':{createAdminClient:()=>({rpc:()=>{throw Error('preview must not queue')}})},
    })
    const body=await(await route.GET(new Request('https://fixture.test/slate?preview=1'))).json()
    assert.equal(body.preview,true);assert.equal(body.games,1);assert.match(body.payload.embeds[0].description,/Away @ Home/)
    assert.equal(recorded,0)
  } finally {globalThis.fetch=originalFetch}
})

test('admin retry restricts actions and dispatches model fit separately from archive', async () => {
  const originalFetch=globalThis.fetch,originalSecret=process.env.CRON_SECRET
  const pending=[],urls=[]
  let accountType='admin'
  process.env.CRON_SECRET='fixture-not-a-real-secret'
  globalThis.fetch=async url=>{urls.push(String(url));return Response.json({ok:true,preview:true,games:2})}
  try {
    const route=load('app/api/admin/pipeline-retry/route.ts',{
      'node:crypto':{randomUUID:()=> 'fixture-run'},
      'next/server':{...next,after:fn=>pending.push(fn)},
      '@/lib/pipelineRegistry':{TRACKED_PIPELINES:[{name:'market-dna-maintenance'},{name:'slate-drop'}]},
      '@/lib/supabase/server':{createClient:async()=>({auth:{getUser:async()=>({data:{user:{id:'fixture'}}})},from:()=>({select(){return this},eq(){return this},single:async()=>({data:{account_type:accountType}})})})},
    })
    const request=(jobName,action)=>new Request('https://fixture.test/api/admin/pipeline-retry',{method:'POST',body:JSON.stringify({jobName,action})})
    assert.equal((await route.POST(request('market-dna-maintenance','fit'))).status,202)
    await pending.shift()();assert.equal(urls.pop(),'https://fixture.test/api/cron/market-dna-maintenance?fitOnly=1')
    assert.equal((await route.POST(request('market-dna-maintenance','run'))).status,202)
    await pending.shift()();assert.equal(urls.pop(),'https://fixture.test/api/cron/market-dna-maintenance')
    const preview=await route.POST(request('slate-drop','preview'))
    assert.equal((await preview.json()).games,2);assert.equal(pending.length,0)
    assert.match(urls.pop(),/slate-drop\?preview=1$/)
    assert.equal((await route.POST(request('slate-drop','fit'))).status,400)
    accountType='member';assert.equal((await route.POST(request('slate-drop','preview'))).status,403)
  } finally {globalThis.fetch=originalFetch;if(originalSecret===undefined)delete process.env.CRON_SECRET;else process.env.CRON_SECRET=originalSecret}
})

test('NFL dispatcher excludes games lacking canonical players before assigning capture slots',async()=>{
  const originalFetch=globalThis.fetch,requested=[]
  globalThis.fetch=async url=>{requested.push(String(url));return Response.json({status:200,body:{tabs:17,markets:25,incomplete:false}})}
  try {
    const route=load('app/api/cron/poll-fanduel-nfl/route.ts',{
      'next/server':next,'@/lib/pipelineHealth':pipeline,'@/lib/cron-auth':{requireBrowserbaseCronAuth:()=>null},
      '@/lib/platform':{PLATFORM_URL:'https://fixture.test'},
      '@/lib/nflPikkitSchedule':{getUpcomingNflPikkitGames:async()=>[{gameId:'sunday'},{gameId:'next-week-unpublished'}]},
      '@/lib/nflCaptureRequest':{requestNflCapture:(url)=>globalThis.fetch(url)},
      '@/lib/nflCaptureDispatch':{nflCaptureResultStatus:()=>200,NFL_CAPTURE_REQUEST_TIMEOUT_MS:540000,NFL_CAPTURE_BATCH_SIZE:2},
      '@/lib/browserbaseRefresh':{easternKickoff:()=>new Date(Date.now()+23*3600000)},
      '@/lib/nflBrowserCapturePolicy':{nflBrowserDecision:()=>({due:true,slot:'day-before',attempt:0})},
      '@/lib/nflBrowserCaptureControls':{getNflBrowserScope:async(_admin,_source,game)=>({gameId:game.gameId,kickoff:Date.now()+23*3600000,observed:null}),readNflBrowserAttempts:async()=>new Map(),reserveNflBrowserAttempt:async()=>true},
      '@/lib/supabase/admin':{createAdminClient:()=>({from(table){return{select(){return this},in(){return this},not(field,operator,value){assert.equal(field,'board->players->0');assert.equal(operator,'is');assert.equal(value,null);return Promise.resolve({data:[{game_id:'sunday'}],error:null})},eq(){return this},gte(){return this},order(){return this},limit(){return table==='pipeline_runs'?Promise.resolve({data:[],error:null}):this},maybeSingle:async()=>({data:null,error:null})}}})},
    })
    const body=await(await route.GET(new Request('https://fixture.test/poll'))).json()
    assert.equal(body.waitingForCanonical,1);assert.equal(body.games,1);assert.equal(body.succeeded,1)
    assert.deepEqual(requested,['https://fixture.test/api/cron/scrape-fanduel-nfl?stream=1&gameId=sunday'])
  }finally{globalThis.fetch=originalFetch}
})

test('automatic NFL dispatch never launches without a confirmed reservation',async()=>{
  const originalFetch=globalThis.fetch, events=[]
  globalThis.fetch=async()=>{events.push('fetch');return Response.json({})}
  const game={gameId:'fixture',gameDate:'2026-11-08',gameTime:'13:00'}
  const controls={getNflBrowserScope:async()=>({gameId:game.gameId,kickoff:Date.now()+23*3600000,observed:Date.now()-1000}),readNflBrowserAttempts:async()=>new Map(),reserveNflBrowserAttempt:async(_admin,_source,scope)=>{events.push('reserve');assert.equal(scope.observed,null);return false}}
  const common={'next/server':next,'@/lib/pipelineHealth':pipeline,'@/lib/cron-auth':{requireBrowserbaseCronAuth:()=>null},'@/lib/platform':{PLATFORM_URL:'https://fixture.test'},'@/lib/nflPikkitSchedule':{getUpcomingNflPikkitGames:async()=>[game]},'@/lib/browserbaseRefresh':{easternKickoff:()=>new Date(Date.now()+23*3600000)},'@/lib/nflBrowserCapturePolicy':{nflBrowserDecision:()=>({due:true,slot:'day-before',attempt:0})},'@/lib/nflBrowserCaptureControls':controls}
  try {
    const pub=load('app/api/cron/poll-pikkit-nfl-picks/route.ts',{...common,'@/lib/supabase/admin':{createAdminClient:()=>({})}})
    await pub.GET(new Request('https://fixture.test/poll'))
    const book=load('app/api/cron/poll-fanduel-nfl/route.ts',{...common,'@/lib/nflCaptureRequest':{requestNflCapture:()=>globalThis.fetch()},'@/lib/nflCaptureDispatch':{nflCaptureResultStatus:()=>200,NFL_CAPTURE_REQUEST_TIMEOUT_MS:540000,NFL_CAPTURE_BATCH_SIZE:2},'@/lib/supabase/admin':{createAdminClient:()=>({from:()=>({select(){return this},in(){return this},not:async()=>({data:[{game_id:game.gameId}],error:null})})})}})
    await book.GET(new Request('https://fixture.test/poll'))
    assert.deepEqual(events,['reserve','reserve'])
  } finally { globalThis.fetch=originalFetch }
})

test('a verified NFL browser admission denial is reported as deferred without an invented session',async()=>{
  const originalFetch=globalThis.fetch
  let released=0
  const game={gameId:'fixture',gameDate:'2026-11-08',gameTime:'13:00'}
  globalThis.fetch=async()=>Response.json({error:'NFL browser capture deferred',budgetCode:'spend-limit',browserSessions:0},{status:425})
  try {
    const route=load('app/api/cron/poll-pikkit-nfl-picks/route.ts',{
      'next/server':next,'@/lib/pipelineHealth':pipeline,'@/lib/cron-auth':{requireBrowserbaseCronAuth:()=>null},
      '@/lib/platform':{PLATFORM_URL:'https://fixture.test'},'@/lib/nflPikkitSchedule':{getUpcomingNflPikkitGames:async()=>[game]},
      '@/lib/browserbaseRefresh':{easternKickoff:()=>new Date(Date.now()+23*3600000)},
      '@/lib/nflBrowserCapturePolicy':{nflBrowserDecision:()=>({due:true,slot:'day-before',attempt:0})},
      '@/lib/nflBrowserCaptureControls':{getNflBrowserScope:async()=>({gameId:game.gameId,kickoff:Date.now()+23*3600000,observed:null}),readNflBrowserAttempts:async()=>new Map(),reserveNflBrowserAttempt:async()=>({key:'fixture',fetchedAt:'fixture',reservationId:'fixture'}),releaseNflBrowserAttempt:async()=>{released++;return true}},
      '@/lib/supabase/admin':{createAdminClient:()=>({})},
    })
    const response=await route.GET(new Request('https://fixture.test/poll'))
    assert.equal(response.status,425)
    const body=await response.json()
    assert.equal(body.browserSessions,0);assert.equal(body.attempted,0);assert.equal(body.deferred,1);assert.equal(body.budgetCode,'spend-limit');assert.equal(released,1)
  } finally {globalThis.fetch=originalFetch}
})

test('an NFL sportsbook budget denial stays deferred through the streaming dispatcher',async()=>{
  const game={gameId:'fixture',gameDate:'2026-11-08',gameTime:'13:00'}
  let released=0
  const route=load('app/api/cron/poll-fanduel-nfl/route.ts',{
    'next/server':next,'@/lib/pipelineHealth':pipeline,'@/lib/cron-auth':{requireBrowserbaseCronAuth:()=>null},
    '@/lib/platform':{PLATFORM_URL:'https://fixture.test'},'@/lib/nflPikkitSchedule':{getUpcomingNflPikkitGames:async()=>[game]},
    '@/lib/browserbaseRefresh':{easternKickoff:()=>new Date(Date.now()+23*3600000)},
    '@/lib/nflBrowserCapturePolicy':{nflBrowserDecision:()=>({due:true,slot:'day-before',attempt:0})},
    '@/lib/nflBrowserCaptureControls':{getNflBrowserScope:async()=>({gameId:game.gameId,kickoff:Date.now()+23*3600000,observed:null}),readNflBrowserAttempts:async()=>new Map(),reserveNflBrowserAttempt:async()=>({key:'fixture',fetchedAt:'fixture',reservationId:'fixture'}),releaseNflBrowserAttempt:async()=>{released++;return true}},
    '@/lib/nflCaptureRequest':{requestNflCapture:async()=>Response.json({status:425,body:{error:'NFL browser capture deferred',budgetCode:'spend-limit',browserSessions:0}})},
    '@/lib/nflCaptureDispatch':{nflCaptureResultStatus:rows=>rows.some(row=>row.deferred)?425:200,NFL_CAPTURE_REQUEST_TIMEOUT_MS:540000,NFL_CAPTURE_BATCH_SIZE:2},
    '@/lib/supabase/admin':{createAdminClient:()=>({from:()=>({select(){return this},in(){return this},not:async()=>({data:[{game_id:game.gameId}],error:null})})})},
  })
  const response=await route.GET(new Request('https://fixture.test/poll'))
  assert.equal(response.status,425)
  const body=await response.json()
  assert.equal(body.deferred,1);assert.equal(body.results[0].browserSessions,0);assert.match(body.reason,/spending controls/);assert.equal(released,1)
})

test('ambiguous public capture failures retain their marker and failed cleanup is reported',async()=>{
  const originalFetch=globalThis.fetch, game={gameId:'fixture',gameDate:'2026-11-08',gameTime:'13:00'}
  let released=0, responseStatus=502
  globalThis.fetch=async()=>Response.json({error:'NFL browser capture deferred',budgetCode:'spend-limit',browserSessions:0},{status:responseStatus})
  try {
    const route=load('app/api/cron/poll-pikkit-nfl-picks/route.ts',{
      'next/server':next,'@/lib/pipelineHealth':pipeline,'@/lib/cron-auth':{requireBrowserbaseCronAuth:()=>null},
      '@/lib/platform':{PLATFORM_URL:'https://fixture.test'},'@/lib/nflPikkitSchedule':{getUpcomingNflPikkitGames:async()=>[game]},
      '@/lib/browserbaseRefresh':{easternKickoff:()=>new Date(Date.now()+23*3600000)},
      '@/lib/nflBrowserCapturePolicy':{nflBrowserDecision:()=>({due:true,slot:'day-before',attempt:0})},
      '@/lib/nflBrowserCaptureControls':{getNflBrowserScope:async()=>({gameId:game.gameId,kickoff:Date.now()+23*3600000,observed:null}),readNflBrowserAttempts:async()=>new Map(),reserveNflBrowserAttempt:async()=>({key:'fixture',fetchedAt:'fixture',reservationId:'fixture'}),releaseNflBrowserAttempt:async()=>{released++;return false}},
      '@/lib/supabase/admin':{createAdminClient:()=>({})},
    })
    const uncertain=await route.GET(new Request('https://fixture.test/poll'))
    assert.equal(uncertain.status,502);assert.equal(released,0)
    responseStatus=425
    const denied=await route.GET(new Request('https://fixture.test/poll'))
    assert.equal(denied.status,502);assert.equal((await denied.json()).releaseFailures,1);assert.equal(released,1)
  } finally {globalThis.fetch=originalFetch}
})

test('NFL context-busy denial releases only a confirmed no-create checkpoint',async()=>{
  const originalFetch=globalThis.fetch, game={gameId:'fixture',gameDate:'2026-11-08',gameTime:'13:00'}
  let released=0, reason='context-busy'
  globalThis.fetch=async()=>Response.json({error:'NFL browser capture deferred',reason,browserSessions:0},{status:423})
  try {
    const route=load('app/api/cron/poll-pikkit-nfl-picks/route.ts',{
      'next/server':next,'@/lib/pipelineHealth':pipeline,'@/lib/cron-auth':{requireBrowserbaseCronAuth:()=>null},
      '@/lib/platform':{PLATFORM_URL:'https://fixture.test'},'@/lib/nflPikkitSchedule':{getUpcomingNflPikkitGames:async()=>[game]},
      '@/lib/browserbaseRefresh':{easternKickoff:()=>new Date(Date.now()+23*3600000)},
      '@/lib/nflBrowserCapturePolicy':{nflBrowserDecision:()=>({due:true,slot:'day-before',attempt:0})},
      '@/lib/nflBrowserCaptureControls':{getNflBrowserScope:async()=>({gameId:game.gameId,kickoff:Date.now()+23*3600000,observed:null}),readNflBrowserAttempts:async()=>new Map(),reserveNflBrowserAttempt:async()=>({key:'fixture',fetchedAt:'fixture',reservationId:'fixture'}),releaseNflBrowserAttempt:async()=>{released++;return true}},
      '@/lib/supabase/admin':{createAdminClient:()=>({})},
    })
    const busy=await route.GET(new Request('https://fixture.test/poll'))
    assert.equal(busy.status,425);assert.equal((await busy.json()).reason,'context-busy');assert.equal(released,1)
    reason='unknown'
    const unknown=await route.GET(new Request('https://fixture.test/poll'))
    assert.equal(unknown.status,502);assert.equal(released,1)
  } finally {globalThis.fetch=originalFetch}
})

test('a later uncertain reservation does not discard an earlier confirmed NFL dispatch',async()=>{
  const originalFetch=globalThis.fetch, events=[]
  const games=['a','b'].map(gameId=>({gameId,gameDate:'2026-11-08',gameTime:'13:00'}))
  const controls={getNflBrowserScope:async(_admin,_source,game)=>({gameId:game.gameId,kickoff:Date.now()+23*3600000,observed:null}),readNflBrowserAttempts:async()=>new Map(),reserveNflBrowserAttempt:async(_admin,_source,scope)=>{events.push(`reserve:${scope.gameId}`);if(scope.gameId==='b')throw Error('unknown');return true}}
  globalThis.fetch=async url=>{events.push(`fetch:${String(url)}`);return Response.json({gameId:'a',marketCount:1})}
  const common={'next/server':next,'@/lib/pipelineHealth':pipeline,'@/lib/cron-auth':{requireBrowserbaseCronAuth:()=>null},'@/lib/platform':{PLATFORM_URL:'https://fixture.test'},'@/lib/nflPikkitSchedule':{getUpcomingNflPikkitGames:async()=>games},'@/lib/browserbaseRefresh':{easternKickoff:()=>new Date(Date.now()+23*3600000)},'@/lib/nflBrowserCapturePolicy':{nflBrowserDecision:()=>({due:true,slot:'day-before',attempt:0})},'@/lib/nflBrowserCaptureControls':controls}
  try {
    const pub=load('app/api/cron/poll-pikkit-nfl-picks/route.ts',{...common,'@/lib/supabase/admin':{createAdminClient:()=>({})}})
    const result=await pub.GET(new Request('https://fixture.test/poll'))
    assert.equal(result.status,502);assert.equal((await result.json()).reservationFailures,1)
    assert.deepEqual(events.slice(0,2),['reserve:a','reserve:b']);assert.match(events[2],/gameIds=a$/);assert.equal(events.length,3)
    events.length=0
    const book=load('app/api/cron/poll-fanduel-nfl/route.ts',{...common,'@/lib/nflCaptureRequest':{requestNflCapture:async url=>{events.push(`fetch:${url}`);return Response.json({status:200,body:{incomplete:false}})}},'@/lib/nflCaptureDispatch':{nflCaptureResultStatus:()=>200,NFL_CAPTURE_REQUEST_TIMEOUT_MS:540000,NFL_CAPTURE_BATCH_SIZE:2},'@/lib/supabase/admin':{createAdminClient:()=>({from:()=>({select(){return this},in(){return this},not:async()=>({data:games.map(game=>({game_id:game.gameId})),error:null})})})}})
    const bookResult=await book.GET(new Request('https://fixture.test/poll'))
    assert.equal(bookResult.status,502);assert.equal((await bookResult.json()).reservationFailures,1)
    assert.deepEqual(events.slice(0,2),['reserve:a','reserve:b']);assert.match(events[2],/gameId=a$/);assert.equal(events.length,3)
  } finally {globalThis.fetch=originalFetch}
})

test('a truncated NFL public batch reserves only the first four games and leaves the fifth for the next wake-up',async()=>{
  const originalFetch=globalThis.fetch, reserved=[], requests=[]
  const kickoff=Date.now()+23*3600000
  const games=['a','b','c','d','e'].map(gameId=>({gameId,gameDate:'2026-11-08',gameTime:'13:00'}))
  const controls={
    getNflBrowserScope:async(_admin,_source,game)=>({gameId:game.gameId,kickoff,observed:null}),
    readNflBrowserAttempts:async()=>new Map(reserved.map(gameId=>[`${gameId}:day-before`,[{attempt:0,at:Date.now()-1000}]])),
    reserveNflBrowserAttempt:async(_admin,_source,scope)=>{reserved.push(scope.gameId);return true},
  }
  globalThis.fetch=async url=>{
    requests.push(String(url))
    return requests.length===1
      ? Response.json({results:[{gameId:'a',marketCount:1},{gameId:'b',marketCount:1}]},{status:502})
      : Response.json({gameId:'e',marketCount:1})
  }
  try {
    const route=load('app/api/cron/poll-pikkit-nfl-picks/route.ts',{
      'next/server':next,'@/lib/pipelineHealth':pipeline,'@/lib/cron-auth':{requireBrowserbaseCronAuth:()=>null},
      '@/lib/platform':{PLATFORM_URL:'https://fixture.test'},'@/lib/nflPikkitSchedule':{getUpcomingNflPikkitGames:async()=>games},
      '@/lib/browserbaseRefresh':{easternKickoff:()=>new Date(kickoff)},
      '@/lib/nflBrowserCapturePolicy':{nflBrowserDecision:(_kickoff,_observed,attempts)=>({due:attempts.length===0,slot:'day-before',attempt:0})},
      '@/lib/nflBrowserCaptureControls':controls,'@/lib/supabase/admin':{createAdminClient:()=>({})},
    })
    const first=await route.GET(new Request('https://fixture.test/poll'))
    assert.equal(first.status,502);assert.deepEqual(reserved,['a','b','c','d']);assert.match(requests[0],/gameIds=a%2Cb%2Cc%2Cd$/)
    const second=await route.GET(new Request('https://fixture.test/poll'))
    assert.equal(second.status,200);assert.deepEqual(reserved,['a','b','c','d','e']);assert.match(requests[1],/gameIds=e$/)
  } finally {globalThis.fetch=originalFetch}
})


test('repaired immutable captures are cached by exact timestamp while current parser boards skip raw reads',async()=>{
 let rawReads=0,version=0
 const memo=new Map()
 const board={players:[],...(version?{fanduelParserVersion:version}:{})}
 const admin={from(){let columns='';return{select(value){columns=value;return this},eq(key,value){if(columns.includes('raw_tabs')&&key==='captured_at')assert.equal(value,'2026-10-18T05:00:00Z');return this},lte(){return this},order(){return this},limit(){return this},abortSignal(){return this},maybeSingle:async()=>{
 if(columns.includes('raw_tabs')){rawReads++;return{data:{board,raw_tabs:[{sections:{}}]},error:null}}
 return{data:{board:version?{...board,fanduelParserVersion:version}:board,captured_at:'2026-10-18T05:00:00Z'},error:null}
 }}}}
 const loader=load('lib/nflFanduel.ts',{
  'server-only':{},'@/lib/supabase/admin':{},'./supabase/admin':{createAdminClient:()=>admin},
  'next/cache':{unstable_cache:fn=>(...args)=>{const key=JSON.stringify(args);if(!memo.has(key))memo.set(key,fn(...args));return memo.get(key)}},
  './scrapers/nflFanduelMarkets':{parseNflFanduel:()=>({board:{...board,fanduelParserVersion:2}})},
 })
 assert.equal((await loader.loadNflFanduel('game')).fanduelParserVersion,2)
 await loader.loadNflFanduel('game');assert.equal(rawReads,1)
 version=2;await loader.loadNflFanduel('game');assert.equal(rawReads,1)
})
