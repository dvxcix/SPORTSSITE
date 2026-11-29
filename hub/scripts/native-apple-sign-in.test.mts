import assert from 'node:assert/strict'
import { createHash, generateKeyPairSync, randomBytes, verify } from 'node:crypto'
import * as nodeModule from 'node:module'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { PGlite } from '@electric-sql/pglite'
type ResolveHook = (specifier: string, context: object) => { url: string }
const { registerHooks } = nodeModule as typeof nodeModule & {
  registerHooks(hooks: { resolve: (specifier: string, context: object, nextResolve: ResolveHook) => { url: string } }):
    { deregister(): void }
}
const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === 'server-only') return nextResolve('next/dist/compiled/server-only/empty.js', context)
    return nextResolve(specifier, context)
  },
})
const {
  exchangeAppleCode, openNativeAppleToken, parseNativeAppleCredential, revokeNativeAppleToken, sealNativeAppleToken,
} = await import('../src/lib/nativeAppleCredentials')
hooks.deregister()

const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' })
const config = {
  keyId: 'TESTKEY123', teamId: 'TESTTEAM11', clientId: 'com.slipsurge.ios',
  signingKey: privateKey, encryptionKey: randomBytes(32),
}
const nonce = randomBytes(32).toString('base64url')
const hash = createHash('sha256').update(nonce).digest('hex')
const claims = { iss: 'https://appleid.apple.com', aud: config.clientId, sub: 'apple.subject', nonce: hash, exp: Date.now() / 1000 + 600 }
const token = (value: unknown) => `header.${Buffer.from(JSON.stringify(value)).toString('base64url')}.signature`
const proof = { identityToken: token(claims), authorizationCode: 'code-appstore-reviewer', nonce }

test('a native Apple proof binds Apple’s one-use code to the intended app and the request nonce', async () => {
  assert.deepEqual(parseNativeAppleCredential(proof), proof)
  assert.equal(parseNativeAppleCredential({ ...proof, authorizationCode: 'short' }), null)
  let exchanges = 0
  const apple: typeof fetch = async (url, options) => {
    exchanges++
    assert.equal(url, 'https://appleid.apple.com/auth/token')
    assert.equal(options?.method, 'POST')
    const fields = options?.body as URLSearchParams
    assert.equal(fields.get('client_id'), config.clientId)
    assert.equal(fields.get('grant_type'), 'authorization_code')
    assert.equal(fields.get('code'), proof.authorizationCode)
    const [header, body, signature] = fields.get('client_secret')!.split('.')
    assert.deepEqual(JSON.parse(Buffer.from(header, 'base64url').toString()), { alg: 'ES256', kid: config.keyId })
    assert.equal(JSON.parse(Buffer.from(body, 'base64url').toString()).sub, config.clientId)
    assert.ok(verify('sha256', Buffer.from(`${header}.${body}`),
      { key: publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(signature, 'base64url')))
    return Response.json({ id_token: token(claims), refresh_token: 'apple-refresh' })
  }
  assert.equal(await exchangeAppleCode(config, { ...proof, nonce: 'x'.repeat(43) }, apple), null)
  assert.equal(await exchangeAppleCode(config, { ...proof, identityToken: token({ ...claims, aud: 'other.app' }) }, apple), null)
  assert.equal(exchanges, 0)
  assert.deepEqual(await exchangeAppleCode(config, proof, apple), { subject: claims.sub, refreshToken: 'apple-refresh' })
  assert.equal(exchanges, 1)
  assert.equal(await exchangeAppleCode(config, proof, async () => Response.json({
    id_token: token({ ...claims, sub: 'another.subject' }), refresh_token: 'not-accepted',
  })), null)
  assert.equal(await exchangeAppleCode(config, proof, async () => Response.json({ error: 'invalid_grant' }, { status: 400 })), null)
})

test('Apple revocation uses the stored refresh credential bound to the SlipSurge account', async () => {
  const first = 'cf17eb42-5c6a-4e55-8863-f17e46817560'
  const second = '835501cb-8d90-4bbe-9f5b-1d9bde27019e'
  const ciphertext = sealNativeAppleToken(config.encryptionKey, first, 'apple-refresh')
  assert.equal(openNativeAppleToken(config.encryptionKey, first, ciphertext), 'apple-refresh')
  assert.throws(() => openNativeAppleToken(config.encryptionKey, second, ciphertext))
  await revokeNativeAppleToken(config, first, ciphertext, async (url, options) => {
    assert.equal(url, 'https://appleid.apple.com/auth/revoke')
    const fields = options?.body as URLSearchParams
    assert.equal(fields.get('token'), 'apple-refresh')
    assert.equal(fields.get('token_type_hint'), 'refresh_token')
    return new Response(null, { status: 200 })
  })
  await assert.rejects(() => revokeNativeAppleToken(config, first, ciphertext, async () => new Response(null, { status: 503 })))
})

test('migrations keep Apple credentials private and preserve original reports while blocking direct message reports', async () => {
  const db = new PGlite()
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role bypassrls;
      create schema auth;
      create table auth.users (id uuid primary key);
      create table public.reports (target_type text not null
        constraint reports_target_type_check check (target_type in ('post','user','comment','group','page','event','blog')));
      alter table public.reports enable row level security;
      grant insert on public.reports to authenticated, service_role;
      create policy existing_member_reports on public.reports for insert to authenticated with check (true);
    `)
    for (const name of ['20261129123111_native_apple_sign_in_tokens', '20261129123504_native_message_reports']) {
      await db.exec(await readFile(new URL(`../supabase/migrations/${name}.sql`, import.meta.url), 'utf8'))
    }
    const access = await db.query(`select
      has_table_privilege('authenticated','public.native_apple_sign_in_tokens','SELECT') as member_read,
      has_table_privilege('anon','public.native_apple_sign_in_tokens','SELECT') as anonymous_read,
      has_table_privilege('service_role','public.native_apple_sign_in_tokens','UPDATE') as service_write
    `)
    assert.deepEqual(access.rows, [{ member_read: false, anonymous_read: false, service_write: true }])
    await db.exec("set role authenticated; insert into public.reports values ('post');")
    await assert.rejects(() => db.exec("insert into public.reports values ('group_message');"), /row-level security/)
    await db.exec("reset role; set role service_role; insert into public.reports values ('message'), ('group_message'), ('game_room_message');")
  } finally {
    await db.close()
  }
})
