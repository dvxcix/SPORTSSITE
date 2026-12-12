import assert from 'node:assert/strict'
import test from 'node:test'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { build } from 'esbuild'
import { act,createElement,useState,type ComponentType } from 'react'
import type { PaintGame,PaintMarket } from '../src/lib/nbaPaint.ts'
import { gameEasternDate } from '../src/lib/sportsGameTime.ts'
import { nbaPackFullBoard,nbaSelectPackedBoard } from '../src/lib/nbaFullOddsBoard.ts'
import { NBA_ODDS_BOARD_PHASE_MAX_AGE,nbaOddsBoardPhaseSignature,type NbaOddsBoardPhaseCheck } from '../src/lib/nbaOddsBoardPhase.ts'
import type { PublicShareSeries } from '../src/lib/publicPickShares'
const require=createRequire(import.meta.url),{JSDOM}=require('jsdom')
const dom=new JSDOM('<!doctype html><html><body></body></html>',{url:'https://www.slipsurge.com/the-paint'})
Object.assign(globalThis,{window:dom.window,document:dom.window.document,HTMLElement:dom.window.HTMLElement,IS_REACT_ACT_ENVIRONMENT:true})
;(globalThis as typeof globalThis&{oddsBoardTestMode:string}).oddsBoardTestMode='pregame'
Object.defineProperty(dom.window.document,'visibilityState',{value:'visible',configurable:true})
const {createRoot}=await import('react-dom/client')
const built=await build({stdin:{contents:"export {PaintFullOddsBoard} from './src/app/the-paint/PaintFullOddsBoard'",resolveDir:resolve('.'),loader:'tsx'},bundle:true,write:false,outfile:'odds-ui-fixture.cjs',platform:'node',format:'cjs',jsx:'automatic',external:['react','react-dom'],tsconfig:'tsconfig.json',loader:{'.css':'empty'},plugins:[{name:'odds-ui',setup(builder){
  builder.onResolve({filter:/^(\.\/PaintEntitySelect|\.\/PaintVisuals|@\/components\/nba\/NbaOddsModeContext|next\/link)$/},args=>({path:args.path,namespace:'fixture'}))
  builder.onLoad({filter:/.*/,namespace:'fixture'},args=>({resolveDir:resolve('.'),contents:args.path==='next/link'?`import React from 'react';export default function Link({children,prefetch,...props}){return <a {...props} data-prefetch={String(prefetch)}>{children}</a>}`:args.path.includes('PaintVisuals')?`import React from 'react';export function PlayerAvatar({player}){return <span data-avatar={player.id} data-team={player.team.abbreviation} data-headshot={player.headshot??''}/>}`:args.path.includes('PaintEntitySelect')?`import React from 'react';import {bookName} from '@/components/BookLogo';export function PaintBookSelect({value,onChange,books,showLabel,label}){return <select aria-label={label} data-show-label={showLabel} value={value} onChange={e=>onChange(e.target.value)}>{[...new Set([value,...books])].map(book=><option key={book} value={book}>{showLabel&&book===value?bookName(book):book}</option>)}</select>}`:`export function useNbaOddsMode(){return globalThis.oddsBoardTestMode}`,loader:'tsx'}))
}}]})
const fixture={exports:{} as {PaintFullOddsBoard:ComponentType<{date:string;games:PaintGame[];phaseCheck?:NbaOddsBoardPhaseCheck|null;finalOutcomes?:ReadonlyMap<string,{gameId:number;playerId:number;teamId:number;value:number}>;selectedMarket?:PaintMarket;selectedBook?:string;onMarketChange?:(market:PaintMarket)=>void;onBookChange?:(book:string)=>void}>}}
new Function('module','exports','require',built.outputFiles[0].text)(fixture,fixture.exports,require)
const team={id:1,abbreviation:'AAA',full_name:'Alpha',name:'Alpha'},away={id:2,abbreviation:'BBB',full_name:'Beta',name:'Beta'}
// Keep both this tip and its one-minute correction on a verified Eastern game date.
const tip=new Date(Date.now()+3600000)
tip.setUTCMinutes(30,0,0)
const game:PaintGame={id:12,date:gameEasternDate(tip.getTime()),season:2026,status:'Scheduled',status_state:'scheduled',datetime:tip.toISOString(),period:0,home_team:team,visitor_team:away,home_team_score:0,visitor_team_score:0}
const otherGame={...game,id:13}
const players=[{id:1,gameId:12,first_name:'Amy',last_name:'Adams',position:'G',team,publicPicks:1000,headshot:'https://images.example/amy.png'},{id:2,gameId:12,first_name:'Bea',last_name:'Baker',position:'F',team:away,headshot:null},{id:3,gameId:13,first_name:'Cam',last_name:'Clark',position:'G',team,headshot:null}]
const base={gameId:12,vendor:'fanduel',market:'points',opening:{odds:200,at:'2026-11-02T15:00:00Z'},previous:{odds:175,at:'2026-11-02T16:00:00Z'}}
const data={date:game.date,games:[game,otherGame],players,failed:[],unavailable:[],complete:true,books:['fanduel'],selectedBook:'fanduel',cells:[{...base,playerId:1,line:15,current:{odds:150,at:'2026-11-02T17:00:00Z'}},{...base,playerId:1,line:20,current:{odds:220,at:'2026-11-02T17:00:00Z'}},{...base,playerId:2,line:15,current:{odds:300,at:'2026-11-02T17:00:00Z'}},{...base,gameId:13,playerId:3,line:15,current:{odds:250,at:'2026-11-02T17:00:00Z'}}]}

