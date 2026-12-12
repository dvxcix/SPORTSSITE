'use client'

import { Button as WorkspaceButton } from '@/components/motion/button'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

export function CancelMembershipButton() {
  const router = useRouter()
  const [confirming, setConfirming] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleConfirm() {
    setSubmitting(true)
    setError(null)
    try {
      const res = await fetch('/api/whop/cancel-membership', { method: 'POST' })
      if (!res.ok) {
        setError('Your subscription could not be canceled. Please try again.')
        setSubmitting(false)
        return
      }
      router.refresh()
    } catch {
      setError('Could not reach the server — please try again.')
      setSubmitting(false)
    }
  }

  if (confirming) {
    return (
      <div>
        <p className="text-sm text-[var(--text-1)] mb-3">
          Cancel your subscription? Trial access may end immediately.
        </p>
        {error && <p className="text-xs text-[var(--red)] mb-3">{error}</p>}
        <div className="flex gap-2">
          <WorkspaceButton variant="plain"
            type="button"
            onClick={handleConfirm}
            disabled={submitting}
            className="bg-[var(--red-fill)] hover:bg-[var(--red-fill)] disabled:opacity-60 text-[var(--on-status)] font-bold px-4 py-2 rounded-xl text-sm transition-colors"
          >
            {submitting ? 'Cancelling…' : 'Yes, cancel'}
          </WorkspaceButton>
          <WorkspaceButton variant="plain"
            type="button"
            onClick={() => { setConfirming(false); setError(null) }}
            disabled={submitting}
            className="border border-[var(--border-2)] text-[var(--text-1)] hover:bg-[var(--surface-2)] disabled:opacity-60 font-bold px-4 py-2 rounded-xl text-sm transition-colors"
          >
            Never mind
          </WorkspaceButton>
        </div>
      </div>
    )
  }

  return (
    <WorkspaceButton variant="plain"
      type="button"
      onClick={() => setConfirming(true)}
      className="border border-[var(--border-2)] text-[var(--text-1)] hover:bg-[var(--surface-2)] font-bold px-4 py-2 rounded-xl text-sm transition-colors"
    >
      Cancel subscription
    </WorkspaceButton>
  )
}
