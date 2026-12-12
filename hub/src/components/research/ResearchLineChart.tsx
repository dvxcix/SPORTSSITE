'use client'

import { Fragment, useId, useState, type PointerEvent } from 'react'
import styles from './ResearchLineChart.module.css'
import { motion, useReducedMotion } from 'motion/react'
import { EASE_OUT } from '@/lib/ease'

export type ResearchPoint = { label:string; value:number|null; x?:number }

/** Observations only: missing values break the line rather than becoming zero. */
export function ResearchLineChart({ points, label, formatValue = value=>value.toFixed(1) }: {
  points:ResearchPoint[]; label:string; formatValue?:(value:number)=>string
}) {
  const [hover,setHover] = useState<number|null>(null)
  const [focus,setFocus] = useState<number|null>(null)
  const [touch,setTouch] = useState<number|null>(null)
  const [tabStop,setTabStop] = useState(0)
  const readoutId = useId()
  const reduce = useReducedMotion()
  const known = points.flatMap((point,index)=>point.value!=null&&Number.isFinite(point.value)?[{...point,value:point.value,index}]:[])
  if (!known.length) return <p className={styles.empty} role="status">No observations available.</p>
  const minimum = Math.min(...known.map(point=>point.value)), maximum = Math.max(...known.map(point=>point.value))
  const padding = (maximum-minimum)*.1 || Math.abs(maximum)*.1 || 1
  const low = minimum>=0?Math.max(0,minimum-padding):minimum-padding, high = maximum+padding
  const positions = points.map((point,index)=>({
    x:4+(point.x!=null&&Number.isFinite(point.x)?Math.max(0,Math.min(1,point.x)):index/Math.max(1,points.length-1))*92,
    y:point.value==null||!Number.isFinite(point.value)?null:95-(point.value-low)/(high-low)*90,
  }))
  const path = positions.map((point,index)=>point.y==null?'':`${index>0&&positions[index-1].y!=null?'L':'M'}${point.x},${point.y}`).join(' ')
  const active = hover??focus??touch, selected = active==null?null:known.find(point=>point.index===active)
  const focusable = known.some(point=>point.index===tabStop)?tabStop:known[0].index
  const sliderPoint = selected ?? known.find(point=>point.index===focusable)!
  // A 32px button needs 12.5% of the smallest 256px plot with buttons.
  // For closer observations one scrubber keeps every sample reachable.
  const dense = known.some((point,i)=>i>0 && positions[point.index].x - positions[known[i-1].index].x < 12.5)
  function inspect(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType === 'mouse' && (event.target as Element).closest('button')) return
    const bounds=event.currentTarget.getBoundingClientRect()
    if(!bounds.width||!bounds.height)return
    const x=event.clientX-bounds.left,y=event.clientY-bounds.top
    let nearest=known[0],distance=Infinity
    for(const point of known){
      const position=positions[point.index]
      const candidate=(position.x*bounds.width/100-x)**2+(position.y!*bounds.height/100-y)**2
      if(candidate<distance){nearest=point;distance=candidate}
    }
    if (event.pointerType === 'mouse') { setHover(nearest.index); return }
    setHover(null);setFocus(null);setTouch(nearest.index);setTabStop(nearest.index)
  }
  return <figure className={styles.figure} aria-label={label} data-multiple={known.length>1||undefined} data-dense={dense||undefined}>
    <div className={styles.frame}>
      <div className={styles.axis} aria-hidden="true"><span>{formatValue(high)}</span><span>{formatValue((high+low)/2)}</span><span>{formatValue(low)}</span></div>
      <div className={styles.plot} onPointerLeave={()=>setHover(null)} onPointerDown={inspect}
        onPointerMove={event=>{if(event.pointerType==='mouse')inspect(event)}}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path className={styles.grid} d="M0 5H100 M0 50H100 M0 95H100"/><motion.path className={styles.line} d={path} initial={false} animate={{ pathLength:1, opacity:1 }} transition={reduce?{duration:0}:{duration:.3,ease:EASE_OUT}}/></svg>
        {known.map(point=>{
          const style={left:`${positions[point.index].x}%`,top:`${positions[point.index].y}%`}
          return <Fragment key={point.index}>
            <span aria-hidden="true" className={styles.marker} data-active={active===point.index||undefined} style={style}/>
            <button type="button" data-line-point data-active={active===point.index||undefined} className={styles.point} style={style} tabIndex={point.index===focusable?0:-1} aria-label={`${point.label}: ${formatValue(point.value)}`} onPointerEnter={()=>setHover(point.index)} onFocus={()=>{setTouch(null);setFocus(point.index);setTabStop(point.index)}} onBlur={()=>setFocus(null)} onClick={()=>setHover(point.index)} onKeyDown={event=>{
              if (!['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return
              event.preventDefault()
              setHover(null)
              const index=known.findIndex(item=>item.index===point.index)
              const next=event.key==='Home'?0:event.key==='End'?known.length-1:(index+(event.key==='ArrowLeft'?-1:1)+known.length)%known.length
              event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('button[data-line-point]')[next]?.focus({preventScroll:true})
            }}/>
          </Fragment>
        })}
      </div>
    </div>
    <div className={styles.dates} aria-hidden="true"><span>{points[0]?.label}</span><span>{points.at(-1)?.label}</span></div>
    {known.length>1&&<div className={styles.scrubber}>
      <input data-ss-research-field="" type="range" aria-label={`Observation in ${label}`} aria-describedby={readoutId}
        min={0} max={known.length-1} step={1}
        value={known.indexOf(sliderPoint)}
        aria-valuetext={`${sliderPoint.label} · ${formatValue(sliderPoint.value)}`}
        onChange={event=>{const index=known[Number(event.target.value)].index;setHover(null);setFocus(null);setTouch(index);setTabStop(index)}}/>
    </div>}
    <figcaption><output id={readoutId} aria-live="polite">{selected?`${selected.label} · ${formatValue(selected.value)}`:`${known.length}/${points.length} observations`}</output></figcaption>
  </figure>
}
