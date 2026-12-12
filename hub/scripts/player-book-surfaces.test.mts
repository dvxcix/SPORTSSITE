import assert from 'node:assert/strict'
import test from 'node:test'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { build } from 'esbuild'
import React, { act } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { SPORTSBOOKS } from '../src/lib/sportsbooks'
import { nbaCurrentQuotes, nbaQuoteFormats } from '../src/lib/nbaQuoteSelection'
import { nbaPrice, type PaintProp } from '../src/lib/nbaPaint'

const require = createRequire(import.meta.url), { JSDOM } = require('jsdom')
const dom = new JSDOM('<!doctype html><html><body></body></html>', { url:'https://www.slipsurge.com' })
Object.assign(globalThis,{window:dom.window,document:dom.window.document,HTMLElement:dom.window.HTMLElement,IS_REACT_ACT_ENVIRONMENT:true})
const { createRoot } = await import('react-dom/client')
const entry = await build({stdin:{contents:`export {PaintPlayerPanel} from './src/app/the-paint/PaintPlayerPanel';export {PaintLadders} from './src/app/the-paint/PaintLadders'; export {PaintComparisonPrices} from './src/app/the-paint/PaintComparisonPrices';export {PaintFirstBasketOdds} from './src/app/the-paint/PaintFirstBasketOdds';export {NflQuote} from './src/components/sideline/NflQuote';export {NflPlayerPrices} from './src/app/the-sideline/NflPlayerPrices'`,resolveDir:resolve('.'),loader:'tsx'},bundle:true,write:false,outfile:'surface-fixture.cjs',platform:'node',format:'cjs',jsx:'automatic',external:['react','react-dom'],tsconfig:'tsconfig.json',loader:{'.css':'empty'},plugins:[{name:'surface-fixture',setup(builder){
  builder.onResolve({filter:/^(\.\/PaintEntitySelect|\.\/PaintVisuals|\.\/PaintPickActions|next\/dynamic|next\/link|@\/components\/ui\/ModalSurface|@\/components\/BookLogo|@\/components\/nba\/NbaOddsModeContext|@\/lib\/nbaRefresh|@\/lib\/publicWorkspaceClient)$/},args=>({path:args.path,namespace:'fixture'}))
  builder.onLoad({filter:/.*/,namespace:'fixture'},args=>({loader:'tsx',contents:args.path==='next/dynamic'?'export default function dynamic(){return ()=>null}':args.path==='next/link'?`import React from 'react';export default function Link({children,...props}){return <a {...props}>{children}</a>}`:args.path.includes('ModalSurface')?`import React from 'react';export function ModalSurface({children}){return <section>{children}</section>}`:args.path.includes('PaintEntitySelect')?`import React from 'react';export function PaintBookSelect({value,onChange,books,label}){return <select aria-label={label} value={value} onChange={e=>onChange(e.target.value)}>{['all',...books].map(book=><option key={book} value={book}>{book}</option>)}</select>}`:args.path.includes('PaintVisuals')?`import React from 'react';export function PlayerAvatar({player}){return <span data-player={player.id}/>} export function number(x){return x??'—'}export function ShotCourt(){return null}export function TeamLogo(){return null}export function TrendBars(){return null}`:args.path.includes('PaintPickActions')?`import React from 'react';export function PaintPickActions(){return <span/>}`:args.path.includes('BookLogo')?`import React from 'react';export function BookLogo({vendor}){return <span data-book={vendor}/>}export function bookName(v){return v}export function normalizeVendor(v){return v}`:args.path.includes('NbaOddsModeContext')?`export function useNbaOddsMode(){return 'pregame'}`:args.path.includes('nbaRefresh')?`export function watchNbaRefresh(callback){globalThis.refreshFirst=callback;return()=>{}}`:`export function publicWorkspaceFetch(...args){return globalThis.fetch(...args)}`}))
}}]})
const fixture = {exports:{} as Record<string,React.ComponentType<any>>}
new Function('module','exports','require',entry.outputFiles[0].text)(fixture,fixture.exports,require)
const at=new Date().toISOString(), later=new Date(Date.now()+1000).toISOString()
const team={id:1,abbreviation:'MEM',name:'Grizzlies',full_name:'Memphis Grizzlies'}
const game={id:12,date:'2026-12-02',datetime:new Date(Date.now()+3600000).toISOString(),status_state:'scheduled',status:'Scheduled',home_team:team,visitor_team:{...team,id:2,abbreviation:'DET'},season:2026}
const offer=(book:string,id=1,price=-130):PaintProp=>({id,game_id:12,player_id:7,vendor:book,prop_type:'rebounds',line_value:'4.5',market:{type:'over_under',over_odds:price,under_odds:120},updated_at:at,opening:{over:{odds:-110,at},under:{odds:100,at}}})
const player=(props:PaintProp[],id=7)=>({id,first_name:'Actual',last_name:`Player ${id}`,position:'G',team,props,logs:[],average:{min:30},jersey_number:'1'})

