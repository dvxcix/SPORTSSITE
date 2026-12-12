'use client'

import { DataTable, type DataTableColumn } from '@/components/premium/data-table'
import type { CreatorAnalytics } from './CreatorAnalyticsDashboard'
import styles from './CreatorAnalyticsDashboard.module.css'

type Offer = CreatorAnalytics['offers'][number]
const integer = (value: number) => value.toLocaleString('en-US')
const currency = (value: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(value)
const columns: DataTableColumn<Offer>[] = [
  { key: 'title', header: 'Offer', sortable: true, width: '30%', cell: offer => <span className="font-medium text-[var(--text-1)]">{offer.title}</span> },
  { key: 'views', header: 'Views', sortable: true, align: 'right', cell: offer => integer(offer.views) },
  { key: 'checkouts', header: 'Checkout', sortable: true, align: 'right', cell: offer => integer(offer.checkouts) },
  { key: 'purchases', header: 'Purchased', sortable: true, align: 'right', cell: offer => integer(offer.purchases) },
  { key: 'activeMembers', header: 'Active', sortable: true, align: 'right', cell: offer => integer(offer.activeMembers) },
  { key: 'revenue', header: 'Revenue', sortable: true, align: 'right', cell: offer => currency(offer.revenue) },
]
const rowId = (offer: Offer) => offer.id

/** Actual licensed BEUI table, paired with a complete narrow-screen reading layout. */
export function CreatorPerformanceTable({ offers }: { offers: Offer[] }) {
  return <>
    <div className={styles.performanceDesktop} role="region" aria-label="Offer performance over the last 30 days" tabIndex={0}>
      <DataTable data={offers} columns={columns} getRowId={rowId} height={Math.min(420, offers.length * 56)} rowHeight={56} className="rounded-none border-0"/>
    </div>
    <div className={styles.performanceMobile} aria-label="Offer performance over the last 30 days">
      {offers.map(offer => <article key={offer.id}><h3>{offer.title}</h3><dl>{[
        ['Views', integer(offer.views)], ['Checkout', integer(offer.checkouts)], ['Purchased', integer(offer.purchases)], ['Active', integer(offer.activeMembers)], ['Revenue', currency(offer.revenue)],
      ].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl></article>)}
    </div>
  </>
}
