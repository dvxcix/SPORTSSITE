'use client'

import { useRouter } from 'next/navigation'
import { useAuth } from '@/context/AuthContext'

export function SettingsSectionSelect({ active, items }: { active: string; items: { href: string; label: string }[] }) {
  const router = useRouter()
  const { profile } = useAuth(), options = profile?.account_type === 'admin' ? [...items, { href: '/settings/volt', label: 'VOLT & Sparks' }] : items
  return <label className="ss-settings-section-select"><span className="sr-only">Settings section</span><select aria-label="Settings section" value={active} onChange={event => router.push(event.target.value)}>{options.map(item => <option key={item.href} value={item.href}>{item.label}</option>)}</select></label>
}
