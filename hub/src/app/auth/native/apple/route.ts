import { createHash } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { bootstrapAccount } from '@/lib/accountBootstrap'
import {
  exchangeAppleCode, nativeAppleConfig, nativeAppleTokenTable, parseNativeAppleCredential, sealNativeAppleToken,
} from '@/lib/nativeAppleCredentials'
import { consumeServerRateLimit } from '@/lib/serverRateLimit'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireNativeAccount } from '@/lib/supabase/nativeAccount'

export const runtime = 'nodejs'
const headers = { 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' }
const reply = (body: unknown, status = 200) => NextResponse.json(body, { status, headers })
const unavailable = () => reply({ code: 'apple-unavailable' }, 503)

export async function GET() {
  if (!nativeAppleConfig()) return reply({ available: false })
  try {
    const settings = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/settings`, {
      headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY! },
      cache: 'no-store', signal: AbortSignal.timeout(2500),
    })
    if (!settings.ok) return reply({ available: false })
    const value = await settings.json() as { external?: { apple?: boolean } }
    return reply({ available: value.external?.apple === true })
  } catch {
    return reply({ available: false })
  }
}

function parseJSON(raw: string): unknown {
  try { return JSON.parse(raw) } catch { return null }
}

export async function POST(request: Request) {
  const config = nativeAppleConfig()
  if (!config) return unavailable()
  if (!request.headers.get('content-type')?.startsWith('application/json')) return reply({}, 400)

  const raw = Number(request.headers.get('content-length')) > 8192 ? '' : await request.text().catch(() => '')
  const credential = raw.length <= 8192 ? parseNativeAppleCredential(parseJSON(raw)) : null
  if (!credential) return reply({ code: 'invalid-apple-credential' }, 400)

  try {
    const authorization = request.headers.get('authorization')
    let memberId: string | undefined
    if (authorization !== null) {
      const member = await requireNativeAccount(request, { allowSetup: true })
      if (member.error) return member.error
      memberId = member.userId
    }
    // Vercel supplies this header at ingress. Use a salted hash to avoid
    // persisting the address alongside the existing server rate counters.
    const ip = request.headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim()
    if (ip) {
      const key = createHash('sha256').update(config.encryptionKey).update('native-apple-ip').update(ip).digest('hex')
      const bucket = `${key.slice(0, 8)}-${key.slice(8, 12)}-${key.slice(12, 16)}-${key.slice(16, 20)}-${key.slice(20, 32)}`
      const rate = await consumeServerRateLimit(bucket, 'native_apple_sign_in', 30, 300)
      if (!rate.available) return unavailable()
      if (!rate.allowed) return reply({ code: 'try-again-later' }, 429)
    }
    const verifiedCode = await exchangeAppleCode(config, credential)
    if (!verifiedCode) return reply({ code: 'invalid-apple-credential' }, 401)

    const admin = createAdminClient()
    if (!memberId) {
      const { data: registration, error } = await admin.from('site_settings').select('value')
        .eq('key', 'allow_registration').maybeSingle()
      if (error) return unavailable()
      if (registration?.value === 'false') {
        const { data: known, error: lookupError } = await admin.from(nativeAppleTokenTable).select('user_id')
          .eq('apple_subject', verifiedCode.subject).maybeSingle()
        if (lookupError) return unavailable()
        if (!known) return reply({ code: 'registration-closed' }, 403)
      }
    }

    const storeCredential = async (userId: string) => {
      const { error } = await admin.from(nativeAppleTokenTable).upsert({
        user_id: userId, apple_subject: verifiedCode.subject,
        refresh_ciphertext: sealNativeAppleToken(config.encryptionKey, userId, verifiedCode.refreshToken),
      }, { onConflict: 'apple_subject' })
      return !error
    }
    if (memberId) {
      const { data, error } = await admin.auth.admin.getUserById(memberId)
      if (error || !data.user) return unavailable()
      if (data.user.identities?.some(identity => identity.provider === 'apple' &&
          (identity.identity_data?.sub === verifiedCode.subject || identity.id === verifiedCode.subject))) {
        return await storeCredential(memberId) ? reply({ linked: true }) : unavailable()
      }
    }

    const auth = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      ...(authorization ? { global: { headers: { Authorization: authorization } } } : {}),
    })
    const fields = { provider: 'apple' as const, token: credential.identityToken, nonce: credential.nonce }
    const result = memberId
      ? await auth.auth.linkIdentity({ provider: 'apple', token: credential.identityToken, nonce: credential.nonce })
      : await auth.auth.signInWithIdToken(fields)
    const { user, session } = result.data
    if (result.error || !user || !session) {
      if (result.error?.code === 'identity_already_exists' && memberId) return reply({ code: 'apple-already-linked' }, 409)
      if (result.error && (result.error.status === undefined || result.error.status >= 500)) return unavailable()
      return reply({ code: 'invalid-apple-credential' }, 401)
    }
    if ((memberId && user.id !== memberId) ||
        !user.identities?.some(identity => identity.provider === 'apple' &&
          (identity.identity_data?.sub === verifiedCode.subject || identity.id === verifiedCode.subject))) {
      return reply({ code: 'invalid-apple-credential' }, 401)
    }
    if (!memberId && !(await bootstrapAccount(user, { privateDefaults: true })).ok) return unavailable()

    if (!await storeCredential(user.id)) return unavailable()

    if (memberId) {
      // Linking creates a Supabase session. Keep the original native session
      // and its MFA assurance, and end just the temporary linking session.
      await admin.auth.admin.signOut(session.access_token, 'local')
      return reply({ linked: true })
    }

    const { access_token, refresh_token, expires_at } = session
    return reply({ access_token, refresh_token, expires_at, user })
  } catch {
    return unavailable()
  }
}
