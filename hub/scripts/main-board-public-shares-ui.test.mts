import assert from 'node:assert/strict'
import test from 'node:test'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { build } from 'esbuild'
import { act,createElement as h } from 'react'
import type { PublicShareSeries } from '../src/lib/publicPickShares'

const require=createRequire(import.meta.url),{JSDOM}=require('jsdom')
const dom=new JSDOM('<!doctype html><html><body></body></html>',{url:'https://www.slipsurge.com',pretendToBeVisual:true}),win=dom.window
Object.assign(globalThis,{window:win,document:win.document,HTMLElement:win.HTMLElement,Element:win.Element,Node:win.Node,Event:win.Event,MutationObserver:win.MutationObserver,getComputedStyle:win.getComputedStyle,requestAnimationFrame:win.requestAnimationFrame.bind(win),cancelAnimationFrame:win.cancelAnimationFrame.bind(win),IS_REACT_ACT_ENVIRONMENT:true})
const {createRoot}=await import('react-dom/client')
const requests:{url:string;signal:AbortSignal;resolve:(response:Response)=>void}[]=[],timers=new Map<number,()=>void>();let timerId=0
win.setInterval=(fn:()=>void,delay:number)=>{assert.ok(delay>=60000&&delay<65000);const id=++timerId;timers.set(id,fn);return id}
win.clearInterval=(id:number)=>timers.delete(id)
Object.assign(globalThis,{mainSharesFetch:(url:string,options:{signal:AbortSignal})=>new Promise<Response>(resolve=>requests.push({url,signal:options.signal,resolve}))})
const bundled=await build({stdin:{contents:`export{PublicShareCell}from'./src/components/research/PublicShareCell';export{useBoardPublicShares}from'./src/components/research/useBoardPublicShares'`,resolveDir:resolve('.'),loader:'tsx'},bundle:true,write:false,outfile:'main-shares.cjs',platform:'node',format:'cjs',jsx:'automatic',external:['react','react-dom'],loader:{'.css':'empty'},tsconfig:'tsconfig.json',plugins:[{name:'fixture',setup(builder){builder.onResolve({filter:/^next\/image$/},args=>({path:args.path,namespace:'image'}));builder.onLoad({filter:/.*/,namespace:'image'},()=>({contents:`import{createElement}from'react';export default({unoptimized,fill,priority,...props})=>createElement('img',props)`,loader:'tsx'}));builder.onResolve({filter:/^@\/lib\/publicWorkspaceClient$/},args=>({path:args.path,namespace:'fetch'}));builder.onLoad({filter:/.*/,namespace:'fetch'},()=>({contents:`export const publicWorkspaceFetch=(...args)=>globalThis.mainSharesFetch(...args)`,loader:'js'}))}}]})
const compiled={exports:{} as typeof import('../src/components/research/PublicShareCell')&typeof import('../src/components/research/useBoardPublicShares')};new Function('require','module','exports',bundled.outputFiles.find(file=>file.path.endsWith('.cjs'))!.text)(require,compiled,compiled.exports)
const ui=compiled.exports
async function mount(node:React.ReactNode){const host=document.createElement('div');document.body.append(host);const root=createRoot(host);await act(async()=>root.render(node));return{host,render:async(node:React.ReactNode)=>act(async()=>root.render(node)),close:async()=>{await act(async()=>root.unmount());host.remove()}}}
const point=(value:number,at='2026-12-03T18:00:00Z',coverage='points')=>({value,count:Math.round(value*100),total:100,pool:3,at,coverage})
const series=():PublicShareSeries=>({current:{team:point(.4),category:point(.2)},opening:{team:point(.2,'2026-12-03T17:00:00Z'),category:point(.3,'2026-12-03T17:00:00Z')},previous:null})

test('research cell presents first/latest share and signed movement, and focus exposes original observations',async()=>{
 const m=await mount(h(ui.PublicShareCell,{series:series(),kind:'team'}))
 try{
  assert.match(m.host.textContent!,/20\.0%→40\.0%/);assert.match(m.host.textContent!,/\+20\.00/)
  const button=m.host.querySelector('button')!;await act(async()=>{button.click();await new Promise(resolve=>setTimeout(resolve,5))})
  const tooltip=document.querySelector('[role="tooltip"]');assert.ok(tooltip);assert.match(tooltip!.textContent!,/40 of 100 recorded picks/);assert.match(tooltip!.textContent!,/First observation/)
  await act(async()=>{button.dispatchEvent(new win.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));await new Promise(resolve=>setTimeout(resolve,5))})
  assert.equal(Boolean(document.querySelector('[role="tooltip"]')),false)
 }finally{await m.close()}
})
test('zero and missing history remain distinct; mix changes retain their visible signed movement',async()=>{
 const value=series();value.current.team=point(0);value.opening=null
 const m=await mount(h(ui.PublicShareCell,{series:value,kind:'team'}))
 try{assert.match(m.host.textContent!,/—→0\.0%/);assert.equal(m.host.querySelector('button')!.dataset.direction,'unavailable')
  const changed=series();changed.current.category!.coverage='points|assists'
  await m.render(h(ui.PublicShareCell,{series:changed,kind:'category'}));assert.equal(m.host.querySelector('button')!.dataset.direction,'loss')
  assert.match(m.host.textContent!,/−10\.00/);assert.match(m.host.textContent!,/Category mix changed/)
 }finally{await m.close()}
})
test('loading and unavailable cells are distinct and never zero-filled',async()=>{
 const m=await mount(h(ui.PublicShareCell,{kind:'team',loading:true}));try{assert.match(m.host.textContent!,/Loading/);assert.doesNotMatch(m.host.textContent!,/0\.0%/);await m.render(h(ui.PublicShareCell,{kind:'team'}));assert.match(m.host.textContent!,/Unavailable/);assert.doesNotMatch(m.host.textContent!,/0\.0%/)}finally{await m.close()}
})
function Hook({game='one',mode='pregame',at=null,enabled=true}:{game?:string;mode?:'pregame'|'live';at?:string|null;enabled?:boolean}){const data=ui.useBoardPublicShares({sport:'nfl',gameId:game,markets:['first_td','anytime_td'],mode,at,enabled});return h('output',{},JSON.stringify(data))}
const read=(host:HTMLElement)=>JSON.parse(host.textContent!)
async function reply(index:number,gameId:string,mode='pregame',status=200){await act(async()=>requests[index].resolve(Response.json({gameId,mode,series:{anytime_td:{player:series()}}},{status})))}

