import type { ReactNode } from 'react'
import { SafeImage } from '@/components/ui/SafeImage'
import { sportLogoUrl } from '@/lib/sportLogos'

/** Pairs with a visible league name, so screen readers hear it once. */
export function LeagueMark({ sport, size = 18, fallback }: { sport: string; size?: number; fallback?: ReactNode }) {
  const logo = sportLogoUrl(sport)
  return logo ? <SafeImage src={logo} alt="" width={size} height={size} style={{ width: size, height: size, flex: 'none', objectFit: 'contain' }} fallback={fallback} /> : fallback ?? null
}
