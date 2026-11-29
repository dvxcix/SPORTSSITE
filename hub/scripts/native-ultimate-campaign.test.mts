import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'
import test from 'node:test'
import { activeUltimateCampaign, decodeUltimateCampaign, ultimateCampaignCopy } from '../src/lib/nativeUltimateCampaign'

const fixture = {
  id: '00000000-0000-4000-8000-000000000001',
  revision: '00000000-0000-4000-8000-000000000002',
  title: '  Holiday Ultimate  ',
  message: 'More time for game-day research.',
  startsAt: '2026-12-20T00:00:00Z',
  endsAt: '2026-12-27T00:00:00Z',
  enabled: true,
}

test('native offer publishing honors the exact UTC start and exclusive end', () => {
  const campaign = decodeUltimateCampaign(JSON.stringify(fixture))
  assert.ok(campaign)
  assert.equal(activeUltimateCampaign(campaign, Date.parse('2026-12-19T23:59:59Z')), null)
  assert.deepEqual(activeUltimateCampaign(campaign, Date.parse(fixture.startsAt)), {
    id: fixture.id,
    title: 'Holiday Ultimate',
    message: fixture.message,
    startsAt: '2026-12-20T00:00:00.000Z',
    endsAt: '2026-12-27T00:00:00.000Z',
  })
  assert.equal(activeUltimateCampaign(campaign, Date.parse(fixture.endsAt)), null)
  assert.equal(activeUltimateCampaign({ ...campaign, enabled: false }, Date.parse(fixture.startsAt)), null)
})

test('native offer configuration rejects impossible schedules and excludes pricing', () => {
  assert.equal(ultimateCampaignCopy({ ...fixture, startsAt: fixture.endsAt }), null)
  assert.equal(ultimateCampaignCopy({ ...fixture, startsAt: '2026-02-30T00:00:00Z' }), null)
  assert.equal(ultimateCampaignCopy({ ...fixture, startsAt: '2026-12-20T00:00:00' }), null)
  assert.equal(ultimateCampaignCopy({ ...fixture, title: ' ' }), null)
  assert.equal(ultimateCampaignCopy({ ...fixture, enabled: 'true' }), null)
  assert.equal(decodeUltimateCampaign(JSON.stringify({ ...fixture, revision: undefined })), null)
  const copy = ultimateCampaignCopy({ ...fixture, price: '$1.00', renewalPrice: '$19.99', checkout: 'https://example.com' })
  assert.ok(copy)
  assert.deepEqual(Object.keys(copy).sort(), ['enabled', 'endsAt', 'message', 'startsAt', 'title'])
})


test('campaign drafts are readable and editable only by the service role', async () => {
  const db = new PGlite()
  try {
    await db.exec('create role anon; create role authenticated; create role service_role;')
    const migration = await readFile(
      new URL('../supabase/migrations/20261129013325_native_ultimate_campaign.sql', import.meta.url), 'utf8')
    await db.exec(migration)
    const { rows } = await db.query(`
      select relrowsecurity as has_rls,
        has_table_privilege('anon', oid, 'SELECT') as anon_read,
        has_table_privilege('authenticated', oid, 'SELECT') as member_read,
        has_table_privilege('authenticated', oid, 'UPDATE') as member_update,
        has_table_privilege('service_role', oid, 'SELECT') as service_read,
        has_table_privilege('service_role', oid, 'UPDATE') as service_update
      from pg_class where oid = 'public.native_ultimate_campaign'::regclass
    `)
    assert.deepEqual(rows, [{
      has_rls: true, anon_read: false, member_read: false, member_update: false,
      service_read: true, service_update: true,
    }])
    await db.exec("insert into public.native_ultimate_campaign(value) values ('test draft')")
    await assert.rejects(db.exec("insert into public.native_ultimate_campaign(id, value) values (false, 'extra draft')"))
  } finally {
    await db.close()
  }
})
