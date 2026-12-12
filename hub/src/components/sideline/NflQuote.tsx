import { QuoteObserved } from '@/components/research/QuoteObserved'
import { LiveOdds } from '@/components/research/LiveOdds'
import type { NflMarketOffer } from '@/lib/nflOddsTypes'
import { americanImpliedProbability } from '@/lib/nflMarketMath'
import { MarketMovement } from '@/components/research/ResearchMetrics'
import styles from './nflQuote.module.css'

export type NflQuoteSide = 'odds'|'over'|'under'
const price=(value:number|null|undefined)=>americanImpliedProbability(value??null)==null?'—':value!>0?'+'+value:String(value)

// One-sided scorer milestones can arrive as half thresholds or whole counts.
export function touchdownCount(line: number | null) {
  return line != null && line > 0 && Number.isSafeInteger(line * 2) ? Math.ceil(line) : null
}

export function priceMarketName(propType: string, label: string) {
  switch (propType) {
    case 'anytime_td': return 'Touchdowns scored'
    case 'two_plus_td': return '2+ touchdowns'
    case 'three_plus_td': return '3+ touchdowns'
    case 'four_plus_td': return '4+ touchdowns'
    default: return label
  }
}

/** Presentation only: movement compares the same observed line and side. */
export function NflQuote({offer,side,propType,neutralLine=false,showTime=true}:{offer:NflMarketOffer;side:NflQuoteSide;propType?:string;neutralLine?:boolean;showTime?:boolean}) {
  const current=offer.isOpeningOnly?null:offer.current[side], opening=offer.opening?.[side]??(offer.isOpeningOnly?offer.current[side]:null)
  const now=americanImpliedProbability(current??null), before=americanImpliedProbability(opening??null)
  const comparable=offer.line===offer.openingLine&&offer.line!=null
  const movement=comparable&&now!=null&&before!=null?(now-before)*100:null
  const scorer = !neutralLine && propType === 'anytime_td' && offer.type === 'milestone' && side === 'odds'
  const formatLine = (value: number) => {
    if (neutralLine) return 'Line ' + value
    if (scorer) return (touchdownCount(value) ?? value) + '+'
    return offer.type === 'milestone' ? value + '+' : (side === 'under' ? 'U ' : 'O ') + value
  }
  const line = offer.line == null ? '' : formatLine(offer.line)
  const changed = offer.openingLine != null && offer.openingLine !== offer.line
  const openingLine = changed && offer.openingLine != null
    ? neutralLine ? 'line ' + offer.openingLine + ' · ' : formatLine(offer.openingLine) + ' '
    : ''
  const sourceLine = (value: number | null) => scorer && value != null && !Number.isInteger(value) ? 'Sportsbook line ' + value : undefined
  return <span className={styles.quote}>
    <span className={styles.current}><span title={sourceLine(offer.line)}>{line}</span><b><LiveOdds value={current} identity={[offer.vendor,offer.type,offer.line,side].join(':')}>{price(current)}</LiveOdds></b></span>
    <span className={styles.reference}><span title={changed ? sourceLine(offer.openingLine) : undefined} aria-label={offer.openingLine==null?'Opening price; opening line unavailable':undefined}>Open {openingLine}{price(opening)}</span><MarketMovement value={movement}/></span>
    {showTime && !offer.isOpeningOnly && <QuoteObserved at={offer.updatedAt}/>}
  </span>
}
