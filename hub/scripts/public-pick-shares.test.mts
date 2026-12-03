import assert from 'node:assert/strict'
import test from 'node:test'
import { publicPickShares, publicShareChange, oddsResearchMatches, compareOddsResearch, EMPTY_ODDS_RESEARCH_FILTERS, type PublicPickFrame } from '../src/lib/publicPickShares'

const oldAt='2026-12-02T10:00:00Z', at='2026-12-02T16:00:00Z', tip=Date.parse('2026-12-02T19:00:00Z')
const row=(player:string,team:string|null,market:string,picks:number,time=oldAt)=>({player,team,market,picks,at:time})
const frame=(time:string,rows:PublicPickFrame['rows']):PublicPickFrame=>({game:'game',at:time,rows,complete:true})
const opening=frame(oldAt,[row('a','A','points',20),row('unpriced','A','points',80),row('b','B','points',100),row('a','A','assists',80)])
const current=frame(at,[row('a','A','points',40,at),row('unpriced','A','points',360,at),row('b','B','points',100,at),row('a','A','assists',40,at)])
const view=(frames:PublicPickFrame[])=>publicPickShares(frames,'points',{game:'game',end:tip,asOf:tip-1})

test('team and category share have different full-source denominators; increasing counts can lose team share',()=>{
  const series=view([opening,current]).get('a')!
  assert.equal(series.opening?.team?.value,.2);assert.equal(series.current.team?.value,.1)
  assert.equal(series.opening?.category?.value,.2);assert.equal(series.current.category?.value,.5)
  assert.equal(publicShareChange(series,'team'),-10);assert.equal(publicShareChange(series,'category'),30)
  assert.equal(series.current.team?.total,400);assert.equal(series.current.team?.pool,2)
})
test('pregame and Live phases cannot share captures, and earliest kickoff wins',()=>{
  assert.equal(view([{...current,at:new Date(tip).toISOString()}]).size,0)
  assert.equal(publicPickShares([opening,current],'points',{game:'game',start:tip,end:Infinity,asOf:tip+1}).size,0)
  assert.equal(publicPickShares([opening,current],'points',{game:'other',end:tip,asOf:tip}).size,0)
  assert.equal(publicPickShares([current],'points',{game:'game',end:Date.parse(oldAt),asOf:tip}).size,0)
})
test('one capture, missing player, zero denominator and incomplete captures stay unavailable',()=>{
  const series=view([current]).get('a')!;assert.equal(series.opening,null);assert.equal(publicShareChange(series,'team'),null)
  assert.equal(view([opening,current]).get('absent'),undefined)
  assert.equal(view([frame(oldAt,[row('a','A','points',0)])]).get('a')?.current.team,null)
  assert.equal(view([{...current,complete:false}]).size,0)
})
test('a failed opening read never relabels an earlier capture as opening',()=>{
  const series=view([{...opening,opening:false},{...current,opening:false}]).get('a')!
  assert.equal(series.opening,null);assert.equal(series.previous?.team?.value,.2)
})
test('opening uses the first recorded usable denominator, never an all-zero capture',()=>{
  const empty=frame('2026-12-02T08:00:00Z',opening.rows.map(row=>({...row,picks:0,at:'2026-12-02T08:00:00Z'})))
  const series=view([{...empty,opening:true},{...opening,opening:true},{...current,opening:false}]).get('a')!
  assert.equal(series.opening?.team?.at,oldAt);assert.equal(series.opening?.category?.at,oldAt)
  assert.equal(publicShareChange(series,'team'),-10);assert.equal(publicShareChange(series,'category'),30)
})
test('ambiguous counts or unknown teams cannot silently shrink a denominator',()=>{
  const duplicate=view([frame(at,[...current.rows,row('unpriced','A','points',10,at)])]).get('a')!
  assert.equal(duplicate.current.team,null)
  assert.equal(view([frame(at,[...current.rows,row('unknown',null,'points',10,at)])]).get('a')?.current.team,null)
  const bad=view([frame(at,[...current.rows,row('unpriced','A','points',-1,at)])]).get('a')!
  assert.equal(bad.current.team,null)
})
test('category coverage changes do not masquerade as public decline; teammate updates retain their source time',()=>{
  const coverage=view([opening,frame(at,[...current.rows,row('a','A','rebounds',200,at)])]).get('a')!
  assert.equal(publicShareChange(coverage,'category'),null);assert.equal(publicShareChange(coverage,'team'),-10)
  const teammate=view([opening,frame(at,[row('a','A','points',20),row('unpriced','A','points',180,at),row('a','A','assists',80)])]).get('a')!
  assert.equal(publicShareChange(teammate,'team'),-10);assert.equal(teammate.current.team?.at,at)
})
test('movement/share filters compose with AND, and primary/secondary sorts are independent',()=>{
  const filters={...EMPTY_ODDS_RESEARCH_FILTERS,movement:'loss' as const,team:'loss' as const,category:'gain' as const}
  assert.equal(oddsResearchMatches({movement:-3,team:-10,category:30},filters),true)
  assert.equal(oddsResearchMatches({movement:3,team:-10,category:30},filters),false)
  assert.equal(oddsResearchMatches({movement:-3,team:null,category:30},filters),false)
  const a={name:'A',movementGain:0,movementLoss:-3,team:-2,category:2},b={...a,name:'B',team:-5}
  assert.ok(compareOddsResearch(a,b,'lengthened','team_loss')>0)
  assert.ok(compareOddsResearch({...a,movementLoss:-10},b,'lengthened','team_loss')<0)
  assert.ok(compareOddsResearch({...a,team:null},b,'team_loss')>0)
  assert.ok(compareOddsResearch({...a,team:(.2-.1)*100,movementLoss:-2},{...b,team:(.7-.6)*100,movementLoss:-8},'team_loss','lengthened')>0)
})
