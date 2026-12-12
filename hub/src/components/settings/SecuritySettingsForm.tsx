'use client'

import { Button as WorkspaceButton } from '@/components/motion/button'

import { SiteInput } from '@/components/ui/SiteInput'

/* eslint-disable @next/next/no-img-element -- The MFA QR code is a transient Supabase data URL, not a page image. */
import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { CheckCircle2, KeyRound, LoaderCircle, LogOut, ShieldCheck, ShieldOff } from 'lucide-react'
import { useFeedback } from '@/components/ui/FeedbackProvider'

type Factor = { id: string; friendly_name?: string; status: string; created_at: string }

export function SecuritySettingsForm() {
  const [supabase] = useState(() => createClient())
  const [factors, setFactors] = useState<Factor[]>([])
  const [enrollment, setEnrollment] = useState<{ id: string; qr: string; secret: string } | null>(null)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const { confirm } = useFeedback()

  async function loadFactors() {
    const { data } = await supabase.auth.mfa.listFactors()
    setFactors((data?.totp ?? []) as Factor[])
  }
  useEffect(() => {
    let active = true
    supabase.auth.mfa.listFactors().then(({ data }) => {
      if (active) setFactors((data?.totp ?? []) as Factor[])
    })
    return () => { active = false }
  }, [supabase.auth.mfa])

  async function beginEnrollment() {
    setBusy('enroll'); setError(''); setMessage('')
    try {
      const { data, error: enrollError } = await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'SlipSurge authenticator' })
      if (enrollError || !data) { setError('Could not start two-factor setup. Try again.'); return }
      setEnrollment({ id: data.id, qr: data.totp.qr_code, secret: data.totp.secret })
    } catch { setError('Could not start two-factor setup. Try again.') }
    finally { setBusy('') }
  }

  async function confirmEnrollment() {
    if (!enrollment || code.length !== 6) return
    setBusy('verify'); setError('')
    try {
      const { error: verifyError } = await supabase.auth.mfa.challengeAndVerify({ factorId: enrollment.id, code })
      if (verifyError) { setError('That code was not accepted. Try the newest code from your authenticator.'); return }
      setEnrollment(null); setCode(''); setMessage('Two-factor authentication is now active.'); await loadFactors()
    } catch { setError('The code could not be verified. Try again.') }
    finally { setBusy('') }
  }

  async function removeFactor(id: string) {
    if (!await confirm({ title: 'Turn off two-factor authentication?', message: 'Your account will no longer require an authenticator code at sign in.', confirmLabel: 'Turn off 2FA', tone: 'warning' })) return
    setBusy(id); setError('')
    try {
      const { error: removeError } = await supabase.auth.mfa.unenroll({ factorId: id })
      if (removeError) { setError('Two-factor authentication could not be removed. Try again.'); return }
      setMessage('Two-factor authentication was removed.'); await loadFactors()
    } catch { setError('Two-factor authentication could not be removed. Try again.') }
    finally { setBusy('') }
  }

  async function signOutOthers() {
    setBusy('others'); setError(''); setMessage('')
    try {
      const { error: signOutError } = await supabase.auth.signOut({ scope: 'others' })
      if (signOutError) { setError('Other sessions could not be signed out. Try again.'); return }
      setMessage('Other sessions have been signed out.')
    } catch { setError('Other sessions could not be signed out. Try again.') }
    finally { setBusy('') }
  }

  const verified = factors.filter(f => f.status === 'verified')
  return <div className="space-y-5">
    {(message || error) && <div role={error ? 'alert' : 'status'} className={`rounded-2xl border px-4 py-3 text-sm ${error ? 'border-[color-mix(in_srgb,var(--red)_25%,transparent)] bg-[color-mix(in_srgb,var(--red)_10%,transparent)] text-[var(--red)]' : 'border-[color-mix(in_srgb,var(--accent)_20%,transparent)] bg-[color-mix(in_srgb,var(--accent)_10%,transparent)] text-[var(--accent)]'}`}>{error || message}</div>}
    <section className="ss-settings-card">
      <div className="flex items-start justify-between gap-4"><div className="flex gap-3"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl border border-[color-mix(in_srgb,var(--accent)_20%,transparent)] bg-[color-mix(in_srgb,var(--accent)_10%,transparent)] text-[var(--accent)]"><ShieldCheck size={20} /></span><div><h2 className="font-semibold text-[var(--text-1)]">Two-factor authentication</h2><p className="mt-1 max-w-xl text-xs leading-5 text-[var(--text-3)]">Protect your account with a time-based code from an authenticator app. This is strongly recommended for creators and required for sensitive admin work.</p></div></div><span className={`rounded-full px-2.5 py-1 text-[12px] font-semibold uppercase ${verified.length ? 'bg-[color-mix(in_srgb,var(--accent)_10%,transparent)] text-[var(--accent)]' : 'bg-[var(--surface-2)] text-[var(--text-3)]'}`}>{verified.length ? 'Active' : 'Off'}</span></div>
      {verified.map(factor => <div key={factor.id} className="mt-4 flex items-center justify-between rounded-2xl border border-[rgba(var(--line-rgb),0.07)] bg-[var(--surface)] p-4"><div><p className="text-sm font-bold text-[var(--text-1)]">{factor.friendly_name || 'Authenticator app'}</p><p className="mt-1 text-[12px] text-[var(--text-3)]">Added {new Date(factor.created_at).toLocaleDateString('en-US', {timeZone:'UTC'})}</p></div><WorkspaceButton variant="plain" type="button" onClick={() => removeFactor(factor.id)} disabled={busy === factor.id} className="inline-flex items-center gap-2 rounded-xl border border-[color-mix(in_srgb,var(--red)_25%,transparent)] px-3 py-2 text-xs font-bold text-[var(--red)] hover:bg-[color-mix(in_srgb,var(--red)_10%,transparent)] disabled:opacity-50"><ShieldOff size={14} />Remove</WorkspaceButton></div>)}
      {!verified.length && !enrollment && <WorkspaceButton variant="plain" type="button" onClick={beginEnrollment} disabled={busy === 'enroll'} className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[var(--accent-fill)] px-4 py-2.5 text-sm font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-fill)] disabled:opacity-50">{busy === 'enroll' ? <LoaderCircle size={15} className="animate-spin" /> : <KeyRound size={15} />}Set up authenticator</WorkspaceButton>}
      {enrollment && <div className="mt-5 grid gap-5 rounded-3xl border border-[color-mix(in_srgb,var(--accent)_20%,transparent)] bg-[var(--overlay)] p-5 md:grid-cols-[180px_1fr]"><div className="rounded-2xl bg-[var(--surface-2)] p-3"><img src={enrollment.qr} alt="Authenticator QR code" className="aspect-square w-full" /></div><div><h3 className="font-semibold text-[var(--text-1)]">Scan, then verify</h3><ol className="mt-2 space-y-2 text-xs leading-5 text-[var(--text-2)]"><li>1. Scan the QR code with your authenticator app.</li><li>2. Enter the current six-digit code below.</li><li>3. Store the manual key somewhere secure in case you need it.</li></ol><code className="mt-3 block break-all rounded-xl bg-[var(--surface)] px-3 py-2 text-[12px] text-[var(--accent)]">{enrollment.secret}</code><div className="mt-3 flex gap-2"><SiteInput value={code} onChange={event => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" aria-label="Six-digit authenticator code" className="min-w-0 flex-1 rounded-xl border border-[rgba(var(--line-rgb),0.1)] bg-[var(--surface)] px-3 py-2 text-center font-semibold tracking-[.25em] text-[var(--text-1)] outline-none focus:border-[color-mix(in_srgb,var(--accent)_40%,transparent)]" /><WorkspaceButton variant="plain" type="button" onClick={confirmEnrollment} disabled={busy === 'verify' || code.length !== 6} className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent-fill)] px-4 py-2 text-xs font-semibold text-[var(--accent-fg)] disabled:opacity-40">{busy === 'verify' ? <LoaderCircle size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}Verify</WorkspaceButton></div></div></div>}
    </section>
    <section className="ss-settings-card"><div className="flex items-start gap-3"><span className="grid h-11 w-11 place-items-center rounded-2xl border border-[rgba(var(--line-rgb),0.08)] bg-[var(--surface)] text-[var(--accent)]"><LogOut size={19} /></span><div className="flex-1"><h2 className="font-semibold text-[var(--text-1)]">Active sessions</h2><p className="mt-1 text-xs leading-5 text-[var(--text-3)]">If you used a shared device or do not recognize a session, sign out every other device. This device stays signed in.</p><WorkspaceButton variant="plain" type="button" onClick={signOutOthers} disabled={busy === 'others'} className="mt-3 inline-flex items-center gap-2 rounded-xl border border-[rgba(var(--line-rgb),0.1)] px-4 py-2.5 text-xs font-semibold text-[var(--text-1)] hover:border-[color-mix(in_srgb,var(--accent)_25%,transparent)] hover:text-[var(--text-1)] disabled:opacity-50">{busy === 'others' && <LoaderCircle size={14} className="animate-spin" />}Sign out other devices</WorkspaceButton></div></div></section>
  </div>
}
