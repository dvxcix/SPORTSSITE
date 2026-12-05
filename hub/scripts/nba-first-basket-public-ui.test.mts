import assert from 'node:assert/strict'
import test from 'node:test'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { build } from 'esbuild'
import { act,createElement as h } from 'react'
import { nbaFirstBasketPublic } from '../src/lib/nbaFirstBasketPublic'
const require=createRequire(import.meta.url),{JSDOM}=require('jsdom')
const dom=new JSDOM('<!doctype html><html><body></body></html>',{url:'https://www.slipsurge.com',pretendToBeVisual:true}),win=dom.window
Object.assign(globalThis,{window:win,document:win.document,HTMLElement:win.HTMLElement,Element:win.Element,Node:win.Node,Event:win.Event,MutationObserver:win.MutationObserver,getComputedStyle:win.getComputedStyle,IS_REACT_ACT_ENVIRONMENT:true})
const {createRoot}=await import('react-dom/client')
const requests:{url:string;signal:AbortSignal;resolve:(r:Response)=>void}[]=[],watchers=new Map<number,()=>void>();let watcherId=0
Object.assign(globalThis,{firstPublicUi:{fetch:(url:string,options:{signal:AbortSignal})=>new Promise<Response>(resolve=>requests.push({url,signal:options.signal,resolve})),watch:(fn:()=>void)=>{const id=++watcherId;watchers.set(id,fn);return()=>watchers.delete(id)}}})
const mocks:Record<string,string>={
 '@/lib/publicWorkspaceClient':`export const publicWorkspaceFetch=(...args)=>globalThis.firstPublicUi.fetch(...args)`,
 '@/lib/nbaRefresh':`export const watchNbaRefresh=(fn)=>globalThis.firstPublicUi.watch(fn)`,
 '@/components/nba/NbaOddsModeContext':`export const useNbaOddsMode=()=> 'pregame'`,
 '@/components/BookLogo':`export const BookLogo=()=>null;export const bookName=n=>n`,
 './PaintPickActions':`export const PaintPickActions=()=> <button>Save</button>`,
 './PaintVisuals':`export const PlayerAvatar=()=>null`,
 './PaintPrice':`export const PaintPriceValue=({current})=><strong>{current}</strong>`,
 '@/components/research/ResearchBookFilter':`export const ResearchBookFilter=()=>null;export const useResearchBooks=()=>({books:['betmgm'],setBooks:()=>{}})`,
}
const bundled=await build({stdin:{contents:`export{PaintFirstBasketOdds}from'./src/app/the-paint/PaintFirstBasketOdds'`,resolveDir:resolve('.'),loader:'tsx'},bundle:true,write:false,outfile:'first-public-ui.cjs',platform:'node',format:'cjs',jsx:'automatic',external:['react','react-dom'],loader:{'.css':'empty'},tsconfig:'tsconfig.json',plugins:[{name:'fixture',setup(b){b.onResolve({filter:/.*/},a=>a.path in mocks?{path:a.path,namespace:'fixture'}:undefined);b.onLoad({filter:/.*/,namespace:'fixture'},a=>({contents:mocks[a.path],loader:'tsx'}))}}]})
const compiled={exports:{} as typeof import('../src/app/the-paint/PaintFirstBasketOdds')};new Function('require','module','exports',bundled.outputFiles.find(f=>f.path.endsWith('.cjs'))!.text)(require,compiled,compiled.exports)
const team={id:7,abbreviation:'AAA',full_name:'Alpha',name:'Alpha'},at='2026-12-04T18:00:00Z'
const game={id:9,date:'2026-12-04',season:2026,status:'Final',datetime:'2026-12-04T19:00:00Z',period:4,home_team:team,visitor_team:{...team,id:8,abbreviation:'BBB'},home_team_score:100,visitor_team_score:99}
const rows=[1,2].map(id=>({game,player:{id,first_name:'Player',last_name:String(id),position:'G',team,headshot:null},offer:{id,game_id:9,player_id:id,vendor:'betmgm',prop_type:'first_field_goal',line_value:'0.5',market:{type:'over_under',over_odds:500+id*100},updated_at:at},movement:{change:-1,previousChange:.5}}))
const slate={date:'2026-12-04',requestedDate:'2026-12-04',mode:'pregame',rows,games:1,loaded:1,failed:0,status:'ready',fetchedAt:'2026-12-04T20:00:00Z',frozenGameIds:[9]}
const captures=[0,1].map((n)=>{const time=`2026-12-04T${n?18:17}:00:00Z`;return {captured_at:time,opening:!n,snapshot:{gameId:9,capturedAt:time,complete:true,normalizationVersion:'nba-public-v5',coverage:{},markets:['first_field_goal','points'],rows:[{playerId:1,market:'first_field_goal',picks:n?40:20,capturedAt:time},{playerId:2,market:'first_field_goal',picks:n?360:80,capturedAt:time},{playerId:1,market:'points',picks:80,capturedAt:time},{playerId:2,market:'points',picks:40,capturedAt:time}]}}})
const activity={'9':nbaFirstBasketPublic(captures as Parameters<typeof nbaFirstBasketPublic>[0],rows.map(r=>r.player),9,'pregame',Date.parse(game.datetime),Date.parse(at))}
const payload={date:'2026-12-04',mode:'pregame',activity,failed:[]}
const reply=async(index:number,data:unknown,status=200)=>act(async()=>requests[index].resolve(Response.json(data,{status})))
async function mount(){const host=document.createElement('div');document.body.append(host);const root=createRoot(host);await act(async()=>root.render(h(compiled.exports.PaintFirstBasketOdds,{date:'2026-12-04'})));return {host,render:async(date:string)=>act(async()=>root.render(h(compiled.exports.PaintFirstBasketOdds,{date}))),close:async()=>{await act(async()=>root.unmount());host.remove()}}}
async function select(host:HTMLElement,label:string,value:string){const el=host.querySelector(`select[aria-label="${label}"]`) as HTMLSelectElement;assert.ok(el);await act(async()=>{el.value=value;el.dispatchEvent(new win.Event('change',{bubbles:true}))});return el}

