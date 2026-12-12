import { Activity, ArrowDownRight, ArrowUpRight, BadgeDollarSign, CircleDollarSign, Eye, Minus, MousePointerClick, Repeat2, ShieldCheck, UserMinus, UserPlus, Users } from 'lucide-react'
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
  if (!value) return <span className={styles.flat}><Minus size={14} aria-hidden /> No change</span>
  const up = value > 0
  const Arrow = up ? ArrowUpRight : ArrowDownRight
  return <span className={up ? styles.positive : styles.negative}>
    <Arrow size={14} aria-hidden />
    <span>{up ? '+' : '−'}{money ? `$${Math.abs(value).toFixed(2)}` : Math.abs(value)}</span>
  </span>
}

function SourceActivity({ sources }: Pick<CreatorAnalytics, 'sources'>) {
  // The query ranks sources by event count, including repeat visits and checkout activity.
  const total = sources.reduce((sum, item) => sum + item.count, 0)
  if (!total) return <p className={styles.empty}>No activity in the last 30 days.</p>
  const items = sources.slice(0, 6)
  const remaining = total - items.reduce((sum, item) => sum + item.count, 0)
  if (remaining > 0) items.push({ source: 'Other sources', count: remaining })
  return <ul className={styles.sourceList}>
    {items.map(({ source, count }, index) => {
      const percent = count * 100 / total
      return <li key={index + source}>
        <span>{source.replaceAll('_', ' ')}</span>
        <strong>{count.toLocaleString('en-US')}</strong>
        <small>{percent < .1 ? '<0.1' : Number(percent.toFixed(1))}%</small>
        <div aria-hidden="true"><div style={{ width: `${percent}%` }} /></div>
      </li>
    })}
  </ul>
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
        <article>
          <h3><UserPlus size={18} aria-hidden />New members</h3>
          <strong><DigitSwap value={analytics.newMembers30}/></strong>
          <Trend value={analytics.memberGrowth} />
        </article>
        <article>
          <h3><BadgeDollarSign size={18} aria-hidden />Revenue</h3>
          <strong><DigitSwap value={'$' + analytics.revenue30.toFixed(2)}/></strong>
          <Trend value={analytics.revenueGrowth} money />
        </article>
        <article>
          <h3><ShieldCheck size={18} aria-hidden />Retention</h3>
          <strong><DigitSwap value={analytics.retentionRate.toFixed(1) + '%'}/></strong>
          <span>{analytics.churned30} lost · {analytics.atRiskMembers} at risk</span>
        </article>
        <article>
          <h3><Repeat2 size={18} aria-hidden />Engagement</h3>
          <strong><DigitSwap value={analytics.engagement30}/></strong>
          <span>{analytics.posts30} {analytics.posts30 === 1 ? 'post' : 'posts'}</span>
        </article>
      </div>

      <div className={styles.analyticsGrid}>
        <article className={styles.funnelCard}>
          <header><div><strong>Storefront activity</strong></div><Users size={16} /></header>
          <CreatorFunnelChart steps={funnel}/>
          <footer><span><b>{analytics.followers}</b> followers</span><span><b>{analytics.activeMembers}</b> active</span><span><b>{analytics.trialingMembers}</b> trialing</span></footer>
        </article>

        <article className={styles.sourceCard}>
          <header><strong>Activity by source</strong><Eye size={16} aria-hidden /></header>
          <SourceActivity sources={analytics.sources} />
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
