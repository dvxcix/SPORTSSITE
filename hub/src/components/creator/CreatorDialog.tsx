'use client'

import { Button as WorkspaceButton } from '@/components/motion/button'

import { X } from 'lucide-react'
import { AnimatedModal, AnimatedModalDescription, AnimatedModalTitle } from '@/components/motion/animated-modal'
import styles from './creatorWorkspace.module.css'

/** Licensed BEUI surface; caller-owned busy state keeps every dismissal guarded. */
export function CreatorDialog({ title, description, onClose, children, busy = false, narrow = false }: { title: string; description?: string; onClose: () => void; children: React.ReactNode; busy?: boolean; narrow?: boolean }) {
  const close = () => { if (!busy) onClose() }
  return <AnimatedModal open onOpenChange={open => { if (!open) close() }} mobileSheet={false} size={narrow ? 'md' : 'xl'} className="relative z-[var(--layer-modal)]" backdropClassName={styles.dialogOverlay} viewportClassName="inset-6 max-sm:inset-0 z-[1]" panelClassName={styles.dialog + (narrow ? ' ' + styles.dialogNarrow : '')}>
    <header className={styles.dialogHeader}><div><AnimatedModalTitle>{title}</AnimatedModalTitle>{description && <AnimatedModalDescription>{description}</AnimatedModalDescription>}</div><WorkspaceButton variant="plain" type="button" disabled={busy} aria-label={'Close ' + title} onClick={close}><X size={19} aria-hidden="true"/></WorkspaceButton></header>
    <div className={styles.dialogBody} data-creator-dialog-body>{children}</div>
  </AnimatedModal>
}
