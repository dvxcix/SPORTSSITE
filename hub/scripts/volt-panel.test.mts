import assert from 'node:assert/strict'
import test from 'node:test'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { build } from 'esbuild'
import { act, createElement } from 'react'
const require = createRequire(import.meta.url), { JSDOM } = require('jsdom')
const dom = new JSDOM('<html><body></body></html>', { url: 'https://www.slipsurge.com', pretendToBeVisual: true })
Object.assign(globalThis, { window: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement, Node: dom.window.Node, IS_REACT_ACT_ENVIRONMENT: true })
dom.window.HTMLElement.prototype.scrollIntoView = () => {}
const { createRoot } = await import('react-dom/client')
const mocks: Record<string, string> = {
  '@/app/the-paint/PaintGameMarketCard': "import React from 'react';export function PaintGameMarketCard(){return <article/>}",
  '@/app/the-sideline/NflGameMarketCard': "import React from 'react';export function NflGameMarketCard(){return <article/>}",
  '@/app/the-paint/PaintPrice': "import React from 'react';export function PaintPriceValue(){return <span/>}",
  'next/navigation': "export const usePathname=()=>'/the-paint'",
  'next/link': "import React from 'react';export default function Link(props){return <a {...props}/>}",
  '@/components/ui/ModalSurface': "import React from 'react';export function ModalSurface({open,children}){return open?<section role='dialog'>{children}</section>:null}",
  '@/components/ui/SafeImage': "import React from 'react';export function SafeImage(props){return <img {...props}/>}",
}
const built = await build({ stdin: { contents: "export {VoltPanel} from './src/components/volt/VoltPanel'", resolveDir: resolve('.'), loader: 'tsx' }, bundle: true, write: false, outfile: 'panel.cjs', platform: 'node', format: 'cjs', jsx: 'automatic', external: ['react', 'react-dom'], tsconfig: 'tsconfig.json', loader: { '.css': 'empty' }, plugins: [{ name: 'panel-fixture', setup(b) { b.onResolve({ filter: /.*/ }, args => args.path in mocks ? { path: args.path, namespace: 'stub' } : undefined); b.onLoad({ filter: /.*/, namespace: 'stub' }, args => ({ contents: mocks[args.path], loader: 'tsx' })) } }] })
const target = { exports: {} as { VoltPanel: React.ComponentType<{ open: boolean; onClose: () => void }> } }
new Function('module', 'exports', 'require', built.outputFiles.find(f => f.path.endsWith('.cjs'))!.text)(target, target.exports, require)
test('stopping a streamed request never submits its restored draft as another paid provider call', async () => {
  const original = globalThis.fetch, root = createRoot(document.body), sparkId = '00000000-0000-4000-8000-000000000001'; let requests = 0
  globalThis.fetch = (async (url, init) => {
    if (url === '/api/volt/run') { requests++; return new Promise((_resolve, reject) => init?.signal?.addEventListener('abort', () => reject(new DOMException('Stopped', 'AbortError')), { once: true })) }
    if (init?.method === 'POST') return Response.json({ chat: { id: sparkId, spark_id: sparkId } })
    return Response.json({ sparks: [{ id: sparkId, name: 'VOLT', color: '#b4f64a', jersey: 'nba', number: 7 }], chats: [], usage: { requests: 0, inputTokens: 0, outputTokens: 0, estimatedCostUsd: 0, toolCalls: 0, uncertainRequests: 0 }, providerReady: true, paidCredits: false })
  }) as typeof fetch
  try {
    await act(async () => root.render(createElement(target.exports.VoltPanel, { open: true, onClose: () => {} })))
    assert.doesNotMatch(document.querySelector('[role="dialog"]')!.textContent ?? '', /Opus|Medium|Private pilot|AI research companion|credits off/)
    const area = document.querySelector('textarea')!, descriptor = Object.getOwnPropertyDescriptor(dom.window.HTMLTextAreaElement.prototype, 'value')!
    await act(async () => { descriptor.set!.call(area, 'Test interruption'); area.dispatchEvent(new dom.window.Event('input', { bubbles: true })) })
    await act(async () => { document.querySelector('form')!.dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true })); await new Promise(resolve => setTimeout(resolve, 0)) })
    assert.equal(requests, 1)
    await act(async () => { descriptor.set!.call(area, 'My next question'); area.dispatchEvent(new dom.window.Event('input', { bubbles: true })) })
    const stop = document.querySelector('[aria-label="Stop research"]') as HTMLButtonElement
    assert.equal(stop.type, 'button')
    await act(async () => { stop.click(); await new Promise(resolve => setTimeout(resolve, 0)) })
    assert.equal(requests, 1); assert.equal(document.querySelector('[aria-label="Stop research"]'), null); assert.equal((document.querySelector('textarea') as HTMLTextAreaElement).value, 'My next question')
  } finally { await act(async () => root.unmount()); globalThis.fetch = original }
})
