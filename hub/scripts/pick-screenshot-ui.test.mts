import assert from 'node:assert/strict'
import test from 'node:test'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { build } from 'esbuild'
import React,{ act } from 'react'
import type { ComposedPick,PickGame } from '../src/lib/pickComposerTypes.ts'
const require=createRequire(import.meta.url),{JSDOM}=require('jsdom')
const dom=new JSDOM('<html><body></body></html>',{url:'https://www.slipsurge.com',pretendToBeVisual:true})
Object.assign(globalThis,{window:dom.window,document:dom.window.document,HTMLElement:dom.window.HTMLElement,Element:dom.window.Element,Node:dom.window.Node,HTMLInputElement:dom.window.HTMLInputElement,MutationObserver:dom.window.MutationObserver,IS_REACT_ACT_ENVIRONMENT:true})
Object.defineProperty(dom.window.HTMLElement.prototype,'offsetParent',{get(){return document.body}})
const {createRoot}=await import('react-dom/client')
const sample='SYNTHETIC SCAN TEST\nNBA\nFanDuel\nJayson Tatum\n25+ Points\n+110'
const game:PickGame={gameKey:'123',gamePk:'123',gameDate:'2030-11-20',homeAbbr:'BOS',awayAbbr:'NYK',homeTeam:'Boston Celtics',awayTeam:'New York Knicks',status:'Preview',players:[{player_id:'bdl:1',mlb_id:null,name:'Jayson Tatum',team:'BOS',position:'F',headshot_url:null,markets:[20,25,30].map(line=>({key:'points:milestone',prop_type:'points',label:'Points',line,offers:[{vendor:'fanduel',side:'milestone',odds:110}]}))}]}
const fixture={text:sample,delay:false,signals:[] as AbortSignal[],requests:[] as {url:string;method:string}[],game}
Object.assign(globalThis,{pickImportFixture:fixture})
const stubs:Record<string,string>={
 'next/dynamic':'export default ()=>()=>null',
 'next/image':'import React from "react";export default props=><img {...props}/>',
 '@/components/BookLogo':'import React from "react";export const BookLogo=({vendor})=><span>{vendor}</span>;export const bookName=book=>book',
 '@/components/sports/PlayerAvatar':'export const PlayerAvatar=()=>null',
 '@/lib/pickImageReader':`export async function readPickImage(file,signal){globalThis.pickImportFixture.signals.push(signal);if(!globalThis.pickImportFixture.delay)return globalThis.pickImportFixture.text;return new Promise((resolve,reject)=>signal.addEventListener('abort',()=>reject(new DOMException('Cancelled','AbortError')),{once:true}))}`,
}
const bundle=await build({entryPoints:['src/components/social/PickScreenshotImport.tsx'],bundle:true,write:false,outfile:'pick-import-ui.cjs',platform:'node',format:'cjs',jsx:'automatic',external:['react','react-dom'],loader:{'.css':'empty'},tsconfig:'tsconfig.json',plugins:[{name:'import-fixture',setup(plugin){plugin.onResolve({filter:/.*/},args=>args.path in stubs?{path:args.path,namespace:'stub'}:undefined);plugin.onLoad({filter:/.*/,namespace:'stub'},args=>({contents:stubs[args.path],loader:'tsx',resolveDir:resolve('.')}))}}]})
const compiled={exports:{} as {PickScreenshotImport:React.ComponentType<Record<string,unknown>>}}
new Function('module','exports','require',bundle.outputFiles[0].text)(compiled,compiled.exports,require)
const button=(name:string)=>[...document.querySelectorAll<HTMLButtonElement>('button')].find(button=>button.textContent?.trim()===name||button.getAttribute('aria-label')===name)!
async function mount(existing:ComposedPick[]=[]) {
 fixture.signals=[];fixture.requests=[]
 const originalFetch=globalThis.fetch
 globalThis.fetch=async(input,init)=>{fixture.requests.push({url:String(input),method:init?.method??'GET'});return Response.json({games:[fixture.game],date:fixture.game.gameDate})}
 const host=document.createElement('div');document.body.append(host);const root=createRoot(host),added:ComposedPick[][]=[]
 await act(async()=>root.render(React.createElement(compiled.exports.PickScreenshotImport,{sport:'NBA',games:[game],existing,mlbAccess:false,onAdd:(legs:ComposedPick[])=>added.push(legs),onClose:()=>{}})))
 const choose=async()=>{const input=document.querySelector<HTMLInputElement>('input[type=file]')!;Object.defineProperty(input,'files',{configurable:true,value:[new dom.window.File(['fixture'],'screenshot.png',{type:'image/png'})]});await act(async()=>input.dispatchEvent(new dom.window.Event('change',{bubbles:true})))}
 return {added,choose,close:async()=>{await act(async()=>root.unmount());host.remove();globalThis.fetch=originalFetch}}
}
test('reading produces a reviewable exact pick and never posts or adds it automatically',async()=>{
 fixture.text=sample;fixture.delay=false;fixture.game=game;const ui=await mount()
 try{await ui.choose();assert.equal(ui.added.length,0);assert.ok(document.body.textContent?.includes('1 of 1 ready'))
  assert.ok(document.querySelector('button[aria-label^="League"] img[src$="/nba.png"]'))
  assert.ok(document.querySelector('button[aria-label^="Sportsbook"] img[src="/sportsbooks/fanduel.ico"]'))
  assert.equal(button('Add 1 selection to draft').disabled,false)
  await act(async()=>button('Add 1 selection to draft').click());assert.equal(ui.added.length,1);assert.equal(ui.added[0][0].numeric_line,25)
  assert.ok(fixture.requests.every(request=>request.method==='GET'));assert.equal(fixture.requests.length,1)
 }finally{await ui.close()}
})
test('edit shows the saved matchup and book on the real pick selectors', async()=>{
 fixture.text=sample; fixture.game=game; const ui=await mount()
 try {
  await ui.choose()
  await act(async()=>button('Edit selection').click())
  const editor=document.querySelector('[aria-label="Review screenshot selection"]')!
  const teams=editor.querySelectorAll<HTMLImageElement>('button[aria-label^="Game"] img')
  assert.equal(teams.length,2)
  assert.match(teams[0].src,/\/nba\/500\/ny(k)?\.png/)
  assert.match(teams[1].src,/\/nba\/500\/bos\.png/)
  assert.ok(editor.querySelector('button[aria-label^="Sportsbook"] img[src="/sportsbooks/fanduel.ico"]'))
  assert.equal(ui.added.length,0)
 }finally{await ui.close()}
})
test('a changed screenshot price requires explicit current-listing confirmation',async()=>{
 fixture.text=sample;fixture.game={...game,players:[{...game.players[0],markets:game.players[0].markets.map(market=>({...market,offers:market.offers.map(offer=>({...offer,odds:125}))}))}]};const ui=await mount()
 try{await ui.choose();assert.ok(document.body.textContent?.includes('Screenshot +110 · Current +125'));assert.equal(button('Add  selections to draft').disabled,true)
  await act(async()=>button('Use current listing').click());assert.equal(button('Add 1 selection to draft').disabled,false)
  await act(async()=>button('Add 1 selection to draft').click());assert.equal(ui.added[0][0].odds,125)
 }finally{await ui.close();fixture.game=game}
})
test('duplicate screenshot selections stay blocked until deliberately removed',async()=>{
 fixture.text=sample+'\nJayson Tatum\n25+ Points\n+110';const ui=await mount()
 try{await ui.choose();assert.ok(document.body.textContent?.includes('Already in draft'));assert.equal(button('Add 1 selection to draft').disabled,true)
  const remove=[...document.querySelectorAll<HTMLButtonElement>('button[aria-label^="Remove selection"]')].at(-1)!
  await act(async()=>remove.click());assert.equal(button('Add 1 selection to draft').disabled,false)
 }finally{await ui.close()}
})
test('unsupported lines expose the existing manual picker without inventing a match',async()=>{
 fixture.text=sample.replace('25+','26+');const ui=await mount()
 try{await ui.choose();assert.ok(document.body.textContent?.includes('Needs review'));assert.equal(button('Add  selections to draft').disabled,true)
  await act(async()=>button('Find matching selection').click());assert.ok(document.querySelector('[aria-label="Review screenshot selection"]'));assert.ok(document.body.textContent?.includes('Original:'))
  await act(async()=>button('Close pick builder').click());assert.equal(document.querySelector('[aria-label="Review screenshot selection"]'),null)
 }finally{await ui.close()}
})
test('milestone buttons use only neighboring listings and changing text invalidates confirmation',async()=>{
 fixture.text=sample;const ui=await mount()
 try{await ui.choose();await act(async()=>button('Higher milestone for Jayson Tatum').click());assert.ok(document.body.textContent?.includes('30+ Points'))
  const text=document.querySelector('textarea')!;await act(async()=>{Object.getOwnPropertyDescriptor(dom.window.HTMLTextAreaElement.prototype,'value')!.set!.call(text,sample.replace('25+','26+'));text.dispatchEvent(new dom.window.Event('input',{bubbles:true}))})
  assert.equal(button('Add  selections to draft').disabled,true);assert.ok(document.body.textContent?.includes('Needs review'))
 }finally{await ui.close()}
})
test('closing an active reader cancels work and retains no uploaded image or post',async()=>{
 fixture.delay=true;fixture.text=sample;const ui=await mount()
 await ui.choose();assert.equal(fixture.signals.length,1);const signal=fixture.signals[0]
 await ui.close();assert.equal(signal.aborted,true);assert.deepEqual(ui.added,[]);assert.equal(fixture.requests.length,0);fixture.delay=false
})
