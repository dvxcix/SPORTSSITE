'use client'
import { Pressable } from '@/components/ui/Pressable'
import { Tooltip } from '@/components/ui/tooltip-card'
import { MarketMovement } from './ResearchMetrics'
import { publicShareChange,type PublicShareKind,type PublicShareSeries } from '@/lib/publicPickShares'
import styles from './PublicShareCell.module.css'

const percent=(value:number|undefined)=>value==null?'—':`${(value*100).toFixed(1)}%`
const clock=new Intl.DateTimeFormat('en-US',{hour:'numeric',minute:'2-digit',timeZone:'America/New_York'})
const full=new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',second:'2-digit',timeZone:'America/New_York'})

/** A research cell, not a quote-level pick estimate. Touch, focus and hover
 * expose the same source evidence without expanding a table row. */
export function PublicShareCell({series,kind,loading=false,label,showLabel=false,compact=false}:{series?:PublicShareSeries|null;kind:PublicShareKind;loading?:boolean;label?:string;showLabel?:boolean;compact?:boolean}) {
  const name=label??(kind==='team'?'Team share':'Category share'),current=series?.current[kind],before=series?.opening?.[kind],change=publicShareChange(series,kind)
  const coverageChanged=kind==='category'&&before&&current&&before.coverage!==current.coverage
  const description=!current?(loading?'Loading recorded public activity.':'No verified public observation for this market.'):
    `${current.count.toLocaleString('en-US')} of ${current.total.toLocaleString('en-US')} recorded picks across ${current.pool} ${kind==='team'?'teammates in this market':'recorded categories for this player'}.${coverageChanged?' Category mix changed; percentages reflect the categories recorded at each observation.':!before?' Opening comparison unavailable.':''}`
  return <Tooltip content={{kind:'stat',title:name,description,metrics:[
    {label:'First recorded',value:percent(before?.value)},
    {label:'Latest',value:percent(current?.value)},
  ],footer:<><dl className={styles.observations}>
    {before&&<div><dt>First observation</dt><dd><time dateTime={before.at}>{full.format(new Date(before.at))} ET</time></dd></div>}
    {current&&<div><dt>Latest observation</dt><dd><time dateTime={current.at}>{full.format(new Date(current.at))} ET</time></dd></div>}
  </dl><span>Public activity is shared across books and rungs. It is not a sportsbook probability or money share.</span></>}} containerClassName={styles.wrap}>
    <Pressable type="button" className={styles.cell} data-direction={change==null?'unavailable':change>0?'gain':change<0?'loss':'flat'} aria-label={`${name}: first recorded ${percent(before?.value)}, latest ${percent(current?.value)}. View public observations`} onClick={event=>event.currentTarget.focus()}>
      {showLabel&&<span className={styles.label}>{name}</span>}
      <span className={styles.pair}><span>{percent(before?.value)}</span><span aria-hidden="true">→</span><b>{percent(current?.value)}</b></span>
      <MarketMovement value={change} metric="share" precision={2}/>
      {!compact&&coverageChanged&&<small>Category mix changed</small>}
      {!compact&&<small>{current?<time dateTime={current.at}>{clock.format(new Date(current.at))} ET</time>:loading?'Loading…':'Unavailable'}</small>}
    </Pressable>
  </Tooltip>
}