test('share hook aborts old scopes and cannot display a late result on another game or phase',async()=>{
 requests.length=0;const m=await mount(h(Hook,{}));try{
  assert.equal(requests.length,1);const original=read(m.host).series
  await m.render(h(Hook,{}));assert.equal(requests.length,1);assert.deepEqual(read(m.host).series,original)
  await m.render(h(Hook,{game:'two'}));assert.equal(requests[0].signal.aborted,true);assert.equal(requests.length,2)
  await reply(0,'one');assert.deepEqual(read(m.host).series,{})
  await reply(1,'two');assert.ok(read(m.host).series.anytime_td.player)
  await m.render(h(Hook,{game:'two',mode:'live'}));assert.deepEqual(read(m.host).series,{})
  await reply(2,'two','pregame');assert.equal(read(m.host).error,true);assert.deepEqual(read(m.host).series,{})
 }finally{await m.close()}
})
test('automatic refresh is single-flight, pauses while hidden, clears denied access and cleans up',async()=>{
 requests.length=0;Object.defineProperty(document,'visibilityState',{configurable:true,value:'visible'})
 const m=await mount(h(Hook,{}));try{
  await reply(0,'one');assert.ok(read(m.host).series.anytime_td.player)
  const timer=[...timers.values()][0];Object.defineProperty(document,'visibilityState',{configurable:true,value:'hidden'})
  await act(async()=>timer());assert.equal(requests.length,1)
  Object.defineProperty(document,'visibilityState',{configurable:true,value:'visible'})
  await act(async()=>{timer();timer()});assert.equal(requests.length,2)
  await reply(1,'one','pregame',403);assert.deepEqual(read(m.host).series,{});assert.equal(read(m.host).error,true)
 }finally{await m.close()}
 assert.equal(timers.size,0)
})
test('replay loads its exact bounded observation and does not start a recurring timer',async()=>{
 requests.length=0;const m=await mount(h(Hook,{at:'2026-12-02T18:00:00Z'}));try{
  assert.equal(timers.size,0);assert.equal(new URL(requests[0].url,'https://www.slipsurge.com').searchParams.get('at'),'2026-12-02T18:00:00Z')
 }finally{await m.close()}
 assert.equal(requests[0].signal.aborted,true)
})

function CountHook({game='7',include=true}:{game?:string;include?:boolean}){const data=ui.useBoardPublicShares({sport:'nba',gameId:game,markets:['rebounds'],includePickTotals:include});return h('output',{},JSON.stringify(data))}
test('all-market counts share one polling request, clear across games and clear on access denial',async()=>{
 requests.length=0;const m=await mount(h(CountHook,{}));try{
  assert.equal(requests.length,1);assert.equal(new URL(requests[0].url,'https://www.slipsurge.com').searchParams.get('counts'),'1')
  const pickTotals={'7':[{market:'points',current:{count:150,at:'2026-12-03T18:00:00Z'},opening:null}]}
  await act(async()=>requests[0].resolve(Response.json({gameId:'7',mode:'pregame',series:{rebounds:{}},pickTotals})))
  assert.deepEqual(read(m.host).pickTotals,pickTotals)
  await m.render(h(CountHook,{}));assert.equal(requests.length,1)
  await m.render(h(CountHook,{game:'8'}));assert.deepEqual(read(m.host).pickTotals,{})
  await act(async()=>requests[1].resolve(Response.json({gameId:'8',mode:'pregame',series:{},pickTotals})))
  assert.deepEqual(read(m.host).pickTotals,pickTotals)
  await act(async()=>{[...timers.values()][0]()})
  await act(async()=>requests[2].resolve(new Response('',{status:403})))
  assert.deepEqual(read(m.host).pickTotals,{})
 }finally{await m.close()}
})