test('LeBron 8.4 -> 8.0 category decline appears under loss on the actual NBA board, with mix change disclosed',async()=>{
 const priorFetch=globalThis.fetch
 const point=(count:number,total:number,at:string,coverage:string)=>({value:count/total,count,total,at,coverage,pool:coverage.split('|').length})
 const shares:PublicShareSeries={opening:{team:null,category:point(7,83,'2026-11-02T15:00:00Z','points|threes')},previous:null,current:{team:null,category:point(254,3157,'2026-11-02T17:00:00Z','points|steals|threes')}}
 globalThis.fetch=async()=>Response.json(nbaSelectPackedBoard(nbaPackFullBoard({...data,players:[{...players[0],first_name:'LeBron',last_name:'James',publicShares:shares},{...players[1],publicShares:null}],cells:[{...data.cells[0],market:'threes',line:4,current:{odds:1060,at:'2026-11-02T17:00:00Z'}},data.cells[2]],phaseCheckedAt:Date.now()}),'fanduel'))
 const host=document.createElement('div');document.body.append(host);const root=createRoot(host)
 const select=async(label:string,value:string)=>{const el=host.querySelector<HTMLSelectElement>(`[aria-label="${label}"]`)!;assert.ok(el);await act(async()=>{el.value=value;el.dispatchEvent(new dom.window.Event('change',{bubbles:true}))})}
 try{
  await act(async()=>{root.render(createElement(fixture.exports.PaintFullOddsBoard,{date:data.date,games:[game,otherGame],selectedMarket:'threes',selectedBook:'fanduel'}));await new Promise(done=>setTimeout(done,30))})
  assert.match(host.querySelector('tbody')!.textContent!,/8\.4% → 8\.0%/);assert.match(host.querySelector('tbody')!.textContent!,/−0\.39/)
  assert.match(host.querySelector('tbody')!.textContent!,/Category mix changed/)
  await select('Category share movement','gain');assert.doesNotMatch(host.querySelector('tbody')!.textContent!,/LeBron/)
  await select('Category share movement','loss');assert.match(host.querySelector('tbody')!.textContent!,/LeBron James/)
  await select('Sort odds board','category_loss');assert.match(host.querySelector('tbody tr')!.textContent!,/LeBron James/)
  await select('Category share movement','flat');assert.doesNotMatch(host.querySelector('tbody')!.textContent!,/LeBron/)
  await select('Category share movement','unavailable');assert.match(host.querySelector('tbody')!.textContent!,/Bea Baker/);assert.doesNotMatch(host.querySelector('tbody')!.textContent!,/LeBron/)
  await select('Category share movement','any');await select('Odds movement','unavailable');assert.equal(host.querySelectorAll('tbody tr').length,0,'valid odds history is not classified as unavailable')
 }finally{await act(async()=>root.unmount());host.remove();globalThis.fetch=priorFetch}
})

test('NBA player header uses the recorded selected count and shows other market shares',async()=>{
 const original=globalThis.fetch
 const shares:PublicShareSeries={opening:null,previous:null,current:{team:null,category:null,picks:{count:0,at:'2026-11-02T17:00:00Z'}},markets:[['assists',100,.5,.4,null,'2026-11-02T17:00:00Z','2026-11-02T16:00:00Z',null,0,[.2,.3,null,'2026-11-02T17:00:00Z','2026-11-02T16:00:00Z',null]]]}
 globalThis.fetch=async()=>Response.json(nbaSelectPackedBoard(nbaPackFullBoard({...data,players:[{...players[0],publicShares:shares}],phaseCheckedAt:Date.now()}),'fanduel'))
 const host=document.createElement('div');document.body.append(host);const root=createRoot(host)
 try{
  await act(async()=>{root.render(createElement(fixture.exports.PaintFullOddsBoard,{date:data.date,games:[game]}));await new Promise(done=>setTimeout(done,25))})
  const header=host.querySelector('tbody th')!
  assert.ok(header.querySelector('[aria-label="Observed market picks: 0"]'),'a recorded zero must not fall back to another total')
  assert.match(header.textContent??'',/CategoryTeamAssists50.0%20.0%/)
  assert.ok(header.querySelector('[aria-label^="Category share:"][aria-label*="gained 10.00"]'))
  assert.ok(header.querySelector('[aria-label^="Team share:"][aria-label*="lost 10.00"]'))
  assert.ok(header.querySelector('[aria-label="View Amy Adams\'s market shares"]'))
 }finally{await act(async()=>root.unmount());host.remove();globalThis.fetch=original}
})

