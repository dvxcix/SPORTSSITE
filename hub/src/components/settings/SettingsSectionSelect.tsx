'use client'

import { SiteSelect } from '@/components/ui/SiteSelect'

import { useRouter } from 'next/navigation'
import { useAuth } from '@/context/AuthContext'

export function SettingsSectionSelect({ active, items }: { active: string; items: { href: string; label: string }[] }) {
  const router = useRouter()
  const { profile } = useAuth(), options = profile?.account_type === 'admin' ? [...items, { href: '/settings/volt', label: 'VOLT & Sparks' }] : items
  return <label className="ss-settings-section-select"><span className="sr-only">Settings section</span><SiteSelect aria-label="Settings section" value={String(active)} onValueChange={nextValue => router.push(nextValue)} options={[...(options.map(item => ({ value: String(item.href), label: (String(item.label)).trim() })))]}/></label>
}
