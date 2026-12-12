import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { act, createElement, type ComponentType } from 'react'
import { publicSharePlayerKey, type PublicShareSeries } from '../src/lib/publicPickShares'

const require=createRequire(import.meta.url), {JSDOM}=require('jsdom')
const dom=new JSDOM('<!doctype html><html><body></body></html>',{url:'https://www.slipsurge.com/the-sideline'})
Object.assign(globalThis,{window:dom.window,document:dom.window.document,HTMLElement:dom.window.HTMLElement,HTMLSelectElement:dom.window.HTMLSelectElement,IS_REACT_ACT_ENVIRONMENT:true})
Object.assign(globalThis,{getComputedStyle:dom.window.getComputedStyle.bind(dom.window)})
Object.defineProperty(document,'visibilityState',{value:'visible',configurable:true})
const {createRoot}=await import('react-dom/client')
type Phase={gameId:string;token:string|null;observedAt:string|null;checkedAt:number;accessDenied?:boolean}
const compiled={exports:{} as {BoardHarness:ComponentType<{date:string;phase?:Phase|null}>}}
const bundled=await build({stdin:{contents:"import {useState} from 'react'; import {NflOddsBoard} from './src/app/the-sideline/NflOddsBoard'; export function BoardHarness(props){const [market,onMarket]=useState('receiving_yards');const [vendor,onVendor]=useState('draftkings');return <NflOddsBoard {...props} market={market} onMarket={onMarket} vendor={vendor} onVendor={onVendor}/>}",resolveDir:resolve('.'),loader:'tsx'},bundle:true,write:false,outfile:'nfl-board-ui.cjs',platform:'node',format:'cjs',jsx:'automatic',tsconfig:'tsconfig.json',external:['react','react-dom'],loader:{'.css':'empty'},plugins:[{name:'logo',setup(builder){builder.onResolve({filter:/watchBookUpdates$/},()=>({path:'refresh',namespace:'stub'}));builder.onLoad({filter:/^refresh$/,namespace:'stub'},()=>({contents:'export function watchBookUpdates(league,run){window.addEventListener("test-books",run);return ()=>window.removeEventListener("test-books",run)}',loader:'ts'}));builder.onResolve({filter:/^next\/image$/},()=>({path:'image',namespace:'stub'}));builder.onLoad({filter:/^image$/,namespace:'stub'},()=>({contents:'export default function Image({src,alt}) { return <img src={src} alt={alt}/> }',loader:'tsx'}))}}]})
new Function('module','exports','require',bundled.outputFiles[0].text)(compiled,compiled.exports,require)
const quote=(game:string,id:number,name:string,team:string,line:number,price:number,previous:number|null,opening:number|null=previous)=>[game,id,name,team,'WR','receiving_yards','draftkings',line,price,'2020-11-02T21:29:00.000Z',previous,previous==null?null:'2020-11-02T20:29:00.000Z',opening,false]
const payload={date:'2020-11-02',games:[{id:'one',away:'SEA',home:'CHI',status:'ready'},{id:'two',away:'MIA',home:'NYJ',status:'ready'}],markets:['receiving_yards'],books:['draftkings'],market:'receiving_yards',book:'draftkings',quotes:[quote('one',1,'Alpha','SEA',25,150,200),quote('one',1,'Alpha','SEA',50,100,200),quote('two',2,'Beta','MIA',25,-140,-110),quote('two',2,'Beta','MIA',50,300,200)],identities:[['one',1,'Alpha','SEA','https://static.www.nfl.com/alpha.png',[]]],teams:[['one','SEA','#002244','#69BE28','https://a.espncdn.com/sea.png'],['two','MIA','#008E97','#FC4C02','https://a.espncdn.com/mia.png']],phaseToken:'a'.repeat(64),phaseObservedAt:new Date().toISOString(),nextStart:null}
async function mount(value:typeof payload=payload,fetcher?:typeof fetch){const old=globalThis.fetch;globalThis.fetch=fetcher??(async()=>Response.json({...value,phaseObservedAt:new Date().toISOString()}));const host=document.createElement('div');document.body.append(host);const root=createRoot(host);await act(async()=>{root.render(createElement(compiled.exports.BoardHarness,{date:'2020-11-02'}));await new Promise(resolve=>setTimeout(resolve,10))});return{host,phase:async(phase:Phase)=>{await act(async()=>{root.render(createElement(compiled.exports.BoardHarness,{date:'2020-11-02',phase}));await new Promise(resolve=>setTimeout(resolve,10))})},close:async()=>{await act(async()=>root.unmount());host.remove();globalThis.fetch=old}}}
async function select(host:HTMLElement,name:string,value:string){const node=host.querySelector<HTMLSelectElement>(`select[aria-label="${name}"]`)!;assert.ok(node);await act(async()=>{node.value=value;node.dispatchEvent(new dom.window.Event('change',{bubbles:true}))})}

