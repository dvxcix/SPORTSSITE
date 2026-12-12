'use client'

import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Check, ShieldCheck, X } from 'lucide-react'
import { ULTIMATE_ANNUAL_CHECKOUT_PLAN_ID, ULTIMATE_CHECKOUT_PLAN_ID, type Tier } from '@slipsurge/core/tiers'
import { PREVIEW_CONFIG, previewPagePath, previewWorkspacePath, type PreviewContext } from '@/lib/publicResearchPreview'
import { PricingCheckoutButton } from './PricingCheckoutButton'
import { buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import styles from './PricingClient.module.css'
import { publicMembershipBilling, publicMembershipFeatures } from '@/lib/publicMembershipComparison'
import { SafeImage } from '@/components/ui/SafeImage'
import { sportLogoUrl } from '@/lib/sportLogos'

export function PricingClient({ loggedIn, currentTier, rawTier = 'free', discordAdvancedClaimed = false, fullAccessReason = null, checkoutStatus, preview }: {
  loggedIn: boolean
  currentTier: Tier
  rawTier?: Tier
  discordAdvancedClaimed?: boolean
  adminGrantedTier?: Tier | null
  fullAccessReason?: 'admin' | 'beta' | null
  checkoutStatus: string | null
  preview?: PreviewContext | null
}) {
  const [interval, setInterval] = useState<'monthly' | 'annual'>('monthly')
  const hasUltimate = currentTier === 'ultimate' || fullAccessReason === 'admin'
  // Existing paid plans must be managed before a new purchase to avoid two
  // memberships. Preserve their real billing state until migration is agreed.
  const hasExistingPaidPlan = loggedIn && rawTier !== 'free'
  const eligibleDiscordOffer = loggedIn && discordAdvancedClaimed && !hasUltimate && !hasExistingPaidPlan

  return <div className={styles.page} data-beui-block="pricing-shared-benefits">
    {(checkoutStatus === 'succeeded' || checkoutStatus === 'success') && <div className={`${styles.statusBanner} ${styles.statusSuccess}`}>Payment received. Your plan updates automatically within a few seconds.</div>}
    {(['failed', 'canceled', 'error'].includes(checkoutStatus ?? '')) && <div className={`${styles.statusBanner} ${styles.statusError}`}>Checkout didn&apos;t complete. Check your payment status before trying again.</div>}
    <div className={styles.hero}><div className={styles.heroContent}>
      <div className={styles.eyebrow}>SlipSurge memberships</div>
      <h1 className={styles.heroTitle}>Free or <span>Ultimate</span></h1>
      <p className={styles.heroCopy}>Follow the community for free, or get NFL and NBA research with Ultimate.</p>
    </div></div>
    <div className={styles.main}>
      <div className={styles.previewLinks} aria-label="Explore research before subscribing">
        {preview ? <Link href={hasUltimate ? previewWorkspacePath(preview) : previewPagePath(preview)}>{hasUltimate ? 'Open ' + PREVIEW_CONFIG[preview.sport].workspace : 'Return to your free preview'}</Link> : <>
          <Link href="/preview/nba">Try NBA research</Link>
          <Link href="/preview/nfl">Try NFL research</Link>
        </>}
      </div>
      <div className={styles.billingTrust}><ShieldCheck size={14} /> Secure membership management and billing powered by Whop</div>
      <div className={styles.intervalWrap}>
        <div className={styles.intervalControl} role="group" aria-label="Billing period">
          <Button variant="ghost" type="button" aria-pressed={interval === 'monthly'} className={interval === 'monthly' ? styles.intervalActive : undefined} onClick={() => setInterval('monthly')}>Monthly</Button>
          <Button variant="ghost" type="button" aria-pressed={interval === 'annual'} className={interval === 'annual' ? styles.intervalActive : undefined} onClick={() => setInterval('annual')}>Annual</Button>
        </div>
      </div>
      {fullAccessReason === 'admin' && <div className={styles.accessBanner}>Admin account — full access</div>}
      {fullAccessReason === 'beta' && <div className={styles.accessBanner}>Beta access is active for included tools. NBA research requires Ultimate.</div>}
      {hasExistingPaidPlan && rawTier !== 'ultimate' && <div className={styles.accessBanner}>Your existing {rawTier === 'basic' ? 'Basic' : 'Advanced'} membership: <Link href="/settings/membership">manage billing</Link></div>}
      <div className={styles.cards}>
        {(['free', 'ultimate'] as const).map(tier => {
          const paid = tier === 'ultimate'
          const current = paid ? hasUltimate : loggedIn && currentTier === 'free' && !fullAccessReason
          return <div key={tier} id={`plan-${tier}`} className={styles.cardAnchor}>
            <div className={`${styles.card} ${paid ? styles.cardPremium : ''} ${current ? styles.cardCurrent : ''}`}>
              <div className={styles.cardHeader}><div className={styles.cardName}><h2>{paid ? 'Ultimate' : 'Free'}</h2>{paid && <span className={styles.sportMarks} aria-hidden="true"><SafeImage src={sportLogoUrl('nba')} alt="" width={19} height={23}/><SafeImage src={sportLogoUrl('nfl')} alt="" width={21} height={23}/></span>}</div>{current && <span className={styles.coverageNote}>Current</span>}</div>
              <div className={styles.price}><PricingAmount value={paid ? publicMembershipBilling[interval].price : '$0'} /><small>{paid ? `/${publicMembershipBilling[interval].days} days` : ''}</small></div>
              {paid && <p className={styles.billingDetail}>{interval === 'annual' ? 'Annual' : 'Monthly'} price for new memberships</p>}
              {paid && interval === 'monthly' && <p className={styles.billingDetail}>3-day free trial, then $19.99 every 30 days</p>}
              <p className={styles.tagline}>{paid ? 'NFL and NBA research, odds and community tools.' : 'Browse the community and manage your profile.'}</p>
              {!paid && !loggedIn && <Link href="/auth/register" className={cn(buttonVariants({ variant: 'outline', size: 'lg' }), 'w-full')}>Sign up free</Link>}
              {paid && hasExistingPaidPlan && <Link href="/settings/membership" className={cn(buttonVariants({ variant: 'outline', size: 'lg' }), 'w-full')}>Manage membership</Link>}
              {paid && eligibleDiscordOffer && <Link href="/settings/membership" className={cn(buttonVariants({ variant: 'outline', size: 'lg' }), 'w-full')}>View Discord member offer</Link>}
              {paid && !hasUltimate && !hasExistingPaidPlan && (!eligibleDiscordOffer || interval === 'annual') && <PricingCheckoutButton planId={interval === 'annual' ? ULTIMATE_ANNUAL_CHECKOUT_PLAN_ID : ULTIMATE_CHECKOUT_PLAN_ID} label={interval === 'annual' ? 'Get Ultimate' : 'Start 3-day free trial'} loggedIn={loggedIn} preview={preview} highlight />}
              <ul className={styles.featureList}>{publicMembershipFeatures.map(feature => {
                const included = paid || feature.free
                return <li key={feature.label} className={included ? '' : styles.featureUnavailable}>{included ? <Check size={14} /> : <X size={14} />}<span>{feature.label}</span></li>
              })}</ul>
              {paid && <div className={styles.renewal}><span>New memberships renew every {interval === 'annual' ? '365' : '30'} days</span><span>Cancel anytime</span></div>}
            </div>
          </div>
        })}
      </div>
    </div>
  </div>
}

/** Licensed beUI animated-price treatment; the amount remains the existing billing string. */
function PricingAmount({ value }: { value: string }) {
  const reduce = useReducedMotion()
  return <span className={styles.priceAmount} aria-live="polite">
    <span aria-hidden="true" className={styles.priceReserve}>{value}</span>
    <AnimatePresence initial={false} mode="popLayout">
      <motion.span key={value} className={styles.priceValue} initial={reduce ? false : { opacity: 0, y: '50%' }} animate={{ opacity: 1, y: 0 }} exit={reduce ? { opacity: 0 } : { opacity: 0, y: '-50%' }} transition={reduce ? { duration: 0 } : { duration: .3, ease: [.16, 1, .3, 1] }}>{value}</motion.span>
    </AnimatePresence>
  </span>
}