test('O/U format changes preserve exact drill-down contract and final grading',async()=>{
 const original=globalThis.fetch,requests:string[]=[]
 globalThis.fetch=async input=>{const format=new URL(String(input),'https://www.slipsurge.com').searchParams.get('format')??'auto';requests.push(format);return Response.json(nbaSelectPackedBoard(nbaPackFullBoard({...data,contract:'over_under',side:format==='under'?'under':'over',cells:[{...data.cells[0],line:14.5}],phaseCheckedAt:Date.now()}),'fanduel'))}
 const host=document.createElement('div');document.body.append(host);const root=createRoot(host)
 try{
  const finalOutcomes=new Map([['12:1',{gameId:12,playerId:1,teamId:1,value:14}]])
  await act(async()=>{root.render(createElement(fixture.exports.PaintFullOddsBoard,{date:data.date,games:[game,otherGame],finalOutcomes}));await new Promise(done=>setTimeout(done,30))})
  assert.match(host.querySelector('thead')?.textContent??'',/O 14.5/)
  let link=host.querySelector<HTMLAnchorElement>('tbody a')!;assert.equal(new URL(link.href).searchParams.get('type'),'over_under');assert.equal(new URL(link.href).searchParams.get('side'),'over')
  assert.match(host.querySelector('tbody')?.textContent??'',/Miss/)
  const selector=host.querySelector<HTMLSelectElement>('[aria-label="Odds board market format"]')!
  await act(async()=>{selector.value='under';selector.dispatchEvent(new dom.window.Event('change',{bubbles:true}));await new Promise(done=>setTimeout(done,30))})
  assert.ok(requests.includes('under'));assert.match(host.querySelector('thead')?.textContent??'',/U 14.5/)
  link=host.querySelector<HTMLAnchorElement>('tbody a')!;assert.equal(new URL(link.href).searchParams.get('side'),'under');assert.match(host.querySelector('tbody')?.textContent??'',/Hit/)
 }finally{await act(async()=>root.unmount());host.remove();globalThis.fetch=original}
})
test('a failed game capture shows one concise warning without hiding prices',async()=>{
 const original=globalThis.fetch
 globalThis.fetch=async()=>Response.json(nbaSelectPackedBoard(nbaPackFullBoard({...data,captureWarning:[12],phaseCheckedAt:Date.now()}),'fanduel'))
 const host=document.createElement('div');document.body.append(host);const root=createRoot(host)
 try{
  await act(async()=>{root.render(createElement(fixture.exports.PaintFullOddsBoard,{date:data.date,games:[game,otherGame]}));await new Promise(done=>setTimeout(done,30))})
  const statuses=[...host.querySelectorAll('[role="status"]')].map(item=>item.textContent)
  assert.ok(statuses.includes('Prices may be out of date: BBB @ AAA.'))
  assert.ok(host.querySelector('[aria-label="NBA milestone odds board"]'))
  assert.match(host.querySelector('[aria-label="NBA milestone odds board"]')!.textContent!,/\+150/)
  assert.equal(host.querySelector('[role="tooltip"]'),null)
 }finally{await act(async()=>root.unmount());host.remove();globalThis.fetch=original}
})
test('Court selections carry into the board and changes carry back',async()=>{
 const original=globalThis.fetch,requests:string[]=[]
 globalThis.fetch=async(input)=>{const url=new URL(String(input),'https://www.slipsurge.com');requests.push(`${url.searchParams.get('market')}:${url.searchParams.get('book')}`);return Response.json(nbaSelectPackedBoard(nbaPackFullBoard({...data,cells:[...data.cells,{...data.cells[0],vendor:'draftkings'}],phaseCheckedAt:Date.now()}),url.searchParams.get('book')!))}
 const host=document.createElement('div');document.body.append(host);const root=createRoot(host)
 function Court(){const [market,setMarket]=useState<PaintMarket>('rebounds'),[book,setBook]=useState('draftkings');return createElement('div',null,createElement('output',{'data-testid':'selection'},`${market}:${book}`),createElement(fixture.exports.PaintFullOddsBoard,{date:data.date,games:[game,otherGame],selectedMarket:market,selectedBook:book,onMarketChange:setMarket,onBookChange:setBook}))}
 const select=async(label:string,value:string)=>{const input=host.querySelector<HTMLSelectElement>(`select[aria-label="${label}"]`)!;input.value=value;await act(async()=>{input.dispatchEvent(new dom.window.Event('change',{bubbles:true}));await new Promise(done=>setTimeout(done,20))})}
 try{
  await act(async()=>{root.render(createElement(Court));await new Promise(done=>setTimeout(done,20))})
  assert.equal(requests[0],'rebounds:draftkings');assert.equal(host.querySelector<HTMLSelectElement>('[aria-label="Odds board sportsbook"]')?.value,'draftkings')
  await select('Odds board market','points');assert.match(host.querySelector('[data-testid="selection"]')!.textContent! ,/points:draftkings/);assert.ok(requests.includes('points:draftkings'))
  await select('Odds board sportsbook','fanduel');assert.match(host.querySelector('[data-testid="selection"]')!.textContent!,/points:fanduel/);assert.ok(requests.includes('points:fanduel'))
 }finally{await act(async()=>root.unmount());host.remove();globalThis.fetch=original}
})

