import { NextResponse } from 'next/server'
import { nativeAppContentAt, nativeAppContentTable, validateNativeAppContent } from '@/lib/nativeAppContent'
import { createAdminClient } from '@/lib/supabase/admin'

export async function GET() {
  const { data, error } = await createAdminClient().from(nativeAppContentTable)
    .select('published').eq('id', true).maybeSingle()
  const content = validateNativeAppContent(data?.published)
  if (error || !content) {
    return NextResponse.json({ error: 'App content unavailable' }, {
      status: 503, headers: { 'Cache-Control': 'no-store' },
    })
  }
  return NextResponse.json(nativeAppContentAt(content, Date.now()), {
    headers: {
      'Cache-Control': 'public, max-age=0, must-revalidate',
      'Vercel-CDN-Cache-Control': 'public, s-maxage=15',
    },
  })
}
