'use client'
import Link from 'next/link'
import {Bot} from 'lucide-react'
import {useAuth} from '@/context/AuthContext'
export function VoltSettingsLink({active}:{active:string}){const {profile}=useAuth();if(profile?.account_type!=='admin')return null;const current=active==='/settings/volt';return <Link href="/settings/volt" aria-current={current?'page':undefined} className={current?'is-active':''}><Bot size={17}/><span>VOLT & Sparks</span></Link>}
