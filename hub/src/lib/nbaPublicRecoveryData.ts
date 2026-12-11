import 'server-only'
import { createAdminClient } from './supabase/admin'
import { nbaPublicRecovery, type NbaPublicRecovery } from './nbaPublicRecovery'

/** An absent window preserves ordinary checkpoints. Never cache expired opt-ins. */
export async function readNbaPublicRecoveries(ids: number[]): Promise<Map<number, NbaPublicRecovery>> {
  const unique = [...new Set(ids)]
  if (!unique.length) return new Map()
  if (unique.length > 100 || unique.some(id => !Number.isSafeInteger(id) || id <= 0)) throw new Error('Invalid public recovery scope')
  const keys = unique.map(id => `public-recovery:v1:${id}`), now = Date.now()
  const { data, error } = await createAdminClient().from('nba_source_cache').select('key,payload,expires_at').in('key', keys)
    .limit(keys.length).abortSignal(AbortSignal.timeout(5000))
  if (error || !Array.isArray(data)) throw new Error('Public recovery controls unavailable')
  const result = new Map<number, NbaPublicRecovery>()
  for (const row of data) {
    const id = Number(row.key?.slice('public-recovery:v1:'.length)), recovery = nbaPublicRecovery(row.payload, id)
    if (!keys.includes(row.key) || !recovery) throw new Error('Invalid public recovery control')
    if (Date.parse(row.expires_at) > now && Date.parse(recovery.endsAt) > now) result.set(id, recovery)
  }
  return result
}