test('open Odds Board polls each minute and updates injury labels without reloading the page',async()=>{
 const originalFetch=globalThis.fetch,originalInterval=window.setInterval,originalClear=window.clearInterval
 let tick:(()=>void)|undefined,status='Questionable',requests=0
 window.setInterval=((callback:()=>void,delay:number)=>{assert.equal(delay,60000);tick=callback;return 99999}) as typeof window.setInterval
 window.clearInterval=()=>{}
 globalThis.fetch=async()=>{requests++;return Response.json(nbaSelectPackedBoard(nbaPackFullBoard({...data,players:data.players.map(player=>({...player,injuryStatus:player.id===1?status:null})),phaseCheckedAt:Date.now()}),'fanduel'))}
 const host=document.createElement('div');document.body.append(host);const root=createRoot(host)
 try{
  await act(async()=>{root.render(createElement(fixture.exports.PaintFullOddsBoard,{date:data.date,games:[game,otherGame]}));await new Promise(done=>setTimeout(done,25))})
  assert.match(host.querySelector('tbody tr')!.textContent!,/Questionable/);assert.ok(tick);assert.equal(requests,1)
  status='Probable';await act(async()=>{tick!();await new Promise(done=>setTimeout(done,25))})
  assert.equal(requests,2);assert.match(host.querySelector('tbody tr')!.textContent!,/Probable/);assert.doesNotMatch(host.querySelector('tbody tr')!.textContent!,/Questionable/)
 }finally{await act(async()=>root.unmount());host.remove();globalThis.fetch=originalFetch;window.setInterval=originalInterval;window.clearInterval=originalClear}
})
test('an explicit absent book stays selected, while All chooses a displayed available default',async()=>{
 const original=globalThis.fetch,requests:string[]=[]
 globalThis.fetch=async(input)=>{const url=new URL(String(input),'https://www.slipsurge.com'),book=url.searchParams.get('book')!;requests.push(book);return Response.json(nbaSelectPackedBoard(nbaPackFullBoard({...data,cells:data.cells.map(cell=>({...cell,vendor:'draftkings'})),phaseCheckedAt:Date.now()}),book))}
 const host=document.createElement('div');document.body.append(host);const root=createRoot(host)
 function Court({initial}:{initial:string}){const [book,setBook]=useState(initial);return createElement('div',null,createElement('output',{'data-testid':'selection'},book),createElement(fixture.exports.PaintFullOddsBoard,{date:data.date,games:[game,otherGame],selectedBook:book,onBookChange:setBook}))}
 try{
  await act(async()=>{root.render(createElement(Court,{initial:'fanduel'}));await new Promise(done=>setTimeout(done,20))})
  assert.equal(host.querySelector<HTMLSelectElement>('[aria-label="Odds board sportsbook"]')?.value,'fanduel');assert.match(host.textContent!,/No milestone prices/);assert.deepEqual(requests,['fanduel'])
  await act(async()=>root.unmount());host.remove()
  const host2=document.createElement('div');document.body.append(host2);const root2=createRoot(host2);requests.length=0
  try{
   await act(async()=>{root2.render(createElement(Court,{initial:'all'}));await new Promise(done=>setTimeout(done,20))})
   await act(async()=>{await new Promise(done=>setTimeout(done,20))})
   assert.deepEqual(requests,['fanduel','draftkings']);assert.equal(host2.querySelector<HTMLSelectElement>('[aria-label="Odds board sportsbook"]')?.value,'draftkings');assert.equal(host2.querySelector('[data-testid="selection"]')?.textContent,'all');assert.match(host2.textContent!,/Amy Adams/)
  }finally{await act(async()=>root2.unmount());host2.remove()}
 }finally{globalThis.fetch=original}
})
test('double/triple-double fetch real Yes/No contracts, remain selectable and grade final outcomes',async()=>{
 const original=globalThis.fetch,requests:string[]=[]
 globalThis.fetch=async input=>{const url=new URL(String(input),'https://www.slipsurge.com'),side=url.searchParams.get('format')==='under'?'under':'over';requests.push(url.searchParams.toString());return Response.json(nbaSelectPackedBoard(nbaPackFullBoard({...data,contract:'over_under',side,cells:[{...data.cells[0],market:url.searchParams.get('market')!,line:.5,current:{odds:side==='under'?-300:250,at:'2026-11-02T17:00:00Z'}}],phaseCheckedAt:Date.now()}),'fanduel'))}
 try{for(const market of ['double_double','triple_double'] as const){
 const host=document.createElement('div');document.body.append(host);const root=createRoot(host)
 try{
  const finalOutcomes=new Map([['12:1',{gameId:12,playerId:1,teamId:1,value:1}]])
  await act(async()=>{root.render(createElement(fixture.exports.PaintFullOddsBoard,{date:data.date,games:[game],selectedMarket:market,finalOutcomes}));await new Promise(done=>setTimeout(done,25))})
  const menu=host.querySelector<HTMLSelectElement>('[aria-label="Odds board market"]')!
  assert.ok([...menu.options].some(o=>o.value==='double_double'));assert.ok([...menu.options].some(o=>o.value==='triple_double'));assert.equal(menu.value,market)
  assert.match(host.querySelector('thead')!.textContent!,/Yes/);assert.doesNotMatch(host.querySelector('thead')!.textContent!,/0\.5|N\+/)
  assert.match(host.querySelector('tbody')!.textContent!,/Final Yes/);assert.match(host.querySelector('tbody')!.textContent!,/Hit/)
  assert.match(host.querySelector('tbody')!.textContent!,/1,000/)
  let link=new URL(host.querySelector<HTMLAnchorElement>('tbody a')!.href);assert.equal(link.searchParams.get('type'),'over_under');assert.equal(link.searchParams.get('line'),'0.5');assert.equal(link.searchParams.get('market'),market)
  const outcome=host.querySelector<HTMLSelectElement>('[aria-label="Odds board market format"]')!
  assert.deepEqual([...outcome.options].map(o=>o.text),['Yes','No'])
  await act(async()=>{outcome.value='under';outcome.dispatchEvent(new dom.window.Event('change',{bubbles:true}));await new Promise(done=>setTimeout(done,25))})
  assert.match(host.querySelector('thead')!.textContent!,/No/);assert.match(host.querySelector('tbody')!.textContent!,/-300/);assert.match(host.querySelector('tbody')!.textContent!,/Miss/)
  link=new URL(host.querySelector<HTMLAnchorElement>('tbody a')!.href);assert.equal(link.searchParams.get('side'),'under');assert.equal(link.searchParams.get('line'),'0.5')
 }finally{await act(async()=>root.unmount());host.remove()}
 }
 assert.ok(requests.some(r=>r.includes('market=double_double')&&r.includes('format=over')));assert.ok(requests.some(r=>r.includes('market=triple_double')&&r.includes('format=under')))
 }finally{globalThis.fetch=original}
})
test('an unoffered binary No outcome stays empty with a clear message',async()=>{
 const original=globalThis.fetch
 globalThis.fetch=async input=>{const side=new URL(String(input),'https://test').searchParams.get('format')==='under'?'under':'over';return Response.json(nbaSelectPackedBoard(nbaPackFullBoard({...data,contract:'over_under',side,cells:[],phaseCheckedAt:Date.now()}),'fanduel'))}
 const host=document.createElement('div');document.body.append(host);const root=createRoot(host)
 try{
  await act(async()=>{root.render(createElement(fixture.exports.PaintFullOddsBoard,{date:data.date,games:[game],selectedMarket:'double_double'}));await new Promise(done=>setTimeout(done,25))})
  const outcome=host.querySelector<HTMLSelectElement>('[aria-label="Odds board market format"]')!
  await act(async()=>{outcome.value='under';outcome.dispatchEvent(new dom.window.Event('change',{bubbles:true}));await new Promise(done=>setTimeout(done,25))})
  assert.equal(host.querySelectorAll('tbody tr').length,0);assert.match(host.textContent! ,/No prices posted for this outcome, sportsbook and these filters\./);assert.doesNotMatch(host.textContent!,/No No prices/)
 }finally{await act(async()=>root.unmount());host.remove();globalThis.fetch=original}
})
test('full board exposes all posted rungs, exact comparisons, sorting, search and keyboard scroll',async()=>{
 const original=globalThis.fetch;globalThis.fetch=async()=>Response.json(nbaSelectPackedBoard(nbaPackFullBoard({...data,phaseCheckedAt:Date.now()}),'fanduel'))
 const host=document.createElement('div');document.body.append(host);const root=createRoot(host)
 const select=async(label:string,value:string)=>{const el=host.querySelector<HTMLSelectElement>(`select[aria-label="${label}"]`)!;el.value=value;await act(async()=>el.dispatchEvent(new dom.window.Event('change',{bubbles:true})))}
 try{
  await act(async()=>{root.render(createElement(fixture.exports.PaintFullOddsBoard,{date:data.date,games:[game,otherGame]}));await new Promise(done=>setTimeout(done,20))})
  const region=host.querySelector('[aria-label="NBA milestone odds board"]')!;assert.equal(region.getAttribute('tabindex'),'0')
  assert.equal(region.querySelector('[data-avatar="1"]')?.getAttribute('data-headshot'),'https://images.example/amy.png')
  assert.equal(region.querySelector('[data-avatar="1"]')?.getAttribute('data-team'),'AAA');assert.match(region.textContent??'',/AAA · G/)
  const filters=host.querySelector<HTMLDetailsElement>('details')!;assert.ok(filters);assert.equal(filters.open,false);assert.match(filters.querySelector('summary')?.textContent??'',/^Filters$/)
  filters.open=true
  assert.match(region.textContent??'',/15\+/);assert.match(region.textContent??'',/20\+/);assert.match(region.textContent??'',/Open\s*\+200/);assert.match(region.textContent??'',/\+150/)
  const trigger=host.querySelector<HTMLSelectElement>('[aria-label="Odds board sportsbook"]')!
  assert.equal(trigger.dataset.showLabel,'true')
  assert.equal(trigger.selectedOptions[0].textContent,'FanDuel')
  const gameFilter=host.querySelector('select[aria-label="Odds board game"] option[value="12"]')!
  assert.equal(gameFilter.getAttribute('data-team'),away.abbreviation)
  assert.equal(gameFilter.getAttribute('data-opponent'),team.abbreviation)
  assert.equal(host.querySelector('select[aria-label="Odds board team"] option[value="'+team.id+'"]')?.getAttribute('data-team'),team.abbreviation)
  assert.ok(region.querySelector('[aria-label^="Shortened:"]'));assert.ok(region.querySelector('[aria-label^="Lengthened:"]'))
  const link=region.querySelector<HTMLAnchorElement>('a[aria-label="Analyze Amy Adams 15+ Points, FanDuel, last seen +150"]')!;const target=new URL(link.href);assert.equal(target.searchParams.get('game'),'12');assert.equal(target.searchParams.get('book'),'fanduel');assert.equal(target.searchParams.get('line'),'15');assert.equal(target.searchParams.get('type'),'milestone');assert.equal(target.searchParams.get('mode'),'pregame');assert.equal(link.dataset.prefetch,'false')
  assert.ok(link.closest('tr')!.querySelector('th [aria-label="Observed market picks: 1,000"]'))
  assert.equal(region.querySelector<HTMLAnchorElement>('a[aria-label="Analyze Bea Baker 15+ Points, FanDuel, last seen +300"]')!.closest('tr')!.querySelector('th [aria-label^="Observed market picks"]')?.getAttribute('aria-label'),'Observed market picks: unavailable')
  const firstCell=link.closest('td')!;assert.equal(firstCell.querySelectorAll('time').length,0);assert.ok(firstCell.querySelector('[aria-label="Estimated picks: 857"]'));assert.doesNotMatch(firstCell.textContent??'',/11\/2|2026/)
  const second=region.querySelector<HTMLAnchorElement>('a[aria-label="Analyze Amy Adams 20+ Points, FanDuel, last seen +220"]')!.closest('td')!;assert.ok(second.querySelector('[aria-label="Estimated picks: 143"]'))
  assert.ok(region.querySelector<HTMLAnchorElement>('a[aria-label="Analyze Bea Baker 15+ Points, FanDuel, last seen +300"]')!.closest('td')!.querySelector('[aria-label="Estimated picks: unavailable"]'))
  const other=region.querySelector<HTMLAnchorElement>('a[aria-label="Analyze Cam Clark 15+ Points, FanDuel, last seen +250"]')!;const otherTarget=new URL(other.href);assert.equal(otherTarget.searchParams.get('game'),'13');assert.equal(otherTarget.searchParams.get('player'),'3');assert.equal(otherTarget.searchParams.get('line'),'15');assert.equal(other.dataset.prefetch,'false')
  region.scrollTop=300;region.scrollLeft=117
  await select('Compare odds to','previous');assert.match(region.textContent??'',/Earlier\s*\+175/)
  assert.equal(region.scrollTop,0,'changing filters starts at the first result')
  assert.equal(region.scrollLeft,117,'changing comparison preserves the selected columns')
  await select('Sort odds board','lengthened');assert.match(region.querySelector('tbody tr')?.textContent??'',/Bea Baker/)
  await select('Sort by milestone','20');assert.match(region.querySelector('tbody tr')?.textContent??'',/Amy Adams/)
  assert.match(filters.querySelector('summary')?.textContent??'',/2 active/);filters.open=false;filters.open=true
  assert.equal(host.querySelector<HTMLSelectElement>('[aria-label="Compare odds to"]')?.value,'previous');assert.equal(host.querySelector<HTMLSelectElement>('[aria-label="Sort by milestone"]')?.value,'20')
  assert.equal(host.querySelector('[role="tooltip"]'),null)
 }finally{await act(async()=>root.unmount());host.remove();globalThis.fetch=original}
})