test('the public window replaces repeated warnings only before confirmed openings',async()=>{
 const early=new Date(Date.now()+3600_000).toISOString()
 for(const [first,second,expected] of [[early,early,0],[early,undefined,1],[new Date(Date.now()-10000).toISOString(),undefined,2]] as const){
  const ui=await mount({...payload,games:payload.games.map((game,i)=>({...game,publicPicksOpenAt:i?second:first}))})
  try{
   assert.equal(ui.host.textContent?.match(/Picks open /g)?.length??0,expected===2?0:1)
   assert.equal(ui.host.textContent?.match(/Public shares unavailable/g)?.length??0,expected)
   assert.equal(ui.host.querySelectorAll('tbody td [aria-label="Recorded picks: unavailable"]').length,2*expected)
   assert.equal(ui.host.querySelectorAll('[data-live-odds]').length,4)
  }finally{await ui.close()}
 }
})

test('Missing shares are identified once in the fixed player header, including across multiple rungs',async()=>{
 const ui=await mount()
 try{
  const headers=ui.host.querySelectorAll('tbody th[scope=row]')
  assert.ok(headers.length>0)
  for(const header of headers){
   assert.match(header.textContent??'',/Public shares unavailable/)
   assert.equal(header.parentElement?.textContent?.match(/Public shares unavailable/g)?.length,1)
  }
 }finally{await ui.close()}
})

test('NFL player header shows selected-market totals and other category shares; full list closes with Escape',async()=>{
 const series:PublicShareSeries={opening:null,previous:null,current:{team:null,category:null,picks:{count:321,at:'2020-11-02T20:00:00Z'}},markets:[
  ['receiving_yards',321,.4,.3,.35,'2020-11-02T20:00:00Z','2020-11-02T18:00:00Z','2020-11-02T19:00:00Z',0],
  ['receptions',400,.5,.6,.55,'2020-11-02T20:00:00Z','2020-11-02T18:00:00Z','2020-11-02T19:00:00Z',0,[.3,.2,.25,'2020-11-02T20:00:00Z','2020-11-02T18:00:00Z','2020-11-02T19:00:00Z']],
  ['anytime_td',80,.1,.1,.1,'2020-11-02T20:00:00Z','2020-11-02T18:00:00Z','2020-11-02T19:00:00Z',1],
 ]}
 const value={...payload,publicShares:{[publicSharePlayerKey('one',1,'SEA')]:series}},ui=await mount(value)
 window.requestAnimationFrame=callback=>{callback(0);return 1};window.cancelAnimationFrame=()=>{}
 try{
  const header=ui.host.querySelector('tbody th')!
  assert.ok(header.querySelector('[aria-label="Observed market picks: 321"]'));assert.match(header.textContent??'',/Receiving Yards/)
  assert.match(header.textContent??'',/Receptions50.0%30.0%/);assert.ok(header.querySelector('[aria-label^="Category share:"][aria-label*="lost 10.00"]'));assert.ok(header.querySelector('[aria-label^="Team share:"][aria-label*="gained 10.00"]'));assert.match(header.textContent??'',/Anytime TD10.0%/)
  const button=header.querySelector<HTMLButtonElement>('[aria-haspopup="dialog"]')!;button.focus();await act(async()=>button.click())
  const dialog=document.querySelector('[role="dialog"]')!;assert.equal(dialog.getAttribute('aria-label'),'Alpha market shares');assert.equal(dialog.querySelectorAll('tbody tr').length,3)
  assert.match(dialog.textContent??'',/Category mix changed/);assert.match(dialog.textContent??'',/321/)
  assert.match(dialog.textContent??'',/Category shareTeam share/);assert.match(dialog.textContent??'',/20.0% → 30.0%/);assert.match(dialog.textContent??'',/\+10.00/);assert.match(dialog.textContent??'',/−10.00/)
  await act(async()=>window.dispatchEvent(new dom.window.KeyboardEvent('keydown',{key:'Escape',bubbles:true})))
  assert.equal(document.querySelector('[role="dialog"]'),null);assert.equal(document.activeElement===button,true)
 }finally{await ui.close()}
})

