import assert from 'node:assert/strict'
import test from 'node:test'
import {nflPublicBrowserDecision as decide,nflPublicBrowserSlot,nflBrowserReservationKey,nflBrowserDecision} from '../src/lib/nflBrowserCapturePolicy'
const hour=3600000,tip=Date.parse('2026-12-04T01:15:00Z')
test('public picks become due each real hour through kickoff, without replaying missed hours',()=>{
 for(const remaining of [24,18,8,3,2,1,.1]){
  const now=tip-remaining*hour,decision=decide(tip,now-hour,[],now)
  assert.equal(decision.due,true);assert.equal(decision.slot,nflPublicBrowserSlot(now))
  assert.equal(decide(tip,now,[],now+1).due,false)
 }
 assert.equal(decide(tip,null,[],tip).due,false)
 assert.equal(decide(tip,null,[],tip-24*hour-1).due,false)
 assert.equal(decide(tip,tip+1,[],tip-hour).reason,'invalid-observation')
})
test('one bounded retry stays in the same hour; uncertain and malformed claims fail closed',()=>{
 const now=Date.parse('2026-12-03T17:05:00Z'),claims=[{attempt:0 as const,at:now}]
 assert.equal(decide(tip,null,claims,now+14*60000).due,false)
 assert.equal(decide(tip,null,claims,now+15*60000).attempt,1)
 assert.equal(decide(tip,null,[...claims,{attempt:1,at:now+15*60000}],now+20*60000).due,false)
 assert.equal(decide(tip,null,[{attempt:1,at:now}],now).reason,'invalid-attempts')
 assert.equal(decide(tip,null,[{attempt:0,at:now+1}],now).reason,'invalid-attempts')
 assert.throws(()=>nflBrowserReservationKey('fanduel','game',nflPublicBrowserSlot(now),0))
 assert.equal(nflBrowserDecision(tip,tip-23*hour,[],tip-8*hour).due,false,'FanDuel checkpoint cadence stays unchanged')
})
