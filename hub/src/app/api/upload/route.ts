import { NextResponse } from 'next/server'
import { validateUploadImage } from '@/lib/uploadImage'
import { discordAdminActor } from '@/lib/discordAdminActor'
import { ATTACHMENT_BUCKET, PROTECTED_MEDIA_KINDS, attachmentUrl } from '@/lib/attachments'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { consumeServerRateLimit } from '@/lib/serverRateLimit'
import { safeApiError } from '@/lib/safeApiError'
import { requireNativeAccount } from '@/lib/supabase/nativeAccount'
import { ownOnboardingComplete } from '@/lib/supabase/ownOnboarding'

export const dynamic = 'force-dynamic'

const ALLOWED_KINDS = new Set([
  'avatars', 'banners', 'posts', 'messages', 'stories', 'emojis', 'badges', 'badge-cards', 'social-platforms', 'changelog', 'discord-embeds',
])
const ADMIN_KINDS = new Set(['emojis', 'badges', 'badge-cards', 'social-platforms', 'changelog', 'discord-embeds'])
const MIME_EXTENSIONS = new Map([
  ['image/jpeg', 'jpg'],
  ['image/png', 'png'],
  ['image/webp', 'webp'],
  ['image/gif', 'gif'],
  ['image/avif', 'avif'],
])
const USER_MAX_BYTES = 8 * 1024 * 1024
const ADMIN_MAX_BYTES = 8 * 1024 * 1024

export async function POST(req: Request) {
  const native = req.headers.has('authorization') ? await requireNativeAccount(req, { allowSetup: true }) : null
  if (native?.error) return native.error
  const user = native ? { id: native.userId } : (await (await createClient()).auth.getUser()).data.user
  if (!user) return NextResponse.json({ error: 'You must be signed in to upload.' }, { status: 401 })

  const length = Number(req.headers.get('content-length'))
  if (length > USER_MAX_BYTES + 64 * 1024) return NextResponse.json({ error: 'Upload an image under 8 MB.' }, { status: 413 })
  let form: FormData
  try { form = await req.formData() } catch { return NextResponse.json({ error: 'Invalid upload request.' }, { status: 400 }) }
  const file = form.get('file')
  const kind = form.get('kind')
  const expectedUserId = form.get('expectedUserId')
  if (expectedUserId !== null && (typeof expectedUserId !== 'string' || expectedUserId !== user.id)) {
    return NextResponse.json({ error: 'Your account changed. Reopen the share screen and try again.' }, { status: 409 })
  }
  if (!(file instanceof File) || typeof kind !== 'string' || !ALLOWED_KINDS.has(kind)) {
    return NextResponse.json({ error: 'Invalid upload request.' }, { status: 400 })
  }
  if (native && kind !== 'avatars' && kind !== 'banners' && !await ownOnboardingComplete(native.supabase)) {
    return NextResponse.json({ error: 'Finish your SlipSurge account setup' }, { status: 403 })
  }

  const admin = createAdminClient()
  const isAdminKind = ADMIN_KINDS.has(kind)
  if (isAdminKind) {
    const actor = await discordAdminActor(req)
    if (actor.error) return actor.error
  }

  const extension = MIME_EXTENSIONS.get(file.type)
  const maxBytes = isAdminKind ? ADMIN_MAX_BYTES : USER_MAX_BYTES
  if (!extension || file.size < 1 || file.size > maxBytes) {
    return NextResponse.json({ error: `Upload a supported image under ${Math.floor(maxBytes / 1024 / 1024)} MB.` }, { status: 400 })
  }

  const rate = await consumeServerRateLimit(user.id, 'media_upload', isAdminKind ? 120 : 30, 60 * 60)
  if (!rate.available) return NextResponse.json({ error: 'Uploads are temporarily unavailable.' }, { status: 503 })
  if (!rate.allowed) return NextResponse.json({ error: 'Upload limit reached. Try again later.' }, { status: 429 })

  let normalized: Awaited<ReturnType<typeof validateUploadImage>>
  try { normalized = await validateUploadImage(Buffer.from(await file.arrayBuffer()), file.type, maxBytes) }
  catch { return NextResponse.json({ error: 'Choose a valid JPG, PNG, GIF, WebP or AVIF image under 8 MB.' }, { status: 400 }) }
  const { buffer: body, contentType, ext: outputExtension } = normalized
  const id = crypto.randomUUID()
  const path = kind + '/' + user.id + '/' + id + '.' + outputExtension
  const protectedMedia = PROTECTED_MEDIA_KINDS.has(kind)
  const bucket = protectedMedia ? ATTACHMENT_BUCKET : 'media'
  const { error } = await admin.storage.from(bucket).upload(path, body, { upsert: false, contentType, cacheControl: protectedMedia ? '0' : '3600' })
  if (error) return safeApiError('upload', error, 'Upload failed. Please try again.')
  if (protectedMedia) {
    const url = attachmentUrl(user.id, id, outputExtension)
    const { error: saveError } = await admin.from('media_attachments').insert({ id, user_id: user.id, kind, storage_path: path, content_type: contentType, url })
    if (saveError) {
      await admin.storage.from(bucket).remove([path])
      return safeApiError('upload', saveError, 'Upload failed. Please try again.')
    }
    return NextResponse.json({ publicUrl: url }, { headers: { 'Cache-Control': 'private, no-store' } })
  }

  const { data: { publicUrl } } = admin.storage.from('media').getPublicUrl(path)
  return NextResponse.json({ publicUrl }, { headers: { 'Cache-Control': 'private, no-store' } })
}