test('NFL recorded category decline with changed mix remains findable under loss, and missing history has its own filter',async()=>{
 const point=(count:number,total:number,at:string,coverage:string)=>({value:count/total,count,total,at,coverage,pool:2})
 const series:PublicShareSeries={opening:{team:null,category:point(7,83,'2020-11-02T19:00:00Z','receiving_yards|receptions')},previous:null,current:{team:null,category:point(254,3157,'2020-11-02T20:00:00Z','receiving_yards|receptions|anytime_td')}}
 const value={...payload,publicShares:{[publicSharePlayerKey('one',1,'SEA')]:series}},ui=await mount(value)
 try{
  await select(ui.host,'Category share movement','loss');assert.match(ui.host.querySelector('tbody')!.textContent!,/Alpha/);assert.doesNotMatch(ui.host.querySelector('tbody')!.textContent!,/Beta/)
  assert.match(ui.host.querySelector('tbody')!.textContent!,/8\.4% → 8\.0%/);assert.match(ui.host.querySelector('tbody')!.textContent!,/−0\.39/);assert.match(ui.host.querySelector('tbody')!.textContent!,/Category mix changed/)
  await select(ui.host,'Category share movement','gain');assert.doesNotMatch(ui.host.querySelector('tbody')?.textContent??'',/Alpha/)
  await select(ui.host,'Category share movement','flat');assert.doesNotMatch(ui.host.querySelector('tbody')?.textContent??'',/Alpha/)
  await select(ui.host,'Category share movement','unavailable');assert.match(ui.host.querySelector('tbody')!.textContent!,/Beta/);assert.doesNotMatch(ui.host.querySelector('tbody')!.textContent!,/Alpha/)
  await select(ui.host,'Category share movement','any');await select(ui.host,'Odds movement','unavailable');assert.equal(ui.host.querySelectorAll('tbody tr').length,0)
 }finally{await ui.close()}
})
test('finished games show exact final totals and each priced rung gets its own hit or miss',async()=>{
 const value={...payload,finals:[['one',1,'SEA',25],['two',2,'MIA',0]],finalGames:['one','two']}
 const ui=await mount(value)
 try{
  const rows=[...ui.host.querySelectorAll('tbody tr')]
  const alpha=rows.find(row=>row.textContent?.includes('Alpha'))!
  const beta=rows.find(row=>row.textContent?.includes('Beta'))!
  assert.match(alpha.textContent??'',/Final 25/)
  assert.equal(alpha.querySelectorAll('[data-result="hit"]').length,1)
  assert.equal(alpha.querySelectorAll('[data-result="miss"]').length,1)
  assert.match(beta.textContent??'',/Final 0/)
  assert.equal(beta.querySelectorAll('[data-result="miss"]').length,2)
  await select(ui.host,'Odds board team','SEA')
  assert.equal(ui.host.querySelectorAll('tbody tr').length,1)
  assert.match(ui.host.textContent??'',/Final 25/)
 }finally{await ui.close()}
})
test('missing final stats remain unavailable instead of fabricating zero or a loss',async()=>{
 const ui=await mount({...payload,finalGames:['one']} as typeof payload)
 try{assert.match(ui.host.textContent??'',/Final · stat unavailable/);assert.equal(ui.host.querySelectorAll('[data-result]').length,0)}finally{await ui.close()}
})
test('the Market menu opens separate scorer boards with named columns', async () => {
  const ui = await mount(payload, async input => {
    const market = new URL(String(input), 'https://www.slipsurge.com').searchParams.get('market')
    const scorer = market === 'anytime_td' || market === 'first_td'
    const row = quote('one', 1, 'Alpha', 'SEA', 0.5, market === 'anytime_td' ? 125 : 900, null, 200)
    row[5] = market
    return Response.json({ ...payload, market, quotes: scorer ? [row] : payload.quotes, phaseObservedAt: new Date().toISOString() })
  })
  try {
    const menu = ui.host.querySelector<HTMLSelectElement>('[aria-label="Odds board market"]')!
    for (const [market, label, price] of [['anytime_td', 'Anytime Touchdown', 125], ['first_td', 'First Touchdown', 900]] as const) {
      assert.equal([...menu.options].find(option => option.value === market)?.text, label)
      await select(ui.host, 'Odds board market', market)
      const region = ui.host.querySelector(`[aria-label="${label} odds and movement"]`)!
      assert.equal(region.querySelector('thead th:last-child')?.textContent, label)
      assert.match(region.querySelector('tbody')?.textContent ?? '', new RegExp(`Last seen \\+${price}`))
      assert.equal(ui.host.querySelector('[aria-label="Sort odds board milestone"]'), null)
    }
  } finally {
    await ui.close()
  }
})
test('all games and exact milestones show prices, movement and no public timestamps',async()=>{const ui=await mount();try{const text=ui.host.textContent??'';assert.match(text,/25\+/);assert.match(text,/50\+/);assert.match(text,/Alpha/);assert.match(text,/Beta/);assert.match(text,/Open \+200/);assert.match(text,/Last seen/);assert.doesNotMatch(text,/2020-11-02|Nov 2|\d:\d\d (AM|PM)/);assert.ok(ui.host.querySelector('[aria-label="NFL milestone odds and movement"]'))}finally{await ui.close()}})
test('rungs show estimated counts, actual zero and unavailable picks independently',async()=>{const value={...payload,picks:[['one',1,'SEA','receiving_yards','draftkings',25,1234,true],['one',1,'SEA','receiving_yards','draftkings',50,0,false]]};const ui=await mount(value);try{const row=ui.host.querySelector('tbody tr')!;const cells=row.querySelectorAll('td');assert.ok(cells[0].querySelector('[aria-label="Estimated picks: 1,234"]'));assert.ok(cells[1].querySelector('[aria-label="Recorded picks: 0"]'));assert.equal(cells[1].querySelector('[data-estimated]'),null);assert.ok(ui.host.querySelectorAll('tbody tr')[1].querySelector('[aria-label="Recorded picks: unavailable"]'))}finally{await ui.close()}})
test('saved player face, team logo and matching team gradient appear once per player',async()=>{const ui=await mount();try{const face=ui.host.querySelector<HTMLImageElement>('img[alt="Alpha headshot"]');assert.ok(face);const frame=face.parentElement!,avatar=frame.parentElement!;assert.equal(frame.querySelector('img[alt="SEA logo"]'),null,'Team badge stays outside the portrait clipping frame');assert.match(avatar.style.background,/linear-gradient/);assert.match(avatar.style.background,/rgb\(0, 34, 68\)/);assert.ok(avatar.querySelector('img[alt="SEA logo"]'));assert.equal(ui.host.querySelectorAll('img[alt="Alpha headshot"]').length,1);assert.equal(ui.host.querySelectorAll('img[alt="Beta headshot"]').length,0)}finally{await ui.close()}})
test('sorting by a chosen milestone ranks the requested direction, not another rung',async()=>{const ui=await mount();try{await select(ui.host,'Sort odds board milestone','50');await select(ui.host,'Sort odds board','lengthened');assert.match(ui.host.querySelector('tbody tr th')?.textContent??'',/Beta/)}finally{await ui.close()}})
test('primary controls stay visible while optional filters show their active count',async()=>{const ui=await mount();try{const details=ui.host.querySelector('details');assert.ok(details);assert.equal(details.open,false);assert.ok(ui.host.querySelector('select[aria-label="Sort odds board"]')?.closest('details')==null);assert.ok(ui.host.querySelector('input[aria-label="Find odds board player"]')?.closest('details')==null);await act(async()=>{details.open=true});await select(ui.host,'Odds board team','SEA');await select(ui.host,'Compare odds to','earlier');assert.match(details.querySelector('summary')?.textContent??'',/2 active/);assert.match(ui.host.querySelector('tbody')?.textContent??'',/Alpha/);assert.doesNotMatch(ui.host.querySelector('tbody')?.textContent??'',/Beta/)}finally{await ui.close()}})
test('the board distinguishes partial source coverage from missing selected prices', async () => {
  const value = { ...payload, games: [
    payload.games[0], { ...payload.games[1], status: 'incomplete' },
    { id: 'three', away: 'BUF', home: 'NE', status: 'unavailable' },
  ] }
  const ui = await mount(value)
  try {
    const status = () => [...ui.host.querySelectorAll('[role="status"]')].map(node => node.textContent).join(' ')
    assert.match(status(), /No saved prices for this market and sportsbook in BUF @ NE/)
    assert.doesNotMatch(status(), /MIA @ NYJ/)
    assert.match(ui.host.querySelector('option[value="two"]')?.textContent ?? '', /partial source coverage/)
    await select(ui.host, 'Odds board game', 'two')
    assert.match(status(), /Showing saved prices/)
    assert.match(ui.host.querySelector('tbody')?.textContent ?? '', /Beta/)
    assert.doesNotMatch(ui.host.querySelector('tbody')?.textContent ?? '', /Alpha/)
    assert.doesNotMatch(status(), /BUF @ NE/)
    await select(ui.host, 'Odds board game', 'three')
    assert.equal(ui.host.querySelector('tbody'), null)
    assert.match(status(), /No players match these filters/)
  } finally {
    await ui.close()
  }
})

