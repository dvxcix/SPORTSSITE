'use client'
import { Pressable } from '@/components/ui/Pressable'
import {useCallback,useEffect,useState} from 'react'
import type {VoltMemberUsage} from '@/lib/volt/member'
import type {Spark} from '@/lib/volt/types'
import {VoltUsageExperience} from './VoltUsageExperience'
import {VoltCharacter} from './VoltCharacter'
import styles from './member.module.css'
export function VoltAccountSettings(){
 const [data,setData]=useState<{memberUsage:VoltMemberUsage;sparks:Spark[];preferences:{activeSparkId:string|null;animated:boolean}}|null>(null),[error,setError]=useState('')
 const read=useCallback(async()=>{const r=await fetch('/api/volt',{cache:'no-store'}),v=await r.json();if(!r.ok)throw new Error(v.error);return v},[])
 const refresh=useCallback(async()=>{const v=await read();setData(v)},[read])
 useEffect(()=>{let active=true;void read().then(v=>{if(active)setData(v)}).catch(e=>{if(active)setError(e.message)});return()=>{active=false}},[read])
 useEffect(()=>{const changed=()=>{void refresh().catch(()=>setError('Your settings could not refresh. Please reload.'))};window.addEventListener('ss-volt-preferences-changed',changed);return()=>window.removeEventListener('ss-volt-preferences-changed',changed)},[refresh])
 const spark=data?.sparks.find(s=>s.id===data.preferences?.activeSparkId)??data?.sparks[0]
 return <div className={styles.account}>{error?<p role="alert" className={styles.error}>{error}</p>:!data?<p role="status">Loading your VOLT account…</p>:<><div className={styles.personalize}><span><VoltCharacter {...spark} animated={false}/></span><div><h2>{spark?.name??'Your Spark'}</h2><p>Appearance, personality and research memory.</p><Pressable onClick={()=>window.dispatchEvent(new Event('ss-volt-settings'))}>Personalize your Spark</Pressable></div></div><VoltUsageExperience usage={data.memberUsage} onRefresh={refresh}/></>}</div>
}