test('phase checks preserve the grid across failed refresh and resume, but hide a corrected phase',async()=>{
 const originalFetch=globalThis.fetch,originalNow=Date.now;let clock=originalNow(),calls=0,release:((response:Response)=>void)|undefined
 Date.now=()=>clock
 const games=[game,otherGame],corrected={...game,datetime:new Date(Date.parse(game.datetime!)-60000).toISOString()},revised=[corrected,otherGame]
 const result=(items:PaintGame[],checkedAt:number)=>Response.json(nbaSelectPackedBoard(nbaPackFullBoard({...data,games:items,phaseCheckedAt:checkedAt}),'fanduel'))
 globalThis.fetch=async()=>{calls++;if(calls===1)return result(games,clock-1000);return await new Promise<Response>(resolve=>{release=resolve})}
 const host=document.createElement('div');document.body.append(host);const root=createRoot(host)
 const render=(phaseCheck:NbaOddsBoardPhaseCheck|null)=>root.render(createElement(fixture.exports.PaintFullOddsBoard,{date:data.date,games,phaseCheck}))
 const token=(items:PaintGame[],at:number):NbaOddsBoardPhaseCheck=>({date:data.date,mode:'pregame',receivedAt:at,phase:{date:data.date,checkedAt:at,signature:nbaOddsBoardPhaseSignature(items)!}})
 try{
  await act(async()=>{render(null);await new Promise(done=>setTimeout(done,20))})
  const original=host.querySelector<HTMLElement>('[aria-label="NBA milestone odds board"]');assert.ok(original);assert.equal(calls,1)
  original.scrollLeft=117;await act(async()=>original.dispatchEvent(new dom.window.Event('scroll',{bubbles:true})))
  clock+=10;await act(async()=>render(token(games,clock)))
  assert.ok(host.querySelector('[aria-label="NBA milestone odds board"]')===original,'a matching phase must keep the original grid');assert.equal(calls,1,'matching phase must not reload the grid')
  clock+=10;await act(async()=>{render(token(revised,clock));await new Promise(done=>setTimeout(done,0))})
  assert.ok(host.querySelector('[aria-label="NBA milestone odds board"]')===null,'a superseded grid must be hidden');assert.equal(calls,2);assert.ok(release)
  clock+=10;await act(async()=>{release!(result(revised,clock));await new Promise(done=>setTimeout(done,20))})
  assert.equal(host.querySelector<HTMLElement>('[aria-label="NBA milestone odds board"]')?.scrollLeft,117);assert.equal(calls,2,'correction must not cause a duplicate full fetch')
  clock+=10;await act(async()=>render({date:data.date,mode:'pregame',phase:null,receivedAt:clock}))
  assert.ok(host.querySelector('[aria-label="NBA milestone odds board"]'));assert.match(host.textContent??'',/Showing last verified prices/)
  assert.equal(host.querySelector('table a'),null,'unverified game time disables the quote drilldown')
  clock+=10;await act(async()=>render(token(revised,clock)))
  assert.equal(host.querySelector<HTMLElement>('[aria-label="NBA milestone odds board"]')?.scrollLeft,117);assert.equal(calls,2)
  Object.defineProperty(dom.window.document,'visibilityState',{value:'hidden',configurable:true});await act(async()=>dom.window.document.dispatchEvent(new dom.window.Event('visibilitychange')))
  clock+=10;Object.defineProperty(dom.window.document,'visibilityState',{value:'visible',configurable:true});await act(async()=>dom.window.document.dispatchEvent(new dom.window.Event('visibilitychange')))
  assert.ok(host.querySelector('[aria-label="NBA milestone odds board"]'));assert.match(host.textContent??'',/Showing last verified prices/)
  const beforeResume=clock-5;clock+=5
  await act(async()=>render({date:data.date,mode:'pregame',receivedAt:clock,phase:{date:data.date,checkedAt:beforeResume,signature:nbaOddsBoardPhaseSignature(revised)!}}))
  assert.match(host.textContent??'',/Showing last verified prices/,'a cached check before resume cannot restore the verified state')
  clock+=10;await act(async()=>render(token(revised,clock)));assert.equal(host.querySelector<HTMLElement>('[aria-label="NBA milestone odds board"]')?.scrollLeft,117);assert.equal(calls,2)
 }finally{await act(async()=>root.unmount());host.remove();globalThis.fetch=originalFetch;Date.now=originalNow;Object.defineProperty(dom.window.document,'visibilityState',{value:'visible',configurable:true})}
})

