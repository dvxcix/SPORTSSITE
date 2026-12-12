import assert from 'node:assert/strict'
import test, { after } from 'node:test'
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { build } from 'esbuild'
import { compile } from 'tailwindcss'
import { act, createElement as h, useState, type ComponentType, type ReactNode } from 'react'
import type { SiteSelectProps } from '../src/components/ui/SiteSelect'
import type * as SelectParts from '../src/components/premium/animated-select'

const require = createRequire(import.meta.url)
const { JSDOM } = require('jsdom')
const dom = new JSDOM('<!doctype html><html><head></head><body></body></html>', { url: 'https://slipsurge.invalid/design-review', pretendToBeVisual: true })
const win = dom.window
Object.defineProperty(win, 'matchMedia', { value: (query: string) => ({ matches: query.includes('prefers-reduced-motion'), media: query, onchange: null, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent() { return true } }) })
class ResizeObserverFixture { observe() {} unobserve() {} disconnect() {} }
class IntersectionObserverFixture { observe() {} unobserve() {} disconnect() {} }
Object.assign(globalThis, { window: win, document: win.document, HTMLElement: win.HTMLElement, HTMLInputElement: win.HTMLInputElement, HTMLButtonElement: win.HTMLButtonElement, HTMLSelectElement: win.HTMLSelectElement, Element: win.Element, SVGElement: win.SVGElement, Node: win.Node, NodeFilter: win.NodeFilter, ShadowRoot: win.ShadowRoot, Document: win.Document, Event: win.Event, MouseEvent: win.MouseEvent, KeyboardEvent: win.KeyboardEvent, FocusEvent: win.FocusEvent, MutationObserver: win.MutationObserver, ResizeObserver: ResizeObserverFixture, IntersectionObserver: IntersectionObserverFixture, getComputedStyle: win.getComputedStyle.bind(win), requestAnimationFrame: win.requestAnimationFrame.bind(win), cancelAnimationFrame: win.cancelAnimationFrame.bind(win), IS_REACT_ACT_ENVIRONMENT: true })
Object.defineProperty(globalThis, 'navigator', { value: win.navigator, configurable: true })
Object.defineProperty(win, 'ResizeObserver', { value: ResizeObserverFixture })
Object.defineProperty(win, 'IntersectionObserver', { value: IntersectionObserverFixture })
win.HTMLElement.prototype.scrollIntoView = function () {}
const { createRoot } = await import('react-dom/client')

// The adapter, licensed modal, Headless UI portal/focus handling, motion, and CSS
// module are real. Only browser APIs absent from JSDOM are supplied above.
const bundle = await build({ stdin: { contents: "export { CreatorDialog } from './src/components/creator/CreatorDialog'; export { SiteSelect } from './src/components/ui/SiteSelect'; export * from './src/components/premium/animated-select'", resolveDir: resolve('.'), loader: 'tsx' }, bundle: true, write: false, outfile: 'creator-dialog.cjs', platform: 'node', format: 'cjs', jsx: 'automatic', tsconfig: 'tsconfig.json', external: ['react', 'react-dom', 'react-dom/client', 'motion/react'] })
type DialogProps = { title: string; description?: string; onClose: () => void; children?: ReactNode; busy?: boolean }
const fixture = { exports: {} as { CreatorDialog: ComponentType<DialogProps>; SiteSelect: ComponentType<SiteSelectProps> } & typeof SelectParts }
new Function('require', 'module', 'exports', bundle.outputFiles.find(file => file.path.endsWith('.cjs'))!.text)(require, fixture, fixture.exports)
const { CreatorDialog, SiteSelect, AnimatedSelect, AnimatedSelectTrigger, AnimatedSelectContent, AnimatedSelectItem } = fixture.exports
const utilities = await compile('@tailwind utilities;')
const stylesheet = document.createElement('style')
stylesheet.textContent = bundle.outputFiles.filter(file => file.path.endsWith('.css')).map(file => file.text).join('\n') + utilities.build(['relative', 'fixed', 'z-[100]', 'z-[101]', 'z-[120]', 'z-[1]', 'z-[var(--layer-modal)]'])
document.head.append(stylesheet)
const modalLayer = readFileSync('src/app/globals.css', 'utf8').match(/--layer-modal:\s*(\d+)/)?.[1]
assert.ok(modalLayer)
document.documentElement.style.setProperty('--layer-modal', modalLayer)

