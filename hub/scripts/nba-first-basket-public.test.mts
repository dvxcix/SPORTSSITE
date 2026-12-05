import assert from 'node:assert/strict'
import test from 'node:test'
import { nbaFirstBasketPublic } from '../src/lib/nbaFirstBasketPublic'
import { firstBasketGroups } from '../src/lib/nbaFirstBasketBoard'
import { publicShareChange, EMPTY_ODDS_RESEARCH_FILTERS } from '../src/lib/publicPickShares'
import type { NbaPublicView } from '../src/lib/nbaPublicHistory'
import type { NbaPublicRow } from '../src/lib/nbaPublic'
import type { FirstBasketRow } from '../src/lib/nbaFirstBasketOdds'
import type { FirstBasketSort } from '../src/lib/nbaFirstBasketBoard'

const old='2026-12-04T17:00:00Z',at='2026-12-04T18:00:00Z',tip=Date.parse('2026-12-04T19:00:00Z')
const players=[{id:1,team:{id:7}},{id:2,team:{id:7}},{id:3,team:{id:8}}]
const row=(playerId:number,market:NbaPublicRow['market'],picks:number,capturedAt=at):NbaPublicRow=>({playerId,market,picks,capturedAt})
const frame=(rows:NbaPublicRow[],time=at):NbaPublicView=>({captured_at:time,snapshot:{gameId:9,capturedAt:time,complete:true,normalizationVersion:'nba-public-v5',coverage:{},markets:[...new Set(rows.map(r=>r.market))],rows}})
const opening={...frame([row(1,'first_field_goal',20,old),row(2,'first_field_goal',80,old),row(1,'points',80,old),row(1,'first_basket_including_ft',20,old)],old),opening:true}
const current=frame([row(1,'first_field_goal',40),row(2,'first_field_goal',360),row(3,'first_field_goal',100),row(1,'points',40),row(1,'first_basket_including_ft',120)])
const read=(frames=[opening,current],roster=players,mode:'pregame'|'live'='pregame',now=tip-1)=>nbaFirstBasketPublic(frames,roster,9,mode,tip,now)

test('FG and including-FT public counts remain exact and separate; team pool includes unpriced teammates',()=>{
 const data=read(),fg=data.first_field_goal['1'],ft=data.first_score['1']
 assert.equal(fg.picks,40);assert.equal(ft.picks,120);assert.equal(fg.at,at)
 assert.equal(fg.shares!.current.team!.value,.1);assert.equal(fg.shares!.current.team!.total,400)
 assert.equal(fg.shares!.current.category!.value,.2);assert.equal(fg.shares!.current.category!.total,200)
 assert.equal(publicShareChange(fg.shares,'team'),-10)
 assert.equal(data.team_first_score,undefined);assert.equal(data.first_score_dunk,undefined)
 const ambiguous=read([frame([row(1,'first_basket',999)])])
 assert.deepEqual(ambiguous.first_score,{});assert.deepEqual(ambiguous.first_field_goal,{})
})
test('counts use original public time; one observation cannot invent opening movement',()=>{
 const carried=frame([row(1,'first_field_goal',0,old),row(2,'first_field_goal',10,old)])
 const data=read([carried]).first_field_goal['1']
 assert.equal(data.picks,0);assert.equal(data.at,old);assert.equal(data.shares!.current.team!.value,0)
 assert.equal(data.shares!.opening,null);assert.equal(publicShareChange(data.shares,'team'),null)
 const noRoster=read([current],[]).first_field_goal['1']
 assert.equal(noRoster.picks,40);assert.equal(noRoster.shares!.current.team,null);assert.equal(noRoster.shares!.current.category!.value,.2)
})
test('phase, game, future, incomplete, normalization and duplicate guards never zero-fill missing activity',()=>{
 assert.deepEqual(read([{...current,snapshot:{...current.snapshot,gameId:10}}]),{})
 assert.deepEqual(read([{...current,snapshot:{...current.snapshot,complete:false}}]),{})
 const live=frame([row(1,'first_field_goal',5,'2026-12-04T19:01:00Z')],'2026-12-04T19:01:00Z')
 assert.equal(read([opening,current,live]).first_field_goal['1'].picks,40)
 assert.equal(read([opening,current,live],players,'live',tip+120000).first_field_goal['1'].picks,5)
 assert.deepEqual(read([current],players,'live',tip+120000),{})
 assert.deepEqual(read([live]),{})
 for(const bad of [row(1,'first_field_goal',-1),row(1,'first_field_goal',1.2),{...row(1,'first_field_goal',30),normalizationVersion:'legacy'},row(1,'first_field_goal',30,'2026-12-04T18:01:00Z')]){
  assert.equal(read([frame([bad])]).first_field_goal['1'].picks,null)
 }
 assert.equal(read([frame([row(1,'first_field_goal',1),row(1,'first_field_goal',-1)])]).first_field_goal['1'].picks,null)
 assert.equal(read([current]).first_field_goal['999'],undefined)
})

