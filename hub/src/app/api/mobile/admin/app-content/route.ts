import { randomUUID } from 'node:crypto'
import { NextResponse } from 'next/server'
import { nativeAppContentTable, nativeAppContentWrite, parseNativeAppContentChange, validateNativeAppContent } from '@/lib/nativeAppContent'
import { adminDecisionActor } from '@/lib/supabase/adminDecisionActor'

const columns = 'revision,draft,published,previous,published_at'
const headers = { 'Cache-Control': 'private, no-store' }
const reply = (body: unknown, status = 200) => NextResponse.json(body, { status, headers })
const unavailable = () => reply({ error: 'App content unavailable. Try again shortly.' }, 503)
const conflict = () => reply({ error: 'App content changed. Reload the published version before saving again.' }, 409)

function snapshot(data: { revision: string; draft: unknown; published: unknown; previous: unknown; published_at: string | null }) {
  const draft = validateNativeAppContent(data.draft)
  const published = validateNativeAppContent(data.published)
  const previous = validateNativeAppContent(data.previous)
  if (!draft || !published || (data.previous !== null && !previous)) return null
  return {
    revision: data.revision, draft, published, hasPrevious: previous !== null, publishedAt: data.published_at,
  }
}

export async function GET(request: Request) {
  const actor = await adminDecisionActor(request)
  if (actor.error) return actor.error
  const { data, error } = await actor.admin.from(nativeAppContentTable).select(columns).eq('id', true).maybeSingle()
  const value = !error && data ? snapshot(data) : null
  return value ? reply(value) : unavailable()
}

export async function PATCH(request: Request) {
  const actor = await adminDecisionActor(request)
  if (actor.error) return actor.error
  const raw = await request.text().catch(() => '')
  if (raw.length > 20_000) return reply({ error: 'The app content draft is too large.' }, 413)
  let body: unknown
  try { body = JSON.parse(raw) } catch { return reply({ error: 'Invalid app content draft.' }, 400) }
  const change = parseNativeAppContentChange(body)
  if (!change) return reply({ error: 'Check the copy, card settings, and dates before saving.' }, 400)

  const { data, error } = await actor.admin.from(nativeAppContentTable).select(columns).eq('id', true).maybeSingle()
  const current = !error && data ? snapshot(data) : null
  if (!current || !data) return unavailable()
  if (change.revision !== current.revision) return conflict()
  const updates = nativeAppContentWrite(change, {
    published: current.published, previous: validateNativeAppContent(data.previous),
  }, new Date().toISOString())
  if (!updates) return reply({ error: 'There is no previous publication to restore.' }, 409)

  const result = await actor.admin.from(nativeAppContentTable)
    .update({ ...updates, revision: randomUUID(), updated_by: actor.user.id })
    .eq('id', true).eq('revision', change.revision).select(columns).maybeSingle()
  if (result.error) return unavailable()
  if (!result.data) return conflict()
  const next = snapshot(result.data)
  return next ? reply(next) : unavailable()
}
