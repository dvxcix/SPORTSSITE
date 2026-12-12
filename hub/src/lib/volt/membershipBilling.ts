import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { WHOP_PLANS, checkoutApiKeyEnvFor } from '@slipsurge/core/tiers'
import { WHOP_API_URL, whopApiHeaders } from '@/lib/whopApi'
import { resolveRepricedUltimatePlan } from '@/lib/whopRepricedUltimate'
import { VOLT_WHOP_VERSION } from './commerce'
import { eligibleVoltMembershipPlan, verifyMembershipAllowance } from './membershipAllowance'
import { voltWhopIdentity } from './whopIdentity'

// Kept independent of admission and checkout. Changing this never opens VOLT.
export const VOLT_MEMBERSHIP_ALLOWANCE_ENABLED = false
async function provider(path: string, key: string) {
  const response = await fetch(WHOP_API_URL + path, { headers: whopApiHeaders(key, VOLT_WHOP_VERSION), cache: 'no-store', signal: AbortSignal.timeout(10000) })
  if (!response.ok) throw new Error('Membership billing verification unavailable')
  return response.json()
}

/** Called on an owned account read and on its verified membership webhook.
 * No charge, retry, customer-supplied tier or client-supplied receipt. */
export async function syncVoltMembershipAllowance(db: SupabaseClient, userId: string) {
  const account = await db.from('users').select('tier,whop_plan_id,whop_membership_id,whop_user_id').eq('id', userId).maybeSingle()
  if (account.error) throw new Error('Membership lookup unavailable')
  const stored = account.data
  if (!stored || stored.tier !== 'ultimate' || !eligibleVoltMembershipPlan(stored.whop_plan_id ?? '') || !/^mem_[A-Za-z0-9]+$/.test(stored.whop_membership_id ?? '')) return { eligible: false }
  const key = process.env[checkoutApiKeyEnvFor(stored.whop_plan_id)]
  if (!key) throw new Error('Membership billing is not configured')
  const member = await provider('/memberships/' + stored.whop_membership_id, key)
  const variant = voltWhopIdentity(member, 'variant'), accountId = voltWhopIdentity(member, 'account')
  if (!variant || !accountId || member.id !== stored.whop_membership_id) throw new Error('Membership identity unavailable')
  const addon = WHOP_PLANS[stored.whop_plan_id].company === 'addon'
  // Compare to the configured business, never accept a creator/sub-account.
  const knownPlan = await provider('/variants/' + stored.whop_plan_id, key)
  if (knownPlan.id !== stored.whop_plan_id || voltWhopIdentity(knownPlan, 'account') !== accountId
    || voltWhopIdentity(knownPlan, 'product') !== voltWhopIdentity(member, 'product')) throw new Error('Membership business mismatch')
  if (variant !== stored.whop_plan_id) {
    const repriced = await resolveRepricedUltimatePlan({ source: addon ? 'addon' : 'main', planId: variant, membershipId: member.id, stored }, key)
    if (!repriced || repriced.canonicalPlanId !== stored.whop_plan_id) throw new Error('Membership plan mismatch')
  }
  const end = Date.parse(member.current_period_end)
  if (!Number.isFinite(end)) throw new Error('Membership period unavailable')
  if (end <= Date.now() || !['active', 'canceling', 'past_due'].includes(member.status)) return { eligible: false }
  let after: string | undefined
  const cursors = new Set<string>(), deadline = Date.now() + 25000
  let checked = 0
  for (let page = 0; page < 3; page++) {
    const params = new URLSearchParams({ account_id: accountId, membership_id: member.id, first: '25' })
    if (after) params.set('after', after)
    const result = await provider('/payments?' + params, key)
    if (!Array.isArray(result.data) || typeof result.page_info?.has_next_page !== 'boolean') throw new Error('Membership payment history unavailable')
    for (const candidate of result.data) {
      if (Date.now() > deadline) throw new Error('Membership payment check incomplete')
      const paid = Date.parse(candidate?.paid_at)
      if (!/^pay_[A-Za-z0-9]+$/.test(candidate?.id) || candidate.status !== 'paid' || !Number.isFinite(paid)
        || paid < Date.parse(member.current_period_start) || paid >= end) continue
      if (++checked > 6) throw new Error('Membership payment check incomplete')
      const payment = await provider('/payments/' + candidate.id, key)
      if (payment.id !== candidate.id || payment.membership_id !== member.id || voltWhopIdentity(payment, 'account') !== accountId
        || voltWhopIdentity(payment, 'variant') !== variant) throw new Error('Membership payment scope mismatch')
      if (['refunded', 'auto_refunded'].includes(payment.substatus)) {
        const revoked = await db.rpc('volt_revoke_membership_allowance', { p_payment: candidate.id, p_event: 'membership-recovery:' + candidate.id })
        if (revoked.error) throw new Error('Included refund reconciliation unavailable')
        continue
      }
      const receipt = verifyMembershipAllowance({ userId, membershipId: stored.whop_membership_id, accountId,
        canonicalPlanId: stored.whop_plan_id, whopUserId: stored.whop_user_id, membership: member, payment })
      const granted = await db.rpc('volt_sync_membership_allowance', { p_user: userId, p_payment: receipt.paymentId,
        p_membership: receipt.membershipId, p_account: receipt.accountId, p_variant: receipt.variantId,
        p_start: receipt.start, p_end: receipt.end, p_anchor: receipt.anchor, p_renews: receipt.renews })
      if (granted.error) throw new Error('Included usage could not be reconciled')
      return { eligible: true }
    }
    if (!result.page_info.has_next_page) return { eligible: false }
    after = result.page_info.end_cursor
    if (!after || cursors.has(after)) throw new Error('Membership payment cursor unavailable')
    cursors.add(after)
  }
  throw new Error('Membership payment check incomplete')
}

