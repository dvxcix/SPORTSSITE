import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import test from 'node:test'
import { build } from 'esbuild'
import React, { act } from 'react'
import { areaNavigation } from '../src/components/layout/navigationConfig'
import { MLB_HIBERNATING } from '../src/lib/mlbOffseason'

const require = createRequire(import.meta.url)
const { JSDOM } = require('jsdom')
const dom = new JSDOM('<!doctype html><body><button id="outside">Outside</button></body>', {
  url: 'https://www.slipsurge.com', pretendToBeVisual: true,
})
Object.assign(globalThis, {
  window: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement,
  requestAnimationFrame: dom.window.requestAnimationFrame.bind(dom.window),
  cancelAnimationFrame: dom.window.cancelAnimationFrame.bind(dom.window),
  IS_REACT_ACT_ENVIRONMENT: true,
})
const outside = document.getElementById('outside')!
const state = {
  path: '/feed', search: new URLSearchParams(), profile: { tier: 'ultimate', account_type: 'user' },
  nfl: true, hover: true, reads: [] as string[],
}
const mobileListeners = new Set<() => void>()
dom.window.matchMedia = (query: string) => ({
  matches: query.includes('pointer: fine') && state.hover,
  addEventListener(_: string, cb: () => void) { if (query.includes('max-width')) mobileListeners.add(cb) },
  removeEventListener(_: string, cb: () => void) { mobileListeners.delete(cb) },
})

// Keep the real navigation, route rules, tiers, logos and update modal. Stub only
// the Next.js host, account/session boundaries and the modal's read-only fetch.
const stubs: Record<string, string> = {
  'next/link': 'export default function Link({prefetch, onClick, ...rest}) {return <a {...rest} data-prefetch={String(prefetch)} onClick={e=>{e.preventDefault();onClick?.(e)}}/>}',
  'next/navigation': 'export const usePathname=()=>fixture.path, useSearchParams=()=>fixture.search',
  '@/context/AuthContext': 'export const useAuth=()=>({profile:fixture.profile})',
  '@/lib/useNflAccess': 'export const useNflAccess=()=>({allowed:fixture.nfl})',
  '@/lib/supabase/client': `export const createClient=()=>({
    from(table) { fixture.reads.push(table);return this },
    select(){return this},eq(){return this},order(){return this},
    limit(){return Promise.resolve({data:[],error:null})}
  })`,
}
const { createRoot } = await import('react-dom/client')
const built = await build({
  entryPoints: [resolve('src/components/layout/MemberNavigation.tsx')], platform: 'node', bundle: true,
  format: 'cjs', write: false, jsx: 'automatic', external: ['react', 'react-dom'],
  outfile: 'masthead.cjs', loader: { '.css': 'empty' }, tsconfig: 'tsconfig.json',
  plugins: [{ name: 'member-session', setup(builder) {
    builder.onResolve({ filter: /^(?:next\/|@\/)/ }, args => Object.hasOwn(stubs, args.path)
      ? { path: args.path, namespace: 'stub' } : undefined)
    builder.onLoad({ filter: /.*/, namespace: 'stub' }, args => ({ contents: stubs[args.path], loader: 'tsx', resolveDir: process.cwd() }))
  } }],
})
const mod = { exports: {} as typeof import('../src/components/layout/MemberNavigation') }
new Function('module', 'exports', 'require', 'fixture', built.outputFiles[0].text)(mod, mod.exports, require, state)

async function mounted(run: (update: (path: string) => Promise<void>) => Promise<void>) {
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  state.nfl = state.hover = true
  state.reads = []
  state.profile = { tier: 'ultimate', account_type: 'user' }
  const update = async (target: string) => {
    const url = new URL(target, dom.window.location.origin)
    state.path = url.pathname
    state.search = url.searchParams
    await act(async () => root.render(React.createElement(mod.exports.MemberNavigation)))
  }
  try {
    await update('/feed')
    await run(update)
  } finally {
    await act(async () => root.unmount())
    host.remove()
    assert.equal(mobileListeners.size, 0)
  }
}
const trigger = (menu: string) => document.querySelector<HTMLButtonElement>('[aria-controls="member-navigation-' + menu + '"]')!
const shown = () => document.querySelector<HTMLElement>('.ss-nav-panel:not([hidden])')
const links = () => [...shown()!.querySelectorAll<HTMLAnchorElement>('section a')]
const urls = () => links().map(a => a.getAttribute('href')).sort()
const wait = (ms: number) => act(async () => { await new Promise(resolve => setTimeout(resolve, ms)) })
async function pointer(target: HTMLElement, type: string, pointerType = 'mouse') {
  const event = new dom.window.MouseEvent(type, { bubbles: true })
  Object.defineProperty(event, 'pointerType', { value: pointerType })
  await act(async () => { target.dispatchEvent(event) })
}
async function key(target: HTMLElement, key: string) {
  await act(async () => { target.dispatchEvent(new dom.window.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key })) })
  await wait(35)
}
async function click(node: HTMLElement) { await act(async () => node.click()) }

