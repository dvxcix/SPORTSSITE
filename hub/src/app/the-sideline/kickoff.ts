import type { SidelineGame } from './types'
import { easternGameStart } from '@/lib/sportsGameTime'

/** Converts the schedule's Eastern local date/time to an absolute kickoff instant. */
export function nflKickoffAt(game: Pick<SidelineGame, 'gameday' | 'gametime'>): Date | null {
  return easternGameStart(game.gameday, game.gametime)
}

export function sidelinePregameCutoff(game: Pick<SidelineGame, 'gameday' | 'gametime'>, now = new Date()) {
  const kickoff = nflKickoffAt(game)
  return kickoff && kickoff.getTime() <= now.getTime() ? kickoff.toISOString() : null
}
