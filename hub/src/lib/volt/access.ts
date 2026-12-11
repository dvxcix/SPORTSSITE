import 'server-only'
import { NextResponse } from 'next/server'
import { resolveAuthedClient } from '@/lib/requireTier'

/** Fail closed; pilot access never follows tier, beta flags or editable JWT metadata. */
export async function requireVoltAdmin(request: Request) {
  if (request.method !== 'GET') {
    const origin = request.headers.get('origin')
    if (origin && origin !== new URL(request.url).origin) return { error: NextResponse.json({ error: 'Request origin rejected' }, { status: 403 }) }
  }
  const auth = await resolveAuthedClient()
  if (auth.error) return { error: auth.error }
  if (!auth.userId) return { error: NextResponse.json({ error: 'Sign in required' }, { status: 401 }) }
  const { data, error } = await auth.supabase.from('users').select('account_type').eq('id', auth.userId).maybeSingle()
  if (error) return { error: NextResponse.json({ error: 'Account verification unavailable' }, { status: 503 }) }
  if (data?.account_type !== 'admin') return { error: NextResponse.json({ error: 'Private pilot' }, { status: 403 }) }
  const assurance = await auth.supabase.auth.mfa.getAuthenticatorAssuranceLevel()
  if (assurance.error || !assurance.data || assurance.data.nextLevel === 'aal2' && assurance.data.currentLevel !== 'aal2') return { error: NextResponse.json({ error: 'Two-factor verification required' }, { status: 403 }) }
  return { userId: auth.userId }
}