test('mouse opens and swaps a single menu, crosses the gap and pins on click without stealing focus', () => mounted(async () => {
  outside.focus()
  await pointer(trigger('nba'), 'pointerover')
  await pointer(trigger('nba'), 'pointerout')
  await wait(150)
  assert.equal(shown(), null, 'passing the trigger quickly should not flash a panel')
  await pointer(trigger('nba'), 'pointerover')
  await wait(150)
  assert.equal(shown()?.dataset.menu, 'nba')
  assert.ok(document.activeElement === outside)
  await pointer(trigger('nba'), 'pointerout')
  await wait(35)
  await pointer(shown()!, 'pointerover')
  await wait(245)
  assert.equal(shown()?.dataset.menu, 'nba')
  await pointer(shown()!, 'pointerout')
  await pointer(trigger('nfl'), 'pointerover')
  await wait(150)
  assert.equal(shown()?.dataset.menu, 'nfl')
  assert.equal(document.querySelectorAll('.ss-nav-panel:not([hidden])').length, 1)
  await pointer(trigger('nfl'), 'pointerout')
  await wait(245)
  assert.equal(shown(), null)
  await pointer(trigger('more'), 'pointerover')
  await wait(150)
  await click(trigger('more'))
  await pointer(trigger('more'), 'pointerout')
  await wait(245)
  assert.equal(shown()?.dataset.menu, 'more')
  await click(trigger('more'))
  assert.equal(shown(), null)
}))

test('touch and coarse pointers require deliberate taps, with safe outside, resize and route dismissal', () => mounted(async update => {
  await pointer(trigger('nba'), 'pointerover', 'touch')
  await wait(150)
  assert.equal(shown(), null)
  state.hover = false
  await pointer(trigger('nba'), 'pointerover')
  await wait(150)
  assert.equal(shown(), null)
  await click(trigger('nba'))
  assert.equal(shown()?.dataset.menu, 'nba')
  await pointer(outside, 'pointerdown')
  assert.equal(shown(), null)
  await click(trigger('community'))
  await act(async () => { for (const listener of mobileListeners) listener() })
  assert.equal(shown(), null)
  await click(trigger('more'))
  await update('/feed?tab=top')
  assert.equal(shown(), null)
  state.hover = true
  await pointer(trigger('nba'), 'pointerover')
  await update('/picks')
  await wait(150)
  assert.equal(shown(), null, 'old delayed preview must not reopen on a new page')
}))

test('arrows, Home, End and Escape navigate and return focus to the disclosure', () => mounted(async () => {
  const toggle = trigger('community')
  toggle.focus()
  await key(toggle, 'ArrowDown')
  const rows = links()
  assert.ok(document.activeElement === rows[0])
  await key(rows[0], 'ArrowUp')
  assert.ok(document.activeElement === rows.at(-1))
  await key(rows.at(-1)!, 'Home')
  assert.ok(document.activeElement === rows[0])
  await key(rows[0], 'End')
  assert.ok(document.activeElement === rows.at(-1))
  await key(rows.at(-1)!, 'Escape')
  assert.equal(shown(), null)
  assert.ok(document.activeElement === toggle)
  await click(toggle)
  await act(async () => outside.focus())
  assert.equal(shown(), null)
}))

test('the actual community and More groups expose member routes and highlight nested destinations', () => mounted(async update => {
  assert.ok(document.querySelector('a[href="/feed"][aria-current="page"]'))
  assert.ok(document.querySelector('a[href="/picks"]'))
  await update('/groups/my-team?tab=chat')
  await click(trigger('community'))
  assert.deepEqual(urls(), ['/groups', '/explore', '/channels', '/creators'].sort())
  assert.equal(shown()?.querySelector('a[aria-current="page"]')?.getAttribute('href'), '/groups')
  await click(links()[0])
  assert.equal(shown(), null)
  await click(trigger('more'))
  assert.deepEqual(urls(), [
    '/sports', '/workspace', '/marketplace', '/leaderboard', '/missions', '/activity',
    '/bookmarks', '/notifications', '/search', '/settings', '/pricing', '/support',
  ].sort())
  assert.deepEqual(state.reads, [], 'menus must not query announcement history until requested')
}))

