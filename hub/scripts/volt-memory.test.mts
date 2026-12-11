import assert from 'node:assert/strict'
import test from 'node:test'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { build } from 'esbuild'

const calls: { field: string; value: unknown }[][] = []
Object.assign(globalThis, { voltMemoryQueries: calls })
const stub = `export function createAdminClient(){return {from(table){const filters=[];globalThis.voltMemoryQueries.push(filters);const q={select(){return q},eq(field,value){filters.push({field,value});return q},ilike(field,value){filters.push({field,value});return q},order(){return q},limit(){return q},abortSignal(){return Promise.resolve({data:[{id:'one',chat_id:'chat',prompt:'Brunson points',answer:'Historical note',created_at:'2026-12-10T18:00:00Z'}],error:null})}};return q}}}`
const built = await build({ stdin: { contents: "export {recallVoltResearch} from './src/lib/volt/memory'", resolveDir: resolve('.'), loader: 'ts' }, bundle: true, write: false, platform: 'node', format: 'cjs', tsconfig: 'tsconfig.json', plugins: [{ name: 'memory-storage', setup(b) { b.onResolve({ filter: /^(server-only|@\/lib\/supabase\/admin)$/ }, a => ({ path: a.path, namespace: 'stub' })); b.onLoad({ filter: /.*/, namespace: 'stub' }, a => ({ contents: a.path === 'server-only' ? '' : stub, loader: 'js' })) } }] })
const target = { exports: {} as { recallVoltResearch: (owner: string, value: unknown, signal: AbortSignal) => Promise<{ data: { historicalNotesOnly: boolean; conversations: unknown[] } }> } }
new Function('module', 'exports', 'require', built.outputFiles[0].text)(target, target.exports, createRequire(import.meta.url))

test('recall queries only the verified owner’s completed research and treats results as historical notes', async () => {
  const result = await target.exports.recallVoltResearch('verified-owner', { query: 'Brunson%_' }, new AbortController().signal)
  assert.equal(calls.length, 2)
  for (const filters of calls) {
    assert.ok(filters.some(f => f.field === 'user_id' && f.value === 'verified-owner'))
    assert.ok(filters.some(f => f.field === 'status' && f.value === 'complete'))
    assert.ok(filters.some(f => f.value === '%Brunson\\%\\_%'))
  }
  assert.equal(result.data.historicalNotesOnly, true); assert.equal(result.data.conversations.length, 1)
  for (const query of ['a', 'x'.repeat(81)]) await assert.rejects(target.exports.recallVoltResearch('verified-owner', { query }, new AbortController().signal))
})
