'use client'

import { useEffect } from 'react'
import { PageState } from './PageState'
import { SlipSurgeLogo } from '@/components/brand/SlipSurgeLogo'
import { LoaderCircle } from 'lucide-react'
import styles from './DataRouteState.module.css'

export function DataRouteError({ error, reset, label = 'page' }: { error: Error & { digest?: string }; reset: () => void; label?: string }) {
  useEffect(() => {
    console.error(`SlipSurge ${label} error`, error)
  }, [error, label])

  return (
    <PageState
      kind="error"
      title={`${label[0].toUpperCase()}${label.slice(1)} unavailable`}
      message="We could not load this view. Try the request again."
      actionLabel="Try again"
      onAction={reset}
    />
  )
}

export function DataRouteLoading({ label = 'data' }: { label?: string }) {
  return (
    <section className={`ss-route-loading ${styles.loading}`} role="status" aria-live="polite" aria-busy="true" aria-label={`Loading ${label}`}>
      <div className={styles.header}><SlipSurgeLogo width={144} decorative /><LoaderCircle size={19} className={styles.spinner} aria-hidden="true"/></div>
      <h1>Loading {label}…</h1>
      <div className={styles.skeleton} aria-hidden="true"><div className={styles.toolbar}><span/><span/><span/></div>{[0,1,2,3].map(row=><div className={styles.row} key={row}><i/><span/><b/></div>)}</div>
    </section>
  )
}
