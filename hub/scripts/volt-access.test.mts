import assert from 'node:assert/strict'
import test from 'node:test'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { build } from 'esbuild'
const state = { signed: true, account: 'user', error: false, mfa: false }
Object.assign(globalThis, { voltAccessFixture: state })
const result = await build({ stdin: { contents: "export {requireVoltAdmin} from './src/lib/volt/access'", loader: 'ts', resolveDir: resolve('.') }, bundle: true, write: false, platform: 'node', format: 'cjs', tsconfig: 'tsconfig.json', plugins: [{ name: 'auth-fixture', setup(b) {
  b.onResolve({ filter: /^(server-only|@\/lib\/requireTier|next\/server)$/ }, args => ({ path: args.path, namespace: 'stub' }))
  b.onLoad({ filter: /.*/, namespace: 'stub' }, args => ({ contents: args.path === 'server-only' ? '' : args.path === 'next/server' ? 'export const NextResponse={json:(body,options)=>Response.json(body,options)}' : `export async function resolveAuthedClient(){const s=globalThis.voltAccessFixture;return {userId:s.signed?'verified-id':null,supabase:{from(){const query={select(){return query},eq(){return query},async maybeSingle(){return {data:{account_type:s.account},error:s.error}}};return query},auth:{mfa:{async getAuthenticatorAssuranceLevel(){return {data:{currentLevel:'aal1',nextLevel:s.mfa?'aal2':'aal1'},error:null}}}}}}}`, loader: 'js' }))
} }] })
const target = { exports: {} as { requireVoltAdmin: (r: Request) => Promise<{ userId?: string; error?: Response }> } }
new Function('module', 'exports', 'require', result.outputFiles[0].text)(target, target.exports, createRequire(import.meta.url))
test('pilot rejects guests, members, beta-style access, stale auth failures and unverified MFA', async () => {
  const gate = () => target.exports.requireVoltAdmin(new Request('https://www.slipsurge.com/api/volt'))
  state.signed = false; assert.equal((await gate()).error?.status, 401)
  state.signed = true; state.account = 'user'; assert.equal((await gate()).error?.status, 403)
  state.account = 'creator'; assert.equal((await gate()).error?.status, 403)
  state.account = 'admin'; state.error = true; assert.equal((await gate()).error?.status, 503)
  state.error = false; state.mfa = true; assert.equal((await gate()).error?.status, 403)
  state.mfa = false; assert.equal((await gate()).userId, 'verified-id')
})
test('cross-origin state-changing requests are rejected even for a verified admin', async () => {
  const denied = await target.exports.requireVoltAdmin(new Request('https://www.slipsurge.com/api/volt', { method: 'POST', headers: { Origin: 'https://other.invalid' } }))
  assert.equal(denied.error?.status, 403)
  assert.equal((await target.exports.requireVoltAdmin(new Request('https://www.slipsurge.com/api/volt', { method: 'POST', headers: { Origin: 'https://www.slipsurge.com' } }))).userId, 'verified-id')
})
