import assert from 'node:assert/strict'
import test, { after } from 'node:test'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { act, createElement, type ComponentType } from 'react'
import { build } from 'esbuild'
import type { AuditItem } from '../src/app/design-review/full-audit/coverage'

const require=createRequire(import.meta.url),{JSDOM}=require('jsdom')
const dom=new JSDOM('<!doctype html><html><body></body></html>',{url:'https://slipsurge.invalid/design-review/full-audit',pretendToBeVisual:true})
const win=dom.window
Object.defineProperty(win,'matchMedia',{value:(query:string)=>({matches:query.includes('prefers-reduced-motion'),media:query,addListener(){},removeListener(){},addEventListener(){},removeEventListener(){}})})
Object.assign(globalThis,{window:win,document:win.document,HTMLElement:win.HTMLElement,Element:win.Element,Node:win.Node,Event:win.Event,MouseEvent:win.MouseEvent,MutationObserver:win.MutationObserver,getComputedStyle:win.getComputedStyle.bind(win),requestAnimationFrame:win.requestAnimationFrame.bind(win),cancelAnimationFrame:win.cancelAnimationFrame.bind(win),IS_REACT_ACT_ENVIRONMENT:true})
Object.defineProperty(globalThis,'navigator',{value:win.navigator,configurable:true})
const {createRoot}=await import('react-dom/client')
const bundle=await build({stdin:{contents:'export{FullAudit}from"./src/app/design-review/full-audit/FullAudit"',resolveDir:resolve('.'),loader:'tsx'},bundle:true,write:false,platform:'node',format:'cjs',jsx:'automatic',tsconfig:'tsconfig.json',external:['react','react-dom','react-dom/client','motion/react'],plugins:[{name:'css-in-node-fixture',setup(builder){builder.onLoad({filter:/\.css$/},()=>({contents:'export default {}',loader:'js'}))}}]})
const compiled={exports:{} as {FullAudit:ComponentType<{items:AuditItem[];narrow?:boolean}>}}
new Function('require','module','exports',bundle.outputFiles[0].text)(require,compiled,compiled.exports)
const items:AuditItem[]=[{id:'heavy',label:'Cheatsheets',group:'NFL',href:'/the-sideline?mode=cheatsheets',role:'member',instructions:'Open the actual cheatsheet state.'},{id:'other',label:'Research',group:'NBA',href:'/the-paint?view=research',role:'member'}]
async function mount(narrow=false,rows=items){
  const host=document.createElement('div');document.body.append(host);const root=createRoot(host)
  await act(async()=>root.render(createElement(compiled.exports.FullAudit,{items:rows,narrow})))
  const selector=()=>host.querySelector<HTMLSelectElement>('select[aria-label="Audit layout"]')!
  const choose=async(value:string)=>{await act(async()=>{selector().value=value;selector().dispatchEvent(new win.Event('change',{bubbles:true}))})}
  const frames=()=>[...host.querySelectorAll<HTMLIFrameElement>('iframe')]
  return{host,selector,choose,frames,close:async()=>{await act(async()=>root.unmount());host.remove()}}
}

test('the actual audit defaults to four frames, filters to one real viewport and resets old measurements/confirmation',async()=>{
  const ui=await mount()
  try{
    assert.equal(ui.selector().value,'all')
    assert.equal(ui.selector().options[0].text,'All four')
    assert.deepEqual([...ui.selector().options].map(option=>option.value),['all','desktop-light','desktop-dark','phone-light','phone-dark'])
    assert.equal(ui.frames().length,4)
    // Explicit DOM/layout fixtures below exercise evidence reset only. They
    // are not rendered app pages and do not certify appearance or CDP speed.
    for(const frame of ui.frames()){
      const doc=frame.contentDocument!,frameWin=frame.contentWindow! as Window & typeof globalThis
      doc.open();doc.write('<!doctype html><html><body></body></html>');doc.close()
      doc.documentElement.dataset.appearanceReady='true';doc.documentElement.dataset.theme=frame.dataset.reviewTheme
      doc.body.innerHTML='<main><h1>Old fixture observation</h1><p>This is an isolated mechanical test page.</p></main>'
      Object.defineProperty(frameWin.HTMLElement.prototype,'getClientRects',{value:function(this:HTMLElement){return[this.getBoundingClientRect()]}})
      Object.defineProperty(frameWin.HTMLElement.prototype,'getBoundingClientRect',{value:()=>frameWin.DOMRect.fromRect({width:200,height:44})})
    }
    const check=[...ui.host.querySelectorAll<HTMLButtonElement>('button')].find(button=>button.textContent==='Check layout')!
    await act(async()=>check.click())
    const confirm=[...ui.host.querySelectorAll<HTMLButtonElement>('button')].find(button=>button.textContent==='Confirm visible state')!
    assert.equal(confirm.disabled,false)
    await act(async()=>confirm.click())
    assert.ok(ui.host.textContent?.includes('State observed'))
    const oldFrame=ui.frames().find(frame=>frame.title==='desktop-dark')!
    await ui.choose('desktop-dark')
    assert.equal(ui.frames().length,1)
    const frame=ui.frames()[0]
    assert.notEqual(frame,oldFrame,'retained viewport remounts so its observer and observation are fresh')
    assert.equal(frame.title,'desktop-dark');assert.equal(frame.width,'1440');assert.equal(frame.height,'1000')
    assert.equal(new URL(frame.src).searchParams.get('mode'),'cheatsheets','layout choice leaves actual surface/data inputs intact')
    assert.equal(new URL(frame.src).searchParams.get('reviewTheme'),'dark')
    assert.ok(ui.host.textContent?.includes('1 layout per surface'))
    assert.ok(!ui.host.textContent?.includes('State observed'))
    const health=JSON.parse(ui.host.querySelector('pre')!.textContent??'{}')
    assert.ok(Object.keys(health).every(key=>key==='desktop-dark'))
    assert.ok(!JSON.stringify(health).includes('Old fixture observation'))
    const surface=ui.host.querySelector<HTMLSelectElement>('select[aria-label="Audit surface"]')!
    await act(async()=>{surface.value='other';surface.dispatchEvent(new win.Event('change',{bubbles:true}))})
    assert.equal(ui.frames().length,1,'single-layout choice remains while moving between surfaces')
    await ui.choose('phone-light');assert.equal(ui.frames().length,1);assert.equal(ui.frames()[0].width,'390')
    await ui.choose('all');assert.equal(ui.frames().length,4)
  }finally{await ui.close()}
})

test('narrow mode retains all six configured views and can inspect one without changing the configured dimensions',async()=>{
  const ui=await mount(true)
  try{assert.equal(ui.frames().length,6);assert.equal(ui.selector().options[0].text,'All narrow layouts');await ui.choose('small-dark');assert.equal(ui.frames().length,1);assert.equal(ui.frames()[0].width,'320');assert.equal(ui.frames()[0].height,'740');await ui.choose('all');assert.equal(ui.frames().length,6)}finally{await ui.close()}
})

test('inspection-only rows stay outside iframe rendering in every layout mode',async()=>{
  const ui=await mount(false,[{...items[0],inspectionOnly:true}])
  try{assert.equal(ui.frames().length,0);await ui.choose('phone-dark');assert.equal(ui.frames().length,0)}finally{await ui.close()}
})
after(()=>dom.window.close())
