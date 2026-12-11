import assert from 'node:assert/strict'
import test from 'node:test'
import { claudeTurn, runVoltAgent, type VoltAgentState } from '../src/lib/volt/claude.ts'
import { voltCustomerId } from '../src/lib/volt/identity.ts'

const state = (): VoltAgentState => ({ answer: '', sources: [], meter: { input_tokens: 0, output_tokens: 0, cost_usd: 0, tool_calls: 0, usage_uncertain: false } })
const signal = () => new AbortController().signal
test('insufficient usage stops before reserving credits or sending a provider request', async () => {
  let reserved=0, sent=0
  const s=state()
  await assert.rejects(claudeTurn({key:'test',system:'test',messages:[],tools:[],signal:signal(),state:s,emit:()=>{},spend:{maxUsd:.000001,beforeCall:async()=>{reserved++}},fetcher:(async()=>{sent++;throw Error('must not send')}) as typeof fetch}),/needs more usage/)
  assert.equal(sent,0);assert.equal(reserved,0);assert.equal(s.meter.usage_uncertain,false)
})
test('member attribution is sent on the provider request with a durable reservation first', async()=>{
  const order:string[]=[],customer={userId:voltCustomerId('private-user-id'),profileId:'uprof_verified123'}
  await claudeTurn({key:'test',system:'test',messages:[],tools:[],signal:signal(),state:state(),emit:()=>{},customer,spend:{maxUsd:1,beforeCall:async()=>{order.push('reserve')}},fetcher:(async(_url,init)=>{
    order.push('send');assert.equal(new Headers(init?.headers).get('anthropic-user-profile-id'),customer.profileId)
    const body=JSON.parse(String(init?.body));assert.equal(body.metadata.user_id,customer.userId);assert.doesNotMatch(JSON.stringify(body),/private-user-id/)
    return new Response([{type:'message_start',message:{usage:{input_tokens:10}}},{type:'message_delta',usage:{output_tokens:0},delta:{stop_reason:'end_turn'}},{type:'message_stop'}].map(e=>'data: '+JSON.stringify(e)+'\n\n').join(''))
  }) as typeof fetch})
  assert.deepEqual(order,['reserve','send'])
})
test('native board presentation bypasses profile creation, wallet reservations and the provider',async()=>{
 const s=state(),events:unknown[]=[]
 await runVoltAgent({key:'unused',prompt:'Show the moneyline',action:'game_markets',context:{sport:'nba',date:'2026-12-10',game:'123'},history:[],tools:[],signal:signal(),state:s,emit:e=>events.push(e),beforeModel:async()=>{throw Error('profile must not be created')},spend:{maxUsd:0,beforeCall:async()=>{throw Error('no wallet reservation')}},fetcher:(async()=>{throw Error('no provider')}) as typeof fetch,execute:async(name)=>name==='get_slate'?{data:{exact:true,games:[{id:'123',away:'NYK',home:'CHA'}]}}:{data:{},source:{id:'real',title:'Game',sport:'nba',href:'/the-paint?game=123',observedAt:null,note:''}}})
 assert.equal(s.meter.cost_usd,0);assert.equal(s.meter.model,'none');assert.equal(s.sources.length,1);assert.ok(events.some(e=>(e as {label?:string}).label==='Reading SlipSurge'))
})
