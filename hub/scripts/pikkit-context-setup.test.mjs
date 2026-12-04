import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'

const require = createRequire(new URL('../package.json', import.meta.url))
const ts = require('typescript')
const source = readFileSync(new URL('../src/app/api/admin/pikkit-context/route.ts', import.meta.url), 'utf8')
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText

function fixture(options = {}) {
  const calls = []
  const setup = { contextId: 'new-context', sessionId: 'manual-session', liveViewUrl: 'https://fixture.test/live', region: 'us-east-1', continuity: options.fresh ? 'new-context' : 'persisted-context', expiresAt: '2026-12-04T01:15:00Z' }
  const imports = {
    'next/server': { NextResponse: { json: Response.json } },
    '@/lib/supabase/server': { createClient: async () => ({
      auth: { getUser: async () => ({ data: { user: options.signedOut ? null : { id: 'admin' } }, error: options.authError ? Error('private-auth-detail') : null }) },
      from: () => ({ select: () => ({ eq: () => ({ single: async () => ({ data: { account_type: options.role ?? 'admin' }, error: options.profileError ? Error('private-profile-detail') : null }) }) }) }),
    }) },
    '@/lib/browserbase': { createPersistentContext: async (...args) => { calls.push(args); if (options.failure) throw Error(options.failure); return setup } },
    '@/lib/mlbOffseason': { MLB_HIBERNATING: true },
    '@/lib/safeApiError': { safeApiError: (_scope, _cause, message, status) => Response.json({ error: message }, { status }) },
  }
  const routeModule = { exports: {} }
  new Function('require', 'module', 'exports', 'console', compiled)(name => { assert.ok(name in imports, name); return imports[name] }, routeModule, routeModule.exports, { info() {} })
  return { calls, setup, get: () => routeModule.exports.GET({ nextUrl: new URL(`https://www.slipsurge.com/api/admin/pikkit-context${options.fresh ? '?fresh=1' : ''}`) }) }
}

test('only a verified admin can open context setup', async () => {
  for (const [options, status] of [[{ signedOut: true }, 401], [{ authError: true }, 401], [{ role: 'member' }, 403], [{ profileError: true }, 403]]) {
    const f = fixture(options)
    const response = await f.get()
    assert.equal(response.status, status)
    assert.equal(response.headers.get('Cache-Control'), 'private, no-store')
    assert.deepEqual(f.calls, [])
  }
})

test('normal and explicit fresh setup return the prepared session without caching Live View credentials', async () => {
  for (const fresh of [false, true]) {
    const f = fixture({ fresh })
    const response = await f.get()
    const body = await response.json()
    assert.equal(response.status, 200)
    assert.equal(response.headers.get('Cache-Control'), 'private, no-store')
    assert.deepEqual(f.calls, [['https://app.pikkit.com/leagues/nba', { fresh }]])
    assert.equal(body.contextId, f.setup.contextId)
    assert.equal(body.liveViewUrl, f.setup.liveViewUrl)
    assert.equal(body.region, 'us-east-1')
    assert.equal(body.verification, 'manual')
    assert.match(body.instructions, /Reopen liveViewUrl/)
    assert.match(body.afterLogin, /PIKKIT_CONTEXT_ID/)
  }
})

test('busy setup returns a useful conflict and provider failures stay private', async () => {
  for (const [failure, status] of [['Shared browser setup is busy; retry after the current session finishes', 409], ['The configured context is in use by automation; retry manual setup after it finishes', 409], ['The configured context is in use; wait before starting a fresh manual login', 409], ['private-provider-token-and-SQL-detail', 502]]) {
    const f = fixture({ failure })
    const response = await f.get()
    const body = await response.json()
    assert.equal(response.status, status)
    assert.equal(response.headers.get('Cache-Control'), 'private, no-store')
    assert.ok(body.error)
    assert.doesNotMatch(JSON.stringify(body), /private-provider|token-and-SQL/)
    assert.equal(f.calls.length, 1)
  }
})
