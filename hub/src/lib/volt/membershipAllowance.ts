import { WHOP_PLANS } from '@slipsurge/core/tiers'
import { moneyCents } from './payment'
import { voltWhopIdentity } from './whopIdentity'

export const VOLT_INCLUDED_RETAIL_CENTS = 1000
// Round up the fractional credit in $10 / ($6 per 1,000 credits).
export const VOLT_INCLUDED_CREDITS = 1667
export type MembershipAllowanceReceipt = {
  userId: string; paymentId: string; membershipId: string; accountId: string;
  variantId: string; start: string; end: string; anchor: string; renews: boolean;
}
const instant = (value: unknown) => typeof value === 'string' ? Date.parse(value) : NaN

/** Ultimate means a verified paid SlipSurge membership, never an editable
 * profile tier, free Discord access, trial, or a creator's subscription. */
export function eligibleVoltMembershipPlan(planId: string) {
  return WHOP_PLANS[planId]?.tier === 'ultimate'
}

export function verifyMembershipAllowance(input: {
  userId: string; membershipId: string; accountId: string; canonicalPlanId: string;
  whopUserId?: string | null; membership: Record<string, unknown>;
  payment: Record<string, unknown>; now?: number;
}): MembershipAllowanceReceipt {
  const { membership: m, payment: p, now = Date.now() } = input
  if (!eligibleVoltMembershipPlan(input.canonicalPlanId)) throw new Error('Membership is not eligible')
  const variant = voltWhopIdentity(m, 'variant')
  if (m.id !== input.membershipId || voltWhopIdentity(m, 'account') !== input.accountId
    || !variant || p.membership_id !== m.id || voltWhopIdentity(p, 'account') !== input.accountId
    || voltWhopIdentity(p, 'variant') !== variant || voltWhopIdentity(p, 'product') !== voltWhopIdentity(m, 'product')
    || !voltWhopIdentity(m, 'product')) throw new Error('Membership payment scope mismatch')
  if (input.whopUserId && [m.user_id, typeof m.user === 'object' && m.user ? (m.user as Record<string, unknown>).id : m.user]
    .filter(v => v != null).some(v => v !== input.whopUserId)) throw new Error('Membership owner mismatch')
  if (!/^pay_[A-Za-z0-9]+$/.test(String(p.id)) || p.status !== 'paid' || p.substatus !== 'succeeded'
    || p.currency !== 'usd' || (moneyCents(p.total) ?? 0) <= 0
    || !['subscription_create', 'subscription_cycle', 'subscription'].includes(String(p.billing_reason))) throw new Error('Membership payment is not fully paid')
  if (!['active', 'canceling', 'past_due'].includes(String(m.status))) throw new Error('Membership is not paid through')
  const start = instant(m.current_period_start), end = instant(m.current_period_end), paid = instant(p.paid_at), anchor = instant(m.created_at)
  if (![start, end, paid, anchor].every(Number.isFinite) || start > now || end <= now || end <= start
    || paid < start || paid >= end || paid > now + 60000 || anchor > paid + 60000) throw new Error('Paid membership period unavailable')
  const meta = p.metadata && typeof p.metadata === 'object' ? p.metadata as Record<string, unknown> : {}
  if (meta.internal_user_id != null && meta.internal_user_id !== input.userId) throw new Error('Membership identity conflict')
  const lines = p.line_items
  if (!Array.isArray(lines) || lines.length !== 1 || lines[0]?.variant_id !== variant || lines[0]?.quantity !== 1) throw new Error('Membership quantity mismatch')
  return { userId: input.userId, paymentId: String(p.id), membershipId: String(m.id), accountId: input.accountId,
    variantId: variant, start: new Date(start).toISOString(), end: new Date(end).toISOString(),
    anchor: new Date(anchor).toISOString(), renews: m.status === 'active' && m.cancel_at_period_end === false }
}
