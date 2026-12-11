import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'

export const ATTACHMENT_BUCKET = 'private-attachments'
export const PROTECTED_MEDIA_KINDS = new Set(['messages', 'posts', 'stories'])
export const ATTACHMENT_ORIGIN = 'https://www.slipsurge.com'
export type Attachment = { id: string; user_id: string; kind: string; storage_path: string; content_type: string; url: string }
export function attachmentUrl(userId: string, id: string, ext: string) {
  return ATTACHMENT_ORIGIN + '/api/attachments/' + userId + '/' + id + '.' + ext
}

/** Read through the caller's existing RLS, never through service-role content queries.
 * Matching the author prevents copied URLs from granting access to another person's file.
 */
export async function canReadAttachment(client: SupabaseClient, userId: string | null, asset: Attachment) {
  if (userId === asset.user_id) return true // Own upload preview before sending.
  if (!userId && asset.kind === 'messages') return false // Anonymous callers cannot invoke private message helpers.
  const scopes = asset.kind === 'messages'
    ? [{ table: 'messages', author: 'sender_id', field: 'media_urls', deleted: true }, { table: 'group_messages', author: 'sender_id', field: 'media_urls', deleted: true }]
    : asset.kind === 'posts' ? [{ table: 'posts', author: 'author_id', field: 'media_urls', deleted: false }]
    : asset.kind === 'stories' ? [{ table: 'stories', author: 'author_id', field: 'media_url', deleted: false }] : []
  for (const scope of scopes) {
    let query = client.from(scope.table).select('id').eq(scope.author, asset.user_id)
    query = scope.field === 'media_urls' ? query.contains(scope.field, [asset.url]) : query.eq(scope.field, asset.url)
    if (scope.deleted) query = query.eq('is_deleted', false)
    const { data, error } = await query.limit(1)
    if (error) throw new Error('Attachment access unavailable')
    if (data?.length) return true
  }
  return false
}
