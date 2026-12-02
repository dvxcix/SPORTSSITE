import { Suspense } from 'react'
import type { Metadata } from 'next'
import { createClient } from '@/lib/supabase/server'
import { readResearchPreferences } from '@/lib/researchPreferencesServer'
import { MarketsClient } from './MarketsClient'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = {
  title: 'All markets · SlipSurge',
  robots: { index: false, follow: false },
}
export default async function MarketsPage() {
  const client = await createClient()
  const { data: { user } } = await client.auth.getUser()
  const primaryBook = user ? (await readResearchPreferences(user.id)).preferences.primaryBook : null
  return <Suspense fallback={<p>Loading markets…</p>}><MarketsClient primaryBook={primaryBook}/></Suspense>
}