async function settle() { await act(async () => { await new Promise(resolve => setTimeout(resolve, 35)) }) }
async function mount(Component: ComponentType) {
  const opener = document.createElement('button'); opener.textContent = 'Open flow'; document.body.append(opener); opener.focus()
  const host = document.createElement('div'); document.body.append(host)
  const root = createRoot(host)
  await act(async () => root.render(h(Component))); await settle()
  return { opener, host, close: async () => { await act(async () => root.unmount()); await settle(); host.remove(); opener.remove() } }
}
function panel(title: string) {
  const heading = [...document.querySelectorAll('h2')].find(element => element.textContent === title)
  assert.ok(heading, 'Real modal heading must render: ' + title)
  const body = heading.closest('[role="dialog"]')?.querySelector('[data-creator-dialog-body]')
  assert.ok(body)
  return body.parentElement!
}
async function click(element: HTMLElement) { await act(async () => element.click()); await settle() }
async function escape() { await act(async () => (document.activeElement ?? document.body).dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))); await settle() }

test('actual CreatorDialog DOM and compiled CSS put content above its backdrop inside the original modal layer', async () => {
  const ui = await mount(() => h(CreatorDialog, { title: 'Create a community', description: 'Existing form', onClose() {} }, h('input', { 'aria-label': 'Community name' })))
  try {
    const content = panel('Create a community')
    const viewport = content.parentElement!.parentElement!
    const backdrop = document.querySelector<HTMLElement>('[class*="dialogOverlay"]')!
    const root = content.closest<HTMLElement>('[role="dialog"]')!
    assert.ok(backdrop && root)
    assert.equal(backdrop.parentElement, viewport.parentElement, 'Backdrop and viewport must share the same stacking context')
    assert.ok(root.classList.contains('z-[var(--layer-modal)]'), 'Outer application modal layer must stay intact')
    assert.equal(root.classList.contains('z-[100]'), false)
    assert.equal(viewport.classList.contains('z-[101]'), false, 'Adapter must replace the licensed default viewport layer')
    assert.equal(getComputedStyle(backdrop).zIndex, '0')
    assert.equal(getComputedStyle(viewport).zIndex, '1')
    assert.ok(Number(getComputedStyle(viewport).zIndex) > Number(getComputedStyle(backdrop).zIndex))
    assert.equal(root.contains(document.activeElement), true, 'Initial focus remains within the actual Headless UI dialog')
  } finally { await ui.close() }
})

test('busy CreatorDialog keeps close and Escape guarded, then restores its opener after an allowed close', async () => {
  let busy = true, closed = 0
  let redraw: (() => void) | undefined
  function Fixture() {
    const [open, setOpen] = useState(true)
    const [, refresh] = useState(0)
    redraw = () => refresh(value => value + 1)
    return open ? h(CreatorDialog, { title: 'Commerce confirmation', busy, onClose: () => { closed++; setOpen(false) } }, h('input', { 'aria-label': 'Existing field' })) : null
  }
  const ui = await mount(Fixture)
  try {
    const close = document.querySelector<HTMLButtonElement>('[aria-label="Close Commerce confirmation"]')!
    assert.equal(close.disabled, true)
    await click(close); await escape()
    assert.equal(closed, 0)
    assert.ok(panel('Commerce confirmation'))
    busy = false
    await act(async () => redraw!()); await settle()
    await click(document.querySelector<HTMLButtonElement>('[aria-label="Close Commerce confirmation"]')!)
    assert.equal(closed, 1)
    assert.equal(document.querySelector('[data-creator-dialog-body]'), null)
    assert.equal(document.activeElement, ui.opener)
  } finally { await ui.close() }
})

const choices = [{ value: '', label: 'No selection' }, { value: 'a', label: 'Alpha' }, { value: 'b', label: 'Beta' }]
function trigger(label: string) {
  const element = document.querySelector<HTMLButtonElement>(`button[aria-label^="${label}"]`)
  assert.ok(element, 'Missing real select trigger: ' + label)
  return element
}
function listbox() {
  const element = document.querySelector<HTMLElement>('[role="listbox"]')
  assert.ok(element, 'The licensed menu must open')
  return element
}
async function menuClosed() {
  for (let attempt = 0; attempt < 20; attempt++) {
    if (!document.querySelector('[role="listbox"]')) return
    await settle()
  }
  assert.equal(document.querySelectorAll('[role="listbox"]').length, 0, 'Menu exit must finish')
}

test('default nonmodal select uses its real portal and preserves value, selection and Escape focus', async () => {
  const changes: string[] = []
  function Fixture() {
    const [value, setValue] = useState('a')
    return h(SiteSelect, { 'aria-label': 'Outside field', value, options: choices, onValueChange: next => { changes.push(next); setValue(next) } })
  }
  const ui = await mount(Fixture)
  try {
    await click(trigger('Outside field'))
    assert.ok(listbox().closest('[data-headlessui-portal]'))
    assert.equal(ui.host.contains(listbox()), false)
    await click(document.querySelector<HTMLElement>('[role="option"][data-value="b"]')!)
    await menuClosed()
    assert.deepEqual(changes, ['b'])
    assert.match(trigger('Outside field').textContent ?? '', /Beta/)
    await click(trigger('Outside field'))
    await escape()
    await menuClosed()
    assert.ok(document.activeElement === trigger('Outside field'), 'Escape returns focus to the trigger')
    assert.deepEqual(changes, ['b'])
  } finally { await ui.close() }
})

