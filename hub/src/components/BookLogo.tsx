'use client'
import React, { useState } from 'react'
import { SafeImage } from '@/components/ui/SafeImage'
import { normalizeVendor } from '@/lib/sportsbookSlip'
import { SPORTSBOOKS, sportsbookName } from '@/lib/sportsbooks'

export { normalizeVendor } from '@/lib/sportsbookSlip'

// Vendor key → display info. Logos are served from our own /public/sportsbooks
// (copied from mlb-party's asset set) — remote sportsbook favicons are
// unreliable to hotlink (many block cross-origin fetches or 404 silently).
const BOOKS: Record<string, { favicon: string; initials: string; bg: string; color: string }> = Object.fromEntries(SPORTSBOOKS.map(book => [book.key, { favicon: book.logo, initials: book.label.split(/[^a-z0-9]+/i).map(word=>word[0]).join('').slice(0,3).toUpperCase(), bg:'var(--surface-2)', color:'var(--text-2)' }]))

export const bookName = sportsbookName

export function BookLogo({ vendor, size = 16 }: { vendor: string; size?: number }) {
  const [failedVendor, setFailedVendor] = useState<string | null>(null)
  const key = normalizeVendor(vendor)
  const book = BOOKS[key]

  if (!book) {
    return (
      <span style={{
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
        width: size, height: size, borderRadius: 3,
        background: 'var(--surface-2)', fontSize: size * 0.45,
        fontWeight: 700, color: 'var(--text-3)', fontFamily: 'monospace',
        flexShrink: 0, verticalAlign: 'middle',
      }}>
        {vendor.slice(0, 2).toUpperCase()}
      </span>
    )
  }

  if (failedVendor !== key) {
    return (
      <SafeImage
        src={book.favicon}
        alt={`${bookName(vendor)} logo`}
        onError={() => setFailedVendor(key)}
        style={{ width: size, height: size, objectFit: 'contain', flexShrink: 0, verticalAlign: 'middle', borderRadius: 2 }}
      />
    )
  }

  // Keep a compact, readable fallback if a local logo cannot load.
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
      width: size, height: size, borderRadius: 3,
      background: book.bg, fontSize: size * 0.38, lineHeight: 1,
      fontWeight: 700, color: book.color, fontFamily: 'monospace',
      flexShrink: 0, verticalAlign: 'middle', letterSpacing: '-0.02em',
    }}>
      {book.initials}
    </span>
  )
}
