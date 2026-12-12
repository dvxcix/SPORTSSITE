'use client'

import { Suspense, useEffect, useState } from 'react'
import { SiteInput } from '@/components/ui/SiteInput'
import { AuthStatus } from '@/components/auth/AuthShell'
import { createClient } from '@/lib/supabase/client'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { safeInternalPath } from '@/lib/safeRedirect'
import Image from 'next/image'
import { DiscordLogo } from '@/components/brand/DiscordLogo'
import { AuthAlert, AuthBrand, AuthDivider, AuthExperience, AuthField, AuthHeading, AuthSubmit, ProviderButton, authExperienceStyles as auth } from '@/components/auth/AuthExperience'

const OAUTH_ERROR_MESSAGES: Record<string, string> = {
  whop_no_access: "That Whop account doesn't have an active subscription for SlipSurge access. Check your subscription on Whop and try again.",
  whop_auth_failed: 'Whop sign-in failed. Please try again.',
  auth_failed: 'Sign-in failed. Please try again.',
  profile_setup_failed: 'Signed in, but we couldn\'t finish setting up your account. Please try again — contact support if it keeps happening.',
}

function LoginForm() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const router = useRouter()
  const searchParams = useSearchParams()
  const next = safeInternalPath(searchParams.get('next'), '/launch')
  const isDesktop = searchParams.get('platform') === 'desktop' ||
    (typeof navigator !== 'undefined' && navigator.userAgent.includes('SlipSurgeDesktop/'))
  const oauthError = searchParams.get('error')

  const [hashErrorDescription, setHashErrorDescription] = useState('')
  useEffect(() => {
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''))
    const description = hash.get('error_description')
    if (description) window.queueMicrotask(() => setHashErrorDescription('Sign-in failed. Please try again.'))
  }, [])

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError('')
    try {
      const supabase = createClient()
      const { error } = await supabase.auth.signInWithPassword({ email, password })
      if (error) { setError('Email or password is incorrect.'); return }
      router.push(next)
      router.refresh()
    } catch {
      setError('Sign-in is unavailable. Check your connection and try again.')
    } finally {
      setLoading(false)
    }
  }

  // Discord/X use Supabase's standard OAuth flow — no custom callback route
  // needed (unlike Whop, which has no native Supabase provider). Each just
  // needs enabling in the Supabase dashboard (Authentication > Providers)
  // with that platform's own app credentials.
  function oauthHandler(provider: 'discord' | 'x') {
    return async () => {
      if (isDesktop) {
        const desktopState = crypto.randomUUID()
        localStorage.setItem('slipsurge_desktop_oauth_state', desktopState)
        router.push(`/auth/desktop/start?provider=${provider}&next=${encodeURIComponent(next)}&state=${encodeURIComponent(desktopState)}`)
        return
      }
      try {
        const supabase = createClient()
        const { error } = await supabase.auth.signInWithOAuth({
          provider,
          options: { redirectTo: `${location.origin}/auth/callback?next=${encodeURIComponent(next)}` },
        })
        if (error) setError('Could not start sign-in. Try again.')
      } catch {
        setError('Could not start sign-in. Try again.')
      }
    }
  }
  const handleDiscord = oauthHandler('discord')
  // Supabase's modern X provider slot is 'x' (OAuth 2.0), distinct from the
  // legacy deprecated 'twitter' (OAuth 1.0a) — the X developer portal
  // pushes new apps toward OAuth 2.0 Client ID/Secret by default, which maps
  // to Supabase's "X / Twitter (OAuth 2.0)" toggle, not "Twitter (OAuth 1.0a)".
  const handleX = oauthHandler('x')

  function handleWhop() {
    if (isDesktop) {
      const desktopState = crypto.randomUUID()
      localStorage.setItem('slipsurge_desktop_oauth_state', desktopState)
      router.push(`/auth/desktop/start?provider=whop&next=${encodeURIComponent(next)}&state=${encodeURIComponent(desktopState)}`)
      return
    }
    router.push(`/auth/whop/login?next=${encodeURIComponent(next)}`)
  }

  return (
    <AuthExperience aside={
      <>
        <AuthBrand />
        <h2 className={auth.asideTitle}>
            The social hub for{' '}
            <span>
              sports & picks.
            </span>
        </h2>
        <p className={auth.asideCopy}>Drop picks, follow cappers, watch live scores, join channels — all in one place.</p>
        <div className={auth.asideList}>
          {['Follow members and track public records', 'Share picks with odds and automatic grading', 'Live scores, channels, and community feeds', 'Subscribe to premium creators'].map(feature => (
            <div key={feature}>{feature}</div>
          ))}
        </div>
      </>
    }>
        <AuthHeading title="Welcome back" description="Sign in to your account to continue" />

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

        {(hashErrorDescription || (oauthError && OAUTH_ERROR_MESSAGES[oauthError])) && (
          <div className={auth.oauthAlert}><AuthAlert>
            {hashErrorDescription?.toLowerCase().includes('email')
              ? "Your X account isn't associated with an email address. Please log in to X and add an email to your account before using it to sign in or sign up on SlipSurge."
              : hashErrorDescription || OAUTH_ERROR_MESSAGES[oauthError!]}
          </AuthAlert></div>
        )}

        <AuthDivider />

        <form onSubmit={handleLogin} className={auth.form}>
          <AuthField label="Email">
            <SiteInput
              type="email" placeholder="you@example.com" value={email}
              onChange={e => setEmail(e.target.value)} required maxLength={254} autoComplete="email"
              className="ss-input"
            />
          </AuthField>
          <AuthField label="Password">
            <SiteInput
              type="password" placeholder="••••••••" value={password}
              onChange={e => setPassword(e.target.value)} required maxLength={128} autoComplete="current-password"
              className="ss-input"
            />
          </AuthField>

          {error && <AuthAlert>{error}</AuthAlert>}

          <AuthSubmit disabled={loading} loading={loading}>{loading ? 'Signing in…' : 'Sign in'}</AuthSubmit>
        </form>

        <div className={auth.authLinks}>
          <Link href="/auth/forgot-password">Forgot password?</Link>
          <Link href="/auth/register">Create account →</Link>
        </div>

        <p className={auth.legal}>
          By signing in you agree to our <Link href="/terms">Terms</Link> and <Link href="/privacy">Privacy Policy</Link>.
        </p>
    </AuthExperience>
  )
}

export default function LoginPage() {
  return (
    <Suspense fallback={<AuthStatus>Preparing sign-in…</AuthStatus>}>
      <LoginForm />
    </Suspense>
  )
}