for(const book of SPORTSBOOKS.filter(item=>item.bestbook))test(`${book.label}: drawers/ladders/comparisons preserve posted line, side and source clock`,()=>{
  const current=offer(book.key),older={...current,id:2,market:{type:'over_under' as const,over_odds:350,under_odds:400},updated_at:new Date(Date.parse(at)-1000).toISOString()}
  const quotes=nbaCurrentQuotes([older,current],'rebounds',book.key,'under')
  assert.equal(quotes.length,1);assert.equal(nbaPrice(quotes[0],'under'),120)
  assert.deepEqual(nbaQuoteFormats(quotes,'milestone'),{type:'over_under',milestone:false,overUnder:true})
  const p=player([older,current]),board={game,players:[p],sampleSeason:2026}
  const drawer=renderToStaticMarkup(React.createElement(fixture.exports.PaintPlayerPanel,{player:p,board,market:'rebounds',side:'under',book:book.key,initialTab:'markets',close:()=>{},compare:()=>{},compared:false,compareDisabled:false}))
  assert.match(drawer,/U 4\.5/);assert.match(drawer,/\+120/);assert.match(drawer,/disabled="" aria-pressed="false"[^>]*>Milestones/);assert.match(drawer,/Quote observed/)
  const ladder=renderToStaticMarkup(React.createElement(fixture.exports.PaintLadders,{player:p,board,market:'rebounds',side:'under',vendor:book.key}))
  assert.match(ladder,/U 4\.5/);assert.doesNotMatch(ladder,/4\+/);assert.match(ladder,/\+120/);assert.doesNotMatch(ladder,/\+400/);assert.match(ladder,/dateTime=/i)
  const comparison=renderToStaticMarkup(React.createElement(fixture.exports.PaintComparisonPrices,{players:[p,player([current],8)],board,market:'rebounds',side:'under',book:book.key,onBookChange:()=>{}}))
  assert.match(comparison,/U 4\.5/);assert.match(comparison,/\+120/);assert.match(comparison,/Quote observed/);assert.doesNotMatch(comparison,/\+400/)
  const nfl=renderToStaticMarkup(React.createElement(fixture.exports.NflQuote,{offer:{vendor:book.key,type:'over_under',line:4.5,openingLine:4.5,current:{under:120},opening:{under:100},updatedAt:at},side:'under'}))
  assert.match(nfl,/U 4\.5/);assert.match(nfl,/\+120/);assert.match(nfl,/Quote observed/)
  const nflDrawer=renderToStaticMarkup(React.createElement(fixture.exports.NflPlayerPrices,{markets:[{key:'receiving:4.5',propType:'receiving_yards',label:'Receiving yards',offers:[{vendor:book.key,type:'over_under',line:4.5,openingLine:4.5,current:{over:-130,under:120},opening:{over:-110,under:100},updatedAt:at}]}],initialMarket:'receiving_yards'}))
  assert.match(nflDrawer,/U 4\.5/);assert.match(nflDrawer,/\+120/);assert.match(nflDrawer,/Quote observed/)
})


test('scorer milestones use whole touchdowns without changing the offered price or comparison contract',()=>{
  const markets = [0.5, 1.5, 2.5].map((line, i) => ({
    key:'anytime_td:'+line, propType:'anytime_td', line, label:i?'Anytime touchdown':'Touchdowns scored',
    offers:[{vendor:'betmgm',type:'milestone',line,openingLine:i===2?1.5:line,current:{odds:[-140,360,1800][i]},opening:{odds:400},updatedAt:at}],
  }))
  const html=renderToStaticMarkup(React.createElement(fixture.exports.NflPlayerPrices,{markets}))
  const host=document.createElement('div')
  host.innerHTML=html
  assert.deepEqual([...host.querySelectorAll('h3')].map(e=>e.textContent),['Anytime touchdown','2+ touchdowns','3+ touchdowns'])
  assert.deepEqual([...host.querySelectorAll('article')].map(e=>e.querySelector('[title^="Sportsbook line"]')?.textContent),['1+','2+','3+'])
  assert.match(host.textContent??'',/-140.*\+360.*\+1800.*Open 2\+ \+400/)
  assert.match(html,/Sportsbook line 2\.5/)
  assert.match(html,/no comparable observation/)
  const offer=markets[1].offers[0]
  const quote=(props:object)=>renderToStaticMarkup(React.createElement(fixture.exports.NflQuote,{offer,side:'odds',propType:'anytime_td',...props}))
  assert.match(quote({neutralLine:true}),/Line 1\.5/)
  assert.match(quote({side:'under',offer:{...offer,type:'over_under',current:{under:-118}}}),/U 1\.5/)
  for(const propType of ['first_td','passing_tds','anytime_td_1h'])assert.match(quote({propType}),/1\.5\+/)
})

test('separate provider sides remain independent and book scopes never invent rungs',()=>{
  const over={...offer('novig'),market:{type:'over_under' as const,over_odds:-130}},under={...offer('novig',2),market:{type:'over_under' as const,under_odds:120}}
  assert.equal(nbaCurrentQuotes([over,under],'rebounds','novig','over').length,1)
  assert.equal(nbaCurrentQuotes([over,under],'rebounds','novig','under').length,1)
  assert.equal(nbaCurrentQuotes([over,under],'rebounds','fanduel','under').length,0)
  assert.equal(nbaCurrentQuotes([{...over,market:{type:'milestone',odds:200}}],'rebounds','all','under').length,0)
})

