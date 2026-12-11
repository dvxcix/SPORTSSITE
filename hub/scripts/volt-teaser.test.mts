import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { build } from 'esbuild'
import { act, createElement, type ComponentType, type ReactNode } from 'react'
const require=createRequire(import.meta.url),{JSDOM}=require('jsdom')
const dom=new JSDOM('<!doctype html><html><body></body></html>',{url:'https://www.slipsurge.com',pretendToBeVisual:true})
Object.assign(globalThis,{window:dom.window,document:dom.window.document,HTMLElement:dom.window.HTMLElement,Node:dom.window.Node,MutationObserver:dom.window.MutationObserver,requestAnimationFrame:dom.window.requestAnimationFrame.bind(dom.window),cancelAnimationFrame:dom.window.cancelAnimationFrame.bind(dom.window),IS_REACT_ACT_ENVIRONMENT:true})
const {createRoot}=await import('react-dom/client')
const stubs:Record<string,string>={
  'next/navigation':`let path='/the-paint';export const usePathname=()=>path;export const setPath=value=>{path=value}`,
  '@/context/WatchlistContext':`let signedIn=true;export const useWatchlist=()=>({signedIn});export const setSignedIn=value=>{signedIn=value}`,
}
const bundle=await build({stdin:{contents:`export {UtilityDock} from './src/components/layout/UtilityDock';export {VoltCharacter} from './src/components/volt/VoltCharacter';export {setPath} from 'next/navigation';export {setSignedIn} from '@/context/WatchlistContext'`,resolveDir:resolve('.'),loader:'tsx'},bundle:true,write:false,outfile:'volt.cjs',platform:'node',format:'cjs',jsx:'automatic',external:['react','react-dom'],tsconfig:'tsconfig.json',loader:{'.css':'empty'},plugins:[{name:'volt-fixture',setup(builder){builder.onResolve({filter:/.*/},args=>args.path in stubs?{path:args.path,namespace:'fixture'}:undefined);builder.onLoad({filter:/.*/,namespace:'fixture'},args=>({contents:stubs[args.path],loader:'tsx'}))}}]})
const target={exports:{} as {UtilityDock:ComponentType<{children?:ReactNode}>;VoltCharacter:ComponentType<{jersey:'nba'|'nfl'}>;setPath:(value:string)=>void;setSignedIn:(value:boolean)=>void}};new Function('require','module','exports',bundle.outputFiles.find(file=>file.path.endsWith('.cjs'))!.text)(require,target,target.exports)
const api=target.exports
async function fixture(signedIn=true){
  api.setSignedIn(signedIn);api.setPath('/the-paint');document.body.className=''
  const original=globalThis.fetch;let network=0;globalThis.fetch=async()=>{network++;throw Error('Hidden navigation must not call a backend')}
  const host=document.createElement('div');document.body.append(host);const root=createRoot(host)
  const render=async()=>act(async()=>root.render(createElement(api.UtilityDock,{},createElement('button',{},'Saved research'))))
  await render()
  const close=async()=>{await act(async()=>root.unmount());host.remove();globalThis.fetch=original}
  return{host,render,close,network:()=>network}
}

// The global coming-soon teaser was deliberately removed in PR88. Test the
// current panel mount contract; do not restore retired UI to satisfy old tests.
test('hidden navigation panels mount only for signed-in accounts without a public VOLT launcher',async()=>{
  for(const signedIn of [false,true]){
    const h=await fixture(signedIn)
    try{assert.equal(h.host.querySelector('[aria-label="VOLT — Sparks coming soon"]'),null);assert.equal(h.host.querySelector('[aria-label="Open quick tools"]'),null)
      const panels=h.host.querySelector('.ss-utility-dock-items')
      if(signedIn){assert.ok(panels);assert.equal(panels.hasAttribute('hidden'),true);assert.equal(panels.hasAttribute('inert'),true);assert.equal(panels.getAttribute('aria-hidden'),'true');assert.match(panels.textContent??'',/Saved research/)}
      else assert.equal(h.host.childElementCount,0)
      assert.equal(h.network(),0)
    }finally{await h.close()}
  }
})

test('route and authentication changes preserve private panel isolation without network calls',async()=>{
  const h=await fixture()
  try{
    api.setPath('/the-sideline');await h.render();assert.equal(h.host.querySelector('.ss-utility-dock-items')?.hasAttribute('hidden'),true)
    api.setSignedIn(false);await h.render();assert.equal(h.host.childElementCount,0)
    api.setSignedIn(true);await h.render();assert.equal(h.host.querySelector('.ss-utility-dock-items')?.getAttribute('aria-hidden'),'true');assert.equal(h.network(),0)
  }finally{await h.close()}
})

test('multiple Sparks keep independent jersey gradients and clip IDs',async()=>{
  const host=document.createElement('div');document.body.append(host);const root=createRoot(host)
  const secondHost=document.createElement('div');document.body.append(secondHost);const secondRoot=createRoot(secondHost)
  try{
    await act(async()=>root.render(createElement(api.VoltCharacter,{jersey:'nfl'})))
    await act(async()=>secondRoot.render(createElement(api.VoltCharacter,{jersey:'nba'})))
    const clips=[...document.querySelectorAll('clipPath[id]')].map(node=>node.id)
    assert.equal(clips.length,2);assert.equal(new Set(clips).size,2)
    const ids=[...document.querySelectorAll('svg[data-jersey] [id]')].map(node=>node.id)
    assert.equal(new Set(ids).size,ids.length)
    for(const svg of document.querySelectorAll('svg[data-jersey]'))for(const node of svg.querySelectorAll('[fill^="url"],[clip-path^="url"]')){
      const reference=(node.getAttribute('fill')??node.getAttribute('clip-path'))!.slice(5,-1)
      assert.ok([...svg.querySelectorAll('[id]')].some(target=>target.id===reference),'gradient and clip references resolve within their own character')
    }
  }finally{await act(async()=>{root.unmount();secondRoot.unmount()});host.remove();secondHost.remove()}
})
