'use client'
import { Pressable } from '@/components/ui/Pressable'
import { SelectField } from '@/components/ui/SelectField'
import { useEffect, useRef, useState } from 'react'
import { Check } from 'lucide-react'
import { BookLogo, bookName } from '@/components/BookLogo'
import { PaintBookSelect } from './PaintEntitySelect'
import { nbaBinary, nbaPrice, nbaMarketLogs, nbaHitRate,nbaSample,type PaintBoard,type PaintMarket,type PaintPlayer } from '@/lib/nbaPaint'
import { PaintPickActions } from './PaintPickActions'
import { PlayerAvatar } from './PaintVisuals'
import { PaintPrice } from './PaintPrice'
import { QuoteObserved } from '@/components/research/QuoteObserved'
import { nbaCurrentQuotes } from '@/lib/nbaQuoteSelection'
import styles from './paint.module.css'
import controls from './table-controls.module.css'
import { nbaHeatStyle } from './paintHeat'
export function PaintLadders({player,board,market,side='over',vendor='all',location='all',initialType='milestone',selectedLine,onTypeChange}:{player:PaintPlayer;board:PaintBoard;market:PaintMarket;side?:'over'|'under';vendor?:string;location?:'all'|'home'|'away';initialType?:'milestone'|'over_under';selectedLine?:number;onTypeChange?:(type:'milestone'|'over_under')=>void}) {
  const [preferredMode,setMode]=useState<'milestone'|'over_under'>(initialType)
  const selectedRow=useRef<HTMLTableRowElement>(null)
  useEffect(()=>{if(selectedLine!=null)selectedRow.current?.scrollIntoView({block:'nearest',inline:'nearest'})},[selectedLine])
  const available=nbaCurrentQuotes(player.props,market,vendor,side)
  const milestones=side==='over' && available.some(p=>p.market.type==='milestone'&&p.market.odds!=null),overUnder=available.some(p=>p.market.type==='over_under'&&(side==='over'?p.market.over_odds:p.market.under_odds)!=null)
  const mode=preferredMode==='milestone'?milestones||!overUnder?'milestone':'over_under':overUnder||!milestones?'over_under':'milestone'
  const changeType=(next:'milestone'|'over_under')=>{setMode(next);if(next!==mode)onTypeChange?.(next)}
  const props=available.filter(p=>p.market.type===mode)
  const lines=[...new Set(props.map(p=>Number(p.line_value)))].sort((a,b)=>a-b)
  const vendors=[...new Set(props.map(p=>p.vendor))].sort((a,b)=> { const priority=['fanduel','draftkings','caesars'];return (priority.includes(a)?priority.indexOf(a):99)-(priority.includes(b)?priority.indexOf(b):99)||a.localeCompare(b) })
  const logs=nbaSample(nbaMarketLogs(player, market),20,location)
  return <div className={styles.ladders}><div className={styles.ladderToolbar}><div className={styles.segment}><Pressable disabled={!milestones} aria-pressed={mode==='milestone'} onClick={()=>changeType('milestone')}>Milestones</Pressable><Pressable disabled={!overUnder} aria-pressed={mode==='over_under'} onClick={()=>changeType('over_under')}>Alt O/U</Pressable></div><span>L20 · {logs.length} {location==='all'?'games':location}</span></div><div className={styles.oddsScroll} role="region" tabIndex={0} aria-label="Alternative lines by sportsbook"><table className={styles.ladderTable}><caption className={styles.srOnly}>Alternative {market} lines for {player.first_name} {player.last_name}</caption><thead><tr><th>Target</th><th>L20</th>{vendors.map(v=><th key={v} scope="col" aria-label={bookName(v)}><BookLogo vendor={v} size={27}/></th>)}</tr></thead><tbody>{lines.map(line=>{const hit=nbaHitRate(logs,market,line,side,mode==='milestone');const lineProps=props.filter(p=>Number(p.line_value)===line),hasComparison=new Set(lineProps.map(p=>p.vendor)).size>1;const best=Math.max(...lineProps.map(p=>mode==='milestone'?p.market.odds!:side==='over'?p.market.over_odds!:p.market.under_odds!));return <tr key={line} ref={line===selectedLine?selectedRow:undefined} className={line===selectedLine?controls.selectedQuote:undefined}><th>{nbaBinary(market)?side==='over'?'Yes':'No':mode==='milestone'?`${line}+`:`${side==='over'?'O':'U'} ${line}`}</th><td><span className={styles.heat} style={nbaHeatStyle(hit.rate)} data-heat={hit.rate==null?'none':hit.rate>=70?'hot':hit.rate>=50?'warm':'cold'}>{hit.rate==null?'—':`${Math.round(hit.rate)}%`}<small>{hit.wins}/{hit.games-hit.pushes}{hit.pushes?` · ${hit.pushes}P`:''}</small></span></td>{vendors.map(v=>{const offer=props.filter(p=>p.vendor===v && Number(p.line_value)===line).sort((a,b)=>(mode==='milestone'?b.market.odds!:side==='over'?b.market.over_odds!:b.market.under_odds!)-(mode==='milestone'?a.market.odds!:side==='over'?a.market.over_odds!:a.market.under_odds!))[0];return <td key={v} data-best={hasComparison&&!!offer&&(mode==='milestone'?offer.market.odds:nbaPrice(offer, side))===best}>{offer?<div className={styles.ladderQuote}>{hasComparison&&nbaPrice(offer,side)===best&&<span className={styles.bestPrice} role="img" aria-label="Best price" title="Best price across selected books"><Check size={13} aria-hidden="true"/></span>}<PaintPrice offer={offer} side={side} compact/><QuoteObserved at={offer.updated_at}/><PaintPickActions player={player} offer={offer} side={side} game={board.game}/></div>:'—'}</td>})}</tr>})}</tbody></table></div>{!lines.length&&<div className={styles.panelEmpty}>No {mode==='milestone'?'milestones':'alternate O/U lines'} posted for this player and market.</div>}</div>
}
export function PaintLadderBoard({players,board,market,side,vendor,location,onVendorChange,open}:{players:PaintPlayer[];board:PaintBoard;market:PaintMarket;side:'over'|'under';vendor:string;location:'all'|'home'|'away';onVendorChange:(vendor:string)=>void;open:(id:number)=>void}) {
  const [selected,setSelected]=useState<number|null>(()=>players.find(p=>p.props.some(o=>o.prop_type===market))?.id??null)
  const available=players.filter(p=>p.props.some(o=>o.prop_type===market&&(vendor==='all'||o.vendor===vendor)&&nbaPrice(o,side)!=null))
  const player=available.find(p=>p.id===selected)??available[0]
  const books=[...new Set([...(vendor==='all'?[]:[vendor]),...players.flatMap(player=>player.props.filter(p=>p.prop_type===market).map(p=>p.vendor))])].sort()
  return <section className={styles.ladderBoard}>{player?<><div className={styles.ladderPlayer}><Pressable className={styles.playerButton} onClick={()=>open(player.id)}><PlayerAvatar player={player}/><span><strong>{player.first_name} {player.last_name}</strong><small>{player.position}</small></span></Pressable><div className={styles.ladderSelectors}><SelectField branding="nba" aria-label="Ladder player" value={player.id} onChange={e=>setSelected(Number(e.target.value))}>{available.map(p=><option key={p.id} value={p.id} data-logo={p.headshot || undefined} data-team={p.team.abbreviation}>{p.first_name} {p.last_name}</option>)}</SelectField><PaintBookSelect label="Ladder sportsbook" value={vendor} onChange={onVendorChange} books={books}/></div></div><PaintLadders key={`${player.id}:${market}`} player={player} board={board} market={market} side={side} vendor={vendor} location={location}/></>:<div className={styles.panelEmpty}>No alternative lines posted for this market yet.</div>}</section>
}
