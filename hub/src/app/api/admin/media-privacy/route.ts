import { NextResponse } from 'next/server'
import { createHash } from 'node:crypto'
import sharp from 'sharp'
import { discordAdminActor } from '@/lib/discordAdminActor'
import { createAdminClient } from '@/lib/supabase/admin'
import { ATTACHMENT_BUCKET, attachmentUrl } from '@/lib/attachments'
import { writeAdminAudit } from '@/lib/adminAudit'
import { consumeServerRateLimit } from '@/lib/serverRateLimit'

export const dynamic = 'force-dynamic'
export const maxDuration = 60
const headers = { 'Cache-Control': 'private, no-store' }
const legacyRoot = 'https://hkldweedwnxartkfhror.supabase.co/storage/v1/object/public/media/'
const digest = (data: Buffer) => createHash('sha256').update(data).digest('hex')
export async function GET(request: Request) {
 const actor = await discordAdminActor(request); if (actor.error) return actor.error
 const admin = createAdminClient()
 const pending = await admin.rpc('pending_legacy_media_attachments')
 const count = await admin.from('media_attachments').select('id', { count: 'exact', head: true }).not('legacy_path', 'is', null)
 if (pending.error || count.error) return NextResponse.json({ error: 'Could not check image protection.' }, { status: 503, headers })
 return NextResponse.json({ remaining: pending.data?.length ?? 0, protected: count.count ?? 0 }, { headers })
}
export async function POST(request: Request) {
 const actor = await discordAdminActor(request); if (actor.error) return actor.error
 const rate = await consumeServerRateLimit(actor.id, 'media_privacy_repair', 30, 60)
 if (!rate.available || !rate.allowed) return NextResponse.json({ error: 'Try again shortly.' }, { status: rate.available ? 429 : 503, headers })
 const admin = createAdminClient()
 const { data: pending, error } = await admin.rpc('pending_legacy_media_attachments')
 if (error) return NextResponse.json({ error: 'Could not check image protection.' }, { status: 503, headers })
 let completed = 0
 try {
  for (const item of (pending ?? []).slice(0, 5) as { path: string; content_type: string }[]) {
   const path = item.path
   const match = path.match(/^(messages|posts|stories)\/([0-9a-f-]{36})\/([^/]{1,240})\.(jpg|jpeg|png|webp|gif|avif)$/i)
   if (!match) throw new Error('Unsupported legacy path')
   const [, kind, owner] = match
   const source = await admin.storage.from('media').download(path)
   if (source.error || !source.data) throw new Error('Image unavailable')
   const bytes = Buffer.from(await source.data.arrayBuffer())
   const meta = await sharp(bytes, { animated: true, limitInputPixels: 40_000_000 }).metadata()
   const types: Record<string, string> = { jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', heif: 'image/avif' }
   const contentType = types[meta.format ?? '']
   if (!contentType || meta.format === 'heif' && meta.compression !== 'av1') throw new Error('Unsupported legacy image')
   const existing = await admin.from('media_attachments').select('id,url,storage_path').eq('legacy_path', path).maybeSingle()
   if (existing.error) throw existing.error
   const id = existing.data?.id ?? crypto.randomUUID()
   const ext = meta.format === 'jpeg' ? 'jpg' : meta.format === 'heif' ? 'avif' : meta.format!
   const destination = existing.data?.storage_path ?? kind + '/' + owner + '/' + id + '.' + ext
   if (!existing.data) {
    const uploaded = await admin.storage.from(ATTACHMENT_BUCKET).upload(destination, bytes, { upsert: false, contentType, cacheControl: '0' })
    if (uploaded.error) throw uploaded.error
    const saved = await admin.from('media_attachments').insert({ id, user_id: owner, kind, storage_path: destination, content_type: contentType, url: attachmentUrl(owner, id, ext), legacy_path: path })
    if (saved.error) throw saved.error
   }
   const copy = await admin.storage.from(ATTACHMENT_BUCKET).download(destination)
   if (copy.error || !copy.data || digest(Buffer.from(await copy.data.arrayBuffer())) !== digest(bytes)) throw new Error('Image verification failed')
   const rewritten = await admin.rpc('migrate_media_attachment_references', { attachment_id: id, old_url: legacyRoot + path })
   if (rewritten.error) throw rewritten.error
   // Remove only after byte equality and the exact-reference rewrite succeed.
   const removed = await admin.storage.from('media').remove([path])
   if (removed.error) throw removed.error
   completed++
  }
  await writeAdminAudit(admin, { actorUserId: actor.id, action: 'media_privacy_repair', targetType: 'storage', targetId: 'media', details: { completed }, request })
  return NextResponse.json({ completed, remaining: Math.max(0, (pending?.length ?? 0) - completed) }, { headers })
 } catch {
  return NextResponse.json({ error: 'Image protection stopped safely. Retry to continue.', completed }, { status: 503, headers })
 }
}