test('O/U prices retain their side, line labels and final result when switching formats',async()=>{
 const requested:string[]=[]
 const ui=await mount(payload,async input=>{
  const format=new URL(String(input),'https://www.slipsurge.com').searchParams.get('format')??'auto';requested.push(format)
  return Response.json({...payload,contract:'over_under',side:format==='under'?'under':'over',quotes:[quote('one',1,'Alpha','SEA',24.5,format==='under'?120:-130,null)],finals:[['one',1,'SEA',24]],finalGames:['one'],phaseObservedAt:new Date().toISOString()})
 })
 try{
  assert.match(ui.host.querySelector('thead')?.textContent??'',/O 24.5/)
  assert.equal(ui.host.querySelector('[data-result="miss"]')?.textContent?.trim(),'Miss')
  await select(ui.host,'Odds board market format','under')
  await act(async()=>{await new Promise(resolve=>setTimeout(resolve,20))})
  assert.ok(requested.includes('under'))
  assert.match(ui.host.querySelector('thead')?.textContent??'',/U 24.5/)
  assert.match(ui.host.querySelector('tbody')?.textContent??'',/\+120/)
  assert.equal(ui.host.querySelector('[data-result="hit"]')?.textContent?.trim(),'Hit')
 }finally{await ui.close()}
})
test('missing opening or earlier observations do not appear as zero movement',async()=>{const value={...payload,quotes:[quote('one',1,'Alpha','SEA',25,150,null)]};const ui=await mount(value);try{assert.match(ui.host.textContent??'',/Open —/);assert.doesNotMatch(ui.host.querySelector('tbody')?.textContent??'',/Unchanged/);await select(ui.host,'Compare odds to','earlier');assert.match(ui.host.textContent??'',/Earlier —/);assert.doesNotMatch(ui.host.querySelector('tbody')?.textContent??'',/Unchanged/)}finally{await ui.close()}})
test('opening and earlier compare different recorded baselines without inventing zeroes',async()=>{const value={...payload,quotes:[quote('one',1,'Alpha','SEA',25,-870,-870,-940)]};const ui=await mount(value);try{assert.match(ui.host.textContent??'',/Open -940/);assert.ok(ui.host.querySelector('[aria-label^="Lengthened:"]'));assert.doesNotMatch(ui.host.querySelector('tbody')?.textContent??'',/Unchanged/);await select(ui.host,'Compare odds to','earlier');assert.match(ui.host.textContent??'',/Earlier -870/);assert.ok(ui.host.querySelector('[aria-label="Unchanged: 0.00 probability points"]'))}finally{await ui.close()}})
test('a changed phase hides old prices while loading and restores filters and scroll',async()=>{
  let count=0,finish:((r:Response)=>void)|null=null
  const fetcher=async()=>{count++;if(count===1)return Response.json({...payload,phaseObservedAt:new Date().toISOString()});return await new Promise<Response>(resolve=>{finish=resolve})}
  const ui=await mount(payload,fetcher)
  try{
    await select(ui.host,'Odds board team','SEA')
    const area=ui.host.querySelector<HTMLElement>('[aria-label="NFL milestone odds and movement"]')!;area.scrollLeft=73;area.dispatchEvent(new dom.window.Event('scroll'))
    await new Promise(resolve=>setTimeout(resolve,5))
    const observedAt=new Date().toISOString();await ui.phase({gameId:'one',token:'b'.repeat(64),observedAt,checkedAt:Date.now()})
    assert.equal(ui.host.querySelector('table'),null);assert.match(ui.host.textContent??'',/Checking pregame prices/);assert.equal(count,2)
    assert.ok(finish);await act(async()=>{finish!(Response.json({...payload,phaseToken:'b'.repeat(64),phaseObservedAt:new Date().toISOString()}));await new Promise(resolve=>setTimeout(resolve,10))})
    assert.equal(ui.host.querySelector<HTMLSelectElement>('[aria-label="Odds board team"]')?.value,'SEA')
    assert.equal(ui.host.querySelector<HTMLElement>('[aria-label="NFL milestone odds and movement"]')?.scrollLeft,73)
  }finally{await ui.close()}
})
test('a failed phase check keeps the same table explicitly marked last verified',async()=>{const ui=await mount();try{const table=ui.host.querySelector('table');assert.ok(table);await new Promise(resolve=>setTimeout(resolve,5));await ui.phase({gameId:'one',token:null,observedAt:null,checkedAt:Date.now()});assert.equal(ui.host.querySelector('table'),table);assert.match(ui.host.textContent??'',/Showing last verified prices/)}finally{await ui.close()}})

