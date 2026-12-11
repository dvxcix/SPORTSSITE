import assert from 'node:assert/strict'
import test from 'node:test'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { build } from 'esbuild'
import { act,createElement as h } from 'react'
import type { PublicPickTotal } from '../src/lib/publicPickTotals'

const require=createRequire(import.meta.url),{JSDOM}=require('jsdom')
const dom=new JSDOM('<!doctype html><html><body></body></html>',{url:'https://www.slipsurge.com',pretendToBeVisual:true}),win=dom.window
Object.assign(globalThis,{window:win,document:win.document,HTMLElement:win.HTMLElement,Element:win.Element,Node:win.Node,Event:win.Event,MutationObserver:win.MutationObserver,getComputedStyle:win.getComputedStyle,requestAnimationFrame:win.requestAnimationFrame.bind(win),cancelAnimationFrame:win.cancelAnimationFrame.bind(win),IS_REACT_ACT_ENVIRONMENT:true})
const {createRoot}=await import('react-dom/client')
const bundled=await build({entryPoints:['src/components/research/PlayerMarketPickTotals.tsx'],absWorkingDir:resolve('.'),bundle:true,write:false,outfile:'pick-totals.cjs',platform:'node',format:'cjs',jsx:'automatic',external:['react','react-dom'],loader:{'.css':'empty'},tsconfig:'tsconfig.json'})
const compiled={exports:{} as typeof import('../src/components/research/PlayerMarketPickTotals')};new Function('require','module','exports',bundled.outputFiles.find(file=>file.path.endsWith('.cjs'))!.text)(require,compiled,compiled.exports)
const {PlayerMarketPickTotals}=compiled.exports
async function mount(props:React.ComponentProps<typeof PlayerMarketPickTotals>){const host=document.createElement('div');document.body.append(host);const root=createRoot(host);await act(async()=>root.render(h(PlayerMarketPickTotals,props)));return{host,render:async(props:React.ComponentProps<typeof PlayerMarketPickTotals>)=>act(async()=>root.render(h(PlayerMarketPickTotals,props))),close:async()=>{await act(async()=>root.unmount());host.remove()}}}
const first='2026-12-10T18:00:00Z',last='2026-12-10T19:00:00Z'
const rows=[['points',150,100],['rebounds',35,40],['assists',0,0],['threes',20,null],['steals',3,2]].map(([market,now,open])=>({market:String(market),current:{count:Number(now),at:last},opening:open==null?null:{count:Number(open),at:first}}))

test('compact counts show four markets, selected first; deltas are counts and missing opening is not zero',async()=>{
 const m=await mount({player:'Actual Player',market:'rebounds',rows})
 try{
  assert.equal(m.host.querySelector('dt')?.textContent,'Rebounds')
  assert.equal(m.host.querySelectorAll('dt').length,4)
  assert.ok(m.host.querySelector('[aria-label="Lost 5 picks since opening"]'))
  assert.ok(m.host.querySelector('[aria-label="Gained 50 picks since opening"]'))
  assert.ok(m.host.querySelector('[aria-label="Unchanged pick count since opening"]'))
  assert.ok(m.host.querySelector('[aria-label="Pick-count comparison unavailable"]'))
  assert.doesNotMatch(m.host.textContent!,/pp|%/)
 }finally{await m.close()}
})
test('all market totals opens a labelled dialog with source clocks and restores focus on Escape',async()=>{
 const m=await mount({player:'Actual Player',market:'rebounds',rows})
 try{
  const trigger=m.host.querySelector('button')!;trigger.focus()
  await act(async()=>{trigger.click();await new Promise(resolve=>setTimeout(resolve,30))})
  const dialog=document.querySelector('[role="dialog"]')!
  assert.equal(dialog.getAttribute('aria-label'),'Actual Player market picks')
  assert.equal(dialog.querySelectorAll('tbody tr').length,5)
  assert.deepEqual([...dialog.querySelectorAll('thead th')].map(th=>th.textContent),['Market','Open','Now','Change'])
  assert.equal(dialog.querySelector('time')?.getAttribute('datetime'),last)
  assert.match(dialog.textContent!,/across all books and lines/)
  await act(async()=>{document.dispatchEvent(new win.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));await new Promise(resolve=>setTimeout(resolve,10))})
  assert.equal(document.querySelector('[role="dialog"]'),null)
  assert.equal(document.activeElement,trigger)
 }finally{await m.close()}
})
test('loading, empty and delayed-update states are explicit without invented counts',async()=>{
 const m=await mount({player:'Actual Player',market:'points',loading:true})
 try{
  assert.match(m.host.textContent!,/Loading public picks/)
  await m.render({player:'Actual Player',market:'points'})
  assert.match(m.host.textContent!,/Public picks unavailable/);assert.equal(m.host.querySelector('button'),null)
  await m.render({player:'Actual Player',market:'points',rows,error:true})
  assert.match(m.host.textContent!,/Update delayed/);assert.match(m.host.textContent!,/150/)
 }finally{await m.close()}
})

test('NFL shows only applicable markets with separately labelled count and share changes',async()=>{
 const stories:PublicPickTotal[]=[
  {market:'anytime_td',current:{count:120,at:last},opening:{count:100,at:first},activity:['anytime_td',120,.3,.769,null,last,first,null,0,[.375,.667,null,last,first,null]]},
  {market:'receptions',current:{count:200,at:last},opening:{count:10,at:first},activity:['receptions',200,.5,.077,null,last,first,null,0,[.286,.167,null,last,first,null]]},
 ]
 const m=await mount({player:'Actual Player',market:'anytime_td',rows:stories,sport:'nfl'})
 try{
  assert.equal(m.host.querySelectorAll('dt').length,2)
  assert.doesNotMatch(m.host.textContent!,/Points|Rebounds|Rushing/)
  assert.ok(m.host.querySelector('[aria-label="Gained 20 picks since opening"]'))
  assert.ok(m.host.querySelector('[aria-label="Team share: 66.7% to 37.5%; lost 29.20 percentage points"]'))
  assert.ok(m.host.querySelector('[aria-label="Category share: 76.9% to 30.0%; lost 46.90 percentage points"]'))
  assert.match(m.host.textContent!,/−29.20 pp/)
  await act(async()=>{m.host.querySelector('button')!.click();await new Promise(resolve=>setTimeout(resolve,30))})
  const dialog=document.querySelector('[role="dialog"]')!
  assert.match(dialog.textContent!,/66.7% → 37.5%/)
  assert.match(dialog.textContent!,/Share changes use percentage points/)
 }finally{await m.close()}
})
