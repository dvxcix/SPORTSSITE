import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import test from 'node:test'
import { build } from 'esbuild'

const require = createRequire(import.meta.url)
const accountID = '6efe901c-c709-4cb0-9a58-2a0eac6dcff2'
const activeID = 'f4afc3ce-a64a-4db1-9188-8da98026a0c5'
const otherID = '5ffb8269-6a5b-4762-bbfe-f76de342cf6c'
const stubs: Record<string, string> = {
  '@/lib/supabase/nativeAccount': `export async function requireNativeAccount(request) {
    return request.headers.get('authorization') === 'Bearer current'
      ? { userId: '${accountID}', supabase: globalThis.announcementFixture.member }
      : { error: Response.json({}, { status: 401 }) }
  }`,
  '@/lib/nativeSocial': 'export const nativeAnonymousClient = () => globalThis.announcementFixture.anon',
  '@/lib/supabase/admin': 'export const createAdminClient = () => globalThis.announcementFixture.admin',
  '@/lib/storeKitEntitlements': 'export const offersStoreKit = userId => userId === "' + accountID + '" && globalThis.announcementFixture.apple === true',
  '@/lib/supabase/adminDecisionActor': `export async function adminDecisionActor(request) {
    return request.headers.get('authorization') === 'Bearer admin'
      ? { user: { id: '${accountID}' }, admin: globalThis.announcementFixture.admin }
      : { error: Response.json({}, { status: 403 }) }
  }`,
  '@/lib/blocks': 'export const isAccountId = value => typeof value === "string" && /^[0-9a-f-]{36}$/.test(value)',
}
const bundle = await build({
  stdin: { contents: "export { GET, POST } from './src/app/api/mobile/announcements/route'; export { PATCH } from './src/app/api/mobile/admin/announcements/route'; export { GET as GETCampaign, PATCH as PATCHCampaign } from './src/app/api/mobile/admin/ultimate-campaign/route';",
    resolveDir: process.cwd(), loader: 'ts' }, platform: 'node', format: 'cjs', bundle: true, write: false,
  tsconfig: 'tsconfig.json', external: ['next/server'],
  plugins: [{name: 'announcements-fixture', setup(plugin) {
    plugin.onResolve({filter: /.*/}, args => args.path in stubs ? {path: args.path, namespace: 'fixture'} : undefined)
    plugin.onLoad({filter: /.*/, namespace: 'fixture'}, args => ({contents: stubs[args.path], loader: 'js'}))
  }}],
})
const fixture = { exports: {} as typeof import('../src/app/api/mobile/announcements/route') &
  Pick<typeof import('../src/app/api/mobile/admin/announcements/route'), 'PATCH'> & {
    GETCampaign: typeof import('../src/app/api/mobile/admin/ultimate-campaign/route').GET
    PATCHCampaign: typeof import('../src/app/api/mobile/admin/ultimate-campaign/route').PATCH
  } }
new Function('require', 'exports', 'module', bundle.outputFiles[0].text)(require, fixture.exports, fixture)
const { GET, POST, PATCH, GETCampaign, PATCHCampaign } = fixture.exports
const host = 'https://slipsurge.invalid'
const publicPath = '/api/mobile/announcements'
const adminPath = '/api/mobile/admin/announcements'
const ver = '2026-11-25T06:00:00+00:00'
const request = (path: string, authorization?: string, method = 'GET', body?: unknown) =>
  new Request(host + path, { method, headers: authorization ? {authorization} : {}, body: body === undefined ? undefined : JSON.stringify(body) })

test('guest sees only the active banner and a member does not get dismissed or inaccessible releases', async () => {
  const banner = {message: 'Announcement', is_active: true}
  const published = [{id: activeID}, {id: otherID,screenshot_urls:['/images/changelog/sportsbooks-25-20261203.mp4','/images/changelog/existing.png']}]
  const fixture = {
    anon: { from(table: string) {
      assert.equal(table, 'site_banner')
      return {select() { return this }, eq(field: string, value: unknown) {
        if (field === 'is_active') assert.equal(value, true)
        return this
      }, async maybeSingle() { return {data: banner} }}
    }},
    member: { from(table: string) {
      if (table === 'changelog_entries') {
        return {select() { return this }, eq(field: string, value: boolean) {
          assert.equal(field, 'is_active')
          assert.equal(value, true)
          return this
        }, order() { return this }, then(resolve: (value: unknown) => unknown) { return resolve({data: published}) }}
      }
      assert.equal(table, 'changelog_dismissals')
      return {select() { return this }, async eq(field: string, value: string) {
        assert.equal(field, 'user_id')
        assert.equal(value, accountID)
        return {data: [{entry_id: activeID}]}
      }}
    }},
  }
  Object.assign(globalThis, {announcementFixture: fixture})
  assert.equal((await GET(request(publicPath, 'Bearer stale'))).status, 401)
  const guest = await GET(request(publicPath))
  assert.equal(guest.headers.get('cache-control'), 'private, no-store')
  assert.deepEqual(await guest.json(), {banner, entries: []})
  const member = await GET(request(publicPath, 'Bearer current'))
  assert.deepEqual(await member.json(), {banner, entries: [{...published[1],screenshot_urls:['/images/changelog/sportsbooks-25-20261203.png','/images/changelog/existing.png']}]})
})

