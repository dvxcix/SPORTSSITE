'use client'

import { GameMarketPanel } from '@/components/research/GameMarketPanel'
import { LiveOdds } from '@/components/research/LiveOdds'
import { nbaOdds, type PaintGame, type PaintGameOdds } from '@/lib/nbaPaint'
import type { NbaGameMarket, NbaGameOverview } from '@/lib/nbaGameOverview'
import { nbaTeamColors } from '@/lib/nbaTeamColors'
import { TeamLogo } from './PaintVisuals'
import { PaintGamePrice } from './PaintPrice'

function teamIdentity(label: string) {
  const [primary, secondary] = nbaTeamColors(label)
  return { label, primary, secondary, logo: <TeamLogo abbr={label} size={25}/> }
}

/** The Court's actual presentational card, reused in saved VOLT answers. No polling. */
export function PaintGameMarketCard({ game, quote, overview, market }: { game: PaintGame; quote?: PaintGameOdds; overview: NbaGameOverview | null; market: NbaGameMarket }) {
  return <GameMarketPanel league="NBA" market={market} vendor={quote?.vendor} splits={overview?.splits}
    teams={[teamIdentity(game.visitor_team.abbreviation), teamIdentity(game.home_team.abbreviation)]}
    renderQuote={(side, index) => {
      const field = `${market}_${side}` as Parameters<typeof PaintGamePrice>[0]['field']
      const line = !quote || market === 'moneyline' ? null : market === 'spread' ? quote[index ? 'spread_home_value' : 'spread_away_value'] : quote.total_value
      const current = quote?.[`${field}_odds`]
      return <>
        {line != null && <strong>{market === 'spread' && Number(line) > 0 ? '+' : ''}{line}</strong>}
        {quote?.opening?.[field]
          ? <PaintGamePrice quote={quote} field={field} compact/>
          : <b><LiveOdds identity={[game.id, quote?.vendor, field].join(':')} value={current}>{nbaOdds(current)}</LiveOdds></b>}
      </>
    }}/>
}
