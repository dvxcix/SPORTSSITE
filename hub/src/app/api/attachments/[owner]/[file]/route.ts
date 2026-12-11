import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireNativeAccount } from '@/lib/supabase/nativeAccount'
import { ATTACHMENT_BUCKET, canReadAttachment, type Attachment } from '@/lib/attachments'

export const dynamic = 'force-dynamic'
const headers = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox", Vary: 'Cookie, Authorization' }
const missing = () => new NextResponse(null, { status: 404, headers })
export async function GET(request: Request, { params }: { params: Promise<{ owner: string; file: string }> }) {
  const { owner, file } = await params
  const match = file.match(/^([0-9a-f-]{36})\.(jpg|png|webp|gif|avif)$/i)
  if (!/^[0-9a-f-]{36}$/i.test(owner) || !match) return missing()
  try {
    const native = request.headers.has('authorization') ? await requireNativeAccount(request, { allowSetup: true }) : null
    if (native?.error) return native.error
    const client = native?.supabase ?? await createClient()
    const userId = native?.userId ?? (await client.auth.getUser()).data.user?.id ?? null
    const admin = createAdminClient()
    const { data, error } = await admin.from('media_attachments').select('id,user_id,kind,storage_path,content_type,url').eq('id', match[1]).eq('user_id', owner).maybeSingle()
    if (error) throw error
    const asset = data as Attachment | null
    if (!asset || !asset.url.endsWith('/' + file) || !await canReadAttachment(client, userId, asset)) return missing()
    const { data: image, error: downloadError } = await admin.storage.from(ATTACHMENT_BUCKET).download(asset.storage_path)
    if (downloadError || !image) return missing()
    return new NextResponse(image, { headers: { ...headers, 'Content-Type': asset.content_type, 'Content-Disposition': 'inline' } })
  } catch {
    return NextResponse.json({ error: 'Image temporarily unavailable.' }, { status: 503, headers })
  }
}
