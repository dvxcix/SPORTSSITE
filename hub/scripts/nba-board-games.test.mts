import test from 'node:test'
import assert from 'node:assert/strict'
import { readNbaBoardGames } from '../src/lib/nbaBoardGames'
import type { PaintGame } from '../src/lib/nbaPaint'

const games = Array.from({ length: 8 }, (_, index) => ({ id: index + 1 } as PaintGame))

test('NBA slate starts another game as each slot frees, with stable identities and at most three reads', async () => {
  const started: number[] = []
  const gates = games.map(() => Promise.withResolvers<void>())
  const tick = () => new Promise(resolve => setImmediate(resolve))
  let active = 0, peak = 0
  const result = readNbaBoardGames(games, async (game) => {
    started.push(game.id)
    peak = Math.max(peak, ++active)
    await gates[game.id - 1].promise
    active--
    return game.id === 3 ? null : game.id
  })
  assert.deepEqual(started, [1, 2, 3])
  gates[1].resolve()
  await tick()
  assert.deepEqual(started, [1, 2, 3, 4], 'a slow first game should not stall game four')
  gates[3].resolve()
  await tick()
  assert.deepEqual(started, [1, 2, 3, 4, 5])
  for (const gate of gates) gate.resolve()
  assert.deepEqual(await result, [1, 2, null, 4, 5, 6, 7, 8])
  assert.equal(peak, 3)
  assert.equal(active, 0)
})

test('empty schedules do no work and expired slate budgets never publish partial schedules', async () => {
  let calls = 0
  const read = async () => ++calls
  assert.deepEqual(await readNbaBoardGames([], read), [])
  await assert.rejects(() => readNbaBoardGames(games, read, Date.now()), /NBA slate deadline/)
  assert.equal(calls, 0)
})
