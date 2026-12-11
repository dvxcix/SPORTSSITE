'use client'

import { useState } from 'react'
import { ChevronRight, Minus, TrendingDown, TrendingUp, X } from 'lucide-react'
import { ModalSurface } from '@/components/ui/ModalSurface'
import { inlinePickMarkets, publicPickTotalChange, validPublicPickTotal, type PublicPickTotal } from '@/lib/publicPickTotals'
import { PicksMark } from './ResearchMetrics'
import styles from './PlayerMarketPickTotals.module.css'

const number = (value: number) => value.toLocaleString('en-US')
const observed = new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZone:'America/New_York'})
const marketName = (market: string, labels?: Readonly<Record<string,string>>) => labels?.[market] ?? market.replaceAll('_',' ').replace(/\b\w/g,letter=>letter.toUpperCase())
const stamp = (at: string) => `${observed.format(new Date(at))} ET`

function CountChange({row}:{row?: PublicPickTotal}) {
  const delta = publicPickTotalChange(row)
  const Icon = delta == null || delta === 0 ? Minus : delta > 0 ? TrendingUp : TrendingDown
  const label = delta == null ? 'Pick-count comparison unavailable' : delta === 0 ? 'Unchanged pick count since opening' : `${delta > 0 ? 'Gained' : 'Lost'} ${number(Math.abs(delta))} picks since opening`
  return <span className={styles.change} data-direction={delta == null ? 'unknown' : delta > 0 ? 'gain' : delta < 0 ? 'loss' : 'flat'} role="img" aria-label={label} title={label}>
    <Icon size={12} aria-hidden="true"/><span aria-hidden="true">{delta == null ? '—' : `${delta > 0 ? '+' : delta < 0 ? '−' : ''}${number(Math.abs(delta))}`}</span>
  </span>
}

/** Player-wide recorded counts. No book/rung estimates, no per-player requests. */
export function PlayerMarketPickTotals({player,market,rows,labels,loading=false,error=false}:{player:string;market:string;rows?:PublicPickTotal[];labels?:Readonly<Record<string,string>>;loading?:boolean;error?:boolean}) {
  const [open,setOpen] = useState(false)
  const unique = new Map((Array.isArray(rows) ? rows : []).slice(0,200).filter(validPublicPickTotal).map(row=>[row.market,row]))
  const all = [...unique.values()].sort((a,b)=>Number(b.market===market)-Number(a.market===market)||b.current.count-a.current.count||a.market.localeCompare(b.market))
  return <div className={styles.root} aria-label={`${player} public picks`}>
    <div className={styles.heading}><span><PicksMark/>Public picks</span>{all.length > 0 && <span aria-hidden="true">Now · Δ Open</span>}</div>
    {all.length === 0 ? <p className={styles.empty}>{loading ? 'Loading public picks…' : 'Public picks unavailable'}</p> : <>
      <dl className={styles.inline}>
        {inlinePickMarkets(market).map(key=>{
          const row = unique.get(key),name = marketName(key,labels)
          return <div key={key} data-selected={key===market || undefined}>
            <dt>{name}</dt><dd className={styles.count} title={row ? `${name}: ${number(row.current.count)} recorded picks · ${stamp(row.current.at)}` : `${name}: count unavailable`}>{row ? number(row.current.count) : '—'}</dd><dd><CountChange row={row}/></dd>
          </div>
        })}
      </dl>
      {error && <p className={styles.empty}>Update delayed · last recorded counts</p>}
      <button type="button" className={styles.trigger} aria-haspopup="dialog" aria-expanded={open} aria-label={`View all ${player}'s market picks`} onClick={()=>setOpen(true)}>All market picks <ChevronRight size={14} aria-hidden="true"/></button>
    </>}
    <ModalSurface open={open} onClose={()=>setOpen(false)} label={`${player} market picks`} panelClassName={styles.dialog} backdropClassName={styles.backdrop} backdropStyle={{alignItems:'center',justifyContent:'center',zIndex:'var(--layer-modal)'}}>
      <header className={styles.header}><div><h2>{player}</h2><p>Public picks · Open → Now</p></div><button type="button" className={styles.close} onClick={()=>setOpen(false)} aria-label="Close market picks"><X size={18}/></button></header>
      <div className={styles.body} role="region" aria-label={`${player} recorded pick totals`} tabIndex={0}>
        <table className={styles.table}><caption className="sr-only">{player} recorded picks by market, opening versus latest</caption>
          <thead><tr><th scope="col">Market</th><th scope="col">Open</th><th scope="col">Now</th><th scope="col">Change</th></tr></thead>
          <tbody>{all.map(row=><tr key={row.market} data-selected={row.market===market || undefined}>
            <th scope="row">{marketName(row.market,labels)}<time dateTime={row.current.at} title={`Latest observation: ${stamp(row.current.at)}`}>{stamp(row.current.at)}</time></th>
            <td title={row.opening ? `Opening observation: ${stamp(row.opening.at)}` : 'Opening count unavailable'}>{row.opening ? number(row.opening.count) : '—'}</td>
            <td className={styles.now}>{number(row.current.count)}</td><td><CountChange row={row}/></td>
          </tr>)}</tbody>
        </table>
        <p className={styles.note}>Recorded market totals across all books and lines. Changes are pick counts since the first recorded observation. Missing counts appear as —, not zero.</p>
      </div>
    </ModalSurface>
  </div>
}
