'use client'
import { useEffect,useState } from 'react'
import { publicWorkspaceFetch as fetch } from '@/lib/publicWorkspaceClient'
import type { MainBoardPublicShares } from '@/lib/mainBoardPublicShares'
import type { PlayerPublicPickTotals } from '@/lib/publicPickTotals'
const EMPTY_SHARES:MainBoardPublicShares={}
const EMPTY_TOTALS:PlayerPublicPickTotals={}

/** One optional, bounded read per board. Prices and saved filters never wait
 * for public history. An old request cannot populate another game or phase. */
export function useBoardPublicShares({sport,gameId,markets,mode='pregame',at,enabled=true,revision='',includePickTotals=false}:{sport:'nba'|'nfl';gameId:string|number|undefined;markets:string[];mode?:'pregame'|'live';at?:string|null;enabled?:boolean;revision?:string|null;includePickTotals?:boolean}) {
  const marketKey=[...new Set(markets)].sort().join(',')
  const params=new URLSearchParams({game:String(gameId??''),markets:marketKey,mode})
  if(at)params.set('at',at)
  if(includePickTotals)params.set('counts','1')
  const key=`${sport==='nba'?'/the-paint':'/the-sideline'}/public-shares?${params}`
  const [state,setState]=useState<{key:string;series:MainBoardPublicShares;pickTotals:PlayerPublicPickTotals;loading:boolean;error:boolean}>({key:'',series:EMPTY_SHARES,pickTotals:EMPTY_TOTALS,loading:false,error:false})
  useEffect(()=>{
    if(!enabled||!gameId||!marketKey)return
    const controller=new AbortController();let pending=false
    const load=async()=>{
      if(pending||controller.signal.aborted)return
      pending=true
      try {
        const response=await fetch(key,{cache:'no-store',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(20000)])})
        if(controller.signal.aborted)return
        if(response.status===401||response.status===403){setState({key,series:EMPTY_SHARES,pickTotals:EMPTY_TOTALS,loading:false,error:true});return}
        if(!response.ok)throw new Error('Public research unavailable')
        const data=await response.json()
        if(String(data.gameId)!==String(gameId)||data.mode!==mode||!data.series||typeof data.series!=='object'||includePickTotals&&(!data.pickTotals||typeof data.pickTotals!=='object'))throw new Error('Wrong public research scope')
        if(!controller.signal.aborted)setState({key,series:data.series,pickTotals:data.pickTotals??EMPTY_TOTALS,loading:false,error:false})
      } catch {if(!controller.signal.aborted)setState(previous=>({key,series:previous.key===key?previous.series:EMPTY_SHARES,pickTotals:previous.key===key?previous.pickTotals:EMPTY_TOTALS,loading:false,error:true}))}
      finally {pending=false}
    }
    void load()
    const visible=()=>{if(document.visibilityState==='visible')void load()}
    const timer=at?undefined:window.setInterval(visible,60000+Math.floor(Math.random()*5000))
    document.addEventListener('visibilitychange',visible)
    return()=>{controller.abort();if(timer!=null)window.clearInterval(timer);document.removeEventListener('visibilitychange',visible)}
  },[key,enabled,gameId,marketKey,mode,at,revision,includePickTotals])
  return enabled&&state.key===key?state:{key,series:EMPTY_SHARES,pickTotals:EMPTY_TOTALS,loading:enabled&&!!gameId&&!!marketKey,error:false}
}
