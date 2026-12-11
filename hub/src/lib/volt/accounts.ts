import 'server-only'
import { createAdminClient } from '@/lib/supabase/admin'
import { VOLT_OFFERS, type VoltMemberUsage } from './member'
import { VOLT_PAID_CREDITS } from './types'
import { VOLT_MEMBERSHIP_ALLOWANCE_ENABLED, syncVoltMembershipAllowance } from './membershipBilling'

export async function readVoltAccount(userId: string) {
  const db = createAdminClient()
  const seed = await db.from('volt_accounts').upsert({ user_id: userId }, { onConflict: 'user_id', ignoreDuplicates: true })
  if (seed.error) throw new Error('Your VOLT account is temporarily unavailable.')
  let includedPending = false
  if (VOLT_MEMBERSHIP_ALLOWANCE_ENABLED) {
    try { await syncVoltMembershipAllowance(db, userId) } catch { includedPending = true }
  }
  const [account, balance, plan, checkout] = await Promise.all([
    db.from('volt_accounts').select('active_spark_id,animated,billing_hold,provider_profile_id,provider_status').eq('user_id', userId).single(),
    db.rpc('volt_member_balance', { p_user: userId }),
    db.from('volt_purchases').select('membership_id').eq('user_id',userId).in('offer_key',VOLT_OFFERS.filter(offer=>offer.kind==='monthly').map(offer=>offer.key)).not('membership_id','is',null).limit(1).maybeSingle(),
    db.from('volt_checkout_sessions').select('id,offer_key,volt_purchases(payment_id)').eq('user_id',userId).in('state',['creating','ready']).is('volt_purchases',null).order('created_at',{ascending:false}).limit(1).maybeSingle(),
  ])
  if (account.error || balance.error || plan.error || checkout.error || !balance.data) throw new Error('Your VOLT account is temporarily unavailable.')
  const { monthly, included, extra, available, pending } = balance.data
  // Only consumer allocation leaves this reader. Provider costs/tokens are admin-only.
  const usage: VoltMemberUsage = { status: monthly || included || extra ? 'active' : VOLT_PAID_CREDITS ? 'inactive' : 'pilot', available, extra, pending, monthly, included,
    includedPending,pendingCheckout:checkout.data?{id:checkout.data.id,offerKey:checkout.data.offer_key}:null,billingHold:account.data.billing_hold,hasMonthlyPlan:!!plan.data,checkoutEnabled: VOLT_PAID_CREDITS && !account.data.billing_hold, offers: VOLT_OFFERS }
  return { account: account.data, usage }
}
