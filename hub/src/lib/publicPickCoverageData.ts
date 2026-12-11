import 'server-only'
import { createAdminClient } from './supabase/admin'
import { publicPickCoverage, nbaPublicMovementCoverage, type PublicPickHealthRow } from './publicPickCoverage'
import { readNbaPublicRecoveries } from './nbaPublicRecoveryData'
import { nbaPublicRecoveryCoverage } from './nbaPublicRecovery'
import { readNbaPublicMovementCheckpoints } from './nbaPublicMovementData'

export async function readPublicPickCoverage() {
  const { data, error } = await createAdminClient().rpc('read_public_pick_capture_health').abortSignal(AbortSignal.timeout(12_000))
  if (error || !Array.isArray(data)) throw new Error('Public capture health unavailable')
  const coverage = publicPickCoverage(data as PublicPickHealthRow[])
  const ids = coverage.filter(row => row.sport === 'nba').map(row => Number(row.gameId))
  const [recoveries, movement] = await Promise.all([readNbaPublicRecoveries(ids), readNbaPublicMovementCheckpoints(ids)])
  return coverage.map(row => nbaPublicRecoveryCoverage(nbaPublicMovementCoverage(row, movement.get(Number(row.gameId))), recoveries.get(Number(row.gameId))))
}

export async function readNbaPublicEvidence(ids: number[]) {
  if (!ids.length) return new Map<number,string | null>()
  if (ids.length > 100 || ids.some(id => !Number.isSafeInteger(id) || id <= 0)) throw new Error('Invalid NBA capture scope')
  const { data, error } = await createAdminClient().rpc('nba_public_capture_evidence', { p_game_ids: ids }).abortSignal(AbortSignal.timeout(8_000))
  if (error || !Array.isArray(data) || data.length > ids.length) throw new Error('NBA public capture evidence unavailable')
  const result = new Map<number,string | null>()
  for (const row of data) {
    if (!ids.includes(row.game_id) || result.has(row.game_id) || row.captured_at !== null && !Number.isFinite(Date.parse(row.captured_at))) throw new Error('Invalid NBA public capture evidence')
    result.set(row.game_id, row.captured_at)
  }
  if (result.size !== ids.length) throw new Error('NBA public capture evidence incomplete')
  return result
}