/** Refunds/disputes revoke the included balance only when the original paid
 * receipt is locally known and the provider confirms its canonical state. */
export async function handleVoltMembershipRefund(db: SupabaseClient, eventId: string, type: string | undefined, data: Record<string, unknown>, source: 'main' | 'addon' | 'creator') {
  if (source === 'creator' || !type || !/^(refund|dispute)\./.test(type)) return false
  const paymentId = typeof data.payment_id === 'string' ? data.payment_id : typeof data.payment === 'string' ? data.payment
    : data.payment && typeof data.payment === 'object' ? (data.payment as Record<string, unknown>).id : null
  if (typeof paymentId !== 'string' || !/^pay_[A-Za-z0-9]+$/.test(paymentId)) return false
  const known = await db.from('volt_membership_receipts').select('account_id,variant_id,user_id').eq('payment_id', paymentId).maybeSingle()
  if (known.error) throw new Error('Included payment receipt unavailable')
  if (!known.data) return false
  const key = process.env[source === 'addon' ? 'ADDON_WHOP_KEY' : 'WHOP_API_KEY']
  if (!key) throw new Error('Membership billing is not configured')
  const payment = await provider('/payments/' + paymentId, key)
  if (payment.id !== paymentId || voltWhopIdentity(payment, 'account') !== known.data.account_id || voltWhopIdentity(payment, 'variant') !== known.data.variant_id) throw new Error('Included payment scope mismatch')
  if (['refunded', 'auto_refunded'].includes(payment.substatus)) {
    const result = await db.rpc('volt_revoke_membership_allowance', { p_payment: paymentId, p_event: eventId })
    if (result.error) throw new Error('Included refund reconciliation unavailable')
  } else {
    const result = await db.from('volt_accounts').update({ billing_hold: true }).eq('user_id', known.data.user_id)
    if (result.error) throw new Error('Included payment review unavailable')
  }
  return true
}
