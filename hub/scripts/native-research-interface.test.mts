import assert from 'node:assert/strict'
import test from 'node:test'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { build } from 'esbuild'
import React, { act } from 'react'

const require = createRequire(import.meta.url), { JSDOM } = require('jsdom')
const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'https://www.slipsurge.com', pretendToBeVisual: true })
Object.assign(globalThis, { window: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement, IS_REACT_ACT_ENVIRONMENT: true })
Object.defineProperty(dom.window.HTMLElement.prototype, 'offsetParent', { get() { return this.isConnected ? document.body : null } })
dom.window.matchMedia = () => ({ matches: true })
const { createRoot } = await import('react-dom/client')
const built = await build({ stdin: { contents: `export {ResearchBoardTabs} from './src/components/layout/ResearchBoardTabs';export {ResearchSectionNav} from './src/components/research/ResearchSectionNav';export {ResearchNavGroup} from './src/components/layout/ResearchNavGroup'`, resolveDir: resolve('.'), loader: 'tsx' }, bundle: true, write: false, outfile: 'native-research.cjs', platform: 'node', format: 'cjs', jsx: 'automatic', external: ['react', 'react-dom'], tsconfig: 'tsconfig.json', loader: { '.css': 'empty' } })
const mod = { exports: {} as Record<string, React.ComponentType<Record<string, unknown>>> }
new Function('module', 'exports', 'require', built.outputFiles[0].text)(mod, mod.exports, require)
const buttons = () => [...document.querySelectorAll<HTMLButtonElement>('button')]
const button = (name: string) => buttons().find(node => node.textContent === name || node.getAttribute('aria-label') === name)!
async function mounted(name: string, props: Record<string, unknown>, run: (host: HTMLElement) => Promise<void>) {
  const host = document.createElement('div'); document.body.append(host)
  const root = createRoot(host)
  try { await act(async () => root.render(React.createElement(mod.exports[name], props))); await run(host) }
  finally { await act(async () => root.unmount()); host.remove() }
}

for (const sport of ['NBA', 'NFL']) test(`${sport} picker exposes every tool, traps focus, selects once and restores its trigger`, async () => {
  const selections: string[] = []
  await mounted('ResearchBoardTabs', { sport, value: sport === 'NBA' ? 'research' : '', onSelect: (value: string) => selections.push(value) }, async () => {
    const trigger = button(`${sport} tools: All tools`); trigger.focus()
    await act(async () => trigger.click())
    await act(async () => { await new Promise<void>(resolve => window.requestAnimationFrame(() => resolve())) })
    const dialog = document.querySelector<HTMLElement>('[role="dialog"]')!
    assert.equal(dialog.getAttribute('aria-label'), `${sport} research tools`)
    assert.equal(dialog.querySelectorAll('section button').length, sport === 'NBA' ? 17 : 6)
    assert.equal(new Set([...dialog.querySelectorAll('section button')].map(node => node.textContent)).size, sport === 'NBA' ? 17 : 6)
    assert.equal(document.body.style.overflow, 'hidden')
    const first = dialog.querySelector<HTMLButtonElement>('button')!, last = [...dialog.querySelectorAll<HTMLButtonElement>('button')].at(-1)!
    first.focus()
    await act(async () => first.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true })))
    assert.ok(document.activeElement === last, 'Shift+Tab wraps to last tool')
    await act(async () => last.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Tab', bubbles: true })))
    assert.ok(document.activeElement === first, 'Tab wraps to first control')
    const choice = [...dialog.querySelectorAll<HTMLButtonElement>('section button')].find(node => node.textContent === (sport === 'NBA' ? 'Ladders' : 'Matchup Lab'))!
    await act(async () => choice.click())
    assert.deepEqual(selections, [sport === 'NBA' ? 'ladders' : 'research'])
    assert.equal(document.querySelector('[role="dialog"]'), null)
    assert.ok(document.activeElement === trigger, 'Closing returns focus to the trigger')
    assert.equal(document.body.style.overflow, '')
    await act(async () => trigger.click())
    await act(async () => window.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })))
    assert.equal(document.querySelector('[role="dialog"]'), null)
    assert.ok(document.activeElement === trigger, 'Closing returns focus to the trigger')
  })
})

test('player research rail keeps sections visible, supports keyboard navigation and controlled selection', async () => {
  const changes: string[] = []
  await mounted('ResearchSectionNav', { label: 'Player research view', presentation: 'rail', value: 'overview', items: [{ value: 'overview', label: 'Overview' }, { value: 'tracking', label: 'Game tracking' }, { value: 'markets', label: 'All odds' }], onChange: (value: string) => changes.push(value) }, async host => {
    assert.equal(host.querySelector('select'), null)
    assert.equal(host.querySelectorAll('button').length, 3)
    const first = button('Overview'), last = button('All odds'); first.focus()
    await act(async () => first.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'End', bubbles: true })))
    assert.equal(document.activeElement, last)
    await act(async () => last.click())
    assert.deepEqual(changes, ['markets'])
    await act(async () => last.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })))
    assert.equal(document.activeElement, first)
  })
})

test('sidebar categories retain the complete disclosure and stable accessible relationship', async () => {
  await mounted('ResearchNavGroup', { label: 'Boards', active: true, children: React.createElement('a', { href: '/the-paint?view=first-basket' }, 'First Basket') }, async host => {
    const toggle = host.querySelector('button')!, panel = host.querySelector('div')!
    assert.equal(toggle.getAttribute('aria-controls'), panel.id)
    assert.equal(toggle.getAttribute('aria-expanded'), 'true')
    await act(async () => toggle.click())
    assert.equal(panel.hidden, true)
    assert.equal(host.querySelector('a')?.getAttribute('href'), '/the-paint?view=first-basket')
    await act(async () => toggle.click())
    assert.equal(panel.hidden, false)
  })
})