test('NFL drawer filters keep every market accessible and scope actual book offers',async()=>{
  const quote={vendor:'novig',type:'over_under',line:49.5,openingLine:49.5,current:{over:-130,under:120},opening:null,updatedAt:at}
  const markets=[{key:'rec',propType:'receiving_yards',label:'Receiving yards',offers:[quote]},{key:'rush',propType:'rushing_yards',label:'Rushing yards',offers:[{...quote,vendor:'prophetx',line:9.5}]}]
  const host=document.createElement('div');document.body.append(host);const root=createRoot(host)
  try{
    await act(async()=>root.render(React.createElement(fixture.exports.NflPlayerPrices,{markets,initialMarket:'receiving_yards'})))
    assert.equal(host.querySelectorAll('article').length,1)
    const market=host.querySelector('select[aria-label="NFL player price market"]') as HTMLSelectElement
    await act(async()=>{market.value='all';market.dispatchEvent(new dom.window.Event('change',{bubbles:true}))})
    assert.equal(host.querySelectorAll('article').length,2)
    const book=host.querySelector('select[aria-label="NFL player price sportsbook"]') as HTMLSelectElement
    await act(async()=>{book.value='prophetx';book.dispatchEvent(new dom.window.Event('change',{bubbles:true}))})
    assert.equal(host.querySelectorAll('article').length,1);assert.match(host.querySelector('article')?.textContent??'',/Rushing yards/)
    await act(async()=>{market.value='receiving_yards';market.dispatchEvent(new dom.window.Event('change',{bubbles:true}))})
    assert.equal(host.querySelectorAll('article').length,0);assert.match(host.textContent??'',/No captured prices/)
    const reset=[...host.querySelectorAll('button')].find(item=>item.textContent==='Show all sportsbooks')
    assert.ok(reset)
    await act(async()=>reset.click())
    assert.equal(book.value,'all')
    assert.equal(market.value,'receiving_yards')
    assert.equal(host.querySelectorAll('article time').length,1)
    assert.ok(host.querySelector('article [data-book="novig"]'))
    assert.equal(host.querySelector('article [data-book="prophetx"]'),null)
  }finally{await act(async()=>root.unmount());host.remove()}
})

test('First Basket pages retain every selection, reset for filters and update an existing quote without refresh',async()=>{
  let price=650
  const scheduledGame={...game,datetime:game.date+'T23:30:00Z',status:'Scheduled',status_state:'scheduled'}
  const capturedAt=game.date+'T23:15:00Z'
  const makeSlate=()=>({mode:'pregame',date:game.date,requestedDate:game.date,games:1,loaded:1,failed:0,status:'ready',fetchedAt:capturedAt,rows:Array.from({length:85},(_,index)=>({game:scheduledGame,player:{...player([],index+1),first_name:'Player',last_name:String(index+1).padStart(3,'0')},offer:{...offer(index===84?'fanatics':'fanduel',index+1,price),player_id:index+1,prop_type:index===84?'first_field_goal':'first_score',line_value:'0.5',updated_at:capturedAt}}))})
  const original=globalThis.fetch;globalThis.fetch=async()=>Response.json(makeSlate())
  const host=document.createElement('div');document.body.append(host);const root=createRoot(host)
  try{
    await act(async()=>{root.render(React.createElement(fixture.exports.PaintFirstBasketOdds,{date:game.date}));await new Promise(done=>setTimeout(done,35))})
    const rows=()=>host.querySelectorAll('tbody tr')
    assert.equal(rows().length,40);assert.match(host.textContent??'',/1–40 of 85/)
    const quote=host.querySelector('[data-odds-value]')
    price=700
    await act(async()=>{await (globalThis as any).refreshFirst();await new Promise(done=>setTimeout(done,20))})
    assert.match(rows()[0].textContent??'',/\+700/);if(quote)assert.equal(host.querySelector('[data-odds-value]'),quote)
    await act(async()=>{[...host.querySelectorAll('button')].find(button=>button.textContent==='Next')!.click()})
    assert.equal(rows().length,40);assert.match(host.textContent??'',/41–80 of 85/)
    await act(async()=>{[...host.querySelectorAll('button')].find(button=>button.textContent==='Next')!.click()})
    assert.equal(rows().length,5);assert.match(host.textContent??'',/81–85 of 85/)
    const market=host.querySelector('select[aria-label="First-basket market"]') as HTMLSelectElement
    await act(async()=>{market.value='first_score';market.dispatchEvent(new dom.window.Event('change',{bubbles:true}))})
    assert.equal(rows().length,40);assert.match(host.textContent??'',/1–40 of 84/)
    assert.deepEqual([...host.querySelectorAll('thead [data-book]')].map(e=>e.getAttribute('data-book')),['fanduel'])
    assert.ok(host.querySelector('time[datetime]'))
  }finally{await act(async()=>root.unmount());host.remove();globalThis.fetch=original}
})