test('an in-flight old grid is hidden and replaced when a newer token corrects tipoff',async()=>{
 const originalFetch=globalThis.fetch,originalNow=Date.now;let clock=originalNow(),calls=0;Date.now=()=>clock
 const games=[game,otherGame],corrected={...game,datetime:new Date(Date.parse(game.datetime!)-60000).toISOString()},revised=[corrected,otherGame]
 let releaseFirst:((response:Response)=>void)|undefined,releaseSecond:((response:Response)=>void)|undefined
 globalThis.fetch=async()=>{calls++;return await new Promise<Response>(resolve=>{if(calls===1)releaseFirst=resolve;else releaseSecond=resolve})}
 const result=(items:PaintGame[],checkedAt:number)=>Response.json(nbaSelectPackedBoard(nbaPackFullBoard({...data,games:items,phaseCheckedAt:checkedAt}),'fanduel'))
 const host=document.createElement('div');document.body.append(host);const root=createRoot(host)
 const render=(phaseCheck:NbaOddsBoardPhaseCheck|null)=>root.render(createElement(fixture.exports.PaintFullOddsBoard,{date:data.date,games,phaseCheck}))
 const started=clock
 try{
  await act(async()=>render(null));assert.ok(releaseFirst)
  clock+=10;const phaseCheck:NbaOddsBoardPhaseCheck={date:data.date,mode:'pregame',receivedAt:clock,phase:{date:data.date,checkedAt:clock,signature:nbaOddsBoardPhaseSignature(revised)!}}
  await act(async()=>render(phaseCheck))
  clock+=10;await act(async()=>{releaseFirst!(result(games,started));await new Promise(done=>setTimeout(done,20))})
  assert.ok(host.querySelector('[aria-label="NBA milestone odds board"]')===null,'a superseded grid must be hidden');assert.equal(calls,2);assert.ok(releaseSecond)
  clock+=10;await act(async()=>{releaseSecond!(result(revised,clock));await new Promise(done=>setTimeout(done,20))})
  assert.ok(host.querySelector('[aria-label="NBA milestone odds board"]'));assert.equal(calls,2)
 }finally{await act(async()=>root.unmount());host.remove();globalThis.fetch=originalFetch;Date.now=originalNow}
})

