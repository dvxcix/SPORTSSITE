import assert from 'node:assert/strict'
import test from 'node:test'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { build } from 'esbuild'
import React, { act } from 'react'

const require = createRequire(import.meta.url)
const { JSDOM } = require('jsdom')
const dom = new JSDOM('<div id="root"></div>', { url: 'https://slipsurge.invalid/feed', pretendToBeVisual: true })
const win = dom.window
class ResizeObserverFixture {
  constructor(private callback: ResizeObserverCallback) {}
  observe(target: Element) { this.callback([{ target, borderBoxSize: [{ inlineSize: 280, blockSize: 256 }], contentRect: { width: 280, height: 256 } } as unknown as ResizeObserverEntry], this as unknown as ResizeObserver) }
  unobserve() {}
  disconnect() {}
}
Object.assign(win, { ResizeObserver: ResizeObserverFixture, matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }) })
Object.assign(globalThis, { window: win, document: win.document, localStorage: win.localStorage, HTMLElement: win.HTMLElement, Element: win.Element, Node: win.Node, SVGElement: win.SVGElement, ResizeObserver: ResizeObserverFixture, getComputedStyle: win.getComputedStyle.bind(win), requestAnimationFrame: win.requestAnimationFrame.bind(win), cancelAnimationFrame: win.cancelAnimationFrame.bind(win), IS_REACT_ACT_ENVIRONMENT: true })
Object.defineProperty(win.HTMLElement.prototype, 'offsetHeight', { get() { return this.tagName === 'SECTION' ? 256 : 44 } })
Object.defineProperty(win.HTMLElement.prototype, 'offsetWidth', { get() { return 280 } })
Object.defineProperty(win.HTMLElement.prototype, 'clientHeight', { get() { return this.tagName === 'SECTION' ? 256 : 44 } })
Object.defineProperty(win.HTMLElement.prototype, 'clientWidth', { get() { return 280 } })
win.HTMLElement.prototype.getBoundingClientRect = function () { return { width: 280, height: this.tagName === 'SECTION' ? 256 : 44, top: 0, right: 280, bottom: 256, left: 0, x: 0, y: 0, toJSON() {} } }
win.HTMLElement.prototype.scrollTo = function ({ top = 0 }: ScrollToOptions) { this.scrollTop = top }

const stubs: Record<string, string> = {
  '@/components/ui/FloatingSurface': `export function FloatingSurface({open,children}){return open?<div role="dialog">{children}</div>:null}`,
  '@/lib/emoji': `export const EMOJI_CATEGORIES=[{label:'Reactions',emoji:[{code:'fire',char:'🔥'},{code:'heart',char:'❤️'}]}];export const useCustomEmojis=()=>[{code:'bos',image_url:'/team-mark.png',category_name:'Teams'}];export const groupCustomEmojisByCategory=items=>[{label:'Teams',emoji:items}];`,
}
const bundle = await build({ entryPoints: ['src/components/social/EmojiPicker.tsx'], bundle: true, write: false, outfile: 'social-emoji.cjs', platform: 'node', format: 'cjs', jsx: 'automatic', external: ['react', 'react-dom'], loader: { '.css': 'empty' }, tsconfig: 'tsconfig.json', plugins: [{ name: 'emoji-fixture', setup(plugin) { plugin.onResolve({ filter: /.*/ }, args => stubs[args.path] ? { path: args.path, namespace: 'stub' } : undefined); plugin.onLoad({ filter: /.*/, namespace: 'stub' }, args => ({ contents: stubs[args.path], loader: 'tsx', resolveDir: resolve('.') })) } }] })
const compiled = { exports: {} as { EmojiPicker: React.ComponentType<{ onSelect: (text: string) => void }> } }
new Function('module', 'exports', 'require', bundle.outputFiles[0].text)(compiled, compiled.exports, require)
const { createRoot } = await import('react-dom/client')

test('licensed emoji grid preserves custom shortcodes, unicode choices, existing recents and keyboard return to search', async () => {
  const selected: string[] = []
  win.localStorage.setItem('slipsurge:recent-emojis', JSON.stringify(['standard:fire']))
  const root = createRoot(document.getElementById('root')!)
  const click = async (label: string) => act(async () => { const button = document.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`); assert.ok(button, label); button.click(); await new Promise(resolve => setTimeout(resolve, 20)) })
  const search = async (value: string) => act(async () => { const input = document.querySelector<HTMLInputElement>('input[aria-label="Search emoji"]')!; Object.getOwnPropertyDescriptor(win.HTMLInputElement.prototype, 'value')!.set!.call(input, value); input.dispatchEvent(new win.Event('input', { bubbles: true })); await new Promise(resolve => setTimeout(resolve, 20)) })
  try {
    await act(async () => { root.render(React.createElement(compiled.exports.EmojiPicker, { onSelect: text => selected.push(text) })); await new Promise(resolve => setTimeout(resolve, 10)) })
    await click('Insert emoji')
    assert.deepEqual(selected, [])
    assert.match(document.body.textContent ?? '', /Recent/)
    await search('fire')
    await click('fire')
    assert.deepEqual(selected, ['🔥'])
    assert.equal(document.querySelector('[role="dialog"]'), null)
    await click('Insert emoji')
    await search('bos')
    assert.equal(document.querySelector('img')?.getAttribute('src'), '/team-mark.png')
    await click('bos')
    assert.deepEqual(selected, ['🔥', ':bos:'])
    assert.equal(JSON.parse(win.localStorage.getItem('slipsurge:recent-emojis')!)[0], 'custom:bos')
    await click('Insert emoji')
    const input = document.querySelector<HTMLInputElement>('input[aria-label="Search emoji"]')!
    await act(async () => { input.focus(); input.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })) })
    assert.equal(document.activeElement?.getAttribute('aria-label'), 'bos')
    await act(async () => document.activeElement?.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true })))
    assert.equal(document.activeElement, input)
  } finally { await act(async () => root.unmount()); win.close() }
})
