'use client'
import type { CSSProperties } from 'react'
import Image from 'next/image'
import { Banknote } from 'lucide-react'
import { PicksMark } from '@/components/research/ResearchMetrics'
import type { NflGameLineBook } from '@/lib/nflOddsTypes'
import type { NflGameOverview, NflGameMarket } from '@/lib/nflGameOverview'
import type { SidelineGame } from './types'
import styles from './NflGameSummary.module.css'
const marketName = { moneyline: 'Moneyline', spread: 'Spread', total: 'Total' }
const odds = (value: number | null | undefined) => value == null || !Number.isFinite(value) || value === 0 ? '—' : value > 0 ? `+${value}` : String(value)
const percent = (value: number | null | undefined) => value == null ? '—' : `${Math.round(value * 100)}%`
export function nflSummaryPrice(line: Omit<NflGameLineBook, 'vendor' | 'opening' | 'updatedAt'> | null | undefined, market: NflGameMarket, first: boolean) {
  const value = market === 'moneyline' ? first ? line?.moneylineAway : line?.moneylineHome : market === 'spread' ? first ? line?.spreadAwayOdds : line?.spreadHomeOdds : first ? line?.totalOverOdds : line?.totalUnderOdds
  const threshold = market === 'spread' ? first ? line?.spreadAway : line?.spreadHome : market === 'total' ? line?.total : null
  return { odds: odds(value), threshold: threshold == null ? '—' : market === 'spread' && threshold > 0 ? `+${threshold}` : String(threshold) }
}

/** The Sideline's actual presentational card, reused in saved VOLT answers. No polling. */
export function NflGameMarketCard({ game, quote, overview, market }: { game: SidelineGame; quote?: NflGameLineBook; overview: NflGameOverview | null; market: NflGameMarket }) {
  const sides = market === 'total' ? ['over', 'under'] as const : ['away', 'home'] as const
  return <article className={styles.market} aria-label={marketName[market]}>
          <h3>{marketName[market]}</h3>
          <div className={styles.outcomes}>{sides.map((side, index) => {
            const team = index === 0 ? game.away : game.home, current = nflSummaryPrice(quote, market, index === 0), opening = nflSummaryPrice(quote?.opening, market, index === 0)
            return <div className={styles.outcome} key={side}>
              <span className={styles.side}>{market !== 'total' && team.logo ? <Image src={team.logo} alt="" width={22} height={22} unoptimized/> : null}{market === 'total' ? index === 0 ? 'Over' : 'Under' : team.abbr}</span>
              <strong>{market === 'moneyline' ? current.odds : current.threshold}</strong>
              {market !== 'moneyline' && <b>{current.odds}</b>}
              <small>Open {market === 'moneyline' ? opening.odds : `${opening.threshold} ${opening.odds}`}</small>
            </div>
          })}</div>
          {overview && <div className={styles.splitStack}>{([{ metric: 'betShare', label: 'Bets', Icon: PicksMark }, { metric: 'moneyShare', label: 'Money', Icon: Banknote }] as const).map(({ metric, label, Icon }) => {
            const values = sides.map(side => overview.splits.find(row => row.market === market && row.side === side)?.[metric] ?? null), complete = values.every(value => value != null)
            return <div key={metric} className={styles.split} aria-label={`${marketName[market]} ${label.toLowerCase()}: ${market === 'total' ? 'Over' : game.away.abbr} ${percent(values[0])}, ${market === 'total' ? 'Under' : game.home.abbr} ${percent(values[1])}`}>
              <div className={styles.shareLabels}><span className={styles.metricLabel}><Icon size={14}/>{label}</span>{values.map((value, index) => <span key={index}><small>{market === 'total' ? index === 0 ? 'Over' : 'Under' : index === 0 ? game.away.abbr : game.home.abbr}</small><b>{percent(value)}</b></span>)}</div>
              <div className={styles.shareTrack} data-unavailable={!complete}>{complete && values.map((value, index) => {
                const team = index === 0 ? game.away : game.home, color = market === 'total' ? index === 0 ? 'var(--accent)' : 'var(--red)' : team.color
                return <i key={index} aria-hidden="true" style={{ width: `${value! * 100}%`, '--segment-from': color, '--segment-to': market === 'total' ? color : team.color2 ?? color } as CSSProperties}/>
              })}</div>
            </div>
          })}</div>}
        </article>
}
