import 'server-only'
import { createAdminClient } from '@/lib/supabase/admin'

export const VOLT_RECALL_TOOL = { name: 'recall_research', description: 'Search this signed-in owner’s saved completed VOLT conversations by player, game or phrase. Use when older flagged players or research preferences are missing from the active context. Recalled answers are historical notes, NOT verified fresh game data. Call real research tools before repeating market claims. No access to other members, groups or posts.', input_schema: { type: 'object', properties: { query: { type: 'string', minLength: 2, maxLength: 80 } }, required: ['query'], additionalProperties: false } }

export async function recallVoltResearch(userId: string, value: unknown, signal: AbortSignal) {
  const input = value as { query?: unknown } | null
  if (typeof input?.query !== 'string' || input.query.trim().length < 2 || input.query.length > 80) throw new Error('Choose a short saved research search')
  // Escape LIKE wildcards and issue separate filters, rather than interpolating
  // a PostgREST .or expression. Every read independently requires the owner ID.
  const pattern = '%' + input.query.trim().replace(/[\\%_]/g, '\\$&') + '%'
  const db = createAdminClient()
  const results = await Promise.all(['prompt', 'answer'].map(field => db.from('volt_runs').select('id,chat_id,prompt,answer,created_at,usage_details').eq('user_id', userId).eq('status', 'complete').ilike(field, pattern).order('created_at', { ascending: false }).limit(6).abortSignal(signal)))
  if (results.some(r => r.error)) throw new Error('Saved research unavailable')
  const rows = [...new Map(results.flatMap(r => r.data ?? []).map(r => [r.id, r])).values()].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 6)
  return { data: { historicalNotesOnly: true, query: input.query, conversations: rows.map(r => ({ chatId: r.chat_id, at: r.created_at, question: r.prompt.slice(0, 1200), answerExcerpt: r.answer.slice(0, 2000), references: r.usage_details?.references ?? null })), note: 'Owner-scoped saved chat excerpts. These notes cannot establish current prices, shares or game results. Recheck exact game scope and original observations.' } }
}
