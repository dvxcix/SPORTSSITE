'use client'
import { Pressable } from '@/components/ui/Pressable'
import {useEffect,useRef,useState} from 'react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import {CheckCircle2,Clock3,AlertCircle} from 'lucide-react'
import {ModalSurface} from '@/components/ui/ModalSurface'
import {VoltMemberUsage} from './VoltMemberUsage'
import {validId} from '@/lib/volt/types'
import type {VoltMemberUsage as Usage,VoltOffer} from '@/lib/volt/member'
import styles from './member.module.css'
const Embed=dynamic(()=>import('./VoltCheckoutEmbed').then(m=>m.VoltCheckoutEmbed),{ssr:false})
type Session={checkoutId:string;configurationId:string;purchaseUrl:string}
type Pending={id:string;stage:'checking'|'awaiting'|'complete'|'refunded'}
type Plan={status:string;renews:boolean;endsAt:string|null;manageUrl:string|null}
async function read(url:string,body?:unknown,signal?:AbortSignal){const r=await fetch(url,{method:body?'POST':'GET',cache:'no-store',signal,...(body?{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})}),v=await r.json();if(!r.ok)throw new Error(v.error??'Billing is unavailable. Please try again.');return v}
export function VoltUsageExperience({usage,onRefresh,onSettings}:{usage:Usage;onRefresh:()=>Promise<unknown>;onSettings?:()=>void}){
 const [session,setSession]=useState<Session|null>(null),[buying,setBuying]=useState(false),[error,setError]=useState(''),[manage,setManage]=useState(false),[plan,setPlan]=useState<Plan|null>(null),[planLoading,setPlanLoading]=useState(false),[canceling,setCanceling]=useState(false),[recovering,setRecovering]=useState(false),[planNotice,setPlanNotice]=useState('')
 const [pending,setPending]=useState<Pending|null>(()=>{const id=typeof window!=='undefined'?new URLSearchParams(window.location.search).get('checkout'):null;return validId(id)?{id,stage:'checking'}:usage.pendingCheckout?{id:usage.pendingCheckout.id,stage:'awaiting'}:null})
 const request=useRef<{offer:string;id:string}|null>(null),abort=useRef<AbortController|null>(null),planAbort=useRef<AbortController|null>(null)
 useEffect(()=>()=>{abort.current?.abort();planAbort.current?.abort()},[])
 async function loadPlan(){
  setManage(true);setPlanLoading(true);setError('');setPlanNotice('');planAbort.current?.abort();const controller=new AbortController();planAbort.current=controller
  try{const value=await read('/api/volt/plan',undefined,controller.signal);if(!controller.signal.aborted)setPlan(value)}catch(e){if(!controller.signal.aborted)setError(e instanceof Error?e.message:'Plan unavailable')}finally{if(!controller.signal.aborted)setPlanLoading(false)}
 }
 async function checkRenewal(){
  if(recovering)return
  setRecovering(true);setError('');setPlanNotice('')
  try{const result=await read('/api/volt/reconcile',{scope:'monthly'});await onRefresh();const current=await read('/api/volt/plan');setPlan(current);setPlanNotice(result.complete?'Payment check finished.':'Some payments still need review. Please contact SlipSurge support.')}catch(e){setError(e instanceof Error?e.message:'Payment verification unavailable')}finally{setRecovering(false)}
 }
 async function stopRenewal(){
  if(canceling)return
  setCanceling(true);setError('')
  try{await read('/api/volt/plan',{action:'stop_renewal'});await onRefresh();setPlan(p=>p?{...p,renews:false}:p)}catch(e){setError(e instanceof Error?e.message:'Plan unavailable')}finally{setCanceling(false)}
 }
 async function buy(offer:VoltOffer,resumeId?:string){
  if(buying||!usage.checkoutEnabled)return
  setBuying(true);setError('');if(resumeId)request.current={offer:offer.key,id:resumeId};else if(request.current?.offer!==offer.key)request.current={offer:offer.key,id:crypto.randomUUID()}
  const controller=new AbortController();abort.current=controller
  try{const value=await read('/api/volt/checkout',{offerKey:offer.key,id:request.current!.id},controller.signal);setSession(value);setPending({id:value.checkoutId,stage:'awaiting'})}catch(e){if(!controller.signal.aborted)setError(e instanceof Error?e.message:'Checkout unavailable')}finally{setBuying(false)}
 }
 const pendingId=pending?.id,checking=pending?.stage==='checking'
 useEffect(()=>{
  if(!checking||!pendingId)return
  const controller=new AbortController();let timer:ReturnType<typeof setTimeout>,attempt=0
  async function check(){try{const v=await read('/api/volt/checkout?id='+pendingId,undefined,controller.signal);if(v.status==='fulfilled'||v.status==='refunded'){await onRefresh();if(!controller.signal.aborted){setPending({id:pendingId!,stage:v.status==='refunded'?'refunded':'complete'});setSession(null);request.current=null;const url=new URL(window.location.href);if(url.searchParams.get('checkout')===pendingId){url.searchParams.delete('checkout');window.history.replaceState(window.history.state,'',url.pathname+url.search+url.hash)}}return}if(++attempt>=15){setPending({id:pendingId!,stage:'awaiting'});return}timer=setTimeout(()=>void check(),3000)}catch(e){if(!controller.signal.aborted){setPending({id:pendingId!,stage:'awaiting'});setError(e instanceof Error?e.message:'Payment verification unavailable')}}}
  void read('/api/volt/reconcile',{checkoutId:pendingId},controller.signal).then(async result=>{if(result.refunded){await onRefresh();if(!controller.signal.aborted){setPending({id:pendingId,stage:'refunded'});setSession(null)}return}return check()}).catch(e=>{if(!controller.signal.aborted){setPending({id:pendingId,stage:'awaiting'});setError(e instanceof Error?e.message:'Payment verification unavailable')}})
  return()=>{controller.abort();clearTimeout(timer)}
 },[checking,pendingId,onRefresh])
 const resume=usage.offers.find(o=>o.key===usage.pendingCheckout?.offerKey)
 return <>
  {usage.includedPending&&<div className={styles.billingNotice} role="status"><Clock3 size={20}/><div><strong>Checking your included usage</strong><p>Your membership could not be verified yet.</p><Pressable className={styles.manage} onClick={()=>void onRefresh()}>Check membership again</Pressable></div></div>}
  {usage.billingHold&&<div className={styles.billingNotice} role="status"><AlertCircle size={20}/><div><strong>Billing needs attention</strong><p>Purchases and paid usage are paused while we review your payment.</p></div></div>}
  {pending&&<div className={styles.billingNotice} role="status">{pending.stage==='complete'?<CheckCircle2 size={20}/>:<Clock3 size={20}/>}<div><strong>{pending.stage==='checking'?'Checking your payment':pending.stage==='complete'?'Usage added':pending.stage==='refunded'?'Payment refunded':'Checkout in progress'}</strong><p>{pending.stage==='checking'?'Your balance updates when payment is confirmed.':pending.stage==='complete'?'Your balance is up to date.':pending.stage==='refunded'?'Unused credits from this payment have been removed.':'You can continue the original checkout or check its payment.'}</p>{pending.stage==='awaiting'&&<div className={styles.billingActions}><Pressable onClick={()=>{setError('');setPending({...pending,stage:'checking'})}}>Check payment</Pressable>{resume&&usage.checkoutEnabled&&<Pressable disabled={buying} onClick={()=>void buy(resume,pending.id)}>Continue checkout</Pressable>}</div>}</div></div>}
  <VoltMemberUsage usage={usage} onBuy={offer=>void buy(offer)} buying={buying}/>
  {(usage.monthly||usage.hasMonthlyPlan)&&<Pressable className={styles.manage} onClick={()=>void loadPlan()}>Manage monthly plan</Pressable>}
  {onSettings&&<Link className={styles.settingsLink} href="/settings/volt" onClick={onSettings}>VOLT settings</Link>}
  {error&&!manage&&<p role="alert" className={styles.error}>{error}</p>}
  <ModalSurface open={!!session} onClose={()=>setSession(null)} label="Add VOLT usage" backdropClassName={styles.billingBackdrop} panelClassName={styles.checkout}>
   <header><h2>Add usage</h2><Pressable aria-label="Close checkout" onClick={()=>setSession(null)}>×</Pressable></header>
   {checking?<p role="status">Checking your payment…</p>:session&&<Embed configurationId={session.configurationId} purchaseUrl={session.purchaseUrl} returnUrl={new URL('/settings/volt?checkout='+session.checkoutId,window.location.origin).href} onComplete={()=>setPending({id:session.checkoutId,stage:'checking'})}/>}
  </ModalSurface>
  <ModalSurface open={manage} onClose={()=>{if(!canceling){planAbort.current?.abort();setManage(false)}}} label="Manage monthly VOLT plan" backdropClassName={styles.billingBackdrop} panelClassName={styles.checkout}>
   <header><h2>{usage.monthly?.name??'Monthly plan'}</h2><Pressable disabled={canceling} aria-label="Close plan settings" onClick={()=>{planAbort.current?.abort();setManage(false)}}>×</Pressable></header>
   {planLoading?<p role="status">Loading your plan…</p>:plan?<>
    <p className={styles.planCopy}>{plan.status==='past_due'?'Your renewal payment needs attention. Update your payment details to continue.':plan.renews?'Your monthly plan renews automatically.':plan.status==='active'?'Renewal stopped. Your current paid time stays available.':'This monthly plan is no longer active.'}{plan.endsAt&&' Current period ends '+new Date(plan.endsAt).toLocaleDateString(undefined,{month:'long',day:'numeric'})+'.'} Top-up credits stay in your account.</p>
    {plan.manageUrl?<a className={styles.billingLink} href={plan.manageUrl}>Manage payment details on Whop</a>:<p className={styles.planCopy}>Payment settings are unavailable. Please contact SlipSurge support.</p>}
    <Pressable className={styles.manage} disabled={recovering||canceling} onClick={()=>void checkRenewal()}>{recovering?'Checking payment…':'Check renewal payment'}</Pressable>
    {planNotice&&<p role="status" className={styles.planCopy}>{planNotice}</p>}
    {plan.renews&&<Pressable className={styles.manage} disabled={canceling||recovering} onClick={()=>void stopRenewal()}>{canceling?'Updating…':'Stop monthly renewal'}</Pressable>}
   </>:<Pressable className={styles.manage} onClick={()=>void loadPlan()}>Retry loading plan</Pressable>}
   {error&&<p role="alert" className={styles.error}>{error}</p>}
  </ModalSurface>
 </>
}
