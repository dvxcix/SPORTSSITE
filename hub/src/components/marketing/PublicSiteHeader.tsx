'use client'

// Adapted from the licensed beUI Pro navbar-simple block.
import { SlipSurgeLogo } from '@/components/brand/SlipSurgeLogo'
import { Button } from '@/components/ui/button'
import Link from 'next/link'
import { useId, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Menu, X } from 'lucide-react'
import { ThemeToggle } from '@/components/theme/ThemeToggle'
import styles from './PublicSiteHeader.module.css'

const browseLinks = [
  { href: '/feed', label: 'Feed' },
  { href: '/#research', label: 'Research' },
  { href: '/groups', label: 'Communities' },
  { href: '/creators', label: 'Creators' },
  { href: '/sports', label: 'Scores' },
  { href: '/leaderboard', label: 'Records' },
]

export function PublicSiteHeader({ returnTo, mode = 'marketing', pathname }: { returnTo?: string; mode?: 'marketing' | 'browse'; pathname?: string }) {
  const [mobileOpen, setMobileOpen] = useState(false)
  const menuId = useId()
  const menuRef = useRef<HTMLButtonElement>(null)
  const reduce = useReducedMotion()
  const next = returnTo?.startsWith('/') && !returnTo.startsWith('//') && !/[\\\r\n]/.test(returnTo) ? returnTo : null
  const signIn = next ? '/auth/login?next=' + encodeURIComponent(next) : '/auth/login'
  const links = mode === 'browse' ? browseLinks : [{ href: '/#research', label: 'Research' }, { href: '/groups', label: 'Communities' }, { href: '/pricing', label: 'Membership' }]
  const isCurrent = (href: string) => pathname === href || (href === '/groups' || href === '/creators') && pathname?.startsWith(href + '/')

  return <header className={styles.header} data-beui-block="navbar-simple" onKeyDown={event => {
    if (event.key === 'Escape' && mobileOpen) { setMobileOpen(false); menuRef.current?.focus() }
  }}>
    <a className={styles.skip} href="#main-content">Skip to content</a>
    <div className={styles.inner}>
      <Link href="/" className={styles.brand} aria-label="SlipSurge home">
        <SlipSurgeLogo width={144} decorative priority />
      </Link>
      <nav className={styles.navigation} aria-label={mode === 'browse' ? 'Public browsing' : 'Product navigation'}>
        {links.map(({ href, label }) => <Link key={href} href={href} aria-current={isCurrent(href) ? 'page' : undefined}>{label}</Link>)}
      </nav>
      <div className={styles.actions}>
        <Link href={signIn} className={styles.signIn}>Sign in</Link>
        <ThemeToggle />
        <Button variant="ghost" ref={menuRef} type="button" className={styles.menuButton} aria-expanded={mobileOpen} aria-controls={menuId} onClick={() => setMobileOpen(open => !open)}>{mobileOpen ? <X size={17} aria-hidden="true" /> : <Menu size={17} aria-hidden="true" />}<span>Menu</span></Button>
      </div>
    </div>
    <AnimatePresence initial={false}>
      {mobileOpen && <motion.nav id={menuId} className={styles.mobileNavigation} aria-label="Public menu" initial={reduce ? false : { opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={reduce ? { opacity: 0 } : { opacity: 0, height: 0 }} transition={reduce ? { duration: 0 } : { duration: .22, ease: [.22, 1, .36, 1] }}>
        <div>{links.map(({ href, label }) => <Link key={href} href={href} onClick={() => setMobileOpen(false)} aria-current={isCurrent(href) ? 'page' : undefined}>{label}</Link>)}<div className={styles.mobileTheme}><span>Appearance</span><ThemeToggle /></div></div>
      </motion.nav>}
    </AnimatePresence>
  </header>
}
