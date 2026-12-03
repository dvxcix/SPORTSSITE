import type { Metadata } from 'next'
import { nbaOddsMode } from '@/lib/nbaOddsMode'
import { NbaAccessFallback } from '@/components/nba/NbaAccessFallback'
import { requirePaintAccess } from '@/lib/paintAccess'
import { getPaintBoard, getPaintSchedule } from '@/lib/nbaPaintData'
import { nbaSeasonDisplayBoard } from '@/lib/nbaSeasonDisplay'
import { PaintBoardClient } from './PaintBoardClient'
import styles from './paint.module.css'
import { readResearchPreferences } from '@/lib/researchPreferencesServer'
import { DEFAULT_RESEARCH_PREFERENCES } from '@/lib/researchPreferences'
import { publicWorkspaceGames, publicWorkspaceScope } from '@/lib/publicWorkspaceScope'

export const dynamic = 'force-dynamic'
export const maxDuration = 120
export const metadata: Metadata = { title: 'The Court • SlipSurge', robots: { index: false, follow: false, nocache: true } }
export default async function PaintPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const gate = await requirePaintAccess()
  if (gate.error) return <NbaAccessFallback status={gate.error.status} />
  const scope = publicWorkspaceScope('nba')
  const preferencesPromise = scope ? Promise.resolve({ preferences: DEFAULT_RESEARCH_PREFERENCES }) : readResearchPreferences(gate.userId)
  const params = await searchParams
  const mode = nbaOddsMode(params.mode)
  const retry=`/the-paint?${new URLSearchParams(Object.entries(params).filter((entry):entry is [string,string]=>typeof entry[1]==='string'))}`
  const data = await (async () => { try {
    const fullSchedule = await getPaintSchedule(typeof params.date === 'string' ? params.date : undefined,true)
    const schedule = scope ? { ...fullSchedule, games: publicWorkspaceGames(fullSchedule.games, 'nba'), days: [scope.date] } : fullSchedule
    const selected = schedule.games.find(g => String(g.id) === params.game) ?? schedule.games[0]
    // A missing saved matchup must not remove the date and game navigation.
    // Historical research stays unavailable; it is never rebuilt from today.
    // The slate Odds Board owns its scoped quote request and phase proof.
    // Do not hold it behind the selected game's full research/statistics load.
    const board = selected && params.view !== 'odds-board' ? await getPaintBoard(selected, mode).then(nbaSeasonDisplayBoard).catch(() => null) : null
    return { schedule, board, selected }
  } catch(error) { console.error('[The Court] page unavailable',{reason:error instanceof Error&&/^NBA /.test(error.message)?error.message.slice(0,180):'NBA source request failed'});return null } })()
  if (!data) return <section className={styles.empty}><span>NBA</span><h1>The Court</h1><p>NBA data is temporarily unavailable.</p><a href={retry}>Try again</a></section>
  // A global tool link can change the query while keeping the same game.
  // Remount for requested research context so its initial view/quote is respected.
  const contextKey = ['mode','view','market','book','books','side','player','panel','line','type','metric'].map(key => typeof params[key] === 'string' ? params[key] : '').join(':')
  const { preferences } = await preferencesPromise
  return <PaintBoardClient key={`${data.selected?.id ?? data.schedule.date}:${contextKey}`} initialPreferences={preferences} initial={data.board} initialMode={mode} games={data.schedule.games} days={data.schedule.days} date={data.schedule.date} scheduleComplete={data.schedule.complete} selectedGameId={data.selected?.id} />
}
