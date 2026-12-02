import palettes from './sportsbookSlipPalettes.json'
import { canonicalSportsbook } from './sportsbooks'

export function normalizeVendor(value: string) {
  return canonicalSportsbook(value)
}

export function sportsbookSlipPalette(value: string | null | undefined): readonly string[] | undefined {
  const key = normalizeVendor(value ?? '')
  return Object.hasOwn(palettes, key) ? palettes[key as keyof typeof palettes] : undefined
}

export function pickSlipBook(pickBook: string | null | undefined, postBook: string | null | undefined) {
  return pickBook?.trim() || postBook?.trim() || null
}

export function darkSportsbookSlipGradient(book: string | null, surface: string): string {
  const palette = sportsbookSlipPalette(book)
  if (!palette) return surface
  const [primary, secondary] = palette
  return `linear-gradient(128deg, ${primary}59 0%, ${secondary}38 67%, ${surface} 100%)`
}
