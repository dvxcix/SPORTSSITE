import 'server-only'
import { createAdminClient } from '@/lib/supabase/admin'
import { voltCustomerId } from './identity'

/** Creation is not idempotent at Anthropic. Claim ONCE, persist the returned ID,
 * and quarantine unknown outcomes rather than retry/create duplicate customers. */
export async function registerVoltProviderProfile(userId: string, fetcher: typeof fetch = fetch) {
  const db = createAdminClient(), key = process.env.ANTHROPIC_PROFILES_API_KEY ?? process.env.ANTHROPIC_API_KEY
  if (!key) throw new Error('Provider registration is not configured.')
  const account = await db.from('volt_accounts').select('provider_profile_id,provider_status').eq('user_id', userId).single()
  if (account.error) throw new Error('VOLT account unavailable.')
  if (account.data.provider_profile_id) return account.data.provider_profile_id as string
  if (account.data.provider_status !== 'pending') throw new Error('Provider registration needs review before retrying.')
  const claim = await db.from('volt_accounts').update({ provider_status: 'creating', provider_claimed_at: new Date().toISOString() }).eq('user_id', userId).eq('provider_status', 'pending').select('user_id').maybeSingle()
  if (claim.error || !claim.data) throw new Error('Provider registration is already in progress.')
  try {
    const response = await fetcher('https://api.anthropic.com/v1/user_profiles', { method: 'POST', headers: { Authorization: `Bearer ${key}`, 'anthropic-version': '2026-10-21', 'Content-Type': 'application/json' }, body: JSON.stringify({ access_type: 'application', external_user_details: { reference_id: voltCustomerId(userId) }, metadata: { application: 'slipsurge-volt' } }), signal: AbortSignal.timeout(15000) })
    if (!response.ok) throw new Error(response.status === 401 || response.status === 403 ? 'Provider registration requires a developer credential.' : 'Provider registration could not be confirmed.')
    const value = await response.json()
    if (!/^uprof_[A-Za-z0-9]+$/.test(value?.id)) throw new Error('Provider registration could not be confirmed.')
    const saved = await db.from('volt_accounts').update({ provider_profile_id: value.id, provider_status: 'ready' }).eq('user_id', userId).eq('provider_status', 'creating')
    if (saved.error) throw new Error('Provider account storage needs review.')
    return value.id as string
  } catch (error) {
    await db.from('volt_accounts').update({ provider_status: 'review' }).eq('user_id', userId).eq('provider_status', 'creating')
    throw error
  }
}
