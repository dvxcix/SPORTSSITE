'use client'

import { Pressable } from '@/components/ui/Pressable'
import { useState } from 'react'
import { Minus, TrendingDown, TrendingUp, X } from 'lucide-react'
import { ModalSurface } from '@/components/ui/ModalSurface'
import { MarketMovement, PickCount } from './ResearchMetrics'
import { publicMarketActivityChange, publicMarketActivityRows, type PublicMarketActivity, type PublicShareSeries } from '@/lib/publicPickShares'
import styles from './PlayerMarketActivity.module.css'

const percent=(value:number|null)=>value==null?'—':`${(value*100).toFixed(1)}%`
const observed=new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZone:'America/New_York'})
const marketName=(key:string,labels?:Readonly<Record<string,string>>)=>labels?.[key]??key.replaceAll('_',' ').replace(/\b\w/g,c=>c.toUpperCase())
const valid=(row:PublicMarketActivity)=>Array.isArray(row)&&[9,10].includes(row.length)&&typeof row[0]==='string'&&/^[a-z0-9_]{1,80}$/.test(row[0])
  &&(row[1]==null||Number.isSafeInteger(row[1])&&row[1]>=0&&row[1]<=10_000_000)
  &&[row[2],row[3],row[4]].every(value=>value==null||Number.isFinite(value)&&value>=0&&value<=1)
  &&[row[5],row[6],row[7]].every(value=>value==null||typeof value==='string'&&Number.isFinite(Date.parse(value)))
  &&Number.isInteger(row[8])&&row[8]>=0&&row[8]<=3
  &&(row[9]===undefined||Array.isArray(row[9])&&row[9].length===6
    &&row[9].slice(0,3).every(value=>value==null||typeof value==='number'&&Number.isFinite(value)&&value>=0&&value<=1)
    &&row[9].slice(3).every(value=>value==null||typeof value==='string'&&Number.isFinite(Date.parse(value))))

function SharePreview({row,kind,baseline}:{row:PublicMarketActivity;kind:'category'|'team';baseline:'opening'|'previous'}) {
  const value=kind==='team'?row[9]?.[0]??null:row[2],before=kind==='team'?row[9]?.[baseline==='opening'?1:2]??null:row[baseline==='opening'?3:4]
  const delta=publicMarketActivityChange(row,baseline,kind),direction=delta==null?'unknown':delta>0?'gain':delta<0?'loss':'flat'
  const Icon=delta!=null&&delta>0?TrendingUp:delta!=null&&delta<0?TrendingDown:Minus
  const label=`${kind==='team'?'Team':'Category'} share: ${percent(before)} to ${percent(value)}; ${delta==null?'comparison unavailable':`${delta>0?'gained':delta<0?'lost':'unchanged'} ${Math.abs(delta).toFixed(2)} percentage points`}`
  return <span className={styles.sharePreview} role="img" aria-label={label} title={label} data-direction={direction}>
    <span aria-hidden="true">{percent(value)}</span>{delta==null?<span aria-hidden="true" className={styles.unavailable}>—</span>:<Icon size={13} aria-hidden="true"/>}
  </span>
}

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
    {!series&&<small className={styles.missing}>Public shares unavailable</small>}
    {others.length>0&&<span className={styles.previews}>
      <span className={styles.shareLabels} aria-hidden="true"><span>Category</span><span>Team</span></span>
      {others.slice(0,2).map(row=><span className={styles.preview} key={row[0]}>
        <span className={styles.marketLabel}>{marketName(row[0],labels)}</span><SharePreview row={row} kind="category" baseline={baseline}/><SharePreview row={row} kind="team" baseline={baseline}/>
      </span>)}
    </span>}
    {others.length>0&&<Pressable type="button" className={styles.trigger} aria-haspopup="dialog" aria-expanded={open} aria-label={`View ${player}'s market shares`} onClick={()=>setOpen(true)}>All market shares <span>{all.length}</span></Pressable>}
    <ModalSurface open={open} onClose={()=>setOpen(false)} label={`${player} market shares`} panelClassName={styles.dialog} backdropClassName={styles.backdrop} backdropStyle={{alignItems:'center',justifyContent:'center',zIndex:'var(--layer-modal)'}}>
      <header className={styles.header}><div><h2>{player}</h2><p>Category & team shares · {baseline==='opening'?'Open':'Earlier'} → Now</p></div><Pressable type="button" className={styles.close} onClick={()=>setOpen(false)} aria-label="Close market shares"><X size={18}/></Pressable></header>
      <div className={styles.body} role="region" aria-label={`${player} recorded markets`} tabIndex={0}>
        <table className={styles.table}><caption className="sr-only">{player} category and team shares, {baseline==='opening'?'opening':'earlier'} versus latest</caption>
          <thead><tr><th>Market / picks</th><th>Category share</th><th>Team share</th></tr></thead>
          <tbody>{all.map(row=><tr key={row[0]} data-selected={row[0]===market||undefined}>
            <th scope="row"><span>{marketName(row[0],labels)}</span><PickCount value={row[1]} observed/>{row[8]&(baseline==='opening'?1:2)?<small>Category mix changed</small>:null}</th>
            <td><span className={styles.shareValues}>{percent(row[before])} → <span className={styles.value}>{percent(row[2])}</span></span><MarketMovement value={publicMarketActivityChange(row,baseline)} metric="share" precision={2}/></td>
            <td><span className={styles.shareValues}>{percent(row[9]?.[baseline==='opening'?1:2]??null)} → <span className={styles.value}>{percent(row[9]?.[0]??null)}</span></span><MarketMovement value={publicMarketActivityChange(row,baseline,'team')} metric="share" precision={2}/></td>
          </tr>)}</tbody>
        </table>
        {time&&<p className={styles.stamp}>Public picks observed {observed.format(new Date(time))} ET</p>}
        <p className={styles.note}>Category: this market among the player’s picks. Team: this player among teammates in the same market. Counts cover all books and lines. Missing observations stay unavailable.</p>
      </div>
    </ModalSurface>
  </span>
}