const quote=(id:number,change:number|null,market='first_field_goal',vendor='betmgm'):FirstBasketRow=>({
 game:{id:9,date:'2026-12-04',season:2026,status:'Scheduled',datetime:new Date(tip).toISOString(),period:0,home_team:{id:7,abbreviation:'AAA',full_name:'Alpha',name:'Alpha'},visitor_team:{id:8,abbreviation:'BBB',full_name:'Beta',name:'Beta'},home_team_score:0,visitor_team_score:0},
 player:{id,first_name:'Player',last_name:String(id),position:'G',headshot:null,team:{id:id===3?8:7,abbreviation:'AAA',name:'Alpha',full_name:'Alpha'}},
 offer:{id,game_id:9,player_id:id,vendor,prop_type:market,line_value:'0.5',market:{type:'over_under',over_odds:500+id*100},updated_at:at},
 movement:{change,previousChange:change==null?null:-change,previousOdds:600,previousAt:old} as FirstBasketRow['movement'],
})
const quotes=[quote(1,-2),quote(2,-2),quote(3,3),quote(4,null)]
const options={game:'all',team:'all',market:'all',books:['betmgm'],query:'',basis:'opening' as 'opening'|'previous',direction:'all',minimum:0,sort:'movement' as FirstBasketSort,shares:{...EMPTY_ODDS_RESEARCH_FILTERS},activity:{'9':read()}}
const ids=(opts:Partial<typeof options>={})=>firstBasketGroups(quotes,{...options,...opts}).map(g=>g.row.player.id)
test('count and current-share sorts keep unavailable last in both directions and preserve price sorts',()=>{
 assert.deepEqual(ids({sort:'picks'}),[2,3,1,4])
 assert.deepEqual(ids({sort:'team_share'}),[3,2,1,4]);assert.deepEqual(ids({sort:'team_share_low'}),[1,2,3,4])
 assert.deepEqual(ids({sort:'category_share'}),[2,3,1,4]);assert.deepEqual(ids({sort:'category_share_low'}),[1,2,3,4])
 assert.deepEqual(ids({sort:'price'}),[4,3,2,1]);assert.deepEqual(ids({sort:'shortest'}),[1,2,3,4])
 assert.deepEqual(ids({sort:'movement'}),[3,1,2,4]);assert.deepEqual(ids({sort:'lengthened'}),[1,2,3,4])
})
test('movement, team/category directions, selected books/game/team and secondary share ordering stack independently',()=>{
 const shares={...EMPTY_ODDS_RESEARCH_FILTERS,team:'loss' as const,category:'gain' as const,secondary:'team_loss' as const}
 assert.deepEqual(ids({sort:'lengthened',direction:'lengthened',shares}),[1])
 assert.deepEqual(ids({sort:'lengthened',shares:{...EMPTY_ODDS_RESEARCH_FILTERS,secondary:'team_gain'}}),[2,1,3,4])
 assert.deepEqual(ids({team:'8'}),[3]);assert.deepEqual(ids({game:'99'}),[]);assert.deepEqual(ids({books:['fanduel']}),[])
 assert.deepEqual(ids({query:'Player 2'}),[2]);assert.deepEqual(ids({minimum:2.5}),[3])
 assert.deepEqual(ids({basis:'previous',direction:'shortened'}),[1,2])
 const other=quote(1,1,'first_score','fanduel'),group=firstBasketGroups([...quotes,other],{...options,books:['fanduel','betmgm']})
 assert.equal(group.filter(g=>g.row.player.id===1).length,2)
 assert.equal(group.find(g=>g.row.offer.prop_type==='first_score')!.activity!.picks,120)
})

test('First Basket uses the same visible category-loss rule when recorded categories expand',()=>{
 const activity=structuredClone(options.activity),shares=activity['9'].first_field_goal['1'].shares!
 shares.opening!.category!.value=7/83;shares.current.category!.value=254/3157;shares.current.category!.coverage+='|steals'
 assert.deepEqual(ids({activity,shares:{...EMPTY_ODDS_RESEARCH_FILTERS,category:'loss'}}),[1])
 assert.deepEqual(ids({activity,shares:{...EMPTY_ODDS_RESEARCH_FILTERS,category:'unavailable'}}),[3,4])
})