test('dismissal uses the signed account, checks the real active release and permits harmless retries', async () => {
  let supported = false
  const changed: unknown[] = []
  Object.assign(globalThis, {announcementFixture: {member: {from(table: string) {
    if (table === 'changelog_entries') {
      return {select() { return this }, eq() { return this }, async maybeSingle() { return {data: supported ? {id: activeID} : null} }}
    }
    assert.equal(table, 'changelog_dismissals')
    return {async upsert(values: unknown, options: {ignoreDuplicates: boolean}) {
      assert.equal(options.ignoreDuplicates, true)
      changed.push(values)
      return {error: null}
    }}
  }}}})
  const body = {entryId: activeID, userId: otherID}
  assert.equal((await POST(request(publicPath, undefined, 'POST', body))).status, 401)
  assert.equal((await POST(request(publicPath, 'Bearer current', 'POST', body))).status, 404)
  supported = true
  assert.equal((await POST(request(publicPath, 'Bearer current', 'POST', body))).status, 200)
  assert.equal((await POST(request(publicPath, 'Bearer current', 'POST', body))).status, 200)
  assert.deepEqual(changed, Array(2).fill({entry_id: activeID, user_id: accountID}))
})

test('announcement writes require an admin and protect against stale configuration or unsafe links', async () => {
  let operations = 0
  Object.assign(globalThis, {announcementFixture: {admin: {from(table: string) {
    assert.equal(table, 'site_banner')
    let fresh = false
    return {
      update() { operations++; return this },
      eq(field: string, value: unknown) { if (field === 'updated_at') fresh = value === ver; return this },
      select() { return this },
      async maybeSingle() { return {data: fresh ? {message: 'Fixture'} : null} },
    }
  }}}})
  const payload = {kind: 'banner', message: 'Fixture', background: '#000000', foreground: '#ffffff', active: false, dismissible: true, linkUrl: '/pricing', linkLabel: 'Plans', expectedUpdatedAt: ver}
  assert.equal((await PATCH(request(adminPath, 'Bearer current', 'PATCH', payload))).status, 403)
  assert.equal((await PATCH(request(adminPath, 'Bearer admin', 'PATCH', {...payload, linkUrl: 'javascript:alert(1)'}))).status, 400)
  assert.equal(operations, 0)
  assert.equal((await PATCH(request(adminPath, 'Bearer admin', 'PATCH', {...payload, expectedUpdatedAt: '2026-11-24T06:00:00Z'}))).status, 409)
  assert.equal((await PATCH(request(adminPath, 'Bearer admin', 'PATCH', payload))).status, 200)
})


test('members receive an active campaign only through an eligible account, and campaign edits require an admin', async () => {
  const path = '/api/mobile/admin/ultimate-campaign'
  const draft = { title: 'Holiday Ultimate', message: '', enabled: true,
    startsAt: new Date(Date.now() - 60000).toISOString(), endsAt: new Date(Date.now() + 60000).toISOString() }
  let current: string | null = null
  let campaignReads = 0
  const state = {
    apple: false,
    anon: { from() { return {select() { return this }, eq() { return this }, async maybeSingle() { return {data: null} }} }},
    member: { from() { return {select() { return this }, eq() { return this }, order() { return this },
      then(resolve: (value: unknown) => unknown) { return resolve({data: []}) }} }},
    admin: { from(table: string) {
      assert.equal(table, 'native_ultimate_campaign')
      let next: string | null = null
      return {select() { return this }, eq() { return this },
        insert({ value }: { value: string }) { next = value; return this },
        update({ value }: { value: string }) { next = value; return this },
        async maybeSingle() {
          if (next) current = next
          else campaignReads++
          return { data: current ? { value: current } : null }
        },
      }
    } },
  }
  Object.assign(globalThis, {announcementFixture: state})
  assert.equal((await GETCampaign(request(path, 'Bearer current'))).status, 403)
  assert.equal((await PATCHCampaign(request(path, 'Bearer current', 'PATCH', draft))).status, 403)
  assert.equal(campaignReads, 0)

  const first = await PATCHCampaign(request(path, 'Bearer admin', 'PATCH', draft))
  assert.equal(first.status, 200)
  const { campaign } = await first.json()
  assert.equal(campaign.enabled, true)
  assert.equal((await PATCHCampaign(request(path, 'Bearer admin', 'PATCH', { ...draft, expectedRevision: 'old' }))).status, 409)
  const edited = await PATCHCampaign(request(path, 'Bearer admin', 'PATCH', { ...draft, expectedRevision: campaign.revision.toUpperCase() }))
  assert.equal(edited.status, 200)
  const { campaign: updated } = await edited.json()
  assert.equal(updated.id, campaign.id)
  assert.notEqual(updated.revision, campaign.revision)

  const disabledForAccount = await GET(request(publicPath, 'Bearer current'))
  assert.equal((await disabledForAccount.json()).ultimateCampaign, undefined)
  state.apple = true
  const enabledForAccount = await GET(request(publicPath, 'Bearer current'))
  assert.deepEqual((await enabledForAccount.json()).ultimateCampaign, { id: campaign.id,
    title: draft.title, message: '', startsAt: draft.startsAt, endsAt: draft.endsAt })
  const signedOut = await GET(request(publicPath))
  assert.equal((await signedOut.json()).ultimateCampaign, undefined)
})
