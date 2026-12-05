'use client'
import { useEffect,useState } from 'react'
import { publicWorkspaceFetch as fetch } from '@/lib/publicWorkspaceClient'
import { nbaModeHref } from '@/lib/nbaModeHref'
import { watchNbaRefresh } from '@/lib/nbaRefresh'
import type { NbaOddsMode } from '@/lib/nbaOddsMode'
import type { NbaFirstBasketPublicSlate } from '@/lib/nbaFirstBasketPublic'

const EMPTY:NbaFirstBasketPublicSlate={}
export function useFirstBasketPublic(date:string,mode:NbaOddsMode) {
  const key=nbaModeHref(`/the-paint/first-basket/public-shares?${new URLSearchParams({date})}`,mode)
  const [state,setState]=useState<{key:string;activity:NbaFirstBasketPublicSlate;loading:boolean;error:boolean}>({key:'',activity:EMPTY,loading:true,error:false})
  useEffect(()=>{
    const controller=new AbortController();let pending=false
    const update=async()=>{
      if(pending||controller.signal.aborted)return;pending=true
      try {
        const response=await fetch(key,{cache:'no-store',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(55000)])})
        if(!response.ok)throw new Error('Public activity unavailable')
        const data=await response.json()
        if(data.date!==date||data.mode!==mode||!data.activity||typeof data.activity!=='object'||Array.isArray(data.activity))throw new Error('Wrong public activity scope')
        if(!controller.signal.aborted)setState({key,activity:data.activity,loading:false,error:!!data.failed?.length})
      } catch {if(!controller.signal.aborted)setState({key,activity:EMPTY,loading:false,error:true})}
      finally {pending=false}
    }
    void update();const stop=watchNbaRefresh(update,60_000)
    return()=>{controller.abort();stop()}
  },[key,date,mode])
  return state.key===key?state:{key,activity:EMPTY,loading:true,error:false}
}
