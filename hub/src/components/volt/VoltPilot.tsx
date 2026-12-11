'use client'
import { useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import { usePathname } from 'next/navigation'
import { useAuth } from '@/context/AuthContext'
import { VoltCharacter } from './VoltCharacter'
import styles from './pilot.module.css'
const Panel = dynamic(() => import('./VoltPanel').then(m => m.VoltPanel), { ssr: false, loading: () => <div className={styles.loadingPanel} role="status">Opening your Spark…</div> })

export function VoltPilot() {
  const { profile, user } = useAuth(), path = usePathname(), [open, setOpen] = useState(false), [loaded, setLoaded] = useState(false)
  const launcher = useRef<HTMLButtonElement>(null)
  if (!user || profile?.account_type !== 'admin' || path.startsWith('/auth/')) return null
  return <div key={user.id}>
    <button ref={launcher} className={styles.launcher} onClick={() => { setLoaded(true); setOpen(true) }} aria-label="Open VOLT private pilot" aria-haspopup="dialog" aria-expanded={open} hidden={open}>
      <span className={styles.launcherLabel}>VOLT <small>Private pilot</small></span><span className={styles.launcherCharacter}><VoltCharacter jersey={path.startsWith('/the-paint') ? 'nba' : 'nfl'} /></span>
    </button>
    {loaded && <Panel open={open} onClose={() => { setOpen(false); requestAnimationFrame(() => launcher.current?.focus({ preventScroll: true })) }} />}
  </div>
}
