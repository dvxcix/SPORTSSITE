import type { FirstBasketRow } from './nbaFirstBasketOdds'
import type { NbaFirstBasketActivity,NbaFirstBasketPublicSlate } from './nbaFirstBasketPublic'
import { nbaPrice } from './nbaPaint'
import { impliedProbability } from './nbaMarketMetrics'
import { compareOddsResearch,publicShareChange,shareDirectionMatches,type OddsResearchFilters,type OddsResearchSort } from './publicPickShares'

export type FirstBasketGroup={key:string;row:FirstBasketRow;quotes:FirstBasketRow[];activity:NbaFirstBasketActivity|null}
export type FirstBasketSort='movement'|'lengthened'|'shortened'|'price'|'shortest'|'name'|'game'|'picks'|'team_share'|'team_share_low'|'category_share'|'category_share_low'|OddsResearchSort
type Options={game:string;team:string;market:string;books:string[];query:string;basis:'opening'|'previous';direction:string;minimum:number;sort:FirstBasketSort;shares:OddsResearchFilters;activity:NbaFirstBasketPublicSlate}
export const firstBasketBestProbability=(group:FirstBasketGroup)=>Math.min(...group.quotes.map(row=>impliedProbability(nbaPrice(row.offer))??Infinity))
const playerName=(row:FirstBasketRow)=>`${row.player.last_name} ${row.player.first_name}`
const compareValue=(a:number|null|undefined,b:number|null|undefined,ascending=false)=>a==null?b==null?0:1:b==null?-1:(a-b)*(ascending?1:-1)

export function firstBasketGroups(rows:FirstBasketRow[],options:Options):FirstBasketGroup[]{
  const {game,team,market,books,query,basis,direction,minimum,sort,shares,activity}=options
  const pool=new Map<string,FirstBasketGroup>()
  for(const row of rows){
    if(game!=='all'&&String(row.game.id)!==game||team!=='all'&&String(row.player.team.id)!==team||market!=='all'&&row.offer.prop_type!==market||!books.includes(row.offer.vendor)||!`${row.player.first_name} ${row.player.last_name}`.toLowerCase().includes(query.trim().toLowerCase()))continue
    const key=`${row.game.id}:${row.player.id}:${row.offer.prop_type}:${row.offer.market.type}:${row.offer.line_value}`
    const group=pool.get(key)??{key,row,quotes:[],activity:activity[String(row.game.id)]?.[row.offer.prop_type]?.[String(row.player.id)]??null}
    group.quotes.push(row);pool.set(key,group)
  }
  const change=(row:FirstBasketRow)=>basis==='previous'?row.movement?.previousChange:row.movement?.change
  const matches=(row:FirstBasketRow)=>{
    const value=change(row)
    if(value==null)return direction==='all'&&minimum===0||direction==='untracked'
    if(direction==='untracked'||Math.abs(value)<minimum)return false
    return direction==='all'||direction==='shortened'&&value>0||direction==='lengthened'&&value<0||direction==='unchanged'&&value===0
  }
  const metrics=(group:FirstBasketGroup)=>{
    const values=group.quotes.filter(matches).map(change).filter((value):value is number=>value!=null)
    return {name:playerName(group.row),movementGain:values.length?Math.max(...values):null,movementLoss:values.length?Math.min(...values):null,
      team:publicShareChange(group.activity?.shares,'team',basis),category:publicShareChange(group.activity?.shares,'category',basis)}
  }
  return [...pool.values()].filter(group=>group.quotes.some(quote=>matches(quote)&&shareDirectionMatches(change(quote),shares.movement))
    &&shareDirectionMatches(publicShareChange(group.activity?.shares,'team',basis),shares.team)
    &&shareDirectionMatches(publicShareChange(group.activity?.shares,'category',basis),shares.category)).sort((a,b)=>{
    const av=metrics(a),bv=metrics(b)
    let order=0
    if(sort==='name')order=av.name.localeCompare(bv.name)
    else if(sort==='game')order=Date.parse(a.row.game.datetime??a.row.game.status)-Date.parse(b.row.game.datetime??b.row.game.status)
    else if(sort==='price'||sort==='shortest')order=(firstBasketBestProbability(a)-firstBasketBestProbability(b))*(sort==='price'?1:-1)
    else if(sort==='picks')order=compareValue(a.activity?.picks,b.activity?.picks)
    else if(sort==='team_share'||sort==='team_share_low')order=compareValue(a.activity?.shares?.current.team?.value,b.activity?.shares?.current.team?.value,sort.endsWith('_low'))
    else if(sort==='category_share'||sort==='category_share_low')order=compareValue(a.activity?.shares?.current.category?.value,b.activity?.shares?.current.category?.value,sort.endsWith('_low'))
    else if(sort==='movement')order=compareValue(av.movementGain==null?null:Math.max(Math.abs(av.movementGain),Math.abs(av.movementLoss!)),bv.movementGain==null?null:Math.max(Math.abs(bv.movementGain),Math.abs(bv.movementLoss!)))
    else order=compareOddsResearch({...av,name:''},{...bv,name:''},sort)
    return order||(shares.secondary==='none'?0:compareOddsResearch(av,bv,shares.secondary))||av.name.localeCompare(bv.name)||a.key.localeCompare(b.key)
  })
}
