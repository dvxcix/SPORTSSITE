import type { CSSProperties, ReactNode } from 'react'
import { ArrowDownRight, ArrowUpRight, Banknote } from 'lucide-react'
import { BookLogo } from '@/components/BookLogo'
import { DigitSwap } from '@/components/motion/digit-swap'
import { PicksMark } from './ResearchMetrics'
import styles from './GameMarketPanel.module.css'

type Market = 'moneyline' | 'spread' | 'total'
type Side = 'away' | 'home' | 'over' | 'under'
type Split = { market: Market; side: Side; betShare: number | null; moneyShare: number | null }
type Team = { label: string; primary: string; secondary?: string | null; logo: ReactNode }
const titles = { moneyline: 'Moneyline', spread: 'Spread', total: 'Total' }
const metrics = [
  { key: 'betShare', label: 'Bets', Icon: PicksMark },
  { key: 'moneyShare', label: 'Money', Icon: Banknote },
] as const
const percent = (value: number | null) => value == null ? '—' : Math.round(value * 100) + '%'

/** One shared layout for The Court, The Sideline and saved VOLT cards.
 * Only the enclosing board owns the quote, the clock and the public snapshot.
 */
export function GameMarketPanel({ league, market, teams, vendor, splits, renderQuote }: {
  league: 'NBA' | 'NFL'
  market: Market
  teams: [Team, Team]
  vendor?: string
  splits?: readonly Split[]
  renderQuote: (side: Side, index: number) => ReactNode
}) {
  const title = titles[market]
  const totals = market === 'total'
  const sides: readonly Side[] = totals ? ['over', 'under'] : ['away', 'home']
  const rows = sides.map((side, index) => {
    const team = teams[index]
    const totalColor = index ? 'var(--red)' : 'var(--green)'
    return {
      side,
      label: totals ? index ? 'Under' : 'Over' : team.label,
      primary: totals ? totalColor : team.primary,
      secondary: totals ? totalColor : team.secondary || team.primary,
      logo: totals ? index ? <ArrowDownRight/> : <ArrowUpRight/> : team.logo,
      split: splits?.find(row => row.market === market && row.side === side),
    }
  })
  return <article className={styles.market} aria-label={league === 'NBA' && totals ? 'Game total' : title}
    style={{ '--away': rows[0].primary, '--home': rows[1].primary } as CSSProperties}>
    <div className={styles.heading}>
      <h3>{title}</h3>
      {vendor && <BookLogo vendor={vendor} size={19}/>}
    </div>
    <div className={styles.outcomes}>
      {rows.map(({ side, label, logo, primary, secondary }, index) => (
        <div className={styles.outcome} key={side}
          style={{ '--primary': primary, '--secondary': secondary } as CSSProperties}>
          <div className={styles.side}>
            {logo && <span className={styles.mark} aria-hidden="true">{logo}</span>}
            {label}
          </div>
          <div className={styles.quote}>{renderQuote(side, index)}</div>
        </div>
      ))}
    </div>
    {splits && <div className={styles.splits}>
      {metrics.map(({ key, label, Icon }) => {
        const values = rows.map(row => row.split?.[key] ?? null)
        const complete = values.every(value => value != null)
        const detail = rows.map((row, i) => row.label + ' ' + percent(values[i])).join(', ')
        const accessibleName = league === 'NBA'
          ? market + ' public ' + label.toLowerCase() + ' share'
          : title + ' ' + label.toLowerCase() + ': ' + detail
        return <div key={key} className={styles.split} role="group" aria-label={accessibleName}>
          <div className={styles.labels}>
            <span className={styles.metric}><Icon aria-hidden="true"/>{label}</span>
            {rows.map(({ side, label: name }, index) => (
              <span className={styles.share} key={side}>
                <small>{name}</small>
                <b><DigitSwap value={percent(values[index])}/></b>
              </span>
            ))}
          </div>
          <div className={styles.track} data-unavailable={!complete} aria-hidden="true">
            {complete && rows.map(({ side, primary, secondary }, index) => (
              <i key={side} data-side={side} style={{ width: values[index]! * 100 + '%', '--primary': primary, '--secondary': secondary } as CSSProperties}/>
            ))}
          </div>
        </div>
      })}
    </div>}
  </article>
}
