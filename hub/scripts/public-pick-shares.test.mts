import assert from 'node:assert/strict'
import test from 'node:test'
import { publicPickShares, publicPickMarketResearch, publicMarketActivityChange, packPublicMarketActivity, publicMarketActivityRows, publicShareChange, shareDirectionMatches, oddsResearchMatches, compareOddsResearch, EMPTY_ODDS_RESEARCH_FILTERS, type PublicPickFrame } from '../src/lib/publicPickShares'

const oldAt='2026-12-02T10:00:00Z', at='2026-12-02T16:00:00Z', tip=Date.parse('2026-12-02T19:00:00Z')
const row=(player:string,team:string|null,market:string,picks:number,time=oldAt)=>({player,team,market,picks,at:time})
const frame=(time:string,rows:PublicPickFrame['rows']):PublicPickFrame=>({game:'game',at:time,rows,complete:true})
const opening=frame(oldAt,[row('a','A','points',20),row('unpriced','A','points',80),row('b','B','points',100),row('a','A','assists',80)])
const current=frame(at,[row('a','A','points',40,at),row('unpriced','A','points',360,at),row('b','B','points',100,at),row('a','A','assists',40,at)])
const view=(frames:PublicPickFrame[])=>publicPickShares(frames,'points',{game:'game',end:tip,asOf:tip-1})

test('player market activity retains observed selected totals and other category gains/losses',()=>{
 const result=publicPickMarketResearch([opening,current],'points',{game:'game',end:tip,asOf:tip-1}).get('a')!
 assert.deepEqual(result.current.picks,{count:40,at})
 const points=result.markets.find(row=>row[0]==='points')!,assists=result.markets.find(row=>row[0]==='assists')!
 assert.equal(points[1],40);assert.equal(points[2],.5);assert.equal(points[3],.2)
 assert.equal(assists[1],40);assert.equal(assists[2],.5);assert.equal(assists[3],.8)
 assert.ok(Math.abs(publicMarketActivityChange(points)!-30)<1e-8);assert.ok(Math.abs(publicMarketActivityChange(assists)!+30)<1e-8)
 assert.equal(publicMarketActivityChange(points,'opening','team'),-10,'category gains can lose team share')
 assert.deepEqual(points[9],[.1,.2,.2,at,oldAt,oldAt])
 assert.equal(publicMarketActivityChange(assists,'opening','team'),0,'each category has its own team denominator')
 assert.equal(result.markets.length,2,'other players never become this player’s categories')
})
test('compact market activity preserves exact shares, counts, flags and original observation strings',()=>{
 const series=publicPickMarketResearch([opening,current],'points',{game:'game',end:tip,asOf:tip-1}).get('a')!
 const packed=JSON.parse(JSON.stringify(packPublicMarketActivity(series)))
 assert.deepEqual(publicMarketActivityRows(packed),series.markets);assert.equal(packed.markets,undefined);assert.equal(packed.marketTimes.length,2)
 assert.equal(packed.current.picks.count,40)
 const legacy={...packed,marketRows:packed.marketRows.map((row:unknown[])=>row.slice(0,9))}
 assert.equal(publicMarketActivityChange(publicMarketActivityRows(legacy)[0],'opening','team'),null,'old payloads cannot invent team shares')
 assert.ok(JSON.stringify(packed).length<JSON.stringify(series).length)
})
test('zero recorded totals remain zero while unknown percentages and duplicate counts stay unavailable',()=>{
 const empty=frame(at,[row('a','A','points',0,at),row('a','A','assists',0,at)])
 const result=publicPickMarketResearch([empty],'points',{game:'game',end:tip,asOf:tip-1}).get('a')!
 assert.equal(result.current.picks?.count,0);assert.equal(result.current.category,null);assert.equal(result.markets[0][1],0);assert.equal(result.markets[0][2],null)
 const duplicate=publicPickMarketResearch([{...empty,rows:[...empty.rows,row('a','A','points',9,at)]}],'points',{game:'game',end:tip,asOf:tip-1}).get('a')!
 assert.equal(duplicate.current.picks,null);assert.ok(!duplicate.markets.some(row=>row[0]==='points'))
})
test('other market activity observes the same game, phase, time and mix-change rules',()=>{
 const late=frame(new Date(tip).toISOString(),[row('a','A','blocks',1000,new Date(tip).toISOString())])
 const result=publicPickMarketResearch([opening,current,late],'points',{game:'game',end:tip,asOf:tip+1}).get('a')!
 assert.ok(!result.markets.some(row=>row[0]==='blocks'))
 const one=publicPickMarketResearch([current],'points',{game:'game',end:tip,asOf:tip-1}).get('a')!
 assert.equal(publicMarketActivityChange(one.markets[0]),null)
 assert.equal(publicMarketActivityChange(one.markets[0],'opening','team'),null)
 assert.equal(publicPickMarketResearch([opening,current],'points',{game:'game',start:tip,end:Infinity,asOf:tip+1}).size,0)
 const expanded={...current,rows:[...current.rows,row('a','A','blocks',20,at)]}
 const changed=publicPickMarketResearch([opening,expanded],'points',{game:'game',end:tip,asOf:tip-1}).get('a')!
 assert.equal(changed.markets.find(row=>row[0]==='points')![8]&1,1)
})

