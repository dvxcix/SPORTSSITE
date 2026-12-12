import { Activity, ArrowDownRight, ArrowUpRight, BadgeDollarSign, CircleDollarSign, Eye, MousePointerClick, Repeat2, ShieldCheck, UserMinus, UserPlus, Users } from 'lucide-react'
import styles from './CreatorAnalyticsDashboard.module.css'
import { CreatorPerformanceTable } from './CreatorPerformanceTable'
import { CreatorFunnelChart } from './CreatorFunnelChart'
import { DigitSwap } from '@/components/motion/digit-swap'

export type CreatorAnalytics = {
  followers: number
  activeMembers: number
  trialingMembers: number
  atRiskMembers: number
  churned30: number
  retentionRate: number
  newMembers30: number
  memberGrowth: number
  revenue30: number
  revenueGrowth: number
  engagement30: number
  posts30: number
  funnel: { storefrontViews: number; offerViews: number; checkoutStarts: number; purchases: number }
  sources: Array<{ source: string; count: number }>
  offers: Array<{ id: string; title: string; views: number; checkouts: number; purchases: number; activeMembers: number; revenue: number }>
}

function Trend({ value, money = false }: { value: number; money?: boolean }) {
  const positive = value >= 0
  return <span className={positive ? styles.positive : styles.negative}>{positive ? <ArrowUpRight size={11} /> : <ArrowDownRight size={11} />}{money ? `$${Math.abs(value).toFixed(2)}` : Math.abs(value)} vs prior 30d</span>
}

export function CreatorAnalyticsDashboard({ analytics }: { analytics: CreatorAnalytics }) {
  const funnel = [
    { label: 'Storefront', value: analytics.funnel.storefrontViews, icon: Eye },
    { label: 'Offer views', value: analytics.funnel.offerViews, icon: Activity },
    { label: 'Checkout', value: analytics.funnel.checkoutStarts, icon: MousePointerClick },
    { label: 'Purchases', value: analytics.funnel.purchases, icon: CircleDollarSign },
  ]

  return (
    <section className={styles.dashboard} aria-labelledby="creator-analytics-title">
      <header><div><h2 id="creator-analytics-title">Last 30 days</h2><p>Compared with the previous 30 days.</p></div><Activity size={20} /></header>

      <div className={styles.kpis}>
        <article><span><UserPlus size={15} /></span><div><small>New members</small><strong><DigitSwap value={analytics.newMembers30}/></strong><Trend value={analytics.memberGrowth} /></div></article>
        <article><span><BadgeDollarSign size={15} /></span><div><small>Revenue</small><strong><DigitSwap value={'$' + analytics.revenue30.toFixed(2)}/></strong><Trend value={analytics.revenueGrowth} money /></div></article>
        <article><span><ShieldCheck size={15} /></span><div><small>Retention</small><strong><DigitSwap value={analytics.retentionRate.toFixed(1) + '%'}/></strong><em>{analytics.churned30} lost · {analytics.atRiskMembers} at risk</em></div></article>
        <article><span><Repeat2 size={15} /></span><div><small>Engagement</small><strong><DigitSwap value={analytics.engagement30}/></strong><em>Across {analytics.posts30} posts</em></div></article>
      </div>

      <div className={styles.analyticsGrid}>
        <article className={styles.funnelCard}>
          <header><div><strong>From discovery to access</strong></div><Users size={16} /></header>
          <CreatorFunnelChart steps={funnel}/>
          <footer><span><b>{analytics.followers}</b> followers</span><span><b>{analytics.activeMembers}</b> active</span><span><b>{analytics.trialingMembers}</b> trialing</span></footer>
        </article>

        <article className={styles.sourceCard}>
          <header><div><strong>Audience sources</strong></div><Eye size={16} /></header>
          <div>{analytics.sources.length ? analytics.sources.slice(0, 6).map(source => <span key={source.source}><b>{source.source}</b><strong>{source.count}</strong></span>) : <p>Source data begins with new storefront visits.</p>}</div>
        </article>
      </div>

      <article className={styles.offerCard}>
        <header><div><strong>Membership performance</strong></div><CircleDollarSign size={16} /></header>
        {analytics.offers.length ? (
          <CreatorPerformanceTable offers={analytics.offers}/>
        ) : <div className={styles.empty}><UserMinus size={18} /> Publish an offer to begin tracking performance.</div>}
      </article>
    </section>
  )
}
