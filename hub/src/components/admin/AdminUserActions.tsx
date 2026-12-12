'use client'

import { SiteSelect } from '@/components/ui/SiteSelect'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { useFeedback } from '@/components/ui/FeedbackProvider'
import { AdminActionMenu } from './AdminActionMenu'
import { MorphicTooltip } from '@/components/premium/morphic-tooltip'

export function AdminUserActions({ userId, currentType, isVerified, bannedUntil, adminGrantedTier }: {
  userId: string; currentType: string; isVerified: boolean; bannedUntil?: string | null
  adminGrantedTier?: 'basic' | 'advanced' | 'ultimate' | null
}) {
  const [loading, setLoading] = useState(false)
  const router = useRouter()
  const { confirm, notify } = useFeedback()
  const isBanned = !!bannedUntil && new Date(bannedUntil) > new Date()

  // users.UPDATE/DELETE RLS only allows auth.uid() = id — a direct
  // supabase.from('users').update(...) here silently no-ops for any OTHER
  // user with no error surfaced (which is exactly why "Verify" looked like
  // it did nothing). Routes through the service-role admin API instead,
  // same fix "Ban" already needed.
  async function callManage(body: Record<string, unknown>) {
    setLoading(true)
    try {
      const res = await fetch('/api/admin/users/manage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) { notify({ title: 'Action failed', message: data?.error || 'Please try again.', tone: 'error' }); return }
      router.refresh()
    } finally {
      setLoading(false)
    }
  }

  const setType = (type: string) => callManage({ userId, action: 'setType', value: type })
  function setGrantedTier(value: string) {
    if (!value) callManage({ userId, action: 'revokeGrantedTier' })
    else callManage({ userId, action: 'grantTier', value })
  }
  const toggleVerify = () => callManage({ userId, action: 'verify', value: !isVerified })
  const deleteUser = async () => {
    if (!await confirm({ title: 'Permanently delete user?', message: 'This removes the account and cannot be undone.', confirmLabel: 'Delete user', tone: 'error' })) return
    callManage({ userId, action: 'delete' })
  }

  async function toggleBan() {
    setLoading(true)
    // Ban state lives in Supabase Auth (auth.users.banned_until), not a
    // plain public.users column — needs the service-role Admin Auth API,
    // not a table update, so this goes through a server route.
    const res = await fetch('/api/admin/users/ban', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, ban: !isBanned }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) notify({ title: 'Action failed', message: data?.error || 'Please try again.', tone: 'error' })
    router.refresh()
    setLoading(false)
  }

  return (
    <div className="flex items-center gap-2 flex-wrap">
      <MorphicTooltip content="Manually grant a tier — separate from a real Whop purchase, never overwritten by one"><div><SiteSelect value={String(adminGrantedTier ?? '')} onValueChange={nextValue => setGrantedTier(nextValue)} disabled={loading} aria-label="Manual tier grant" className="text-[12px] font-medium px-3 py-2 rounded-lg bg-[var(--surface-2)] text-[var(--text-2)] border border-[var(--border-2)] outline-none" options={[{ value: String(""), label: ("No grant").trim() }, { value: String("basic"), label: ("Grant Basic").trim() }, { value: String("advanced"), label: ("Grant Advanced").trim() }, { value: String("ultimate"), label: ("Grant Ultimate").trim() }]}/></div></MorphicTooltip>
      <AdminActionMenu label="Member actions" disabled={loading} actions={[
        { label: isVerified ? 'Remove verification' : 'Verify member', onSelect: toggleVerify },
        ...(currentType !== 'admin' ? [{ label: 'Make Admin', onSelect: () => setType('admin') }] : []),
        ...(currentType !== 'creator' ? [{ label: 'Make Creator', onSelect: () => setType('creator') }] : []),
        ...(currentType !== 'user' ? [{ label: 'Reset to member', onSelect: () => setType('user') }] : []),
        { label: isBanned ? 'Unban member' : 'Ban member', onSelect: toggleBan, destructive: !isBanned },
        { label: 'Delete user', onSelect: deleteUser, destructive: true },
      ]}/>
    </div>
  )
}
