'use client'

import { useState, type ReactNode } from 'react'
import { EMPTY_SIDELINE_ODDS } from '@/lib/nflOddsTypes'
import { initialResearchBook, type ResearchPreferences } from '@/lib/researchPreferences'
import { NflOddsBoard } from './NflOddsBoard'
import { useSidelineMarket } from './useSidelineMarket'
import type { SidelineGame } from './types'
import styles from './sidelineBoard.module.css'

/** Slate quotes need the existing clock watcher, not a loaded matchup lens. */
export function NflOddsBoardWorkspace({ game, preferences, initialBook, children }: {
  game: SidelineGame; preferences: ResearchPreferences; initialBook?: string; children: ReactNode
}) {
  const [market, setMarket] = useState('receiving_yards')
  const [book, setBook] = useState(() => initialResearchBook(initialBook, preferences, 'fanduel'))
  const { oddsBoardPhase } = useSidelineMarket(game.id, EMPTY_SIDELINE_ODDS, null, null, [], undefined, true)
  return <div className={styles.page} data-nfl-workspace="odds-board">
    <NflOddsBoard summary={children} date={game.gameday} phase={oddsBoardPhase} market={market} onMarket={setMarket} vendor={book} onVendor={setBook} />
  </div>
}
