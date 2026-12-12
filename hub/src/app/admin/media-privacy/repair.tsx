'use client'

import { Button as WorkspaceButton } from '@/components/motion/button'
import { useEffect, useState } from 'react'
import { AdminPageHeader } from '@/components/admin/AdminPageHeader'
import styles from './repair.module.css'
import { ShieldCheck, Loader2 } from 'lucide-react'
export function MediaPrivacyRepair() {
 const [remaining, setRemaining] = useState<number | null>(null)
 const [busy, setBusy] = useState(false)
 const [error, setError] = useState('')
 useEffect(() => { const controller = new AbortController(); fetch('/api/admin/media-privacy', { signal: controller.signal, cache: 'no-store' }).then(async response => { const data = await response.json(); if (!response.ok) throw new Error(data.error); setRemaining(data.remaining) }).catch(cause => { if (!controller.signal.aborted) setError(cause.message || 'Image protection unavailable.') }); return () => controller.abort() }, [])
 async function protect() {
  setBusy(true);setError('')
  try { const response = await fetch('/api/admin/media-privacy', { method: 'POST' }); const data = await response.json(); if (!response.ok) throw new Error(data.error); setRemaining(data.remaining) }
  catch (cause) { setError(cause instanceof Error ? cause.message : 'Image protection unavailable.') }
  finally { setBusy(false) }
 }
 return <section className={styles.page}><AdminPageHeader title="Attachment privacy" description="Protect existing chat and post images." icon={ShieldCheck}/><div className={styles.panel}><p role="status">{remaining === null ? 'Checking images…' : remaining ? remaining + ' images remaining' : 'All existing images protected'}</p><WorkspaceButton variant="plain" className={styles.action} type="button" disabled={busy || remaining === null || remaining === 0} onClick={() => void protect()}>{busy ? <Loader2 size={16} className="animate-spin"/> : <ShieldCheck size={16}/>}Protect next images</WorkspaceButton>{error && <p role="alert">{error}</p>}</div></section>
}
