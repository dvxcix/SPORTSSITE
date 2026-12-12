'use client'
import { Pressable } from '@/components/ui/Pressable'
import { useState } from 'react'
import { remainingPercent, type VoltMemberUsage as Usage, type VoltOffer } from '@/lib/volt/member'
import styles from './member.module.css'

export function VoltMemberUsage({ usage, onBuy, buying = false }: { usage: Usage; onBuy: (offer: VoltOffer) => void; buying?: boolean }) {
  const [kind, setKind] = useState<'monthly' | 'topup'>('monthly'), percent = remainingPercent(usage)
  return <section className={styles.usage} aria-label="Your VOLT usage">
    <div className={styles.allowance}>
      <div className={styles.dial} role="meter" aria-label="Monthly usage remaining" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent ?? 0} {...(percent == null ? { 'aria-valuetext': 'No active monthly plan' } : {})}>
        <svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="51"/><circle cx="60" cy="60" r="51" pathLength="100" strokeDasharray={`${percent ?? 0} 100`}/></svg>
        <span><strong>{percent == null ? '—' : `${percent}%`}</strong><small>{percent == null ? 'No plan yet' : 'remaining'}</small></span>
      </div>
      <h2>{usage.included ? 'Included with Ultimate' : usage.monthly?.name ?? (usage.status === 'pilot' ? 'Your private pilot' : 'Your VOLT usage')}</h2>
      {usage.included ? <p>${(usage.included.retailCents / 100).toFixed(0)} in monthly VOLT credits<br/>{usage.included.remaining.toLocaleString()} of {usage.included.total.toLocaleString()} credits remaining<br/>{usage.included.renews ? 'Resets' : 'Available until'} {new Date(usage.included.endsAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</p> : usage.monthly ? <p>{usage.monthly.remaining.toLocaleString()} of {usage.monthly.total.toLocaleString()} monthly credits<br/>{usage.monthly.renews?'Renews':'Available until'} {new Date(usage.monthly.endsAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</p> : <p>{usage.status === 'pilot' ? 'Purchases are closed during the private pilot.' : 'Choose monthly usage or add a top-up.'}</p>}
    </div>
    {usage.included && usage.monthly && <div className={styles.balance}><span>{usage.monthly.name}<small>{usage.monthly.renews ? 'Renews' : 'Available until'} {new Date(usage.monthly.endsAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</small></span><strong>{usage.monthly.remaining.toLocaleString()}<small>of {usage.monthly.total.toLocaleString()} credits</small></strong></div>}
    <div className={styles.balance}><span>Top-up credits</span><strong>{usage.extra.toLocaleString()}</strong></div>
    {!!usage.pending && <div className={styles.balance}><span>Reserved usage</span><strong>{usage.pending.toLocaleString()}</strong></div>}
    {!usage.checkoutEnabled && usage.status !== 'pilot' && !usage.billingHold && <p className={styles.shared} role="status">Purchases are closed during the private pilot.</p>}
    <div className={styles.tabs} role="tablist" aria-label="Add VOLT usage">{(['monthly', 'topup'] as const).map(value => <Pressable key={value} role="tab" aria-selected={kind === value} onClick={() => setKind(value)}>{value === 'monthly' ? 'Monthly plans' : 'Top-ups'}</Pressable>)}</div>
    <div className={styles.offers} role="tabpanel" aria-label={kind === 'monthly' ? 'Monthly plans' : 'Top-ups'}>{usage.offers.filter(o => o.kind === kind).map(offer => <div className={styles.offer} key={offer.key}><div><strong>{offer.name}</strong><span>{kind === 'monthly' ? `${offer.credits.toLocaleString()} credits / month` : 'One-time top-up'}</span>{offer.discount && <small>{offer.discount}% less than top-ups</small>}</div><div><b>${(offer.priceCents / 100).toFixed(0)}{kind === 'monthly' && <small>/mo</small>}</b><Pressable disabled={!usage.checkoutEnabled || buying} onClick={() => onBuy(offer)}>{buying ? 'Opening…' : kind === 'monthly' ? 'Choose plan' : 'Add usage'}</Pressable></div></div>)}</div>
    <p className={styles.shared}>One balance for all your Sparks.</p>
  </section>
}
