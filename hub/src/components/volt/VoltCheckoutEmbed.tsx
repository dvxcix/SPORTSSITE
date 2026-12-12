'use client'
import {useState} from 'react'
import {WhopElements,Checkout,CheckoutElement} from '@whop/elements-react'
import {loadWhop} from '@whop/elements'
import {useTheme} from '@/components/theme/ThemeProvider'
let elements:ReturnType<typeof loadWhop>|undefined
export function VoltCheckoutEmbed({configurationId,purchaseUrl,returnUrl,onComplete}:{configurationId:string;purchaseUrl:string;returnUrl:string;onComplete:()=>void}){
 const {theme}=useTheme(),[error,setError]=useState(false);elements??=loadWhop()
 return <>{!error&&<WhopElements elements={elements} appearance={{theme:{appearance:theme,accentColor:'lime'}}} onLoadError={()=>setError(true)}><Checkout checkoutConfiguration={configurationId} returnUrl={returnUrl} onComplete={result=>{if(result.result==='payment')onComplete()}}><CheckoutElement onError={()=>setError(true)} fallback={<p role="status">Opening secure checkout…</p>}/></Checkout></WhopElements>}{error&&<p role="alert">Checkout could not load here.</p>}<a href={purchaseUrl}>Continue securely on Whop</a></>
}
