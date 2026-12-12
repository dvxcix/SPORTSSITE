'use client'

import { useMemo } from 'react'
import { ArrowUpRight, Check } from 'lucide-react'
import { Button } from '@/components/motion/button'
import { DataTable, type DataTableColumn } from '@/components/premium/data-table'
import type { CreatorPayout } from '@/lib/creatorWallet'
import styles from '@/components/creator/creatorWallet.module.css'

type Props = { rows: CreatorPayout[]; onDetail: (row: CreatorPayout) => void; money: (amount: number | string | null | undefined, currency: string) => string; day: (date: string) => string; statuses: Record<string, string> }

/** Actual licensed BEUI table; mobile retains arrival, amount and payout identity. */
export function CreatorPayoutTable({ rows, onDetail, money, day, statuses }: Props) {
  const columns = useMemo<DataTableColumn<CreatorPayout>[]>(() => [
    { key: 'createdAt', header: 'Payout', sortable: true, width: '34%', cell: row => <Button type="button" variant="plain" onClick={() => onDetail(row)} aria-label={'View payout ' + row.id} className={styles.payoutIdentity}><ArrowUpRight size={16} aria-hidden="true"/><span>{day(row.createdAt)}<small>…{row.id.slice(-7)}</small></span></Button> },
    { key: 'amount', header: 'Amount', align: 'right', sortable: true, sortValue: row => Number(row.amount), cell: row => <strong className="font-medium tabular-nums">{money(row.amount, row.currency)}</strong> },
    { key: 'status', header: 'Status', sortable: true, cell: row => <span className={styles.status} data-status={row.status}>{row.status === 'completed' && <Check size={10} aria-hidden="true"/>}{statuses[row.status] || row.status}</span> },
    { key: 'arrival', header: 'Arrival', sortable: true, cell: row => row.arrival ? day(row.arrival) : '—' },
  ], [onDetail, money, day, statuses])
  return <>
    <div className={styles.payoutDesktop} role="region" aria-label="Payout history" tabIndex={0}><DataTable data={rows} columns={columns} getRowId={row => row.id} rowHeight={64} height={Math.min(420, rows.length * 64)} className="rounded-none border-0"/></div>
    <div className={styles.payoutMobile}>{rows.map(row => <article key={row.id}><header><Button type="button" variant="plain" onClick={() => onDetail(row)} aria-label={'View payout ' + row.id} className={styles.payoutIdentity}><ArrowUpRight size={16} aria-hidden="true"/><span>{day(row.createdAt)}<small>…{row.id.slice(-7)}</small></span></Button><strong>{money(row.amount, row.currency)}</strong></header><dl><div><dt>Status</dt><dd><span className={styles.status} data-status={row.status}>{statuses[row.status] || row.status}</span></dd></div><div><dt>Arrival</dt><dd>{row.arrival ? day(row.arrival) : '—'}</dd></div></dl></article>)}</div>
  </>
}
