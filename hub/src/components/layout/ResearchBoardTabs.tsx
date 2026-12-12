'use client'

import { Pressable } from '@/components/ui/Pressable'
import { useRef, useState } from 'react'
import { Check, ChevronDown, LayoutGrid, Search, X } from 'lucide-react'
import { ModalSurface } from '@/components/ui/ModalSurface'
import { SafeImage } from '@/components/ui/SafeImage'
import { sportLogoUrl } from '@/lib/sportLogos'
import { researchToolSections, researchWorkspaceValue, researchToolMatches } from './researchToolCatalog'
import styles from './ResearchBoardTabs.module.css'
import { LayoutGroup, motion, useReducedMotion } from 'motion/react'
import { SPRING_SWAP } from '@/lib/ease'

/** The app's board rail and searchable artwork picker, shared by both sports. */
export function ResearchBoardTabs({ sport, value, onSelect, disabled = false }: {
  sport: 'NBA' | 'NFL'; value: string; onSelect: (workspace: string) => void; disabled?: boolean
}) {
  const [open,setOpen]=useState(false),[query,setQuery]=useState(''),[keyboardOpen,setKeyboardOpen]=useState(false)
  const searchInput=useRef<HTMLInputElement>(null)
  const reduced=useReducedMotion()
  const sections=researchToolSections(sport==='NBA'?'nba':'nfl'),primary=sections[0].items
  const selected=sections.slice(1).flatMap(section=>section.items).find(item=>researchWorkspaceValue(item)===value)
  const SelectedIcon=selected?.icon??LayoutGrid
  const groups=new Map<string,typeof primary>()
  for(const section of sections)groups.set(section.label,[...(groups.get(section.label)??[]),...section.items])
  const visible=[...groups].map(([label,items])=>({label,items:items.filter(item=>researchToolMatches(item,query,label))})).filter(group=>group.items.length)
  const choose=(next:string)=>{setOpen(false);onSelect(next)}
  return <>
    <nav className={styles.tabs} aria-label={sport+' boards'}>
      <LayoutGroup id={sport+'-board-rail'}><div className={styles.primary}>{primary.map(item=><Pressable key={item.href} type="button" disabled={disabled} aria-current={researchWorkspaceValue(item)===value?'page':undefined} onClick={()=>onSelect(researchWorkspaceValue(item))}>{researchWorkspaceValue(item)===value&&<motion.span aria-hidden="true" className={styles.activePill} layoutId="active-board" transition={reduced?{duration:0}:SPRING_SWAP}/>}<item.icon size={17} aria-hidden="true"/><span>{item.shortLabel??item.label}</span></Pressable>)}</div></LayoutGroup>
      <Pressable type="button" className={styles.more} disabled={disabled} aria-current={selected?'page':undefined} aria-haspopup="dialog" aria-expanded={open} aria-label={sport+' tools: '+(selected?.shortLabel??'All tools')} onClick={event=>{setQuery('');setKeyboardOpen(event.detail===0);setOpen(true)}}><SelectedIcon size={17} aria-hidden="true"/><span>{selected?.shortLabel??'All tools'}</span><ChevronDown size={14} aria-hidden="true"/></Pressable>
    </nav>
    <ModalSurface open={open} onClose={()=>setOpen(false)} label={sport+' research tools'} backdropClassName={styles.backdrop} panelClassName={styles.picker}>
      <header className={styles.pickerHeader}><div className={styles.pickerIdentity}><div className={styles.leagueMark}><SafeImage src={sportLogoUrl(sport)} alt={sport} loading="eager"/></div><div><span>{sport==='NBA'?'The Court':'The Sideline'}</span><h2>Research tools</h2></div></div><Pressable type="button" aria-label={'Close '+sport+' tools'} onClick={()=>setOpen(false)}><X size={20}/></Pressable></header>
      <label className={styles.search}><Search size={17} aria-hidden="true"/><input data-ss-research-field="" ref={searchInput} type="search" data-modal-autofocus={keyboardOpen?'true':undefined} aria-label={'Find an '+sport+' tool'} placeholder="Find a tool" value={query} onChange={event=>setQuery(event.target.value)}/>{query&&<Pressable type="button" aria-label="Clear tool search" onClick={()=>{setQuery('');searchInput.current?.focus()}}><X size={16}/></Pressable>}</label>
      <span className="sr-only" role="status">{visible.reduce((sum,group)=>sum+group.items.length,0)} matching tools</span>
      <div className={styles.toolGroups}>{visible.map(group=><section key={group.label} aria-label={group.label}><h3>{group.label}</h3><div>{group.items.map(item=><Pressable type="button" key={item.href} className={styles.tool} aria-current={researchWorkspaceValue(item)===value?'page':undefined} onClick={()=>choose(researchWorkspaceValue(item))}><span className={styles.toolIcon}><item.icon size={20} aria-hidden="true"/></span><span>{item.shortLabel??item.label}</span>{researchWorkspaceValue(item)===value&&<Check size={16} aria-hidden="true"/>}</Pressable>)}</div></section>)}</div>
      {!visible.length&&<p className={styles.empty} role="status">No matching tools. Try another name.</p>}
    </ModalSurface>
  </>
}
