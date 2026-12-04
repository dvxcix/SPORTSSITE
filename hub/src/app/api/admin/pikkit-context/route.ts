import { type NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createPersistentContext } from '@/lib/browserbase'
import { MLB_HIBERNATING } from '@/lib/mlbOffseason'
import { safeApiError } from '@/lib/safeApiError'

export const maxDuration = 120
export const revalidate = 0

function noStore(response: NextResponse) {
  response.headers.set('Cache-Control', 'private, no-store')
  return response
}

async function requireAdmin() {
  const supabase = await createClient()
  const { data: { user }, error: authError } = await supabase.auth.getUser()
  if (authError || !user) return { error: NextResponse.json({ error: 'Not signed in' }, { status: 401 }) }
  const { data: profile, error: profileError } = await supabase.from('users').select('account_type').eq('id', user.id).single()
  if (profileError || profile?.account_type !== 'admin') return { error: NextResponse.json({ error: 'Forbidden' }, { status: 403 }) }
  return {}
}

// Manual setup from a signed-in admin browser. Normal requests deliberately
// reuse the current Pikkit manual-auth session (or its persisted context)
// so a retry does not look like another new device to Cloudflare. Add
// ?fresh=1 only when the admin explicitly wants to discard that continuity.
export async function GET(request: NextRequest) {
  try {
    const auth = await requireAdmin()
    if (auth.error) return noStore(auth.error)
    const fresh = request.nextUrl.searchParams.get('fresh') === '1'
    const setup = await createPersistentContext(MLB_HIBERNATING ? 'https://app.pikkit.com/leagues/nba' : undefined, { fresh })
    console.info('[pikkit-context] manual auth ready', {
      session: setup.sessionId.slice(-8),
      context: setup.contextId.slice(-8),
      continuity: setup.continuity,
      region: setup.region,
      proxyMode: setup.proxyMode,
      expiresAt: setup.expiresAt,
    })
    return noStore(NextResponse.json({
      ...setup,
      verification: 'manual',
      instructions: 'Open liveViewUrl and complete Pikkit sign-in and SMS verification yourself. New sessions allow 15 minutes. Reopen liveViewUrl to keep using this same browser.',
      afterLogin: 'After the signed-in page is visible, release sessionId from the Browserbase Sessions dashboard and wait for the context to persist. For a new context, set PIKKIT_CONTEXT_ID to the returned contextId before resuming captures.',
      cloudflareNote: 'Complete Cloudflare manually in Live View. Do not open fresh=1 again or create another browser session during the same login attempt; changing identity can invalidate the verification.',
      freshSessionUrl: `${request.nextUrl.origin}${request.nextUrl.pathname}?fresh=1`,
    }))
  } catch (cause) {
    const busy = cause instanceof Error && /already in use|in use by automation|Shared browser setup is busy|still starting|wait before starting a fresh/i.test(cause.message)
    return noStore(safeApiError('pikkit-context', cause,
      busy ? 'Pikkit browser setup is busy. Wait for the active session to finish.' : 'Pikkit browser setup could not be opened.',
      busy ? 409 : 502))
  }
}
