'use client'

import Link from 'next/link'
import { motion, useReducedMotion } from 'motion/react'
import type { ReactNode } from 'react'
import { trackProductEvent } from '@/lib/productAnalytics'
import { SPRING_PRESS } from '@/lib/ease'

// Licensed beUI ButtonLink press motion, composed with Next navigation and existing analytics.
const MotionLink = motion.create(Link)

/** Keep browsing usable without JavaScript; analytics never controls navigation. */
export function DiscoveryLink({ href, destination, children, className, ariaLabel }: {
  href: string
  destination: string
  children: ReactNode
  className?: string
  ariaLabel?: string
}) {
  const reduce = useReducedMotion()
  return <MotionLink href={href} prefetch={false} className={className} aria-label={ariaLabel} whileTap={reduce ? undefined : { scale: .985 }} transition={SPRING_PRESS}
    onClick={() => trackProductEvent('public_discovery_opened', { destination, source: 'homepage' })}>
    {children}
  </MotionLink>
}
