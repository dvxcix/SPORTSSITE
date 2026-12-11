'use client'
import type { CSSProperties } from 'react'
import { Banknote } from 'lucide-react'
import { PicksMark } from '@/components/research/ResearchMetrics'
import { nbaOdds, type PaintGame, type PaintGameOdds } from '@/lib/nbaPaint'
import type { NbaGameMarket, NbaGameOverview } from '@/lib/nbaGameOverview'
import { nbaTeamColors } from '@/lib/nbaTeamColors'
import { TeamLogo } from './PaintVisuals'
import { PaintGamePrice } from './PaintPrice'
import styles from './PaintGameSummary.module.css'
const percent = (value: number | null | undefined) => value == null ? '—' : `${Math.round(value * 100)}%`
/** The Court's actual presentational card, reused in saved VOLT answers. No polling. */
export function PaintGameMarketCard({ game, quote, overview, market }: { game: PaintGame; quote?: PaintGameOdds; overview: NbaGameOverview | null; market: NbaGameMarket }) {
  const teams = [game.visitor_team, game.home_team]
  const sides = market === 'total' ? ['over', 'under'] as const : ['away', 'home'] as const
  return <article className={styles.market} aria-label={market === 'total' ? 'Game total' : market === 'moneyline' ? 'Moneyline' : 'Spread'}>
          <h3>{market === 'total' ? 'Total' : market === 'moneyline' ? 'Moneyline' : 'Spread'}</h3>
          <div className={styles.outcomes}>{sides.map((side, index) => {
            const line = !quote || market === 'moneyline' ? null : market === 'spread' ? quote[index ? 'spread_home_value' : 'spread_away_value'] : quote.total_value
            const field = `${market}_${side}` as Parameters<typeof PaintGamePrice>[0]['field']
            return <div key={side} className={styles.outcome}><span className={styles.side}>{market === 'total' ? <b>{side === 'over' ? 'O' : 'U'}</b> : <TeamLogo abbr={teams[index].abbreviation} size={22}/>}<span>{market === 'total' ? side === 'over' ? 'Over' : 'Under' : teams[index].abbreviation}{line != null && <strong>{market === 'spread' && Number(line) > 0 ? '+' : ''}{line}</strong>}</span></span>{quote?.opening?.[field] ? <PaintGamePrice quote={quote} field={field} compact/> : <b className={styles.price}>{nbaOdds(quote?.[`${field}_odds`])}</b>}</div>
          })}</div>
          {overview && <div className={styles.splitStack}>{([{key:'betShare',label:'Bets',Icon:PicksMark},{key:'moneyShare',label:'Money',Icon:Banknote}] as const).map(({key:metric,label,Icon})=>{
            const shares=sides.map(side=>overview.splits.find(row=>row.market===market&&row.side===side)?.[metric]),complete=shares.every(value=>value!=null)
            return <div className={styles.split} key={metric} role="group" aria-label={market+' public '+label.toLowerCase()+' share'}>
              <div className={styles.shareLabels}><span className={styles.metricLabel}><Icon aria-hidden="true"/>{label}</span>{sides.map((side,index)=><span key={side}><small>{market==='total'?(side==='over'?'Over':'Under'):teams[index].abbreviation}</small><b>{percent(shares[index])}</b></span>)}</div>
              <div className={styles.shareTrack} aria-hidden="true" data-unavailable={!complete}>{complete&&sides.map((side,index)=>{const [primary,secondary]=nbaTeamColors(teams[index].abbreviation);return <i key={side} data-side={side} style={{width:String(shares[index]!*100)+'%','--segment-from':market==='total'?(index?'var(--red)':'var(--accent-fill)'):primary,'--segment-to':market==='total'?(index?'var(--red)':'var(--accent-fill)'):secondary} as CSSProperties}/>})}</div>
            </div>
          })}</div>}
        </article>
}
