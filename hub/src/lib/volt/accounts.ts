import 'server-only'
import { createAdminClient } from '@/lib/supabase/admin'
import { VOLT_OFFERS, type VoltMemberUsage } from './member'
import { VOLT_PAID_CREDITS } from './types'

export async function readVoltAccount(userId: string) {
  const db = createAdminClient()
  const seed = await db.from('volt_accounts').upsert({ user_id: userId }, { onConflict: 'user_id', ignoreDuplicates: true })
  if (seed.error) throw new Error('Your VOLT account is temporarily unavailable.')
  const [account, balance] = await Promise.all([
    db.from('volt_accounts').select('active_spark_id,animated,billing_hold,provider_profile_id,provider_status').eq('user_id', userId).single(),
    db.rpc('volt_member_balance', { p_user: userId }),
  ])
  if (account.error || balance.error || !balance.data) throw new Error('Your VOLT account is temporarily unavailable.')
  const { monthly, extra, available, pending } = balance.data
  // Only consumer allocation leaves this reader. Provider costs/tokens are admin-only.
  const usage: VoltMemberUsage = { status: monthly || extra ? 'active' : VOLT_PAID_CREDITS ? 'inactive' : 'pilot', available, extra, pending, monthly,
    checkoutEnabled: VOLT_PAID_CREDITS && !account.data.billing_hold, offers: VOLT_OFFERS }
  return { account: account.data, usage }
}
