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
  pendingCheckout?: {id:string;offerKey:string} | null; billingHold?: boolean; hasMonthlyPlan?: boolean; checkoutEnabled: boolean; offers: VoltOffer[];
}
export function remainingPercent(usage: VoltMemberUsage) {
  const m = usage.monthly
  return m && m.total > 0 ? Math.max(0, Math.min(100, Math.floor(m.remaining * 100 / m.total))) : null
}
export type SparkMood = 'idle' | 'thinking' | 'reading' | 'writing' | 'happy' | 'concerned'
