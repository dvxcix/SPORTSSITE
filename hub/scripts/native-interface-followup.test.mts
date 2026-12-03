import assert from 'node:assert/strict'
import test from 'node:test'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { build } from 'esbuild'
import React,{act} from 'react'
import { researchToolMatches,researchToolSections } from '../src/components/layout/researchToolCatalog'

const require=createRequire(import.meta.url),{JSDOM}=require('jsdom')
const dom=new JSDOM('<!doctype html><html><body></body></html>',{url:'https://www.slipsurge.com',pretendToBeVisual:true})
Object.assign(globalThis,{window:dom.window,document:dom.window.document,HTMLElement:dom.window.HTMLElement,IS_REACT_ACT_ENVIRONMENT:true})
Object.defineProperty(dom.window.HTMLElement.prototype,'offsetParent',{get(){return this.isConnected?document.body:null}})
dom.window.matchMedia=()=>({matches:true})
const observers:{callback:()=>void;disconnected:boolean}[]=[]
class Observer{entry:{callback:()=>void;disconnected:boolean};constructor(callback:()=>void){this.entry={callback,disconnected:false};observers.push(this.entry)}observe(){}disconnect(){this.entry.disconnected=true}}
Object.assign(globalThis,{ResizeObserver:Observer})
const {createRoot}=await import('react-dom/client')
const bundled=await build({stdin:{contents:`export{ResearchBoardTabs}from'./src/components/layout/ResearchBoardTabs';export{ResearchSectionNav}from'./src/components/research/ResearchSectionNav'`,resolveDir:resolve('.'),loader:'tsx'},bundle:true,write:false,outfile:'native-followup.cjs',format:'cjs',platform:'node',jsx:'automatic',external:['react','react-dom'],loader:{'.css':'empty'},tsconfig:'tsconfig.json'})
const compiled={exports:{} as typeof import('../src/components/layout/ResearchBoardTabs')&typeof import('../src/components/research/ResearchSectionNav')}
new Function('module','exports','require',bundled.outputFiles[0].text)(compiled,compiled.exports,require)
async function mount(node:React.ReactNode){const host=document.createElement('div');document.body.append(host);const root=createRoot(host);await act(async()=>root.render(node));return{host,render:async(node:React.ReactNode)=>act(async()=>root.render(node)),close:async()=>{await act(async()=>root.unmount());host.remove()}}}
const button=(host:ParentNode,label:string)=>[...host.querySelectorAll<HTMLButtonElement>('button')].find(node=>node.getAttribute('aria-label')===label)!
async function type(input:HTMLInputElement,value:string){await act(async()=>{Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype,'value')!.set!.call(input,value);input.dispatchEvent(new dom.window.Event('input',{bubbles:true}))})}

test('known tool names find the exact real NBA/NFL destinations without adding or removing tools',()=>{
 const nba=researchToolSections('nba').flatMap(section=>section.items),nfl=researchToolSections('nfl').flatMap(section=>section.items)
 assert.equal(nba.length,17);assert.equal(nfl.length,6)
 for(const query of ['DvP','defense vs position','defence position','defense × position'])assert.deepEqual(nba.filter(item=>researchToolMatches(item,query)).map(item=>item.href),['/the-paint?view=dvp'])
 assert.deepEqual(nba.filter(item=>researchToolMatches(item,'cheat sheets')).map(item=>item.href),['/the-paint?view=cheatsheets'])
 assert.deepEqual(nfl.filter(item=>researchToolMatches(item,'DvP')).map(item=>item.href),['/the-sideline?mode=research'])
 assert.deepEqual(nfl.filter(item=>researchToolMatches(item,'cheat sheets')).map(item=>item.href),['/the-sideline?mode=cheatsheets'])
 assert.equal(nba.filter(item=>researchToolMatches(item,'not-a-tool')).length,0)
 assert.equal(nba.filter(item=>researchToolMatches(item,'   ')).length,17)
})

