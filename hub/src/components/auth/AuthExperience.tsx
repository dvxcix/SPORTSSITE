'use client'

import { SlipSurgeLogo } from '@/components/brand/SlipSurgeLogo'
import type { ReactNode } from 'react'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { LoaderCircle } from 'lucide-react'
import { motion, useReducedMotion } from 'motion/react'
import { AuthPlayerArtwork } from './AuthPlayerArtwork'
import styles from './AuthExperience.module.css'

export function AuthExperience({
  aside,
  children,
  panelWidth = 'wide',
}: {
  aside: ReactNode
  children: ReactNode
  panelWidth?: 'wide' | 'compact'
}) {
  const reduce = useReducedMotion()
  return (
    <div className={styles.shell} data-beui-block="auth-split">
      <aside className={styles.aside}>
        <div className={styles.asideContent}>{aside}<AuthPlayerArtwork /></div>
      </aside>
      <motion.section initial={reduce ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={reduce ? { duration: 0 } : { duration: .4, ease: [.22, 1, .36, 1] }} className={`${styles.panel} ${panelWidth === 'compact' ? styles.panelCompact : ''}`}>
        <AuthBrand mobile />
        {children}
      </motion.section>
    </div>
  )
}

export function AuthBrand({ mobile = false }: { mobile?: boolean }) {
  return (
    <Link href="/" className={`${styles.brand} ${mobile ? styles.mobileBrand : ''}`} aria-label="SlipSurge home">
      <SlipSurgeLogo width={mobile ? 153 : 187} decorative priority />
    </Link>
  )
}

export function AuthHeading({ title, description }: { title: string; description: string }) {
  return <header className={styles.heading}><h1>{title}</h1><p>{description}</p></header>
}

export function ProviderButton({ provider, onClick, children }: {
  provider: 'whop' | 'discord' | 'x'
  onClick: () => void
  children: ReactNode
}) {
  return <Button variant="outline" type="button" onClick={onClick} className={`${styles.provider} ${provider === 'x' ? styles.provider_x : ''}`}>{children}</Button>
}

export function AuthDivider() {
  return <div className={styles.divider}><span>or</span></div>
}

export function AuthField({ label, children }: { label: string; children: ReactNode }) {
  return <label className={styles.field}><span>{label}</span>{children}</label>
}

export function AuthAlert({ children }: { children: ReactNode }) {
  return <div className={styles.alert} role="alert">{children}</div>
}

export function AuthSubmit({ disabled, loading = false, children }: { disabled?: boolean; loading?: boolean; children: ReactNode }) {
  return <Button type="submit" disabled={disabled} aria-busy={loading || undefined} className={styles.submit}>{loading && <LoaderCircle size={16} className="animate-spin" aria-hidden="true" />}{children}</Button>
}

export { styles as authExperienceStyles }