test('quotes render independently before public data; actual count icon, source time and both shares appear without per-cell requests',async()=>{
 requests.length=0;const m=await mount()
 try{
  assert.equal(requests.length,2);const odds=requests.findIndex(r=>r.url.includes('/odds?')),publicIndex=requests.findIndex(r=>r.url.includes('/public-shares?'))
  await reply(odds,slate);assert.equal(m.host.querySelectorAll('tbody tr').length,2);assert.match(m.host.textContent!,/600/);assert.match(m.host.textContent!,/Loading public picks/)
  assert.equal(m.host.querySelector('[aria-label="Observed market picks: 0"]'),null)
  await reply(publicIndex,payload)
  assert.ok(m.host.querySelector('[aria-label="Observed market picks: 40"] svg'));assert.ok(m.host.querySelector('[aria-label="Observed market picks: 360"]'))
  assert.match(m.host.textContent!,/Team share/);assert.match(m.host.textContent!,/Category share/);assert.match(m.host.textContent!,/20\.0% → 10\.0%/)
  assert.ok(m.host.querySelector(`time[datetime="${at}"]`));assert.equal(requests.length,2)
  await select(m.host,'Sort first-basket prices','picks');assert.match(m.host.querySelector('tbody tr')!.textContent!,/Player 2/)
  await select(m.host,'First-basket movement direction','lengthened');await select(m.host,'Team share movement','loss');await select(m.host,'Category share movement','gain')
  assert.equal(m.host.querySelectorAll('tbody tr').length,1);assert.match(m.host.querySelector('tbody tr')!.textContent!,/Player 1/)
  await select(m.host,'Secondary odds board sort','team_loss');assert.equal((m.host.querySelector('[aria-label="Sort first-basket prices"]') as HTMLSelectElement).value,'picks')
  await act(async()=>{for(const fn of watchers.values()){fn();fn()}});assert.equal(requests.length,4)
  const updated=structuredClone(slate);updated.rows[0].offer.market.over_odds=650;await reply(3,updated)
  // Watcher registration order is public then quotes. Live refresh leaves every filter selected.
  const currentPublic=requests.findIndex((r,i)=>i>1&&r.url.includes('/public-shares?'));await reply(currentPublic,payload)
  assert.equal((m.host.querySelector('[aria-label="Team share movement"]') as HTMLSelectElement).value,'loss');assert.equal(m.host.querySelectorAll('tbody tr').length,1)
 }finally{await m.close()}
 assert.equal(watchers.size,0)
})
test('date changes abort old public requests and late/wrong-scope or denied data cannot populate another slate',async()=>{
 requests.length=0;const m=await mount()
 try{
  const oldPublic=requests.findIndex(r=>r.url.includes('/public-shares?'));await m.render('2026-12-05');assert.equal(requests[oldPublic].signal.aborted,true)
  await reply(oldPublic,payload);assert.equal(m.host.querySelector('[aria-label="Observed market picks: 40"]'),null)
  const fresh=requests.findIndex((r,i)=>i>1&&r.url.includes('/public-shares?'));await reply(fresh,payload);assert.match(m.host.textContent!,/could not refresh/)
  await m.render('2026-12-04');const next=requests.findIndex((r,i)=>i>3&&r.url.includes('/public-shares?'));await reply(next,payload,403)
  assert.equal(m.host.querySelector('[aria-label="Observed market picks: 40"]'),null)
 }finally{await m.close()}
 assert.equal(watchers.size,0);assert.ok(requests.at(-1)!.signal.aborted)
})