test('slightly future proof stays blocked until real browser time catches up, then recovers without new prices',async()=>{
  const observedAt=new Date(Date.now()+500).toISOString()
  let requests=0
  const ui=await mount(payload,async()=>{requests++;return Response.json({...payload,phaseObservedAt:observedAt})})
  try{
    assert.equal(ui.host.querySelector('table'),null,'future receipt is not accepted')
    await act(async()=>{await new Promise(resolve=>setTimeout(resolve,600))})
    assert.ok(ui.host.querySelector('table'),'unchanged valid receipt recovers after actual time catches up')
    assert.equal(requests,1,'no quote or timestamp was re-fetched or rewritten')
  }finally{await ui.close()}
})

test('a pending game-time check preserves the real book catalog while withholding unverified prices',async()=>{
  const value={...payload,books:['draftkings','kalshi','polymarket','novig','prophetx']}
  let count=0
  const ui=await mount(value,async()=>{count++;if(count===1)return Response.json({...value,phaseObservedAt:new Date().toISOString()});return await new Promise<Response>(()=>{})})
  try{
    await new Promise(resolve=>setTimeout(resolve,5))
    await ui.phase({gameId:'one',token:'b'.repeat(64),observedAt:new Date().toISOString(),checkedAt:Date.now()})
    assert.equal(ui.host.querySelector('table'),null,'unverified quotes stay blocked')
    assert.deepEqual([...ui.host.querySelectorAll<HTMLOptionElement>('[aria-label="Odds board sportsbook"] option')].map(option=>option.value),value.books)
  }finally{await ui.close()}
})
test('resuming a throttled tab labels the last verified table and bounds its age',async()=>{
  const original=Date.now;let now=original();Date.now=()=>now
  const ui=await mount(payload,async()=>Response.json({...payload,phaseObservedAt:new Date(now).toISOString()}))
  try{
    assert.ok(ui.host.querySelector('table'))
    Object.defineProperty(document,'visibilityState',{value:'hidden',configurable:true});document.dispatchEvent(new dom.window.Event('visibilitychange'));now+=49000
    await act(async()=>{Object.defineProperty(document,'visibilityState',{value:'visible',configurable:true});document.dispatchEvent(new dom.window.Event('visibilitychange'))})
    assert.ok(ui.host.querySelector('table'));assert.match(ui.host.textContent??'',/Showing last verified prices/)
    now+=300000;await ui.phase({gameId:'one',token:null,observedAt:null,checkedAt:now});assert.equal(ui.host.querySelector('table'),null)
  }finally{await ui.close();Date.now=original;Object.defineProperty(document,'visibilityState',{value:'visible',configurable:true})}
})
test('resume retains the filter and marks prices last verified until a fresh observation arrives',async()=>{
  let count=0
  const fetcher=async()=>{count++;return Response.json({...payload,phaseObservedAt:new Date().toISOString()})}
  const ui=await mount(payload,fetcher)
  try{
    await select(ui.host,'Odds board team','SEA')
    Object.defineProperty(document,'visibilityState',{value:'hidden',configurable:true});document.dispatchEvent(new dom.window.Event('visibilitychange'))
    await new Promise(resolve=>setTimeout(resolve,5))
    await act(async()=>{Object.defineProperty(document,'visibilityState',{value:'visible',configurable:true});document.dispatchEvent(new dom.window.Event('visibilitychange'));await new Promise(resolve=>setTimeout(resolve,10))})
    assert.ok(ui.host.querySelector('table'));assert.match(ui.host.textContent??'',/Showing last verified prices/);assert.equal(count,1)
    await new Promise(resolve=>setTimeout(resolve,5));await ui.phase({gameId:'one',token:'a'.repeat(64),observedAt:new Date().toISOString(),checkedAt:Date.now()})
    assert.equal(ui.host.querySelector<HTMLSelectElement>('[aria-label="Odds board team"]')?.value,'SEA');assert.ok(ui.host.querySelector('table'))
  }finally{await ui.close();Object.defineProperty(document,'visibilityState',{value:'visible',configurable:true})}
})
test('a phase change while a request is pending queues one follow-up',async()=>{
  let count=0,finish:((r:Response)=>void)|null=null
  const fetcher=async()=>{count++;if(count===1)return Response.json({...payload,phaseObservedAt:new Date().toISOString()});if(count===2)return await new Promise<Response>(resolve=>{finish=resolve});return Response.json({...payload,phaseToken:'b'.repeat(64),phaseObservedAt:new Date().toISOString()})}
  const ui=await mount(payload,fetcher)
  try{
    await new Promise(resolve=>setTimeout(resolve,5));await ui.phase({gameId:'one',token:'b'.repeat(64),observedAt:new Date().toISOString(),checkedAt:Date.now()});assert.equal(count,2)
    const observedAt=new Date().toISOString();await ui.phase({gameId:'one',token:'c'.repeat(64),observedAt,checkedAt:Date.now()})
    assert.equal(ui.host.querySelector('table'),null);assert.ok(finish)
    await act(async()=>{finish!(Response.json({...payload,phaseToken:'b'.repeat(64),phaseObservedAt:observedAt}));await new Promise(resolve=>setTimeout(resolve,20))})
    assert.equal(count,3)
  }finally{await ui.close();Object.defineProperty(document,'visibilityState',{value:'visible',configurable:true})}
})
test('a pre-resume response arriving late cannot satisfy the new proof requirement',async()=>{
  let count=0,first:((r:Response)=>void)|null=null
  const before=new Date().toISOString()
  const fetcher=async()=>{count++;return await new Promise<Response>(resolve=>{first=resolve})}
  const ui=await mount(payload,fetcher)
  try{
    assert.equal(count,1);Object.defineProperty(document,'visibilityState',{value:'hidden',configurable:true});document.dispatchEvent(new dom.window.Event('visibilitychange'));await new Promise(resolve=>setTimeout(resolve,5))
    await act(async()=>{Object.defineProperty(document,'visibilityState',{value:'visible',configurable:true});document.dispatchEvent(new dom.window.Event('visibilitychange'));await new Promise(resolve=>setTimeout(resolve,10))})
    assert.ok(first);await act(async()=>{first!(Response.json({...payload,phaseObservedAt:before}));await new Promise(resolve=>setTimeout(resolve,10))})
    assert.equal(ui.host.querySelector('table'),null);assert.equal(count,1)
    await new Promise(resolve=>setTimeout(resolve,5));await ui.phase({gameId:'one',token:'a'.repeat(64),observedAt:new Date().toISOString(),checkedAt:Date.now()});assert.ok(ui.host.querySelector('table'))
  }finally{await ui.close();Object.defineProperty(document,'visibilityState',{value:'visible',configurable:true})}
})
test('offline and reconnect preserve last verified prices with a status',async()=>{
  let count=0
  const fetcher=async()=>{count++;return Response.json({...payload,phaseObservedAt:new Date().toISOString()})}
  const ui=await mount(payload,fetcher)
  try{
    await act(async()=>{window.dispatchEvent(new dom.window.Event('offline'))});assert.ok(ui.host.querySelector('table'));assert.match(ui.host.textContent??'',/Showing last verified prices/)
    await new Promise(resolve=>setTimeout(resolve,5));await act(async()=>{window.dispatchEvent(new dom.window.Event('online'));await new Promise(resolve=>setTimeout(resolve,10))})
    assert.ok(ui.host.querySelector('table'));assert.match(ui.host.textContent??'',/Showing last verified prices/);assert.equal(count,1)
    await new Promise(resolve=>setTimeout(resolve,5));await ui.phase({gameId:'one',token:'a'.repeat(64),observedAt:new Date().toISOString(),checkedAt:Date.now()});assert.ok(ui.host.querySelector('table'))
  }finally{await ui.close()}
})
test('changing market cancels a queued old-market refresh',async()=>{
  let count=0,finish:((r:Response)=>void)|null=null
  const initial={...payload,markets:['receiving_yards','rushing_yards']}
  const fetcher=async()=>{count++;if(count===1)return Response.json({...initial,phaseObservedAt:new Date().toISOString()});if(count===2)return await new Promise<Response>(resolve=>{finish=resolve});return Response.json({...initial,market:'rushing_yards',quotes:[],phaseObservedAt:new Date().toISOString()})}
  const ui=await mount(initial,fetcher)
  try{
    await new Promise(resolve=>setTimeout(resolve,5));await ui.phase({gameId:'one',token:'b'.repeat(64),observedAt:new Date().toISOString(),checkedAt:Date.now()});assert.equal(count,2)
    await ui.phase({gameId:'one',token:'c'.repeat(64),observedAt:new Date().toISOString(),checkedAt:Date.now()})
    await select(ui.host,'Odds board market','rushing_yards');assert.equal(count,3);assert.ok(finish)
    await act(async()=>{finish!(Response.json({...initial,phaseObservedAt:new Date().toISOString()}));await new Promise(resolve=>setTimeout(resolve,20))});assert.equal(count,3)
  }finally{await ui.close()}
})