test('team and category share have different full-source denominators; increasing counts can lose team share',()=>{
  const series=view([opening,current]).get('a')!
  const unchanged=structuredClone(series);unchanged.current.category!.value=unchanged.opening!.category!.value+1e-10
  assert.equal(publicShareChange(unchanged,'category'),0)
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
test('category movement follows recorded percentages even when the mix changes; original times remain',()=>{
  const coverage=view([opening,frame(at,[...current.rows,row('a','A','rebounds',200,at)])]).get('a')!
  assert.equal(publicShareChange(coverage,'category'),(40/280-20/100)*100);assert.equal(publicShareChange(coverage,'team'),-10)
  assert.notEqual(coverage.opening!.category!.coverage,coverage.current.category!.coverage)
  const teammate=view([opening,frame(at,[row('a','A','points',20),row('unpriced','A','points',180,at),row('a','A','assists',80)])]).get('a')!
  assert.equal(publicShareChange(teammate,'team'),-10);assert.equal(teammate.current.team?.at,at)
})

test('LeBron 7/83 -> 254/3157 (8.4% -> 8.0%) is a category loss and cannot disappear from every direction',()=>{
  const before=frame(oldAt,[row('237','PHI','threes',7),row('237','PHI','points',76)])
  const after=frame(at,[row('237','PHI','threes',254,at),row('237','PHI','points',2872,at),row('237','PHI','steals',31,at)])
  const series=publicPickShares([before,after],'threes',{game:'game',end:tip,asOf:tip-1}).get('237')!
  assert.equal((series.opening!.category!.value*100).toFixed(1),'8.4');assert.equal((series.current.category!.value*100).toFixed(1),'8.0')
  const delta=publicShareChange(series,'category');assert.equal(delta!.toFixed(2),'-0.39')
  assert.deepEqual((['gain','loss','flat','unavailable'] as const).filter(direction=>shareDirectionMatches(delta,direction)),['loss'])
  const metrics={name:'LeBron',movementGain:0,movementLoss:0,team:0,category:delta}
  assert.ok(compareOddsResearch(metrics,{...metrics,name:'Other',category:.2},'category_loss')<0)
  assert.equal(oddsResearchMatches({movement:0,team:0,category:delta},{...EMPTY_ODDS_RESEARCH_FILTERS,category:'loss'}),true)
})

test('direction filters partition observed movement; unavailable is explicit and never becomes unchanged',()=>{
  for(const value of [-2,0,2,null,NaN]){
    const directions=(['gain','loss','flat','unavailable'] as const).filter(direction=>shareDirectionMatches(value,direction))
    assert.equal(directions.length,1);assert.equal(directions[0],value==null||!Number.isFinite(value)?'unavailable':value===0?'flat':value<0?'loss':'gain')
  }
  const series=view([opening,current]).get('a')!
  for(const invalid of ['invalid',series.current.category!.at,'2099-01-01T00:00:00Z']){
    const changed=structuredClone(series);changed.opening!.category!.at=invalid;assert.equal(publicShareChange(changed,'category'),null)
  }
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
