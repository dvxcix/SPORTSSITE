import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { PGlite } from '@electric-sql/pglite'
import {
  emptyNativeAppContent, nativeAppContentAt, nativeAppContentWrite, parseNativeAppContentChange, validateNativeAppContent,
} from '../src/lib/nativeAppContent'
import { isNativePublicRead } from '../src/lib/publicBrowsePolicy'

const revision = '00000000-0000-4000-8000-000000000001'
const now = '2026-11-29T02:00:00.000Z'
const notice = {
  id: '00000000-0000-4000-8000-000000000002',
  title: '  NBA Christmas slate ',
  message: 'See the games on the schedule.',
  accent: 'brand',
  icon: 'basketball',
  layout: 'card',
  destination: 'nbaOdds',
  startsAt: '2026-12-24T00:00:00Z',
  endsAt: '2026-12-27T00:00:00Z',
}
const content = { version: 1, copy: { tourResearch: { title: 'Compare the slate' } }, notices: { research: notice } }

test('the proxy admits only the exact public content GET and keeps draft routes private', () => {
  assert.equal(isNativePublicRead('/api/mobile/app-content', 'GET'), true)
  assert.equal(isNativePublicRead('/api/mobile/app-content', 'PATCH'), false)
  assert.equal(isNativePublicRead('/api/mobile/app-content/draft', 'GET'), false)
  assert.equal(isNativePublicRead('/api/mobile/admin/app-content', 'GET'), false)
  assert.equal(isNativePublicRead('/api/mobile/admin/ultimate-campaign', 'GET'), false)
})

test('only the compiled placements, designs, text, and destinations can be published', () => {
  const parsed = validateNativeAppContent(content)
  assert.ok(parsed)
  assert.equal(parsed.notices.research?.title, 'NBA Christmas slate')
  assert.equal(parsed.notices.research?.startsAt, '2026-12-24T00:00:00.000Z')
  const withNotice = (patch: object) => ({ ...content, notices: { research: { ...notice, ...patch } } })
  assert.equal(validateNativeAppContent(withNotice({ url: 'https://example.com/' })), null)
  assert.equal(validateNativeAppContent(withNotice({ destination: 'https://example.com/' })), null)
  assert.equal(validateNativeAppContent(withNotice({ accent: '#ff0000' })), null)
  assert.equal(validateNativeAppContent(withNotice({ price: '$0.01' })), null)
  assert.equal(validateNativeAppContent(withNotice({ layout: 'downloaded' })), null)
  assert.equal(validateNativeAppContent(withNotice({ startsAt: '2026-12-24T00:00:00' })), null)
  assert.equal(validateNativeAppContent(withNotice({ startsAt: notice.endsAt })), null)
  assert.equal(validateNativeAppContent(withNotice({ startsAt: '2026-11-31T00:00:00Z' })), null)
  assert.equal(validateNativeAppContent(withNotice({ message: 'a'.repeat(161) })), null)
  assert.equal(validateNativeAppContent({ ...content, notices: { offMenu: notice } }), null)
  assert.equal(validateNativeAppContent({ ...content, flags: { review: false } }), null)
  assert.deepEqual(validateNativeAppContent({ ...content, copy: { tourResearch: { title: '   ' } } })?.copy, {})
})

test('draft save, publish, and rollback keep the intended snapshots separate', () => {
  const parsed = validateNativeAppContent(content)
  assert.ok(parsed)
  const saved = parseNativeAppContentChange({ operation: 'saveDraft', revision, content })
  const publish = parseNativeAppContentChange({ operation: 'publish', revision, content })
  const restore = parseNativeAppContentChange({ operation: 'restorePrevious', revision })
  assert.ok(saved && publish && restore)
  const defaultState = { published: emptyNativeAppContent, previous: null }
  assert.deepEqual(nativeAppContentWrite(saved, defaultState, now), { draft: parsed })
  assert.deepEqual(nativeAppContentWrite(publish, defaultState, now), {
    draft: parsed, published: parsed, previous: emptyNativeAppContent, published_at: now,
  })
  assert.equal(nativeAppContentWrite(restore, defaultState, now), null)
  assert.deepEqual(nativeAppContentWrite(restore, { published: parsed, previous: emptyNativeAppContent }, now), {
    published: emptyNativeAppContent, previous: parsed, published_at: now,
  })
  assert.equal(parseNativeAppContentChange({ operation: 'restorePrevious', revision, content }), null)
  assert.equal(parseNativeAppContentChange({ operation: 'publish', revision: '', content }), null)
})

test('the public response omits cards outside their exact UTC schedule', () => {
  const parsed = validateNativeAppContent(content)
  assert.ok(parsed)
  assert.deepEqual(nativeAppContentAt(parsed, Date.parse(notice.startsAt) - 1).notices, {})
  assert.deepEqual(nativeAppContentAt(parsed, Date.parse(notice.startsAt)).notices, parsed.notices)
  assert.deepEqual(nativeAppContentAt(parsed, Date.parse(notice.endsAt) - 1).notices, parsed.notices)
  assert.deepEqual(nativeAppContentAt(parsed, Date.parse(notice.endsAt)).notices, {})
  assert.deepEqual(nativeAppContentAt(parsed, Date.parse(notice.endsAt)).copy, parsed.copy)
})

test('the database hides draft and published records from client roles and rejects stale writes', async () => {
  const db = new PGlite()
  try {
    await db.exec('create role anon; create role authenticated; create role service_role bypassrls;')
    const migration = await readFile(
      new URL('../supabase/migrations/20261129021744_native_app_content.sql', import.meta.url), 'utf8',
    )
    await db.exec(migration)
    await db.exec(migration)
    await assert.rejects(db.exec('insert into public.native_app_content(id) values (false)'))
    await db.exec('set role anon')
    await assert.rejects(db.query('select published from public.native_app_content'))
    await db.exec('set role authenticated')
    await assert.rejects(db.query('select draft from public.native_app_content'))
    await db.exec('set role service_role')
    const before = await db.query<{ revision: string }>('select revision from public.native_app_content where id')
    const originalRevision = before.rows[0].revision
    await db.query('update public.native_app_content set draft = $1::jsonb, revision = $2::uuid where id and revision = $3::uuid',
      [JSON.stringify(content), revision, originalRevision])
    const publicBody = await db.query<{ published: object }>('select published from public.native_app_content where id')
    assert.deepEqual(publicBody.rows, [{ published: emptyNativeAppContent }])
    const stale = await db.query('update public.native_app_content set published = draft where id and revision = $1::uuid returning id',
      [originalRevision])
    assert.equal(stale.rows.length, 0)
    const published = await db.query('update public.native_app_content set previous = published, published = draft where id and revision = $1::uuid returning id',
      [revision])
    assert.equal(published.rows.length, 1)
    const restored = await db.query('update public.native_app_content set published = previous, previous = published where id returning draft, published')
    assert.deepEqual(restored.rows, [{ draft: content, published: emptyNativeAppContent }])
  } finally {
    await db.close()
  }
})
