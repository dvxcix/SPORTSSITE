import 'server-only'
import { createAdminClient } from '@/lib/supabase/admin'
import { isReportReason } from '@/lib/reportReasons'
import { consumeServerRateLimit } from '@/lib/serverRateLimit'

type MessageTarget = 'message' | 'group_message' | 'game_room_message'

export async function reportNativeMessage(reporter: string, targetType: MessageTarget,
  message: { id: string; sender_id: string }, input: Record<string, unknown>): Promise<number> {
  if (message.sender_id === reporter) return 403
  if (!isReportReason(input.reason) || (input.text !== undefined && typeof input.text !== 'string')) return 400
  const details = typeof input.text === 'string' ? input.text.trim() : ''
  if (details.length > 2000) return 400
  const rate = await consumeServerRateLimit(reporter, 'native_message_report', 12, 3600)
  if (!rate.available) return 503
  if (!rate.allowed) return 429
  const { error } = await createAdminClient().from('reports').insert({
    reporter_id: reporter, target_type: targetType, target_id: message.id, reason: input.reason, details: details || null, status: 'pending',
  })
  return !error || error.code === '23505' ? 200 : 503
}
