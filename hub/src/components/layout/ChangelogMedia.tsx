'use client'

import { Pressable } from '@/components/ui/Pressable'
import { useRef, useState, useSyncExternalStore, type CSSProperties } from 'react'
import { Pause, Play } from 'lucide-react'
import { SafeImage } from '@/components/ui/SafeImage'
import { changelogStillUrl, isChangelogVideo } from '@/lib/changelogMedia'
import styles from './ChangelogMedia.module.css'

const query='(prefers-reduced-motion: reduce)'
const subscribe=(changed:()=>void)=>{const media=window.matchMedia(query);media.addEventListener('change',changed);return()=>media.removeEventListener('change',changed)}
const reduced=()=>window.matchMedia(query).matches

export function ChangelogMedia({src,alt='',className,style}:{src:string;alt?:string;className?:string;style?:CSSProperties}) {
 const reduce=useSyncExternalStore(subscribe,reduced,()=>true)
 const [paused,setPaused]=useState(false),[failed,setFailed]=useState(false)
 const video=useRef<HTMLVideoElement>(null)
 const poster=changelogStillUrl(src),motion=isChangelogVideo(src)||poster!==src
 if(!motion)return <SafeImage src={src} alt={alt} className={className} style={style}/>
 const toggle=async()=>{
  if(paused){try{await video.current?.play();setPaused(false)}catch{setPaused(true)}}
  else{video.current?.pause();setPaused(true)}
 }
 return <figure className={[styles.frame,className].filter(Boolean).join(' ')} style={style}>
  {reduce||failed||!isChangelogVideo(src)?<SafeImage src={reduce||failed||paused?poster:src} alt={alt} width={1040} height={440} onFailure={failed?undefined:()=>setFailed(true)}/>:<video ref={video} src={src} poster={poster} width={1040} height={440} autoPlay={!paused} muted loop playsInline preload="metadata" aria-label={alt||'Sportsbook update animation'} onError={()=>setFailed(true)} onPlay={()=>setPaused(false)} onPause={()=>setPaused(true)}/>}
  {!reduce&&!failed&&<Pressable type="button" className={styles.toggle} aria-label={paused?'Play update animation':'Pause update animation'} onClick={()=>void toggle()}>{paused?<Play size={15}/>:<Pause size={15}/>}</Pressable>}
 </figure>
}
