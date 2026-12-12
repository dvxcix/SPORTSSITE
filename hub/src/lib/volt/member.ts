export type VoltOffer = { key: string; name: string; kind: 'monthly' | 'topup'; credits: number; priceCents: number; discount?: number }
// Draft commercial configuration. Catalog/checkout must be enabled server-side
// after its Whop variant and fulfillment have been verified.
export const VOLT_OFFERS: VoltOffer[] = [
  { key: 'plus-v1', name: 'VOLT Plus', kind: 'monthly', credits: 2500, priceCents: 1200, discount: 20 },
  { key: 'pro-v1', name: 'VOLT Pro', kind: 'monthly', credits: 6000, priceCents: 2400, discount: 33 },
  { key: 'topup-1000-v1', name: '1,000 credits', kind: 'topup', credits: 1000, priceCents: 600 },
]
export type VoltMemberUsage = {
  status: 'pilot' | 'active' | 'inactive'; available: number; extra: number; pending?: number;
  monthly: { total: number; remaining: number; endsAt: string; renews: boolean; name: string } | null;
  included?: { total: number; remaining: number; endsAt: string; renews: boolean; retailCents: number } | null;
  includedPending?: boolean;
  pendingCheckout?: {id:string;offerKey:string} | null; billingHold?: boolean; hasMonthlyPlan?: boolean; checkoutEnabled: boolean; offers: VoltOffer[];
}
export function remainingPercent(usage: VoltMemberUsage) {
  const total = (usage.monthly?.total ?? 0) + (usage.included?.total ?? 0)
  const remaining = (usage.monthly?.remaining ?? 0) + (usage.included?.remaining ?? 0)
  return total > 0 ? Math.max(0, Math.min(100, Math.floor(remaining * 100 / total))) : null
}
export type SparkMood = 'idle' | 'thinking' | 'reading' | 'writing' | 'happy' | 'concerned'
