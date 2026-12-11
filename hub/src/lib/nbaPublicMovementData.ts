import 'server-only'
import { createAdminClient } from './supabase/admin'

/** A late-listed game still needs two real observations for share movement.
 * The database derives this one-time follow-up from the durable capture ledger. */
export async function readNbaPublicMovementCheckpoints(ids: number[]): Promise<Map<number, number>> {
  const unique = [...new Set(ids)]
  if (!unique.length) return new Map()
  if (unique.length > 100 || unique.some(id => !Number.isSafeInteger(id) || id <= 0)) throw new Error('Invalid public movement scope')
  const { data, error } = await createAdminClient().rpc('nba_public_movement_checkpoints', { p_game_ids: unique })
    .abortSignal(AbortSignal.timeout(8000))
  if (error || !Array.isArray(data) || data.length !== unique.length) throw new Error('Public movement evidence unavailable')
  const seen = new Set<number>(), result = new Map<number, number>()
  for (const row of data) {
    const target = Date.parse(row.checkpoint_at ?? '')
    if (!unique.includes(row.game_id) || seen.has(row.game_id) || row.checkpoint_at !== null && !Number.isFinite(target)) throw new Error('Invalid public movement evidence')
    seen.add(row.game_id)
    if (row.checkpoint_at !== null && target <= Date.now()) result.set(row.game_id, target)
  }
  return result
}
