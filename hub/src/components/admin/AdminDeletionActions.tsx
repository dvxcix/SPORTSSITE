'use client'

import { Pressable } from '@/components/ui/Pressable'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { useFeedback } from '@/components/ui/FeedbackProvider'

export function AdminDeletionActions({ requestId, status }: { requestId: string; status: string }) {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const { notify, prompt } = useFeedback()
  if (!['pending', 'reviewing', 'blocked'].includes(status)) return null

  async function update(nextStatus: 'reviewing' | 'blocked' | 'scheduled' | 'canceled') {
    const note = await prompt({
      title: nextStatus === 'blocked' ? 'Block deletion request' : 'Update deletion request',
      label: 'Internal note',
      message: 'Add context for the admin audit trail. This is not shown to the member.',
      placeholder: nextStatus === 'blocked' ? 'Why is this request blocked?' : 'Optional resolution note',
      multiline: true,
    })
    if (note === null) return
    let scheduledFor: string | undefined
    if (nextStatus === 'scheduled') {
      const value = await prompt({
        title: 'Schedule account deletion',
        label: 'Deletion date and time',
        message: 'Choose the exact date and time for the scheduled deletion.',
        type: 'datetime-local',
        confirmLabel: 'Schedule deletion',
      })
      if (!value) return
      scheduledFor = value
    }
    setLoading(true)
    const response = await fetch(`/api/admin/account-deletions/${requestId}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: nextStatus, note, scheduledFor }) })
    const body = await response.json().catch(() => ({}))
    setLoading(false)
    if (!response.ok) { notify({ title: 'Request not updated', message: body.error || 'Please try again.', tone: 'error' }); return }
    router.refresh()
  }

  return <div className="flex flex-wrap gap-2">
    {status === 'pending' ? <Pressable disabled={loading} onClick={() => update('reviewing')} className="rounded-lg border border-cyan-400/30 px-3 py-1.5 text-xs font-bold text-cyan-300 hover:bg-cyan-400/10 disabled:opacity-40">Review</Pressable> : null}
    <Pressable disabled={loading} onClick={() => update('blocked')} className="rounded-lg border border-[color-mix(in_srgb,var(--gold)_30%,transparent)] px-3 py-1.5 text-xs font-bold text-[var(--gold)] hover:bg-[color-mix(in_srgb,var(--gold)_10%,transparent)] disabled:opacity-40">Block</Pressable>
    <Pressable disabled={loading} onClick={() => update('scheduled')} className="rounded-lg border border-[color-mix(in_srgb,var(--red)_30%,transparent)] px-3 py-1.5 text-xs font-bold text-[var(--red)] hover:bg-[color-mix(in_srgb,var(--red)_10%,transparent)] disabled:opacity-40">Schedule</Pressable>
    <Pressable disabled={loading} onClick={() => update('canceled')} className="rounded-lg border border-[var(--border-2)] px-3 py-1.5 text-xs font-bold text-[var(--text-2)] hover:text-[var(--text-1)] disabled:opacity-40">Cancel</Pressable>
  </div>
}
