import assert from 'node:assert/strict'
import test from 'node:test'
import { latestInteractionReceipts, normalizeInteractionReceipt } from './beui-browser-receipts.mts'

test('legacy nested interaction receipts retain observed viewport, steps and named-dialog geometry',()=>{
  const input={id:'player',at:'2026-12-12T02:20:00Z',steps:['Open player','Escape returns focus'],screenshot:'player.jpg',state:{url:'/the-paint?player=900110',theme:'light',width:390,height:844,overflow:false,focus:'Player research',dialogs:[{label:'Player research',width:390,scrollWidth:390}]}}
  const before=structuredClone(input),result=normalizeInteractionReceipt(input)
  assert.deepEqual(input,before,'normalization does not mutate captured evidence')
  assert.equal(result.capturedAt,input.at)
  assert.equal(result.sourceSchema,'nested')
  assert.deepEqual(result.steps,input.steps)
  assert.equal(result.state.width,390)
  assert.equal(result.state.overflow,false)
  assert.equal(result.state.dialogs?.[0].label,'Player research')
  assert.equal(result.state.dialogs?.[0].scrollWidth,390)
  assert.equal(result.build,undefined,'an old receipt never acquires an invented build')
})

test('flat release receipts normalize actual names, capture time, build and corrected desktop dimensions',()=>{
  const result=normalizeInteractionReceipt({id:'creator',capturedAt:'2026-12-12T03:16:38Z',at:'2026-12-12T02:20:00Z',build:'4187',steps:['Open Share research','Choose nested destination'],screenshot:'creator.jpg',url:'/creators/studio?section=content',theme:'light',width:1280,height:720,overflow:false,focus:'NFL Game Day',dialogs:[{name:'Share research',x:0,y:0,width:1280,height:720}]})
  assert.equal(result.capturedAt,'2026-12-12T03:16:38Z')
  assert.equal(result.build,'4187')
  assert.equal(result.sourceSchema,'flat')
  assert.equal(result.state.width,1280)
  assert.equal(result.state.height,720)
  assert.equal(result.state.focus,'NFL Game Day')
  assert.deepEqual(result.state.dialogs?.[0],{label:'Share research',x:0,y:0,width:1280,height:720,scrollWidth:undefined})
})

test('latest ID selection replaces stale390px helper captures with corrected1280px evidence across schemas',()=>{
  const corrected={id:'creator',capturedAt:'2026-12-12T03:16:38Z',width:1280,height:720,theme:'light',build:'4187',dialogs:[{name:'Share research',width:1280}],steps:['Inspect actual desktop']}
  const results=latestInteractionReceipts([corrected,{id:'creator',at:'2026-12-12T02:20:00Z',state:{width:390,theme:'light',dialogs:[]}},{id:'creator',capturedAt:'2026-12-12T03:16:26Z',width:390,theme:'light',dialogs:[]},{id:'other',capturedAt:'2026-12-12T03:16:40Z',width:390,theme:'dark',dialogs:[]}])
  assert.equal(results.length,2)
  assert.equal(results.find(receipt=>receipt.id==='creator')?.state.width,1280)
  assert.deepEqual(results.find(receipt=>receipt.id==='creator')?.steps,['Inspect actual desktop'])
  const tied=latestInteractionReceipts([corrected,{...corrected,focus:'Later file evidence'}])
  assert.equal(tied[0].state.focus,'Later file evidence')
})

test('missing observations stay unknown and malformed evidence fails clearly',()=>{
  const unknown=normalizeInteractionReceipt({id:'unmeasured'})
  assert.equal(unknown.state.dialogs,undefined,'missing is not promoted to a measured closed-dialog state')
  assert.equal(unknown.state.width,undefined)
  assert.equal(unknown.state.overflow,undefined)
  assert.equal(unknown.capturedAt,undefined)
  assert.deepEqual(normalizeInteractionReceipt({id:'closed',dialogs:[]}).state.dialogs,[])
  assert.throws(()=>normalizeInteractionReceipt({steps:['No ID']}),/stable state ID/)
  assert.throws(()=>normalizeInteractionReceipt({id:'bad',dialogs:'closed'}),/dialogs must be an array/)
})