test('denied membership clears the table rather than using the last-seen view',async()=>{
  const ui=await mount()
  try{
    assert.ok(ui.host.querySelector('table'))
    await ui.phase({gameId:'one',token:null,observedAt:null,checkedAt:Date.now(),accessDenied:true})
    assert.equal(ui.host.querySelector('table'),null);assert.match(ui.host.textContent??'',/Odds Board access unavailable/)
  }finally{await ui.close()}
})

test('unavailable players are separated from priced rows and their reason is visible',async()=>{
 const value={...payload,unavailablePlayers:[{gameId:'one',id:3,name:'Out Receiver',team:'SEA',position:'WR',status:'Out',injury:'Hamstring',headshot:null}]}
 const ui=await mount(value)
 try{
  assert.doesNotMatch(ui.host.querySelector('tbody')!.textContent!,/Out Receiver/)
  const group=[...ui.host.querySelectorAll('details')].find(item=>item.querySelector('summary')?.textContent?.includes('Unavailable for this game'))!
  assert.ok(group)
  assert.match(group.querySelector('summary')!.textContent!,/Unavailable for this game/)
  assert.match(group.textContent!,/Out Receiver[\s\S]*Out · Hamstring/)
 }finally{await ui.close()}
})

test('a same-phase broadcast ahead of browser time keeps the prior verified grid, then swaps in place',async()=>{
  let calls=0
  const opens=new Date(Date.now()+3600_000).toISOString()
  const ui=await mount(payload,async()=>{
    calls++
    return Response.json({...payload, games:payload.games.map(game=>({...game,publicPicksOpenAt:opens})),
      phaseObservedAt:new Date(Date.now()+(calls===1?0:450)).toISOString(),
      quotes:calls===1?payload.quotes:[quote('one',1,'Alpha','SEA',25,998,200)]})
  })
  try{
    const grid=ui.host.querySelector('table')
    assert.ok(grid)
    await act(async()=>{window.dispatchEvent(new dom.window.Event('test-books'))})
    assert.equal(calls,2)
    assert.equal(ui.host.querySelector('table'),grid)
    assert.match(ui.host.textContent??'',/Beta/)
    assert.doesNotMatch(ui.host.textContent??'',/998|Public shares unavailable|Checking pregame prices/)
    await act(async()=>{await new Promise(resolve=>setTimeout(resolve,560))})
    assert.equal(ui.host.querySelector('table'),grid)
    assert.match(ui.host.textContent??'',/998/)
    assert.doesNotMatch(ui.host.textContent??'',/Beta/)
    assert.equal(calls,2)
    await ui.phase({gameId:'one',token:null,observedAt:null,checkedAt:Date.now()})
    assert.match(ui.host.textContent??'',/Showing last verified prices/)
    assert.match(ui.host.textContent??'',/Picks open/)
    assert.doesNotMatch(ui.host.textContent??'',/Public shares unavailable/)
  }finally{await ui.close()}
})