for (const sport of ['nba', 'nfl'] as const) {
  test(sport + ' preserves every tool, current board and game context without carrying drawer or opposite-sport fields', () => mounted(async update => {
    const nba = sport === 'nba'
    const path = nba ? '/the-paint' : '/the-sideline'
    const selection = nba ? 'view=odds-board&mode=live&market=points&side=over&contract=milestone&target=25' : 'mode=research&sample=3&at=earlier'
    await update(path + '?' + selection + '&date=2026-12-12&game=123&book=fanduel&player=27&drawer=log')
    await click(trigger(sport))
    const expected = areaNavigation.research.filter(item => item.href.split('?')[0] === path)
    assert.equal(expected.length, nba ? 17 : 6)
    assert.equal(links().length, expected.length)
    const actual = links().map(a => {
      assert.equal(a.dataset.prefetch, 'false')
      const url = new URL(a.href)
      assert.equal(url.pathname, path)
      const shared = new URLSearchParams('date=2026-12-12&game=123&book=fanduel&' + selection)
      shared.delete(nba ? 'view' : 'mode')
      for (const [k,v] of shared) {
        assert.equal(url.searchParams.get(k), v)
        url.searchParams.delete(k)
      }
      return url.pathname + url.search
    })
    assert.deepEqual(actual.sort(), expected.map(v => v.href).sort())
    assert.equal(shown()?.querySelectorAll('[aria-current="page"]').length, 1)
    assert.equal(shown()?.querySelector('[aria-current="page"]')?.textContent, nba ? 'Odds Board' : 'Matchup Lab')
    assert.ok(shown()?.querySelector('img')?.src.endsWith('/' + sport + '.png'))
    const primary = shown()!.querySelectorAll('a[data-workspace="' + sport + '"]')
    assert.equal(primary.length, 2)
    assert.ok(primary[0].querySelector('.ss-board-art svg'))
    assert.equal(primary[1].querySelectorAll('.ss-book-art img').length, 3)
    const other = nba ? 'nfl' : 'nba'
    await click(trigger(other))
    const otherPath = nba ? '/the-sideline' : '/the-paint'
    assert.deepEqual(urls(), areaNavigation.research.filter(v => v.href.split('?')[0] === otherPath).map(v => v.href).sort())
  }))
}

test('discovery never bypasses Ultimate, NFL access or MLB offseason settings', () => mounted(async update => {
  state.nfl = false
  state.profile = { tier: 'free', account_type: 'user' }
  await update('/feed')
  assert.equal(trigger('nfl'), null)
  if (MLB_HIBERNATING) assert.equal(trigger('mlb'), null)
  assert.ok(document.querySelector('a[aria-label="NBA research · Ultimate required"][href="/pricing#plan-ultimate"]'))
  await click(trigger('nba'))
  assert.equal(links().length, 17)
  assert.ok(links().every(link => link.getAttribute('href') === '/pricing#plan-ultimate' && link.querySelector('[aria-label="Ultimate required"]')))
  await click(trigger('more'))
  assert.ok(!urls().includes('/marketplace'))
  state.profile = { tier: 'free', account_type: 'admin' }
  await update('/dugout')
  await click(trigger('mlb'))
  assert.deepEqual(urls(), ['/dugout','/the-public','/batter-cost','/odds-terminal','/slate-breakdown','/pitcher-report','/weather-lab','/synergy','/daily-recap','/spray-charts'].sort())
  await click(trigger('nba'))
  assert.ok(links().every(link => link.pathname === '/the-paint'))
}))

test('the update dialog owns its arrow keys and restores focus to a visible menu control', () => mounted(async () => {
  await click(trigger('more'))
  const launcher = shown()!.querySelector<HTMLButtonElement>('button')!
  launcher.focus()
  await click(launcher)
  await wait(40)
  const dialog = document.querySelector<HTMLElement>('[role="dialog"]')!
  assert.ok(dialog && dialog.contains(document.activeElement))
  assert.deepEqual(state.reads, ['changelog_entries'])
  await key(dialog, 'ArrowDown')
  assert.ok(dialog.contains(document.activeElement), 'dialog key escaped through the React portal to the nav panel')
  await key(dialog, 'Escape')
  assert.equal(document.querySelector('[role="dialog"]'), null)
  assert.ok(document.activeElement === trigger('more') || (document.activeElement === launcher && !launcher.closest('[hidden]')))
}))