test('an expired phase check labels the existing grid without starting another request',async()=>{
 const originalFetch=globalThis.fetch;let calls=0
 const checkedAt=Date.now()-NBA_ODDS_BOARD_PHASE_MAX_AGE+1200
 globalThis.fetch=async()=>{calls++;return Response.json(nbaSelectPackedBoard(nbaPackFullBoard({...data,phaseCheckedAt:checkedAt}),'fanduel'))}
 const host=document.createElement('div');document.body.append(host);const root=createRoot(host)
 try{
  await act(async()=>{root.render(createElement(fixture.exports.PaintFullOddsBoard,{date:data.date,games:[game,otherGame]}));await new Promise(done=>setTimeout(done,30))})
  assert.ok(host.querySelector('[aria-label="NBA milestone odds board"]'))
  await act(async()=>{await new Promise(done=>setTimeout(done,1350))})
  assert.ok(host.querySelector('[aria-label="NBA milestone odds board"]'));assert.match(host.textContent??'',/Showing last verified prices/);assert.equal(calls,1)
 }finally{await act(async()=>root.unmount());host.remove();globalThis.fetch=originalFetch}
})

test('Live keeps its own prices and cached pre-resume proof cannot mark them verified again',async()=>{
 const priorFetch=globalThis.fetch,priorNow=Date.now;let now=priorNow();Date.now=()=>now
 ;(globalThis as typeof globalThis&{oddsBoardTestMode:string}).oddsBoardTestMode='live'
 const games=[game,otherGame],host=document.createElement('div');document.body.append(host);const root=createRoot(host)
 globalThis.fetch=async()=>Response.json(nbaSelectPackedBoard(nbaPackFullBoard({...data,phaseCheckedAt:now-15000}),'fanduel'))
 const render=(phaseCheck:NbaOddsBoardPhaseCheck|null)=>root.render(createElement(fixture.exports.PaintFullOddsBoard,{date:data.date,games,phaseCheck}))
 try{
  await act(async()=>{render(null);await new Promise(done=>setTimeout(done,20))})
  const grid=host.querySelector('[aria-label="NBA milestone odds board"]');assert.ok(grid);assert.match(grid.textContent??'',/Last seen/);assert.match(grid.textContent??'',/First seen\s*\+200/)
  const comparison=host.querySelector<HTMLSelectElement>('[aria-label="Compare odds to"]')!;assert.equal(comparison.value,'opening');comparison.value='previous';await act(async()=>comparison.dispatchEvent(new dom.window.Event('change',{bubbles:true})));assert.match(grid.textContent??'',/Earlier\s*\+175/)
  Object.defineProperty(dom.window.document,'visibilityState',{value:'hidden',configurable:true});await act(async()=>dom.window.document.dispatchEvent(new dom.window.Event('visibilitychange')))
  now+=10;Object.defineProperty(dom.window.document,'visibilityState',{value:'visible',configurable:true});await act(async()=>dom.window.document.dispatchEvent(new dom.window.Event('visibilitychange')))
  assert.equal(host.querySelector('[aria-label="NBA milestone odds board"]'),grid);assert.match(host.textContent??'',/Showing last verified prices/)
  now+=10;await act(async()=>render({date:data.date,mode:'live',receivedAt:now,phase:{date:data.date,checkedAt:now-15000,signature:nbaOddsBoardPhaseSignature(games)!}}))
  assert.match(host.textContent??'',/Showing last verified prices/,'cached proof cannot certify the resumed Live prices')
  now+=10;await act(async()=>render({date:data.date,mode:'live',receivedAt:now,phase:{date:data.date,checkedAt:now,signature:nbaOddsBoardPhaseSignature(games)!}}));assert.ok(host.querySelector('[aria-label="NBA milestone odds board"]'))
 }finally{await act(async()=>root.unmount());host.remove();globalThis.fetch=priorFetch;Date.now=priorNow;(globalThis as typeof globalThis&{oddsBoardTestMode:string}).oddsBoardTestMode='pregame';Object.defineProperty(dom.window.document,'visibilityState',{value:'visible',configurable:true})}
})


test('final results mark only verified exact player/team rungs without replacing the board',async()=>{
 const original=globalThis.fetch
 globalThis.fetch=async()=>Response.json(nbaSelectPackedBoard(nbaPackFullBoard({...data,phaseCheckedAt:Date.now()}),'fanduel'))
 const host=document.createElement('div');document.body.append(host);const root=createRoot(host)
 const outcomes=new Map([['12:1',{gameId:12,playerId:1,teamId:1,value:17}],['12:2',{gameId:12,playerId:2,teamId:999,value:30}]])
 try{
  await act(async()=>{root.render(createElement(fixture.exports.PaintFullOddsBoard,{date:data.date,games:[game,otherGame],selectedBook:'fanduel',finalOutcomes:outcomes}));await new Promise(done=>setTimeout(done,30))})
  const rows=[...host.querySelectorAll('tbody tr')]
  assert.match(rows[0].textContent!,/Final 17/);assert.match(rows[0].textContent!,/Hit/);assert.match(rows[0].textContent!,/Miss/)
  assert.doesNotMatch(rows[1].textContent!,/Final|Hit|Miss/)
  assert.match(rows[0].textContent!,/Last seen/)
 }finally{await act(async()=>root.unmount());host.remove();globalThis.fetch=original}
})
