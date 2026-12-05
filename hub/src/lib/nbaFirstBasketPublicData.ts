import 'server-only'
import { getNbaBoardPublicCaptures } from './nbaBoardPublicData'
import { nbaFirstBasketPublic } from './nbaFirstBasketPublic'
import { getNbaOddsGame } from './nbaOddsClockData'
import { nbaGameStart, nbaPregameOpen, type NbaOddsMode } from './nbaOddsMode'
import { getPaintRoster } from './nbaPaintData'
import { readNbaPregameResearch } from './nbaPregameResearchData'
import { nbaSharedCache } from './nbaSharedCache'
import type { PaintBoard, PaintGame } from './nbaPaint'

/** Optional public research only. Shared leases bound reads across viewers;
 * no collector runs, and quote responses never await this resource. */
export async function getNbaFirstBasketPublic(game: PaintGame, mode: NbaOddsMode) {
  game = await getNbaOddsGame(game)
  const tip = nbaGameStart(game)
  if (tip == null) throw new Error('Public observation cutoff unavailable')
  const open = nbaPregameOpen(game)
  return (await nbaSharedCache(`first-basket-public:v1:${game.id}:${mode}:${tip}:${open?'open':'closed'}`,30,0,async()=>{
    const [captures, roster] = await Promise.all([
      getNbaBoardPublicCaptures(game,mode),
      open ? getPaintRoster(game).catch(()=>[])
        : readNbaPregameResearch<PaintBoard>(game,'board:v1').then(frame=>frame?.value.players??[]).catch(()=>[]),
    ])
    // Counts/category shares do not require a team assignment. Team shares
    // remain unavailable when the original roster cannot establish the pool.
    if (mode==='pregame' && open && !nbaPregameOpen(game)) throw new Error('Pregame public boundary changed')
    return nbaFirstBasketPublic(captures,roster,game.id,mode,tip)
  },25)).value
}
