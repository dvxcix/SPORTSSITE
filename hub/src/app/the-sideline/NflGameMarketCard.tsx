'use client'
import Image from 'next/image'
import { GameMarketPanel } from '@/components/research/GameMarketPanel'
import { LiveOdds } from '@/components/research/LiveOdds'
import type { NflGameLineBook } from '@/lib/nflOddsTypes'
import type { NflGameOverview, NflGameMarket } from '@/lib/nflGameOverview'
import type { SidelineGame } from './types'

const odds = (value: number | null | undefined) => value == null || !Number.isFinite(value) || value === 0 ? '—' : value > 0 ? `+${value}` : String(value)
export function nflSummaryPrice(line: Omit<NflGameLineBook, 'vendor' | 'opening' | 'updatedAt'> | null | undefined, market: NflGameMarket, first: boolean) {
  const value = market === 'moneyline' ? first ? line?.moneylineAway : line?.moneylineHome : market === 'spread' ? first ? line?.spreadAwayOdds : line?.spreadHomeOdds : first ? line?.totalOverOdds : line?.totalUnderOdds
  const threshold = market === 'spread' ? first ? line?.spreadAway : line?.spreadHome : market === 'total' ? line?.total : null
  return { rawOdds: value && Number.isFinite(value) ? value : null, odds: odds(value), threshold: threshold == null ? '—' : market === 'spread' && threshold > 0 ? `+${threshold}` : String(threshold) }
}

function teamIdentity(team: SidelineGame['away']) {
  return {
    label: team.abbr,
    primary: team.color,
    secondary: team.color2,
    logo: team.logo && <Image src={team.logo} alt="" width={25} height={25} unoptimized/>,
  }
}

/** The Sideline's actual presentational card, reused in saved VOLT answers. No polling. */
export function NflGameMarketCard({ game, quote, overview, market }: { game: SidelineGame; quote?: NflGameLineBook; overview: NflGameOverview | null; market: NflGameMarket }) {
  return <GameMarketPanel league="NFL" market={market} vendor={quote?.vendor} splits={overview?.splits}
    teams={[teamIdentity(game.away), teamIdentity(game.home)]}
    renderQuote={(side, index) => {
      const current = nflSummaryPrice(quote, market, index === 0)
      const opening = nflSummaryPrice(quote?.opening, market, index === 0)
      const identity = [game.id, quote?.vendor, market, side].join(':')
      return <>
        {market !== 'moneyline' && <strong>{current.threshold}</strong>}
        <b><LiveOdds value={current.rawOdds} identity={identity}>{current.odds}</LiveOdds></b>
        <small>Open {market === 'moneyline' ? opening.odds : `${opening.threshold} ${opening.odds}`}</small>
      </>
    }}/>
}
