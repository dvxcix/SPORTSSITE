'use client'

import { useEffect, useState } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { SiteInput } from '@/components/ui/SiteInput'
import { Button } from '@/components/ui/button'
import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { MailCheck, UserRoundX } from 'lucide-react'
import { sportLogoUrl } from '@/lib/sportLogos'
import Image from 'next/image'
import { DiscordLogo } from '@/components/brand/DiscordLogo'
import { SafeImage } from '@/components/ui/SafeImage'
import { AuthAlert, AuthBrand, AuthDivider, AuthExperience, AuthField, AuthHeading, AuthSubmit, ProviderButton, authExperienceStyles as auth } from '@/components/auth/AuthExperience'
import { normalizeRegistrationEmail, registrationErrorMessage } from '@/lib/authRegistration'
import { MLB_HIBERNATING } from '@/lib/mlbOffseason'

const SPORTS = [...(!MLB_HIBERNATING ? ['MLB'] : []), 'NFL', 'NBA', 'NHL', 'MMA', 'Soccer', 'Tennis', 'Golf']

export default function RegisterPage() {
  const reduce = useReducedMotion()
  const [step, setStep] = useState<'account' | 'profile'>('account')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [username, setUsername] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [sports, setSports] = useState<string[]>(['NFL'])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [confirmationSent, setConfirmationSent] = useState(false)
  // null = still checking. This is the friendly UX layer for the common
  // case (someone using the real form) — the actual enforcement (blocking
  // signups even via a direct API call) lives in a database trigger, since
  // a client-side check alone can't stop that.
  const [registrationOpen, setRegistrationOpen] = useState<boolean | null>(null)
  const router = useRouter()

  // Same providers/handling as the login page — OAuth signup and sign-in are
  // the same Supabase call, so these buttons work for brand-new accounts too.
  function oauthHandler(provider: 'discord' | 'x') {
    return async () => {
      if (navigator.userAgent.includes('SlipSurgeDesktop/')) {
        const desktopState = crypto.randomUUID()
        localStorage.setItem('slipsurge_desktop_oauth_state', desktopState)
        router.push(`/auth/desktop/start?provider=${provider}&next=${encodeURIComponent('/onboarding')}&state=${encodeURIComponent(desktopState)}`)
        return
      }
      try {
        const supabase = createClient()
        const { error: oauthError } = await supabase.auth.signInWithOAuth({
          provider,
          options: { redirectTo: `${location.origin}/auth/callback?next=/onboarding` },
        })
        if (oauthError) setError('Could not start sign-up. Try again.')
      } catch {
        setError('Could not start sign-up. Try again.')
      }
    }
  }
  const handleDiscord = oauthHandler('discord')
  // Supabase's modern provider slot for X is 'x' (OAuth 2.0) — see login
  // page's comment on this same fix.
  const handleX = oauthHandler('x')
  function handleWhop() {
    if (navigator.userAgent.includes('SlipSurgeDesktop/')) {
      const desktopState = crypto.randomUUID()
      localStorage.setItem('slipsurge_desktop_oauth_state', desktopState)
      router.push(`/auth/desktop/start?provider=whop&next=${encodeURIComponent('/onboarding')}&state=${encodeURIComponent(desktopState)}`)
      return
    }
    router.push(`/auth/whop/login?next=${encodeURIComponent('/onboarding')}`)
  }

  useEffect(() => {
    let cancelled = false
    createClient().from('site_settings').select('value').eq('key', 'allow_registration').maybeSingle()
      .then(({ data }) => { if (!cancelled) setRegistrationOpen(data?.value !== 'false') })
    return () => { cancelled = true }
  }, [])

  function toggleSport(s: string) {
    setSports(prev => prev.includes(s) ? prev.filter(x => x !== s) : [...prev, s])
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault()
    if (step === 'account') { setStep('profile'); return }
    if (username.length < 2 || username.length > 30 || !/^[a-z0-9._]+$/.test(username)) { setError('Use 2–30 letters, numbers, periods, or underscores for your username.'); return }
    const normalizedEmail = normalizeRegistrationEmail(email)
    const normalizedUsername = username.trim().toLowerCase()
    setLoading(true)
    setError('')
    try {
      const supabase = createClient()
    // Without emailRedirectTo, Supabase falls back to the project's Site
    // URL for the confirmation link — worth double-checking that's set to
    // https://www.slipsurge.com (not a leftover localhost) in the Supabase
    // dashboard under Authentication > URL Configuration, since this can
    // only steer the redirect target, not fix a Site URL/allowed-redirects
    // misconfiguration on Supabase's side.
    const { data: usernameOwner, error: usernameLookupError } = await supabase
      .from('users')
      .select('id')
      .eq('username', normalizedUsername)
      .limit(1)
      .maybeSingle()
    if (usernameLookupError) console.error('[register] username availability check failed', { code: usernameLookupError.code })
    if (usernameOwner) { setError('That username is already taken. Choose another one.'); return }

    const { data, error: signUpError } = await supabase.auth.signUp({
      email: normalizedEmail, password,
      options: {
        emailRedirectTo: `${location.origin}/auth/callback?next=/onboarding`,
        // Also stashed in user metadata (readable with no session, unlike the
        // profile upsert below) so /auth/callback can pull the real chosen
        // values once confirmation completes, instead of falling back to a
        // generic email-derived username/display name.
        data: { username: normalizedUsername, display_name: displayName.trim() || normalizedUsername, sport_preferences: sports },
      },
    })
    if (signUpError) { setError(registrationErrorMessage(signUpError)); return }
    if (data.user && data.session) {
      // The server derives all profile fields from the authenticated Auth
      // user and signup metadata. Browser sessions never receive INSERT
      // access to the users table.
      const response = await fetch('/api/account/bootstrap', { method: 'POST' })
      if (!response.ok) { setError('Your account was created, but setup could not finish. Sign in to continue.'); return }
    }
    if (data.session) {
      // Email confirmation is off (or already auto-confirmed) — real
      // session already exists, safe to go straight in.
      router.push('/onboarding')
    } else {
      // Confirmation required — no session yet, so navigating anywhere
      // gated would just bounce straight back to login. Tell them to check
      // their email instead of pretending signup finished.
      setConfirmationSent(true)
    }
    } catch {
      setError('Sign-up is unavailable. Check your connection and try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthExperience panelWidth="compact" aside={
      <>
        <AuthBrand />
        <h2 className={auth.asideTitle}>Share picks.<br /><span>Track your record.</span></h2>
        <p className={auth.asideCopy}>Follow sports and members, share picks, and see your record as picks are graded.</p>
        <div className={auth.stats}>
            {[['Graded', 'Pick records'], ['Live', 'Odds & line moves'], ['$0', 'Free to join']].map(([val, lbl]) => (
              <div key={lbl} className={auth.stat}>
                <strong>{val}</strong>
                <span>{lbl}</span>
              </div>
            ))}
        </div>
      </>
    }>

        {registrationOpen === false ? (
          <div className={auth.statusState}>
            <div className={auth.statusIcon}><UserRoundX size={32} aria-hidden="true" /></div>
            <h1>Registration is closed</h1>
            <p>
              New accounts aren&apos;t open right now. Check back soon, or sign in if you already have one.
            </p>
            <Link href="/auth/login">Back to sign in</Link>
          </div>
        ) : confirmationSent ? (
          <div className={auth.statusState}>
            <div className={auth.statusIcon}><MailCheck size={32} aria-hidden="true" /></div>
            <h1>Check your email</h1>
            <p>
              We sent a confirmation link to <strong>{email}</strong>. Click it to activate your account, then sign in.
            </p>
            <Link href="/auth/login">Back to sign in</Link>
          </div>
        ) : (
        <>
        {/* Progress */}
        <div
          className={auth.progress}
          role="progressbar"
          aria-label={`Registration step ${step === 'account' ? 1 : 2} of 2`}
          aria-valuemin={1}
          aria-valuemax={2}
          aria-valuenow={step === 'account' ? 1 : 2}
        >
          {(['account', 'profile'] as const).map((s, i) => (
            <div key={s} className={i === 0 || step === 'profile' ? auth.progressActive : ''} />
          ))}
        </div>

        <AuthHeading title={step === 'account' ? 'Create account' : 'Set up your profile'} description={step === 'account' ? 'Share picks and follow the games' : 'Choose how you appear across SlipSurge'} />

        {step === 'account' && (
          <>
            <ProviderButton provider="whop" onClick={handleWhop}>
              <span className={auth.whopMark} aria-hidden="true"><Image src="/brands/whop-logo.svg" alt="" width={92} height={21} /></span>
              Continue with Whop
            </ProviderButton>
            <ProviderButton provider="discord" onClick={handleDiscord}>
              <DiscordLogo size={18} />
              Continue with Discord
            </ProviderButton>
            <ProviderButton provider="x" onClick={handleX}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="var(--text-1)"><path d="M18.24 2H21.5l-7.3 8.34L22.8 22h-6.75l-5.28-6.9L4.7 22H1.44l7.8-8.92L1 2h6.92l4.78 6.32L18.24 2Zm-1.18 18h1.8L7.02 3.9H5.08l12 16.1Z"/></svg>
              Continue with X
            </ProviderButton>
            <AuthDivider />
          </>
        )}

        <motion.form key={step} onSubmit={handleRegister} className={auth.form} initial={reduce ? false : { opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} transition={reduce ? { duration: 0 } : { duration: .28, ease: [.16, 1, .3, 1] }}>
          {step === 'account' ? (
            <>
              <AuthField label="Email">
                <SiteInput type="email" placeholder="you@example.com" value={email} onChange={e => setEmail(e.target.value)} required maxLength={254} autoComplete="email" className="ss-input" />
              </AuthField>
              <AuthField label="Password">
                <SiteInput type="password" placeholder="Min 8 characters" value={password} onChange={e => setPassword(e.target.value)} required minLength={8} maxLength={128} autoComplete="new-password" className="ss-input" />
              </AuthField>
            </>
          ) : (
            <>
              <AuthField label="Username">
                <SiteInput type="text" placeholder="Username" value={username} onChange={e => setUsername(e.target.value.toLowerCase().replace(/\s/g, ''))} required minLength={2} maxLength={30} autoCapitalize="none" spellCheck={false} autoComplete="username" className="ss-input" />
              </AuthField>
              <AuthField label="Display name">
                <SiteInput type="text" placeholder="Your name" value={displayName} onChange={e => setDisplayName(e.target.value)} maxLength={60} autoComplete="name" className="ss-input" />
              </AuthField>

              <div className={auth.sportFieldset}>
                <p>Sports you follow</p>
                <div>
                  {SPORTS.map(s => {
                    const logo = sportLogoUrl(s)
                    return (
                      <Button variant="ghost" key={s} type="button" aria-pressed={sports.includes(s)} onClick={() => toggleSport(s)}>
                        {logo && <SafeImage src={logo} alt="" className={auth.sportLogo} />}
                        {s}
                      </Button>
                    )
                  })}
                </div>
              </div>

              <p className={auth.contextNote}>
                Want to sell picks or build a paid community? Create your account first, then apply through the Creator program.
              </p>
            </>
          )}

          {error && <AuthAlert>{error}</AuthAlert>}

          <AuthSubmit disabled={loading} loading={loading}>{step === 'account' ? 'Continue →' : loading ? 'Creating account…' : 'Create account'}</AuthSubmit>
        </motion.form>

        <p className={auth.switchPrompt}>
          Already have an account?{' '}
          <Link href="/auth/login">Sign in</Link>
        </p>
        </>
        )}
    </AuthExperience>
  )
}