test('clock wait cannot bridge a changed phase, a new absence, unverified availability or access denial',async()=>{
  for(const change of [{phaseToken:'b'.repeat(64)},{unavailablePlayers:[{gameId:'one',id:1,name:'Alpha'}]},{availabilityUnavailable:['one']},{denied:true}]){
    let calls=0
    const ui=await mount(payload,async()=>++calls===1
      ?Response.json({...payload,phaseObservedAt:new Date().toISOString()})
      :'denied' in change?new Response(null,{status:403}):Response.json({...payload,...change,phaseObservedAt:new Date(Date.now()+3000).toISOString()}))
    try{
      assert.ok(ui.host.querySelector('table'))
      await act(async()=>{window.dispatchEvent(new dom.window.Event('test-books'))})
      assert.equal(ui.host.querySelector('table'),null)
    }finally{await ui.close()}
  }
})

test('while waiting for browser time, the previous receipt cannot pass kickoff or player availability expiry',async t=>{
  let now=Date.now()
  t.mock.method(Date,'now',()=>now)
  for(const nearKickoff of [false,true]){
    const nextStart=new Date(now+(nearKickoff?1200:3600000)).toISOString()
    const oldAvailability=new Date(now-(nearKickoff?0:88800)).toISOString()
    let count=0
    const ui=await mount(payload,async()=>Response.json({...payload,nextStart,
      availabilityObservedAt:count===0?oldAvailability:new Date(now).toISOString(),
      phaseObservedAt:new Date(now+(count++===0?0:3200)).toISOString()}))
    try{
      assert.ok(ui.host.querySelector('table'))
      await act(async()=>{window.dispatchEvent(new dom.window.Event('test-books'))})
      assert.ok(ui.host.querySelector('table'))
      now+=1400
      await ui.phase({gameId:'one',checkedAt:now,token:payload.phaseToken,observedAt:new Date(now).toISOString()})
      assert.equal(ui.host.querySelector('table'),null)
    }finally{await ui.close()}
  }
})