test('keyboard-open focuses search; pointer-open avoids the phone keyboard; clearing retains typing focus',async()=>{
 const selections:string[]=[],m=await mount(React.createElement(compiled.exports.ResearchBoardTabs,{sport:'NBA',value:'research',onSelect:value=>selections.push(value)}))
 try{
  const trigger=button(m.host,'NBA tools: All tools');trigger.focus()
  await act(async()=>trigger.dispatchEvent(new dom.window.MouseEvent('click',{bubbles:true,detail:1})))
  await act(async()=>{await new Promise<void>(resolve=>window.requestAnimationFrame(()=>resolve()))})
  assert.notEqual(document.activeElement?.tagName,'INPUT')
  await act(async()=>window.dispatchEvent(new dom.window.KeyboardEvent('keydown',{key:'Escape',bubbles:true})))
  assert.ok(document.activeElement===trigger)
  await act(async()=>trigger.click())
  await act(async()=>{await new Promise<void>(resolve=>window.requestAnimationFrame(()=>resolve()))})
  const input=document.querySelector<HTMLInputElement>('[role=dialog] input')!;assert.ok(document.activeElement===input)
  await type(input,'dvp');assert.deepEqual([...document.querySelectorAll('[role=dialog] section button')].map(node=>node.textContent),['Defense × position'])
  await act(async()=>button(document,'Clear tool search').click());assert.ok(document.activeElement===input);assert.equal(input.value,'')
  await type(input,'no such tool');assert.match(document.querySelector('[role=dialog]')!.textContent!,/No matching tools/)
  await act(async()=>button(document,'Clear tool search').click())
  assert.equal(document.querySelectorAll('[role=dialog] section button').length,17)
  assert.deepEqual(selections,[])
 }finally{await m.close()}
})

test('overflow controls reveal every section without changing selection, adapt to resize and clean up',async()=>{
 let width=300,position=0;const moves:ScrollToOptions[]=[],changes:string[]=[],items=Array.from({length:6},(_,i)=>({value:String(i),label:'Section '+i}))
 const props={presentation:'rail' as const,label:'Player sections',value:'0',items,onChange:(value:string)=>changes.push(value)}
 const m=await mount(React.createElement(compiled.exports.ResearchSectionNav,props))
 try{
  const rail=m.host.querySelector('nav')!,container=rail.parentElement!
  Object.defineProperty(container,'clientWidth',{get:()=>width})
  Object.defineProperty(rail,'clientWidth',{get:()=>width-48*(container.querySelectorAll(':scope>button').length)})
  Object.defineProperty(rail,'scrollWidth',{get:()=>660})
  Object.defineProperty(rail,'scrollLeft',{get:()=>Math.max(0,Math.min(position,660-rail.clientWidth))})
  ;[...rail.querySelectorAll('button')].forEach((node,i)=>{Object.defineProperty(node,'offsetLeft',{get:()=>i*110+4});Object.defineProperty(node,'offsetWidth',{get:()=>106})})
  rail.scrollTo=((options:ScrollToOptions)=>{moves.push(options);position=options.left??0;rail.dispatchEvent(new dom.window.Event('scroll'))}) as typeof rail.scrollTo
  const observer=observers.at(-1)!;await act(async()=>observer.callback())
  assert.ok(button(container,'Scroll Player sections right'));assert.equal(button(container,'Scroll Player sections left'),undefined)
  let presses=0
  while(button(container,'Scroll Player sections right')&&presses++<10)await act(async()=>button(container,'Scroll Player sections right').click())
  assert.ok(presses<10);assert.ok(rail.scrollLeft+rail.clientWidth>=rail.scrollWidth-1);assert.deepEqual(changes,[])
  assert.ok(moves.every(move=>move.behavior==='instant'))
  await act(async()=>rail.querySelectorAll('button')[5].click());assert.deepEqual(changes,['5'])
  const calls=moves.length;await m.render(React.createElement(compiled.exports.ResearchSectionNav,{...props,items:[...items]}));assert.equal(moves.length,calls)
  width=800;await act(async()=>observer.callback());assert.equal(container.querySelectorAll(':scope>button').length,0)
 }finally{await m.close()}
 assert.ok(observers.at(-1)!.disconnected)
})
