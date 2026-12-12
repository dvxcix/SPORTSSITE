'use client'

import Link from 'next/link'
import { motion, useReducedMotion } from 'motion/react'
import { AlertTriangle, LoaderCircle, SearchX } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { SlipSurgeLogo } from '@/components/brand/SlipSurgeLogo'
import { SPRING_PRESS } from '@/lib/ease'
import styles from './page-state.module.css'

type PageStateProps = {
  kind?: 'loading' | 'error' | 'empty'
  title: string
  message: string
  actionLabel?: string
  actionHref?: string
  onAction?: () => void
  compact?: boolean
}

const MotionLink = motion.create(Link)

export function PageState({ kind = 'empty', title, message, actionLabel, actionHref, onAction, compact = false }: PageStateProps) {
  const reduce = useReducedMotion()
  const Icon = kind === 'loading' ? LoaderCircle : kind === 'error' ? AlertTriangle : SearchX
  const Heading = compact ? 'h2' : 'h1'
  const action = actionLabel && (actionHref || onAction)
    ? actionHref
      ? <MotionLink className={styles.action} href={actionHref} whileTap={reduce ? undefined : { scale: .985 }} transition={SPRING_PRESS}>{actionLabel}</MotionLink>
      : <Button className={styles.action} type="button" onClick={onAction}>{actionLabel}</Button>
    : null

  return (
    <section className={styles.state} data-beui-block={kind === 'empty' ? 'empty-state-search' : 'not-found-wayfinder'} data-kind={kind} data-compact={compact || undefined} aria-live={kind === 'error' ? 'assertive' : 'polite'} aria-busy={kind === 'loading' || undefined}>
      <div className={styles.brand}><SlipSurgeLogo width={140} decorative /></div>
      <div className={styles.identity} aria-hidden="true"><div className={styles.backplate}/><SlipSurgeLogo variant="symbol" width={64} decorative /><span className={styles.icon}><Icon size={17} /></span></div>
      <div className={styles.copy}><Heading>{title}</Heading><p>{message}</p></div>
      {action}
    </section>
  )
}
