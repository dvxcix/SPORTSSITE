'use client'
import { Pressable } from '@/components/ui/Pressable'
import {useEffect,useRef,useState} from 'react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import {ModalSurface} from '@/components/ui/ModalSurface'
import {VoltMemberUsage} from './VoltMemberUsage'
import type {VoltMemberUsage as Usage,VoltOffer} from '@/lib/volt/member'
import styles from './member.module.css'
const Embed=dynamic(()=>import('./VoltCheckoutEmbed').then(m=>m.VoltCheckoutEmbed),{ssr:false})
type Session={checkoutId:string;configurationId:string;purchaseUrl:string}
export function VoltUsageExperience({usage,onRefresh,onSettings}:{usage:Usage;onRefresh:()=>Promise<unknown>;onSettings?:()=>void}){
 const [session,setSession]=useState<Session|null>(null),[buying,setBuying]=useState(false),[checking,setChecking]=useState(false),[error,setError]=useState(''),[manage,setManage]=useState(false),[canceling,setCanceling]=useState(false)
 const request=useRef<{offer:string;id:string}|null>(null),abort=useRef<AbortController|null>(null)
 useEffect(()=>()=>abort.current?.abort(),[])
 async function stopRenewal(){
  if(canceling)return
  setCanceling(true);setError('')
  try{const r=await fetch('/api/volt/plan',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'stop_renewal'})}),v=await r.json();if(!r.ok)throw new Error(v.error);await onRefresh();setManage(false)}catch(e){setError(e instanceof Error?e.message:'Plan unavailable')}finally{setCanceling(false)}
 }
 async function buy(offer:VoltOffer){
  if(buying||!usage.checkoutEnabled)return
  setBuying(true);setError('');if(request.current?.offer!==offer.key)request.current={offer:offer.key,id:crypto.randomUUID()}
  const controller=new AbortController();abort.current=controller
  try{const response=await fetch('/api/volt/checkout',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({offerKey:offer.key,id:request.current.id}),signal:controller.signal}),value=await response.json();if(!response.ok)throw new Error(value.error);setSession(value)}catch(e){if(!controller.signal.aborted)setError(e instanceof Error?e.message:'Checkout unavailable')}finally{setBuying(false)}
 }
 useEffect(()=>{
  if(!checking||!session)return
  const controller=new AbortController();let timer:ReturnType<typeof setTimeout>,attempt=0
  async function check(){try{const r=await fetch(`/api/volt/checkout?id=${session!.checkoutId}`,{cache:'no-store',signal:controller.signal}),v=await r.json();if(!r.ok)throw new Error(v.error);if(v.status==='fulfilled'){await onRefresh();if(!controller.signal.aborted){setChecking(false);setSession(null);request.current=null}return}if(++attempt>=15){setChecking(false);setError('Your payment is still processing. Reopen usage shortly.');return}timer=setTimeout(()=>void check(),3000)}catch(e){if(!controller.signal.aborted){setChecking(false);setError(e instanceof Error?e.message:'Payment verification unavailable')}}}
  void check();return()=>{controller.abort();clearTimeout(timer)}
 },[checking,session,onRefresh])
 return <><VoltMemberUsage usage={usage} onBuy={offer=>void buy(offer)} buying={buying}/>{usage.monthly?.renews&&<Pressable className={styles.manage} onClick={()=>{setError('');setManage(true)}}>Manage monthly plan</Pressable>}{onSettings&&<Link className={styles.settingsLink} href="/settings/volt" onClick={onSettings}>VOLT settings</Link>}{error&&!manage&&<p role="alert" className={styles.error}>{error}</p>}<ModalSurface open={!!session} onClose={()=>{setSession(null);setChecking(false)}} label="Add VOLT usage" panelClassName={styles.checkout}><header><h2>Add usage</h2><Pressable aria-label="Close checkout" onClick={()=>{setSession(null);setChecking(false)}}>×</Pressable></header>{checking?<p role="status">Checking your payment…</p>:session&&<Embed configurationId={session.configurationId} purchaseUrl={session.purchaseUrl} onComplete={()=>setChecking(true)}/>}</ModalSurface><ModalSurface open={manage} onClose={()=>{if(!canceling)setManage(false)}} label="Manage monthly VOLT plan" panelClassName={styles.checkout}><header><h2>{usage.monthly?.name}</h2><Pressable disabled={canceling} aria-label="Close plan settings" onClick={()=>setManage(false)}>×</Pressable></header><p className={styles.planCopy}>Stop the next renewal. Your remaining monthly credits stay available until {usage.monthly&&new Date(usage.monthly.endsAt).toLocaleDateString(undefined,{month:'long',day:'numeric'})}. Extra credits stay in your account.</p>{error&&<p role="alert" className={styles.error}>{error}</p>}<Pressable className={styles.manage} disabled={canceling} onClick={()=>void stopRenewal()}>{canceling?'Updating…':'Stop monthly renewal'}</Pressable></ModalSurface></>
}
