'use client'
import { Pressable } from '@/components/ui/Pressable'
import { useEffect, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import { usePathname } from 'next/navigation'
import { useAuth } from '@/context/AuthContext'
import { VoltCharacter } from './VoltCharacter'
import styles from './pilot.module.css'
import type { Spark } from '@/lib/volt/types'
import type { SparkMood } from '@/lib/volt/member'
const Panel = dynamic(() => import('./VoltPanel').then(m => m.VoltPanel), { ssr: false, loading: () => <div className={styles.loadingPanel} role="status">Opening your Spark…</div> })

export function VoltPilot() {
  const { profile, user } = useAuth(), path = usePathname()
  if (!user || profile?.account_type !== 'admin' || path.startsWith('/auth/')) return null
  return <VoltWorkspace key={user.id} userId={user.id}/>
}
function VoltWorkspace({ userId }: { userId: string }) {
  const [open, setOpen] = useState(false), [loaded, setLoaded] = useState(false)
  const [startView,setStartView]=useState<'chat'|'spark'>('chat')
  const launcher = useRef<HTMLButtonElement>(null)
  const [presentation, setPresentation] = useState<{ spark: Spark | null; mood: SparkMood; animated: boolean }>({ spark: null, mood: 'idle', animated: true })
  useEffect(() => {
    const abort = new AbortController()
    void fetch('/api/volt/preferences', { cache: 'no-store', signal: abort.signal }).then(async r => { if (!r.ok) return; const value = await r.json(); if (!abort.signal.aborted) setPresentation(p => ({ ...p, spark: value.spark, animated: value.animated !== false })) }).catch(() => {})
    return () => abort.abort()
  }, [userId])
  useEffect(()=>{const show=()=>{setStartView('spark');setLoaded(true);setOpen(true)};window.addEventListener('ss-volt-settings',show);return()=>window.removeEventListener('ss-volt-settings',show)},[])
  return <div>
    <Pressable ref={launcher} className={styles.launcher} onClick={() => { setLoaded(true); setOpen(true) }} aria-label="Open VOLT private pilot" aria-haspopup="dialog" aria-expanded={open} hidden={open}>
      <span className={styles.launcherLabel}>{presentation.spark?.name ?? 'VOLT'}</span><span className={styles.launcherCharacter}><VoltCharacter {...presentation.spark} animated={presentation.animated} mood={presentation.mood}/></span>
    </Pressable>
    {loaded && <Panel open={open} startView={startView} animated={presentation.animated} onMotionChange={value => setPresentation(p => ({ ...p, animated: value }))} onPresentationChange={setPresentation} onClose={() => { setOpen(false); requestAnimationFrame(() => launcher.current?.focus({ preventScroll: true })) }} />}
  </div>
}
