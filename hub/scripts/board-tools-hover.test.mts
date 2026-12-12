import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import test from 'node:test'
import { build } from 'esbuild'
import React, { act } from 'react'

const require = createRequire(import.meta.url)
const { JSDOM } = require('jsdom')
const dom = new JSDOM('<!doctype html><body><button id="outside">Outside</button></body>', {
  url: 'https://www.slipsurge.com', pretendToBeVisual: true,
})
Object.assign(globalThis, { window: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement, IS_REACT_ACT_ENVIRONMENT: true })
let canHover = true
dom.window.matchMedia = (query: string) => ({
  matches: query.includes('pointer: fine') && canHover, addEventListener() {}, removeEventListener() {},
})
const { createRoot } = await import('react-dom/client')
const built = await build({
  entryPoints: [resolve('src/components/layout/ResearchBoardTabs.tsx')], platform: 'node', bundle: true,
  format: 'cjs', write: false, jsx: 'automatic', external: ['react', 'react-dom'],
  outfile: 'tools.cjs', loader: { '.css': 'empty' }, tsconfig: 'tsconfig.json',
})
const mod = { exports: {} as typeof import('../src/components/layout/ResearchBoardTabs') }
new Function('module', 'exports', 'require', built.outputFiles[0].text)(mod, mod.exports, require)

const wait = (ms: number) => act(async () => { await new Promise(resolve => setTimeout(resolve, ms)) })
const dialog = () => document.querySelector<HTMLElement>('[role="dialog"]')
const outside = document.getElementById('outside')!
async function mouse(target: HTMLElement, type: string, pointerType = 'mouse') {
  const event = new dom.window.MouseEvent(type, { bubbles: true, detail: 1 })
  Object.defineProperty(event, 'pointerType', { value: pointerType })
  await act(async () => { target.dispatchEvent(event) })
}
async function key(target: HTMLElement, key: string) {
  await act(async () => { target.dispatchEvent(new dom.window.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key })) })
}
async function fixture(sport: 'NBA' | 'NFL', disabled = false) {
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  const chosen: string[] = []
  await act(async () => root.render(React.createElement(mod.exports.ResearchBoardTabs, {
    sport, value: sport === 'NBA' ? 'research' : '', onSelect: value => chosen.push(value), disabled,
  })))
  const trigger = host.querySelector<HTMLButtonElement>('[aria-haspopup="dialog"]')!
  return { trigger, chosen, close: async () => { await act(async () => root.unmount()); host.remove(); canHover = true } }
}

for (const sport of ['NBA', 'NFL'] as const) {
  test(sport + ' fine hover previews tools without stealing focus, bridges to the panel and closes on leave', async () => {
    const { trigger, close, chosen } = await fixture(sport)
    try {
      outside.focus()
      await mouse(trigger, 'pointerover')
      await mouse(trigger, 'pointerout')
      await wait(140)
      assert.equal(dialog(), null, 'sweeping past the control does not open it')
      await mouse(trigger, 'pointerover')
      await wait(140)
      const panel = dialog()!
      assert.equal(panel.getAttribute('aria-label'), sport + ' research tools')
      assert.equal(panel.querySelectorAll('section button').length, sport === 'NBA' ? 17 : 6)
      assert.equal(document.activeElement, outside)
      assert.equal(document.body.style.overflow, '')
      await mouse(trigger, 'pointerout')
      await wait(35)
      await mouse(panel, 'pointerover')
      await wait(270)
      assert.equal(dialog(), panel)
      await mouse(panel, 'pointerout')
      await wait(270)
      assert.equal(trigger.getAttribute('aria-expanded'), 'false')
      assert.equal(dialog(), null)
      assert.deepEqual(chosen, [])
    } finally { await close() }
  })
}

test('click pins the same menu, arrow keys move focus, Escape returns to the trigger and outside taps dismiss', async () => {
  const { trigger, close, chosen } = await fixture('NFL')
  try {
    await mouse(trigger, 'pointerover')
    await wait(140)
    const panel = dialog()!
    await mouse(trigger, 'pointerdown')
    await mouse(trigger, 'click')
    await mouse(trigger, 'pointerout')
    await wait(270)
    assert.equal(dialog(), panel)
    const input = panel.querySelector('input')!
    await act(async () => input.focus())
    const rows = [...panel.querySelectorAll<HTMLButtonElement>('section button')]
    await key(input, 'ArrowDown')
    assert.equal(document.activeElement, rows[0])
    await key(rows[0], 'ArrowUp')
    assert.equal(document.activeElement, rows.at(-1))
    await key(rows.at(-1)!, 'Escape')
    assert.equal(dialog(), null)
    assert.equal(document.activeElement, trigger)
    await mouse(trigger, 'click')
    await mouse(outside, 'pointerdown')
    assert.equal(dialog(), null)
    assert.deepEqual(chosen, [])
  } finally { await close() }
})

test('hover selection routes exactly once and keyboard search can launch its sole match', async () => {
  const { trigger, close, chosen } = await fixture('NBA')
  try {
    await mouse(trigger, 'pointerover')
    await wait(140)
    await mouse([...dialog()!.querySelectorAll<HTMLButtonElement>('section button')].find(row => row.textContent === 'First basket')!, 'click')
    assert.equal(dialog(), null)
    assert.deepEqual(chosen, ['first-basket'])
    trigger.focus()
    await key(trigger, 'ArrowDown')
    await wait(40)
    const input = dialog()!.querySelector('input')!
    assert.equal(document.activeElement, input)
    await act(async () => {
      Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value')!.set!.call(input, 'dvp')
      input.dispatchEvent(new dom.window.Event('input', { bubbles: true }))
    })
    assert.equal(dialog()!.querySelector('[role=status]')?.textContent, '1 matching tool')
    await key(input, 'Enter')
    assert.deepEqual(chosen, ['first-basket', 'dvp'])
    assert.equal(dialog(), null)
    assert.equal(document.activeElement, trigger)
  } finally { await close() }
})

test('touch uses the sheet, coarse pointers and disabled tabs cannot open a hover menu', async () => {
  const { trigger, close } = await fixture('NBA')
  try {
    await mouse(trigger, 'pointerover', 'touch')
    await wait(140)
    assert.equal(dialog(), null)
    canHover = false
    await mouse(trigger, 'pointerover')
    await wait(140)
    assert.equal(dialog(), null)
    await mouse(trigger, 'pointerdown', 'touch')
    await mouse(trigger, 'click', 'touch')
    assert.equal(dialog()?.getAttribute('aria-modal'), 'true')
    assert.equal(document.body.style.overflow, 'hidden')
  } finally { await close() }
  const disabled = await fixture('NFL', true)
  try {
    await mouse(disabled.trigger, 'pointerover')
    await wait(140)
    assert.equal(dialog(), null)
  } finally { await disabled.close() }
})