test('actual CreatorDialog select stays within its modal portal group and never dismisses its parent while selecting or escaping', async () => {
  let closed = 0
  const changes: string[] = []
  function Fixture() {
    const [value, setValue] = useState('a')
    return h(CreatorDialog, { title: 'Modal selection', onClose: () => { closed++ } }, h(SiteSelect, { 'aria-label': 'Modal field', value, options: choices, searchable: true, onValueChange: next => { changes.push(next); setValue(next) } }))
  }
  const ui = await mount(Fixture)
  try {
    await click(trigger('Modal field'))
    const root = panel('Modal selection').closest('[role="dialog"]')!
    const menu = listbox().parentElement!
    const portal = listbox().closest<HTMLElement>('[data-headlessui-portal]')!
    assert.ok(root.contains(portal), 'Headless UI must register and mount the select portal within the active dialog')
    assert.equal(Boolean(portal.closest('[inert]')), false, 'The menu must not be made inert as background content')
    assert.equal(Boolean(portal.closest('[aria-hidden="true"]')), false)
    assert.equal(Boolean(menu.closest('[data-creator-dialog-body]')), false, 'Viewport coordinates must not be placed in the transformed/scrolled panel')
    assert.equal(getComputedStyle(menu).position, 'fixed')
    assert.equal(getComputedStyle(menu).zIndex, '120')
    assert.ok(root.contains(document.activeElement))
    const search = document.querySelector<HTMLInputElement>('input[role="combobox"]')!
    assert.ok(document.activeElement === search, 'Search receives focus inside the modal portal group')
    await act(async () => {
      Object.getOwnPropertyDescriptor(win.HTMLInputElement.prototype, 'value')!.set!.call(search, 'beta')
      search.dispatchEvent(new win.Event('input', { bubbles: true }))
    })
    await settle()
    assert.equal(document.querySelectorAll('[role="option"]').length, 1, 'Real search filters the modal menu')
    assert.ok(document.querySelector('[role="option"][data-value="b"]'))
    await click(document.querySelector<HTMLElement>('[role="option"][data-value="b"]')!)
    await menuClosed()
    assert.deepEqual(changes, ['b'])
    assert.equal(closed, 0)
    assert.match(trigger('Modal field').textContent ?? '', /Beta/)
    await click(trigger('Modal field'))
    await act(async () => document.querySelector<HTMLInputElement>('input[role="combobox"]')!.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })))
    await settle()
    await menuClosed()
    assert.ok(document.activeElement === trigger('Modal field'), 'Tab closes only the select and restores its trigger')
    assert.equal(closed, 0)
    await click(trigger('Modal field'))
    await escape()
    await menuClosed()
    assert.ok(document.activeElement === trigger('Modal field'), 'Escape returns focus without closing the parent')
    assert.equal(closed, 0, 'First Escape closes only the select')
    await escape()
    assert.equal(closed, 1, 'A subsequent Escape still reaches the parent dialog')
  } finally { await ui.close() }
})

for (const mode of ['explicit', 'nearest marker'] as const) {
  test(`select preserves the ${mode} portal-container override`, async () => {
    const target = document.createElement('div')
    document.body.append(target)
    const changes: string[] = []
    function Fixture() {
      const field = h(AnimatedSelect, { defaultValue: 'a', onValueChange: value => changes.push(value), children: [
        h(AnimatedSelectTrigger, { key: 'trigger', 'aria-label': 'Owned field' }),
        h(AnimatedSelectContent, { key: 'content', container: mode === 'explicit' ? target : undefined, children: choices.map(choice => h(AnimatedSelectItem, { key: choice.value, value: choice.value, children: choice.label })) }),
      ] })
      return mode === 'nearest marker' ? h('div', { 'data-portal-container': true }, field) : field
    }
    const ui = await mount(Fixture)
    try {
      await click(trigger('Owned field'))
      const expected = mode === 'explicit' ? target : ui.host.querySelector('[data-portal-container]')!
      assert.ok(listbox().parentElement!.parentElement === expected, 'The caller-selected portal container is preserved')
      assert.equal(Boolean(listbox().closest('[data-headlessui-portal]')), false)
      await click(document.querySelector<HTMLElement>('[role="option"][data-value=""]')!)
      await menuClosed()
      assert.deepEqual(changes, [''])
      assert.match(trigger('Owned field').textContent ?? '', /No selection/)
      assert.ok(document.activeElement === trigger('Owned field'), 'Selecting the exact empty value restores trigger focus')
    } finally { await ui.close(); target.remove() }
  })
}

after(() => dom.window.close())
