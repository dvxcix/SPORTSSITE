import type { PaintGame } from './nbaPaint'

/** Fill an available slot as soon as a game finishes. Keep the existing
 * three-game ceiling and schedule order, including failed game positions. */
export async function readNbaBoardGames<T>(
  games: readonly PaintGame[],
  read: (game: PaintGame) => Promise<T>,
  startBefore = Infinity,
): Promise<T[]> {
  const values: T[] = []
  let next = 0
  async function worker() {
    while (next < games.length && Date.now() < startBefore) {
      const index = next++
      values[index] = await read(games[index])
    }
  }
  await Promise.all(Array.from({ length: Math.min(3, games.length) }, worker))
  if (next !== games.length) throw new Error('NBA slate deadline')
  return values
}
