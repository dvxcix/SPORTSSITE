'use client'

import { Pressable } from '@/components/ui/Pressable'
import { SelectField } from '@/components/ui/SelectField'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import styles from './ResearchSectionNav.module.css'

export function ResearchSectionNav<T extends string>({ label, value, items, onChange, className = '', presentation = 'adaptive' }: {
  label:string; value:T; items:readonly {value:T;label:string;icon?:ReactNode}[]; onChange:(value:T)=>void; className?:string; presentation?:'adaptive'|'rail'
}) {
  const rail = useRef<HTMLElement>(null)
  const root = useRef<HTMLDivElement>(null), railId=useId()
  const [edges,setEdges]=useState({previous:false,next:false})
  const identity=items.map(item=>item.value+':'+item.label).join('|')
  useEffect(()=>{
    const node=rail.current,container=root.current
    if(!node||!container||presentation!=='rail')return
    const measure=()=>{
      const overflow=node.scrollWidth>container.clientWidth+1
      const next={previous:overflow&&node.scrollLeft>1,next:overflow&&node.scrollLeft+node.clientWidth<node.scrollWidth-1}
      setEdges(previous=>previous.previous===next.previous&&previous.next===next.next?previous:next)
    }
    measure()
    const observer=typeof ResizeObserver==='undefined'?null:new ResizeObserver(measure)
    observer?.observe(container);observer?.observe(node)
    node.addEventListener('scroll',measure,{passive:true});window.addEventListener('resize',measure)
    return()=>{observer?.disconnect();node.removeEventListener('scroll',measure);window.removeEventListener('resize',measure)}
  },[identity,presentation])
  useEffect(()=>{
    const node=rail.current, selected=node?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')
    if(!node||!selected)return
    node.scrollTo?.({left:Math.max(0,selected.offsetLeft-(node.clientWidth-selected.offsetWidth)/2),behavior:window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
  },[value,identity])
  const scroll=(direction:-1|1)=>{
    const node=rail.current;if(!node)return
    const buttons=[...node.querySelectorAll<HTMLButtonElement>('button')]
    const target=direction===1?buttons.find(button=>button.offsetLeft+button.offsetWidth>node.scrollLeft+node.clientWidth-4):buttons.findLast(button=>button.offsetLeft<node.scrollLeft+4)
    const left=target?direction===1?target.offsetLeft-4:target.offsetLeft+target.offsetWidth-node.clientWidth+4:direction===1?node.scrollWidth:0
    node.scrollTo({left:Math.max(0,Math.min(left,node.scrollWidth-node.clientWidth)),behavior:window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
  }
  return <div ref={root} className={`${styles.root} ${className}`} data-presentation={presentation}>
    {presentation==='adaptive'&&<label className={styles.mobile}><span className="sr-only">{label}</span><SelectField aria-label={label} value={value} onChange={event=>onChange(event.target.value as T)}>{items.map(item=><option key={item.value} value={item.value}>{item.label}</option>)}</SelectField></label>}
    {presentation==='rail'&&edges.previous&&<Pressable type="button" className={styles.scrollControl} aria-label={`Scroll ${label} left`} aria-controls={railId} onClick={()=>scroll(-1)}><ChevronLeft size={17} aria-hidden="true"/></Pressable>}
    <nav ref={rail} id={railId} className={styles.rail} aria-label={label} onKeyDown={event=>{
      if (!['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return
      const buttons=[...event.currentTarget.querySelectorAll<HTMLButtonElement>('button')], index=buttons.indexOf(event.target as HTMLButtonElement)
      if (index<0) return
      event.preventDefault()
      buttons[event.key==='Home'?0:event.key==='End'?buttons.length-1:(index+(event.key==='ArrowLeft'?-1:1)+buttons.length)%buttons.length]?.focus()
    }}>{items.map(item=><Pressable type="button" key={item.value} aria-pressed={value===item.value} onClick={()=>onChange(item.value)}>{item.icon}{item.label}</Pressable>)}</nav>
    {presentation==='rail'&&edges.next&&<Pressable type="button" className={styles.scrollControl} aria-label={`Scroll ${label} right`} aria-controls={railId} onClick={()=>scroll(1)}><ChevronRight size={17} aria-hidden="true"/></Pressable>}
  </div>
}
