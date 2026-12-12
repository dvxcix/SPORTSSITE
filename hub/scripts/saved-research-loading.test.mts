import assert from 'node:assert/strict'
import test from 'node:test'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { build } from 'esbuild'
import { act, createElement, type ComponentType } from 'react'

const require = createRequire(import.meta.url), { JSDOM } = require('jsdom')
const dom = new JSDOM('<html><body></body></html>', { url: 'https://www.slipsurge.com' })
Object.assign(globalThis, { window: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement, IS_REACT_ACT_ENVIRONMENT: true })
const { createRoot } = await import('react-dom/client')
const fixture = { reads: 0 }
;(globalThis as typeof globalThis & { savedResearchFixture: typeof fixture }).savedResearchFixture = fixture
const stubs: Record<string, string> = {
  'next/dynamic': `import React,{lazy,Suspense} from 'react';export default loader=>{const Child=lazy(()=>loader().then(component=>({default:component})));return props=><Suspense fallback={null}><Child {...props}/></Suspense>}`,
  '@/context/AuthContext': `const auth={user:{id:'member'},profile:{account_type:'admin'}};export const useAuth=()=>auth`,
  '@/lib/myPicks': `export async function fetchMyPicks(){globalThis.savedResearchFixture.reads++;return []}`,
  '@/lib/supabase/client': `export const createClient=()=>({channel:()=>{const c={on:()=>c,subscribe:()=>c};return c},removeChannel:()=>{}})`,
  '@/components/social/PostCardClient': `export const PostCardClient=()=>null`,
  '@/lib/useDraggableFab': `export const useDraggableFab=()=>({ref:()=>{},handlers:{},style:{}})`,
  '@/components/dugout/WatchlistPanel': `import React from 'react';export const WatchlistButton=({initialOpen})=>initialOpen?<div role="dialog" aria-label="Watchlist"/>:null`,
  '@/components/ui/ModalSurface': `import React from 'react';import {createPortal} from 'react-dom';export const ModalSurface=({open,onClose,children})=>open?createPortal(<section role="dialog"><button aria-label="Close test panel" onClick={onClose}/>{children}</section>,document.body):null`,
}
const bundle = await build({ stdin: { contents: "export {SavedResearchHosts} from './src/components/layout/SavedResearchHosts'", resolveDir: resolve('.'), loader: 'tsx' }, bundle: true, write: false, outfile: 'saved.cjs', platform: 'node', format: 'cjs', jsx: 'automatic', external: ['react', 'react-dom'], tsconfig: 'tsconfig.json', plugins: [{ name: 'saved-fixture', setup(b) { b.onResolve({ filter: /.*/ }, args => args.path in stubs ? { path: args.path, namespace: 'stub' } : undefined); b.onLoad({ filter: /.*/, namespace: 'stub' }, args => ({ contents: stubs[args.path], loader: 'tsx' })) } }] })
const target = { exports: {} as { SavedResearchHosts: ComponentType } }
new Function('require', 'module', 'exports', bundle.outputFiles[0].text)(require, target, target.exports)

test('hidden saved panels do no picks reads; the first click opens and closed panels stop refreshing', async () => {
  const host = document.createElement('div'); document.body.append(host)
  const root = createRoot(host)
  const event = async (name: string) => act(async () => { window.dispatchEvent(new dom.window.Event(name)) })
  try {
    await act(async () => root.render(createElement(target.exports.SavedResearchHosts)))
    await event('focus'); await event('ss:picks-updated')
    assert.equal(fixture.reads, 0)
    assert.equal(document.querySelector('[role="dialog"]'), null)
    await event('ss:open-my-picks')
    assert.equal(fixture.reads, 1)
    assert.ok(document.querySelector('[role="dialog"]'))
    await act(async () => (document.querySelector('[aria-label="Close test panel"]') as HTMLButtonElement).click())
    await event('focus'); await event('ss:picks-updated')
    assert.equal(fixture.reads, 1)
    await event('ss:open-my-picks')
    assert.equal(fixture.reads, 2)
    assert.ok(document.querySelector('[role="dialog"]'))
    await event('ss:open-watchlist')
    assert.ok(document.querySelector('[aria-label="Watchlist"]'))
  } finally { await act(async () => root.unmount()); host.remove() }
})
