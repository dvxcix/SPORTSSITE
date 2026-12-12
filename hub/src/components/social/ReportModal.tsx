'use client'

import { useMemo, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { X, Flag, CheckCircle2 } from 'lucide-react'
import { REPORT_REASONS } from '@/lib/reportReasons'
import { ModalSurface } from '@/components/ui/ModalSurface'
import { Button } from '@/components/ui/button'

export function ReportModal({ targetType, targetId, onClose }: {
  targetType: 'post' | 'user' | 'comment' | 'blog' | 'event' | 'page'
  targetId: string
  onClose: () => void
}) {
  const supabase = useMemo(() => createClient(), [])
  const [reason, setReason] = useState('')
  const [details, setDetails] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [done, setDone] = useState(false)
  const [error, setError] = useState('')

  async function submit() {
    if (!reason) return
    setSubmitting(true)
    setError('')
    const { data: { user } } = await supabase.auth.getUser()
    const { error: err } = await supabase.from('reports').insert({
      reporter_id: user?.id ?? null,
      target_type: targetType,
      target_id: targetId,
      reason,
      details: details.trim() || null,
      status: 'pending',
    })
    setSubmitting(false)
    // Previously showed "Report submitted" and closed regardless of
    // whether the insert actually succeeded — someone reporting
    // harassment or abuse would have no way of knowing it silently failed.
    if (err) { setError('Could not submit report. Please try again.'); return }
    setDone(true)
    setTimeout(onClose, 1500)
  }

  return (
    <ModalSurface open onClose={onClose} label={done ? 'Report submitted' : 'Report'} labelledBy={done ? undefined : 'report-dialog-title'}
      backdropClassName="bg-[var(--overlay)] backdrop-blur-sm z-[var(--layer-modal)] items-center justify-center p-4"
      panelClassName="max-h-[90dvh] w-full max-w-sm overflow-y-auto rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
        {done ? (
          <div className="text-center py-4">
            <CheckCircle2 className="mx-auto mb-3 text-[var(--accent)]" size={28} aria-hidden="true" />
            <p className="font-bold text-[var(--text-1)]">Report submitted</p>
            <p className="text-xs text-[var(--text-2)] mt-1">Our team will review it</p>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between mb-4">
              <h2 id="report-dialog-title" className="font-semibold text-[var(--text-1)] flex items-center gap-2"><Flag size={16} className="text-[var(--red)]" /> Report</h2>
              <Button type="button" variant="ghost" size="icon" data-modal-autofocus onClick={onClose} aria-label="Close report dialog"><X size={18} aria-hidden="true" /></Button>
            </div>
            <div className="space-y-2 mb-4">
              {REPORT_REASONS.map(r => (
                <label key={r} className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer transition-all ${reason === r ? 'border-[color-mix(in_srgb,var(--red)_40%,transparent)] bg-[color-mix(in_srgb,var(--red)_10%,transparent)]' : 'border-[var(--border)] hover:border-[var(--border-2)]'}`}>
                  <input type="radio" name="reason" value={r} checked={reason === r} onChange={() => setReason(r)} className="accent-red-500" />
                  <span className="text-sm text-[var(--text-2)]">{r}</span>
                </label>
              ))}
            </div>
            <label className="mb-4 grid gap-2 text-xs text-[var(--text-2)]"><span>Additional details (optional)</span><textarea aria-label="Additional report details" value={details} onChange={e => setDetails(e.target.value)} rows={2}
              className="w-full resize-none rounded-[var(--radius-sm)] border border-[var(--border-2)] bg-[var(--surface-2)] px-3 py-3 text-base text-[var(--text-1)] focus-visible:outline-2 focus-visible:outline-[var(--accent)] sm:text-sm" /></label>
            {error && <p role="alert" className="text-xs text-[var(--red)] mb-3">{error}</p>}
            <Button type="button" variant="destructive" onClick={submit} disabled={submitting || !reason} className="w-full">
              {submitting ? 'Submitting…' : 'Submit Report'}
            </Button>
          </>
        )}
    </ModalSurface>
  )
}
