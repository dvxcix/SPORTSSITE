'use client'

import { useEffect,useMemo,useRef,useState } from 'react'
import { Check,ChevronLeft,ChevronRight,FileImage,ScanLine,X } from 'lucide-react'
import { ModalSurface } from '@/components/ui/ModalSurface'
import { SiteSelect } from '@/components/ui/SiteSelect'
import { Pressable } from '@/components/ui/Pressable'
import { BookLogo,bookName } from '@/components/BookLogo'
import { PlayerAvatar } from '@/components/sports/PlayerAvatar'
import { SPORTSBOOKS,canonicalSportsbook } from '@/lib/sportsbooks'
import { parsePickScreenshot,resolveScreenshotSelection,screenshotPlayers } from '@/lib/pickScreenshotText'
import { pickMilestoneNeighbors,pickRecordKey,type ComposedPick,type PickGame,type PickSport } from '@/lib/pickComposerTypes'
import { readPickImage } from '@/lib/pickImageReader'
import { PickComposer } from './PickComposer'
import styles from './PickScreenshotImport.module.css'

const price=(odds:number|null)=>odds==null?'Unavailable':`${odds>0?'+':''}${odds}`
export function PickScreenshotImport({sport,games,existing,mlbAccess,onSportChange,onAdd,onClose}:{
 sport:PickSport;games:PickGame[];existing:ComposedPick[];mlbAccess:boolean;onSportChange?:(sport:PickSport)=>void;
 onAdd:(picks:ComposedPick[],catalog:PickGame[])=>void;onClose:()=>void
}) {
 const [text,setText]=useState(''),[manualBook,setManualBook]=useState(existing[0]?.book??''),[filename,setFilename]=useState('')
 const [progress,setProgress]=useState(''),[error,setError]=useState(''),[retry,setRetry]=useState(0)
 const [review,setReview]=useState<{scope:string;confirmed:Record<string,ComposedPick>;removed:Set<string>;editing:string|null}>({scope:'',confirmed:{},removed:new Set(),editing:null})
 const input=useRef<HTMLInputElement>(null),reading=useRef<AbortController|null>(null)
 const parsed=useMemo(()=>parsePickScreenshot(text),[text]),book=parsed.book??manualBook
 const scope=JSON.stringify([text,book,sport])
 const activeReview=review.scope===scope?review:{scope,confirmed:{},removed:new Set<string>(),editing:null}
 const {confirmed,removed,editing}=activeReview
 const sources=useMemo(()=>parsed.selections.filter(source=>!removed.has(source.id)),[parsed,removed])
 const wrongBook=!!existing[0]?.book&&!!book&&canonicalSportsbook(existing[0].book)!==canonicalSportsbook(book)
 const wrongSport=!!parsed.sport&&parsed.sport!==sport
 useEffect(()=>()=>{const controller=reading.current;reading.current=null;controller?.abort()},[])
 const request=useMemo(()=>{
  const unique=new Map(parsed.selections.flatMap(source=>screenshotPlayers(source,games)).map(item=>[item.game.gameKey+':'+item.player.player_id,item]))
  return {games,sport,retry,pending:wrongSport||parsed.selections.length>30?[]:[...unique.values()].slice(0,30)}
 },[games,parsed,sport,retry,wrongSport])
 const [catalogState,setCatalogState]=useState<{request:typeof request;games:PickGame[];error:string}|null>(null)
 const catalog=catalogState?.request===request?catalogState.games:games
 const catalogError=catalogState?.request===request?catalogState.error:''
 const loading=request.pending.length>0&&catalogState?.request!==request
 useEffect(()=>{
  const controller=new AbortController(),pending=request.pending
  if(!pending.length)return()=>controller.abort()
  let next=games,failed=false,index=0
  const load=async()=>{while(index<pending.length&&!controller.signal.aborted){const {game,player}=pending[index++];try{
   const endpoint=sport==='NBA'?'/api/composer/nba-games':sport==='NFL'?'/api/composer/nfl-games':null
   if(!endpoint)continue
   const response=await fetch(endpoint+'?'+new URLSearchParams({date:game.gameDate,game:game.gameKey,player:player.player_id??''}),{signal:controller.signal,cache:'no-store'})
   if(!response.ok)throw new Error('Listing unavailable')
   const payload=await response.json(),found:PickGame|undefined=payload.games?.find((item:PickGame)=>item.gameKey===game.gameKey)
   const selected=found?.players.find(item=>item.player_id===player.player_id)
   if(!found||found.status!=='Preview'||!selected)throw new Error('Listing unavailable')
   next=next.map(item=>item.gameKey===game.gameKey?{...item,players:item.players.map(current=>current.player_id===player.player_id?selected:current)}:item)
  }catch{if(!controller.signal.aborted)failed=true}}}
  void Promise.all(Array.from({length:Math.min(3,pending.length)},load)).then(()=>{if(controller.signal.aborted)return;setCatalogState({request,games:next,error:failed?'Some current listings could not load. Retry or review those selections manually.':''})})
  return()=>controller.abort()
 },[request,games,sport])

 const used=new Set(existing.map(pickRecordKey))
 const rows=sources.slice(0,31).map(source=>{
  const suggestion=resolveScreenshotSelection(source,catalog,sport,book),pick=confirmed[source.id]??suggestion
  const duplicate=!!pick&&used.has(pickRecordKey(pick));if(pick)used.add(pickRecordKey(pick))
  const changed=!!pick&&source.price!=null&&source.price!==pick.odds&&!confirmed[source.id]
  const contextMatches=!!pick&&pick.sport===sport&&canonicalSportsbook(pick.book??'')===canonicalSportsbook(book)
  return {source,pick,duplicate,changed,ready:contextMatches&&!duplicate&&!changed}
 })
 const ready=rows.filter(row=>row.ready),canAdd=!!book&&!wrongBook&&!wrongSport&&!loading&&!progress&&(!catalogError||rows.every(row=>confirmed[row.source.id]))&&rows.length>0&&sources.length<=30-existing.length&&ready.length===rows.length
 const edit=rows.find(row=>row.source.id===editing)
 async function read(file:File) {
  reading.current?.abort();const controller=new AbortController();reading.current=controller
  setError('');setProgress('Preparing screenshot reader…');setFilename(file.name)
  try {const value=await readPickImage(file,controller.signal,setProgress);if(controller.signal.aborted)return;setText(value);if(!value.trim())setError('No text was found. Try a clearer screenshot or paste its text.')}
  catch(caught){if(!controller.signal.aborted)setError(caught instanceof Error?caught.message:'The screenshot could not be read. Paste its text or try another image.')}
  finally{if(reading.current===controller){setProgress('');reading.current=null}}
 }
 function update(id:string,pick:ComposedPick){setReview(previous=>{const current=previous.scope===scope?previous:activeReview;return {...current,confirmed:{...current.confirmed,[id]:pick}}})}
 function setEditing(id:string|null){setReview(previous=>({...((previous.scope===scope)?previous:activeReview),editing:id}))}
 function remove(id:string){setReview(previous=>{const current=previous.scope===scope?previous:activeReview;return {...current,removed:new Set([...current.removed,id])}})}
 return <>
  <ModalSurface open onClose={onClose} label="Import pick screenshot" backdropClassName={styles.backdrop} panelClassName={styles.panel}>
   <header className={styles.header}><div><span>Pick builder</span><h2>Import screenshot</h2></div><Pressable type="button" onClick={onClose} aria-label="Close screenshot import"><X size={20} aria-hidden="true"/></Pressable></header>
   <div className={styles.body}>
    <div className={styles.choose}><FileImage size={26} aria-hidden="true"/><div><strong>{filename||'Start with a screenshot'}</strong><p>Read it on this device, then review each selection. Your image is not uploaded.</p></div></div>
    <input ref={input} hidden tabIndex={-1} disabled={!!progress} type="file" accept="image/png,image/jpeg,image/webp" aria-label="Choose pick screenshot" onChange={event=>{const file=event.target.files?.[0];event.target.value='';if(file)void read(file)}}/>
    <div className={styles.actions}><Pressable type="button" onClick={()=>input.current?.click()} disabled={!!progress}><ScanLine size={17} aria-hidden="true"/>{filename?'Choose another screenshot':'Choose screenshot'}</Pressable>{progress&&<Pressable type="button" onClick={()=>{reading.current?.abort();setProgress('')}}>Cancel reading</Pressable>}</div>
    {progress&&<p role="status" className={styles.status}>{progress}</p>}
    {error&&<p role="alert" className={styles.error}>{error}</p>}
    <details><summary>{text.trim()?'Recognized text':'Paste text instead'}</summary><label className={styles.field}><span>Screenshot text</span><textarea value={text} onChange={event=>setText(event.target.value)} maxLength={30_000} rows={5} disabled={!!progress} placeholder="Paste the player names, markets and exact lines from your screenshot."/></label></details>
    {text.trim()&&<>
     <div className={styles.context}><label className={styles.field}><span>League</span><SiteSelect aria-label="League" value={sport} disabled={!!existing.length||!onSportChange} onValueChange={value=>onSportChange?.(value as PickSport)} options={[...(mlbAccess?['MLB']:[]),'NFL','NBA'].map(league=>({value:league,label:league}))}/></label><label className={styles.field}><span>Sportsbook</span><div className={styles.bookChoice}>{book&&<BookLogo vendor={book} size={22}/>}<SiteSelect aria-label="Sportsbook" value={book} disabled={!!parsed.book||!!progress} onValueChange={setManualBook} options={[{value:'',label:'Choose the book in the screenshot'},...SPORTSBOOKS.map(item=>({value:item.key,label:item.label}))]}/></div></label></div>
     {(wrongBook||wrongSport)&&<p className={styles.error} role="status">{wrongBook?'Start a separate draft for this screenshot’s sportsbook.':'Choose the screenshot’s league before adding its selections.'}</p>}
     {loading&&<p role="status" className={styles.status}>Checking current listings…</p>}
     {catalogError&&<div className={styles.error} role="status">{catalogError}<Pressable type="button" onClick={()=>setRetry(value=>value+1)}>Retry listings</Pressable></div>}
     <div className={styles.sectionTitle}><h3>Review selections</h3><span role="status">{ready.length} of {sources.length} ready</span></div>
     {!rows.length&&<p className={styles.status}>No player selections recognized. Edit the text above or return to the manual pick builder.</p>}
     {sources.length>30-existing.length&&<p className={styles.error}>Remove selections or edit the text to fit the {Math.max(0,30-existing.length)} places left in this draft.</p>}
     <div className={styles.rows}>{rows.map(({source,pick,duplicate,changed})=>{const neighbors=pick?pickMilestoneNeighbors(pick,catalog,[...existing,...rows.filter(row=>row.source.id!==source.id).flatMap(row=>row.pick?[row.pick]:[])]):{lower:null,higher:null};return <article key={source.id} className={styles.row}>
      <div className={styles.rowIdentity}>{pick&&<PlayerAvatar playerId={pick.player_id} headshot={pick.headshot_url} sport={pick.sport} teamAbbr={pick.team??undefined} name={pick.player_name} size={38} style={{flex:'none'}}/>}<div><strong>{pick?.player_name??'Needs review'}</strong><p>{pick?.line??source.text}</p>{pick&&<small>{pick.game_date} · {pick.team}</small>}</div><Pressable type="button" aria-label={`Remove selection ${Number(source.id)+1}`} onClick={()=>remove(source.id)}><X size={17} aria-hidden="true"/></Pressable></div>
      {pick&&<div className={styles.quote}><BookLogo vendor={pick.book??''} size={19}/><span>{bookName(pick.book??'')}</span><strong>{price(pick.odds)}</strong><small>Current listing</small></div>}
      {changed&&<p className={styles.status}>Screenshot {price(source.price)} · Current {price(pick?.odds??null)}</p>}
      <div className={styles.rowActions}><Pressable type="button" onClick={()=>setEditing(source.id)} disabled={!book||wrongBook||wrongSport||!!progress}>{duplicate?'Already in draft':pick?'Edit selection':'Find matching selection'}</Pressable>{changed&&pick&&<Pressable type="button" onClick={()=>update(source.id,pick)}><Check size={16} aria-hidden="true"/>Use current listing</Pressable>}{(neighbors.lower||neighbors.higher)&&<span className={styles.rungs}><Pressable type="button" disabled={!neighbors.lower} onClick={()=>neighbors.lower&&update(source.id,neighbors.lower)} aria-label={`Lower milestone for ${pick!.player_name}`}><ChevronLeft size={16} aria-hidden="true"/>{neighbors.lower?`${neighbors.lower.numeric_line}+`:'Lower'}</Pressable><Pressable type="button" disabled={!neighbors.higher} onClick={()=>neighbors.higher&&update(source.id,neighbors.higher)} aria-label={`Higher milestone for ${pick!.player_name}`}>{neighbors.higher?`${neighbors.higher.numeric_line}+`:'Higher'}<ChevronRight size={16} aria-hidden="true"/></Pressable></span>}</div>
     </article>})}</div>
    </>}
   </div>
   <footer className={styles.footer}><p>Added to your draft only. Review it before posting.</p><Pressable type="button" disabled={!canAdd} onClick={()=>{if(canAdd)onAdd(ready.map(row=>row.pick!),catalog)}}>Add {ready.length||''} {ready.length===1?'selection':'selections'} to draft</Pressable></footer>
  </ModalSurface>
  {edit&&<ModalSurface open onClose={()=>setEditing(null)} label="Review screenshot selection" backdropClassName={styles.editorBackdrop} panelClassName={styles.panel}>
   <div className={styles.body}><p className={styles.original}>Original: {edit.source.text}</p><PickComposer initialSport={sport} initialGameId={edit.pick?.game_pk??undefined} initialPick={edit.pick??undefined} mlbAccess={mlbAccess} legs={[...existing,...rows.filter(row=>row.source.id!==edit.source.id).flatMap(row=>row.pick?[row.pick]:[])]} hideLegs requiredBook={book} lockSport allowImport={false} onAddLeg={pick=>{update(edit.source.id,pick);setEditing(null)}} onRemoveLeg={()=>{}} onClose={()=>setEditing(null)}/></div>
  </ModalSurface>}
 </>
}
