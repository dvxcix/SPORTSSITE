'use client'

import { useEffect, useRef, useState } from 'react'
import { Pressable } from '@/components/ui/Pressable'
import type { AuditItem } from './coverage'
import { measureFrame, type FrameHealth } from './frameHealth'
import styles from './audit.module.css'

const defaultViews=[{id:'desktop-light',width:1440,height:1000,theme:'light'},{id:'desktop-dark',width:1440,height:1000,theme:'dark'},{id:'phone-light',width:390,height:844,theme:'light'},{id:'phone-dark',width:390,height:844,theme:'dark'}]
const narrowViews=[{id:'small-light',width:320,height:740,theme:'light'},{id:'small-dark',width:320,height:740,theme:'dark'},{id:'tablet-light',width:820,height:1024,theme:'light'},{id:'tablet-dark',width:820,height:1024,theme:'dark'},{id:'landscape-light',width:844,height:390,theme:'light'},{id:'landscape-dark',width:844,height:390,theme:'dark'}]

export function FullAudit({items,initialId,narrow=false}:{items:AuditItem[];initialId?:string;narrow?:boolean}){
  const availableViews=narrow?narrowViews:defaultViews
  const [layout,setLayout]=useState('all')
  const selectedLayout=availableViews.some(view=>view.id===layout)?layout:'all'
  const views=selectedLayout==='all'?availableViews:availableViews.filter(view=>view.id===selectedLayout)
  const [id,setId]=useState(items.some(item=>item.id===initialId)?initialId!:items[0]?.id??'')
  const [health,setHealth]=useState<Record<string,FrameHealth>>({})
  const [confirmed,setConfirmed]=useState<Record<string,string>>({})
  const frames=useRef<Record<string,HTMLIFrameElement|null>>({})
  const cleanup=useRef<Record<string,()=>void>>({})
  const item=items.find(row=>row.id===id)??items[0],index=items.indexOf(item)
  useEffect(()=>()=>{Object.values(cleanup.current).forEach(stop=>stop());cleanup.current={}},[id,selectedLayout,narrow])
  if(!item)return <p role="status">No source surfaces are available for this scope.</p>

  function measure(key:string,quiet=false){
    const win=frames.current[key]?.contentWindow
    if(!win)return
    try {const value=measureFrame(win,quiet);setHealth(prior=>({...prior,[key]:value}))}
    catch {setHealth(prior=>({...prior,[key]:{...prior[key],error:true,settled:false,url:'Frame navigation is inaccessible',measuredAt:new Date().toISOString()}}))}
  }
  function loaded(key:string){
    cleanup.current[key]?.()
    setConfirmed(prior=>{const next={...prior};delete next[key];return next})
    const win=frames.current[key]?.contentWindow
    let doc:Document|undefined
    try {doc=win?.document} catch {measure(key);return}
    if(!win||!doc?.documentElement)return
    // A dense board can deliver hundreds of image loads during one paint.
    // Invalidate immediately but walk the document only after a quiet period.
    let timer:ReturnType<typeof setTimeout>|undefined
    let disposed=false
    const schedule=()=>{
      if(disposed)return
      if(!timer)setHealth(prior=>prior[key]?.settled?{...prior,[key]:{...prior[key],settled:false}}:prior)
      clearTimeout(timer)
      timer=setTimeout(()=>{timer=undefined;measure(key,true)},450)
    }
    const observer=new MutationObserver(schedule)
    observer.observe(doc.documentElement,{attributes:true,attributeFilter:['data-theme','data-appearance-ready','aria-busy','aria-expanded','aria-pressed','aria-selected','hidden','inert','class'],childList:true,characterData:true,subtree:true})
    doc.addEventListener('load',schedule,true)
    doc.addEventListener('error',schedule,true)
    doc.addEventListener('input',schedule,true)
    doc.addEventListener('change',schedule,true)
    win.addEventListener('resize',schedule)
    void doc.fonts?.ready.then(schedule)
    schedule()
    cleanup.current[key]=()=>{disposed=true;clearTimeout(timer);observer.disconnect();doc.removeEventListener('load',schedule,true);doc.removeEventListener('error',schedule,true);doc.removeEventListener('input',schedule,true);doc.removeEventListener('change',schedule,true);win.removeEventListener('resize',schedule)}
  }
  function select(next:string){
    setHealth({});setConfirmed({});setId(next)
    const query=new URLSearchParams(window.location.search);query.set('surface',next);window.history.replaceState(null,'','?'+query)
  }
  function chooseLayout(next:string){
    if(next===selectedLayout||next!=='all'&&!availableViews.some(view=>view.id===next))return
    setHealth({});setConfirmed({});setLayout(next)
  }
  function status(result:FrameHealth|undefined,key:string,theme:string){
    if(!result)return'Loading frame'
    if(result.error)return'Render/recovery state'
    if(result.loading)return'Loading content'
    if(result.theme!==theme||!result.settled)return'Settling theme/assets'
    if(result.overflow)return'Page overflow'
    if(result.unnamed||result.unnamedFields.length)return'Unnamed controls'
    if(result.failedImages)return'Missing images'
    if(item.instructions&&confirmed[key]!==result.signature)return'Interaction pending'
    if(result.smallControls.length)return'Target review needed'
    if(item.kind?.toLowerCase().includes('redirect only'))return'Redirect observed; inspect destination'
    return'Measured; visual review pending'
  }

  return <div className={styles.audit}>
    <header><div><h1>Full-site inspection</h1><p>Current source · isolated fixtures · {views.length} {views.length===1?'layout':'layouts'} per surface</p></div><a href="/design-review/visual-audit">Historical checklist</a></header>
    <nav aria-label="Audit controls"><Pressable onClick={()=>select(items[Math.max(0,index-1)].id)} disabled={index===0}>Previous</Pressable><select aria-label="Audit surface" value={item.id} onChange={event=>select(event.target.value)}>{items.map(row=><option key={row.id} value={row.id}>{row.group} · {row.label}</option>)}</select><select aria-label="Audit layout" value={selectedLayout} onChange={event=>chooseLayout(event.target.value)}><option value="all">{narrow?'All narrow layouts':'All four'}</option>{availableViews.map(view=><option key={view.id} value={view.id}>{view.id}</option>)}</select><Pressable onClick={()=>select(items[Math.min(items.length-1,index+1)].id)} disabled={index===items.length-1}>Next</Pressable><Pressable onClick={()=>views.forEach(view=>frames.current[view.id]?.contentWindow?.scrollBy({top:600,behavior:'instant'}))}>Next section</Pressable><Pressable onClick={()=>views.forEach(view=>frames.current[view.id]?.contentWindow?.scrollTo({top:0,behavior:'instant'}))}>Top</Pressable><Pressable onClick={()=>views.forEach(view=>measure(view.id,true))}>Check layout</Pressable></nav>
    <p className={styles.caption}>{index+1} / {items.length} · <strong>{item.label}</strong> · {item.href} · {item.role} · {item.kind??'Surface'} · Pending current BEUI visual review</p>
    {item.instructions&&<p className={styles.instructions}>{item.instructions} Confirm only after that state is visible in each frame. Changed headings, dialogs, active controls or navigation invalidate its confirmation.</p>}
    {item.inspectionOnly?<div className={styles.instructions}>This review tool needs a separate window. <a href={item.href} target="_blank" rel="noreferrer">Open it separately</a> to avoid recursive audit frames.</div>:<div className={styles.boards}>{views.map(view=>{
      const url=new URL(item.href,'http://127.0.0.1');url.searchParams.set('reviewRole',item.role);url.searchParams.set('reviewTheme',view.theme);url.searchParams.set('reviewMatrix','1')
      const result=health[view.id],currentState=Boolean(result?.signature&&confirmed[view.id]===result.signature)
      return <section key={view.id} className={styles.preview} data-phone={view.width<500}>
        <header><strong>{view.id}</strong><span>{view.width} × {view.height}</span><span role="status" data-failed={result?.error||result?.overflow||result?.unnamed||result?.unnamedFields?.length}>{status(result,view.id,view.theme)}</span></header>
        <div className={styles.frameActions}><a href={url.pathname+url.search} target="_blank" rel="noreferrer">Open separately</a>{item.instructions&&<Pressable disabled={!result?.settled||!!item.expectedDialog&&!result?.dialogs} onClick={()=>{const win=frames.current[view.id]?.contentWindow;if(!win)return;const observed=measureFrame(win,true);setHealth(prior=>({...prior,[view.id]:observed}));setConfirmed(prior=>({...prior,[view.id]:observed.signature}))}}>{currentState?'State observed':'Confirm visible state'}</Pressable>}</div>
        <div className={styles.canvas}><iframe key={item.id+view.id+selectedLayout} ref={node=>{frames.current[view.id]=node}} title={view.id} data-review-theme={view.theme} data-review-matrix="true" src={url.pathname+url.search} width={view.width} height={view.height} onLoad={()=>loaded(view.id)}/></div>
      </section>
    })}</div>}
    <details><summary>Mechanical observations</summary><p>These observations do not certify visual quality, contrast, keyboard behavior or the complete task flow. Desktop frames are scaled overviews; inspect detailed typography and motion at actual size.</p><pre aria-label="Layout results">{JSON.stringify(health,null,2)}</pre></details>
  </div>
}
