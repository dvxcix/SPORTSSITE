'use client'

import { useState } from 'react'
import { X } from 'lucide-react'
import { ModalSurface } from '@/components/ui/ModalSurface'
import { MarketMovement, PickCount } from './ResearchMetrics'
import { publicMarketActivityChange, publicMarketActivityRows, type PublicMarketActivity, type PublicShareSeries } from '@/lib/publicPickShares'
import styles from './PlayerMarketActivity.module.css'

const percent=(value:number|null)=>value==null?'—':`${(value*100).toFixed(1)}%`
const observed=new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZone:'America/New_York'})
const marketName=(key:string,labels?:Readonly<Record<string,string>>)=>labels?.[key]??key.replaceAll('_',' ').replace(/\b\w/g,c=>c.toUpperCase())
const valid=(row:PublicMarketActivity)=>Array.isArray(row)&&row.length===9&&typeof row[0]==='string'&&/^[a-z0-9_]{1,80}$/.test(row[0])
  &&(row[1]==null||Number.isSafeInteger(row[1])&&row[1]>=0&&row[1]<=10_000_000)
  &&[row[2],row[3],row[4]].every(value=>value==null||Number.isFinite(value)&&value>=0&&value<=1)
  &&[row[5],row[6],row[7]].every(value=>value==null||typeof value==='string'&&Number.isFinite(Date.parse(value)))
  &&Number.isInteger(row[8])&&row[8]>=0&&row[8]<=3

/** Player-wide recorded activity stays separate from estimated rung counts. */
export function PlayerMarketActivity({player,market,series,fallbackPicks,baseline='opening',labels}:{player:string;market:string;series?:PublicShareSeries|null;fallbackPicks?:number|null;baseline?:'opening'|'previous';labels?:Readonly<Record<string,string>>}) {
  const [open,setOpen]=useState(false)
  const recorded=series?.current.picks?.count??series?.current.category?.count??series?.current.team?.count??fallbackPicks
  const count=typeof recorded==='number'&&Number.isSafeInteger(recorded)&&recorded>=0&&recorded<=10_000_000?recorded:null
  const rows=publicMarketActivityRows(series).filter(valid)
  const unique=new Map(rows.map(row=>[row[0],row])),others=[...unique.values()].filter(row=>row[0]!==market).sort((a,b)=>(b[2]??-1)-(a[2]??-1)||a[0].localeCompare(b[0]))
  const all=[...(unique.has(market)?[unique.get(market)!]:[]),...others]
  const label=marketName(market,labels),before=baseline==='opening'?3:4
  const time=series?.current.picks?.at??series?.current.category?.at??series?.current.team?.at
  return <span className={styles.root}>
    <span className={styles.total}><span>{label}</span><PickCount value={count} observed/></span>
    {others.slice(0,2).map(row=><span className={styles.preview} key={row[0]}>
      <span>{marketName(row[0],labels)}</span><span className={styles.value}>{percent(row[2])}</span><MarketMovement value={publicMarketActivityChange(row,baseline)} metric="share" precision={2}/>
    </span>)}
    {others.length>0&&<button type="button" className={styles.trigger} aria-haspopup="dialog" aria-expanded={open} aria-label={`View ${player}'s market shares`} onClick={()=>setOpen(true)}>Other markets <span>{others.length}</span></button>}
    <ModalSurface open={open} onClose={()=>setOpen(false)} label={`${player} market shares`} panelClassName={styles.dialog} backdropClassName={styles.backdrop} backdropStyle={{alignItems:'center',justifyContent:'center',zIndex:'var(--layer-modal)'}}>
      <header className={styles.header}><div><h2>{player}</h2><p>Share of this player’s recorded picks</p></div><button type="button" className={styles.close} onClick={()=>setOpen(false)} aria-label="Close market shares"><X size={18}/></button></header>
      <div className={styles.body} role="region" aria-label={`${player} recorded markets`} tabIndex={0}>
        <table className={styles.table}><caption className="sr-only">{player} category shares, {baseline==='opening'?'opening':'earlier'} versus latest</caption>
          <thead><tr><th>Market / picks</th><th>{baseline==='opening'?'Open':'Earlier'}</th><th>Now</th><th>Change</th></tr></thead>
          <tbody>{all.map(row=><tr key={row[0]} data-selected={row[0]===market||undefined}>
            <th scope="row"><span>{marketName(row[0],labels)}</span><PickCount value={row[1]} observed/>{row[8]&(baseline==='opening'?1:2)?<small>Category mix changed</small>:null}</th>
            <td>{percent(row[before])}</td><td className={styles.value}>{percent(row[2])}</td><td><MarketMovement value={publicMarketActivityChange(row,baseline)} metric="share" precision={2}/></td>
          </tr>)}</tbody>
        </table>
        {time&&<p className={styles.stamp}>Public picks observed {observed.format(new Date(time))} ET</p>}
        <p className={styles.note}>These counts cover the player’s market, across books and lines. Missing observations stay unavailable.</p>
      </div>
    </ModalSurface>
  </span>
}
