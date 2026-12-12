'use client'

import { Pressable } from '@/components/ui/Pressable'
import { Fragment,useState } from 'react'
import { ChevronRight, Minus, TrendingDown, TrendingUp, X } from 'lucide-react'
import { ModalSurface } from '@/components/ui/ModalSurface'
import { inlinePickMarkets,nflInlinePickMarkets, publicPickTotalChange, validPublicPickTotal, type PublicPickTotal } from '@/lib/publicPickTotals'
import { publicMarketActivityChange } from '@/lib/publicPickShares'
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

function ShareChange({row,kind,detailed=false}:{row:PublicPickTotal;kind:'team'|'category';detailed?:boolean}) {
  const activity=row.activity
  if(!activity||activity[0]!==row.market)return null
  const current=kind==='team'?activity[9]?.[0]:activity[2],before=kind==='team'?activity[9]?.[1]:activity[3]
  const percent=(value:number|null|undefined)=>typeof value==='number'&&Number.isFinite(value)&&value>=0&&value<=1?`${(value*100).toFixed(1)}%`:'—'
  const delta=publicMarketActivityChange(activity,'opening',kind),Icon=delta==null||delta===0?Minus:delta>0?TrendingUp:TrendingDown
  const change=delta==null?'—':`${delta>0?'+':delta<0?'−':''}${Math.abs(delta).toFixed(2)} pp`
  const label=`${kind==='team'?'Team':'Category'} share: ${percent(before)} to ${percent(current)}; ${delta==null?'comparison unavailable':`${delta>0?'gained':delta<0?'lost':'unchanged'} ${Math.abs(delta).toFixed(2)} percentage points`}${kind==='category'&&activity[8]&1?'; category mix changed':''}`
  return <span className={styles.share} role="img" aria-label={label} title={label} data-detailed={detailed||undefined}>
    <span className={styles.shareLabel} aria-hidden="true">{kind==='team'?'Team':'Category'}</span>
    {detailed&&<span className={styles.shareValues} aria-hidden="true">{percent(before)} → <b>{percent(current)}</b></span>}
    <span className={styles.change} data-direction={delta==null?'unknown':delta>0?'gain':delta<0?'loss':'flat'} aria-hidden="true"><Icon size={12}/>{change}</span>
    {detailed&&kind==='category'&&activity[8]&1?<span className={styles.mix} aria-hidden="true">Mix changed</span>:null}
  </span>
}

/** Player-wide recorded counts. No book/rung estimates, no per-player requests. */
export function PlayerMarketPickTotals({player,market,rows,labels,loading=false,error=false,sport='nba',position}:{player:string;market:string;rows?:PublicPickTotal[];labels?:Readonly<Record<string,string>>;loading?:boolean;error?:boolean;sport?:'nba'|'nfl';position?:string}) {
  const [open,setOpen] = useState(false)
  const unique = new Map((Array.isArray(rows) ? rows : []).slice(0,200).filter(validPublicPickTotal).map(row=>[row.market,row]))
  const all = [...unique.values()].sort((a,b)=>Number(b.market===market)-Number(a.market===market)||b.current.count-a.current.count||a.market.localeCompare(b.market))
  return <div className={styles.root} aria-label={`${player} public picks`} data-player-market-picks>
    <div className={styles.heading}><span><PicksMark/>Public picks</span>{all.length > 0 && <span aria-hidden="true">Now · Δ Open</span>}</div>
    {all.length === 0 ? <p className={styles.empty}>{loading ? 'Loading public picks…' : 'Public picks unavailable'}</p> : <>
      <dl className={styles.inline}>
        {(sport==='nfl'?nflInlinePickMarkets(all,market,position):inlinePickMarkets(market)).map(key=>{
          const row = unique.get(key),name = marketName(key,labels)
          return <div key={key} data-selected={key===market || undefined}>
            <dt>{name}</dt><dd className={styles.count} title={row ? `${name}: ${number(row.current.count)} recorded picks · ${stamp(row.current.at)}` : `${name}: count unavailable`}>{row ? number(row.current.count) : '—'}</dd><dd><CountChange row={row}/></dd>
            {sport==='nfl'&&row?.activity&&<dd className={styles.stories}><ShareChange row={row} kind="team"/><ShareChange row={row} kind="category"/></dd>}
          </div>
        })}
      </dl>
      {error && <p className={styles.empty}>Update delayed · last recorded counts</p>}
      <Pressable type="button" className={styles.trigger} aria-haspopup="dialog" aria-expanded={open} aria-label={`View all ${player}'s market picks`} onClick={()=>setOpen(true)}>All market picks <ChevronRight size={14} aria-hidden="true"/></Pressable>
    </>}
    <ModalSurface open={open} onClose={()=>setOpen(false)} label={`${player} market picks`} panelClassName={styles.dialog} backdropClassName={styles.backdrop} backdropStyle={{alignItems:'center',justifyContent:'center',zIndex:'var(--layer-modal)'}}>
      <header className={styles.header}><div><h2>{player}</h2><p>Public picks · Open → Now</p></div><Pressable type="button" className={styles.close} onClick={()=>setOpen(false)} aria-label="Close market picks"><X size={18}/></Pressable></header>
      <div className={styles.body} role="region" aria-label={`${player} recorded pick totals`} tabIndex={0}>
        <table className={styles.table}><caption className="sr-only">{player} recorded picks by market, opening versus latest</caption>
          <thead><tr><th scope="col">Market</th><th scope="col">Open</th><th scope="col">Now</th><th scope="col">Change</th></tr></thead>
          <tbody>{all.map(row=><Fragment key={row.market}><tr data-selected={row.market===market || undefined}>
            <th scope="row">{marketName(row.market,labels)}<time dateTime={row.current.at} title={`Latest observation: ${stamp(row.current.at)}`}>{stamp(row.current.at)}</time></th>
            <td title={row.opening ? `Opening observation: ${stamp(row.opening.at)}` : 'Opening count unavailable'}>{row.opening ? number(row.opening.count) : '—'}</td>
            <td className={styles.now}>{number(row.current.count)}</td><td><CountChange row={row}/></td>
          </tr>{sport==='nfl'&&row.activity&&<tr className={styles.storyRow} data-selected={row.market===market||undefined}><td colSpan={4}><div className={styles.stories}><ShareChange row={row} kind="team" detailed/><ShareChange row={row} kind="category" detailed/></div></td></tr>}</Fragment>)}</tbody>
        </table>
        <p className={styles.note}>Recorded market totals across all books and lines. Changes are pick counts since the first recorded observation. Missing counts appear as —, not zero.</p>
        {sport==='nfl'&&<p className={styles.note}>Team share compares teammates in the same market. Category share compares this market with the player’s other markets. Share changes use percentage points.</p>}
      </div>
    </ModalSurface>
  </div>
}
