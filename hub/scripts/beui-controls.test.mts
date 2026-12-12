import assert from 'node:assert/strict'
import test, { after } from 'node:test'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { build } from 'esbuild'
import { existsSync } from 'node:fs'
import { SPORTSBOOKS } from '../src/lib/sportsbooks'
import { act, createElement as h, createRef, useState, type ComponentType, type SelectHTMLAttributes } from 'react'

const require = createRequire(import.meta.url)
const { JSDOM } = require('jsdom')
const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'https://slipsurge.invalid/design-review', pretendToBeVisual: true })
const win = dom.window
let touchOnly = false
Object.defineProperty(win, 'matchMedia', { value: (query: string) => ({ matches: query.includes('prefers-reduced-motion') || (touchOnly && query.includes('pointer: coarse')), media: query, onchange: null, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent() { return true } }) })
class ResizeObserverFixture { observe() {} unobserve() {} disconnect() {} }
Object.assign(globalThis, {
  window: win, document: win.document, HTMLElement: win.HTMLElement, Element: win.Element,
  HTMLSelectElement: win.HTMLSelectElement, HTMLInputElement: win.HTMLInputElement,
  SVGElement: win.SVGElement, Node: win.Node, Event: win.Event, MouseEvent: win.MouseEvent,
  KeyboardEvent: win.KeyboardEvent, FocusEvent: win.FocusEvent, MutationObserver: win.MutationObserver,
  FormData: win.FormData, ResizeObserver: ResizeObserverFixture, getComputedStyle: win.getComputedStyle.bind(win),
  requestAnimationFrame: win.requestAnimationFrame.bind(win), cancelAnimationFrame: win.cancelAnimationFrame.bind(win),
  IS_REACT_ACT_ENVIRONMENT: true,
})
Object.defineProperty(globalThis, 'navigator', { value: win.navigator, configurable: true })
Object.defineProperty(win, 'ResizeObserver', { value: ResizeObserverFixture })
win.HTMLElement.prototype.scrollIntoView = function () {}
const { createRoot } = await import('react-dom/client')

// The licensed select, portal, native event bridge and form adapter are real.
// Only browser layout APIs absent from JSDOM are supplied above.
const bundle = await build({
  stdin: { contents: "export { SelectField } from './src/components/ui/SelectField'; export { PlayerPicker } from './src/components/players/PlayerPicker'; export { PublicShareSortOptions } from './src/components/research/OddsResearchFilters'; export { SiteSelect } from './src/components/ui/SiteSelect'", resolveDir: resolve('.'), loader: 'tsx' },
  bundle: true, write: false, outfile: 'beui-controls.cjs', platform: 'node', format: 'cjs', jsx: 'automatic', tsconfig: 'tsconfig.json',
  external: ['react', 'react-dom', 'react-dom/client', 'motion/react'],
})
const compiled = { exports: {} as { SelectField: ComponentType<SelectHTMLAttributes<HTMLSelectElement> & { branding?: import('../src/components/ui/selectArtwork').SelectBranding; ref?: ReturnType<typeof createRef<HTMLSelectElement>> }>; SiteSelect: typeof import('../src/components/ui/SiteSelect').SiteSelect; PublicShareSortOptions: ComponentType; PlayerPicker: typeof import('../src/components/players/PlayerPicker').PlayerPicker } }
new Function('require', 'module', 'exports', bundle.outputFiles.find(file => file.path.endsWith('.cjs'))!.text)(require, compiled, compiled.exports)
const { SelectField, PlayerPicker, PublicShareSortOptions, SiteSelect } = compiled.exports

const options = () => [
  h('option', { key: 'all', value: '' }, 'All markets'),
  h('optgroup', { key: 'games', label: 'Game markets' }, [h('option', { key: 'a', value: 'a' }, 'Moneyline'), h('option', { key: 'b', value: 'b' }, 'Spread')]),
  h('optgroup', { key: 'unavailable', label: 'Unavailable markets', disabled: true }, h('option', { value: 'blocked' }, 'Unavailable option')),
]

async function mount(Component: ComponentType) {
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  await act(async () => root.render(h(Component)))
  const field = () => host.querySelector('select')!
  const form = () => host.querySelector('form')!
  const trigger = () => host.querySelector<HTMLButtonElement>('[aria-haspopup="listbox"]')!
  const open = async () => { await act(async () => trigger().click()) }
  const choose = async (value: string) => {
    await open()
    const option = document.querySelector<HTMLElement>(`[role="option"][data-value="${value}"]`)
    assert.ok(option, `real menu option ${JSON.stringify(value)}`)
    await act(async () => option.click())
  }
  return { host, field, form, trigger, open, choose, close: async () => { await act(async () => root.unmount()); host.remove() } }
}

test('a licensed menu choice calls the existing handler once with the genuine native select event', async () => {
  const seen: { target: EventTarget | null; currentTarget: EventTarget | null; value: string; native: boolean }[] = []
  const ref = createRef<HTMLSelectElement>()
  function Fixture() {
    const [value, setValue] = useState('a')
    return h('form', null, h(SelectField, { ref, name: 'market', 'aria-label': 'Market', value, onChange: event => { seen.push({ target: event.target, currentTarget: event.currentTarget, value: event.currentTarget.value, native: event.nativeEvent instanceof win.Event }); setValue(event.currentTarget.value) } }, options()))
  }
  const ui = await mount(Fixture)
  try {
    await ui.choose('b')
    assert.equal(seen.length, 1)
    assert.equal(seen[0].target, ui.field())
    assert.equal(seen[0].currentTarget, ui.field())
    assert.equal(seen[0].native, true)
    assert.equal(seen[0].value, 'b')
    assert.equal(ref.current, ui.field())
    assert.equal(ui.field().value, 'b')
    assert.match(ui.trigger().textContent ?? '', /Spread/)
  } finally { await ui.close() }
})

test('empty option values remain exact and FormData contains one successful native field', async () => {
  const changes: string[] = []
  function Fixture() { return h('form', null, h(SelectField, { defaultValue: 'b', name: 'market', 'aria-label': 'Market', onChange: event => changes.push(event.currentTarget.value) }, options())) }
  const ui = await mount(Fixture)
  try {
    await ui.choose('')
    assert.deepEqual(changes, [''])
    assert.equal(ui.field().value, '')
    assert.match(ui.trigger().textContent ?? '', /All markets/)
    assert.deepEqual(new FormData(ui.form()).getAll('market'), [''])
    assert.equal([...new FormData(ui.form()).keys()].length, 1)
  } finally { await ui.close() }
})

test('optgroup headings and inherited disabled options survive the custom menu adapter', async () => {
  let changes = 0
  function Fixture() { return h('form', null, h(SelectField, { defaultValue: 'a', name: 'market', 'aria-label': 'Market', onChange: () => { changes++ } }, options())) }
  const ui = await mount(Fixture)
  try {
    await ui.open()
    assert.match(document.querySelector('[role="listbox"]')?.textContent ?? '', /Game markets/)
    const blocked = document.querySelector<HTMLElement>('[role="option"][data-value="blocked"]')!
    assert.ok(blocked)
    assert.equal(blocked.getAttribute('aria-disabled'), 'true')
    await act(async () => blocked.click())
    assert.equal(changes, 0)
    assert.equal(ui.field().value, 'a')
    assert.equal(ui.trigger().getAttribute('aria-expanded'), 'true')
  } finally { await ui.close() }
})

test('native required validation focuses the visible licensed trigger', async () => {
  let invalid = 0
  function Fixture() { return h('form', null, h('label', { htmlFor: 'required-market' }, 'Market'), h(SelectField, { id: 'required-market', name: 'market', required: true, defaultValue: '', onInvalid: () => { invalid++ } }, options())) }
  const ui = await mount(Fixture)
  try {
    let valid = true
    await act(async () => { valid = ui.form().reportValidity() })
    assert.equal(valid, false)
    assert.equal(invalid, 1)
    assert.equal(document.activeElement, ui.trigger())
    await ui.choose('a')
    assert.equal(ui.form().checkValidity(), true)
    assert.deepEqual(new FormData(ui.form()).getAll('market'), ['a'])
  } finally { await ui.close() }
})

test('native form reset restores the uncontrolled label and value without inventing a change event', async () => {
  let changes = 0
  function Fixture() { return h('form', null, h(SelectField, { defaultValue: 'a', name: 'market', 'aria-label': 'Market', onChange: () => { changes++ } }, options())) }
  const ui = await mount(Fixture)
  try {
    await ui.choose('b')
    assert.equal(ui.field().value, 'b')
    await act(async () => ui.form().reset())
    assert.equal(ui.field().value, 'a')
    assert.match(ui.trigger().textContent ?? '', /Moneyline/)
    assert.deepEqual(new FormData(ui.form()).getAll('market'), ['a'])
    assert.equal(changes, 1)
  } finally { await ui.close() }
})

test('multiple selects retain native listbox and repeated FormData semantics', async () => {
  function Fixture() { return h('form', null, h(SelectField, { multiple: true, name: 'market', defaultValue: ['a', 'b'], 'aria-label': 'Markets' }, options())) }
  const ui = await mount(Fixture)
  try {
    assert.equal(ui.host.querySelector('[aria-haspopup="listbox"]'), null)
    assert.equal(ui.field().hasAttribute('aria-hidden'), false)
    assert.deepEqual(new FormData(ui.form()).getAll('market'), ['a', 'b'])
  } finally { await ui.close() }
})

test('native label and id association also names and focuses the visible select control', async () => {
  let focused = 0
  function Fixture() { return h('form', null, h('label', { id: 'book-label', htmlFor: 'book-filter' }, 'Sportsbook'), h(SelectField, { id: 'book-filter', name: 'book', defaultValue: 'a', onFocus: () => { focused++ } }, options())) }
  const ui = await mount(Fixture)
  try {
    assert.equal(ui.field().id, 'book-filter')
    assert.equal(ui.field().labels?.[0]?.textContent, 'Sportsbook')
    const naming = ui.trigger().getAttribute('aria-labelledby')?.split(/\s+/).map(id => document.getElementById(id)?.textContent ?? '').join(' ') || ui.trigger().getAttribute('aria-label') || ui.trigger().textContent
    assert.match(naming ?? '', /Sportsbook/)
    await act(async () => ui.field().focus())
    assert.equal(document.activeElement, ui.trigger())
    assert.equal(focused, 1)
  } finally { await ui.close() }
})

test('an explicit id, labelledby and describedby leave no dangling accessible-name references', async () => {
  function Fixture() { return h('form', null, h('span', { id: 'filter-label' }, 'Market'), h('span', { id: 'filter-help' }, 'Choose one market'), h(SelectField, { id: 'named-filter', 'aria-labelledby': 'filter-label', 'aria-describedby': 'filter-help', defaultValue: 'a' }, options())) }
  const ui = await mount(Fixture)
  try {
    const namingIds = ui.trigger().getAttribute('aria-labelledby')?.split(/\s+/) ?? []
    assert.ok(namingIds.includes('filter-label'))
    for (const id of namingIds) assert.ok(document.getElementById(id), `accessible-name target ${id}`)
    assert.equal(ui.trigger().getAttribute('aria-describedby'), 'filter-help')
    assert.ok(document.getElementById(ui.trigger().id))
  } finally { await ui.close() }
})

test('player selection keeps numeric/all callbacks and exposes search, expanded state, Escape focus and viewport clamping', async () => {
  const changes: (number | 'all')[] = []
  function Fixture() {
    const [value,setValue] = useState<number | 'all'>('all')
    return h(PlayerPicker, {options:[{id:42,name:'Player Alpha',count:3},{id:73,name:'Player Beta',count:7}],value,onChange:next=>{changes.push(next);setValue(next)},placeholder:'All batters'})
  }
  const priorWidth=win.innerWidth
  Object.defineProperty(win,'innerWidth',{value:240,configurable:true})
  const ui=await mount(Fixture)
  try {
    assert.match(ui.trigger().getAttribute('aria-label')??'',/^All batters(?:, |$)/)
    assert.equal(ui.trigger().getAttribute('aria-expanded'),'false')
    ui.trigger().getBoundingClientRect=()=>win.DOMRect.fromRect({x:180,y:100,width:50,height:44})
    await ui.open()
    assert.equal(ui.trigger().getAttribute('aria-expanded'),'true')
    const search=document.querySelector<HTMLInputElement>('input[aria-label="Search"]')
    assert.ok(search,'licensed menu search is named')
    assert.equal(document.activeElement,search)
    const menu=document.querySelector<HTMLElement>('.ss-select-menu')!
    assert.ok(menu)
    assert.ok(parseFloat(menu.style.left)>=8)
    assert.ok(parseFloat(menu.style.left)+parseFloat(menu.style.width)<=232,'menu fits the real narrow viewport fixture')
    await act(async()=>search.dispatchEvent(new win.KeyboardEvent('keydown',{key:'Escape',bubbles:true})))
    assert.equal(ui.trigger().getAttribute('aria-expanded'),'false')
    assert.equal(document.activeElement,ui.trigger())
    await ui.choose('42')
    assert.deepEqual(changes,[42])
    assert.match(ui.trigger().textContent??'',/Player Alpha/)
    await ui.choose('all')
    assert.deepEqual(changes,[42,'all'])
    assert.match(ui.trigger().textContent??'',/All batters/)
  } finally {await ui.close();Object.defineProperty(win,'innerWidth',{value:priorWidth,configurable:true})}
})

function pointAt(target: HTMLElement, pointerType: 'mouse' | 'touch') {
  const pointer = new win.MouseEvent('pointermove', { bubbles: true })
  Object.defineProperty(pointer, 'pointerType', { value: pointerType })
  target.dispatchEvent(pointer)
}

test('mouse highlights, touch scrolls and keyboard moves stay distinct from selecting a market', async () => {
  const changes: string[] = []
  function Fixture() { return h(SelectField, { defaultValue: 'a', 'aria-label': 'Market', onChange: event => changes.push(event.currentTarget.value) }, options()) }
  const ui = await mount(Fixture)
  try {
    await act(async () => pointAt(ui.trigger(), 'mouse'))
    assert.equal(ui.trigger().getAttribute('aria-expanded'), 'false', 'hover alone never opens a form field')
    await ui.open()
    const list = document.querySelector<HTMLElement>('[role="listbox"]')!
    const moneyline = list.querySelector<HTMLElement>('[data-value="a"]')!
    const spread = list.querySelector<HTMLElement>('[data-value="b"]')!
    const disabled = list.querySelector<HTMLElement>('[aria-disabled="true"]')!
    const all = list.querySelector<HTMLElement>('[data-value=""]')!
    list.getBoundingClientRect = () => win.DOMRect.fromRect({ y: 120, height: 88 })
    all.getBoundingClientRect = () => win.DOMRect.fromRect({ y: 120, height: 44 })
    spread.getBoundingClientRect = () => win.DOMRect.fromRect({ y: 208, height: 44 })
    let scrolls = 0
    spread.scrollIntoView = () => { scrolls++ }
    assert.equal(list.getAttribute('aria-activedescendant'), moneyline.id)
    await act(async () => pointAt(spread, 'touch'))
    assert.equal(list.getAttribute('aria-activedescendant'), moneyline.id)
    await act(async () => pointAt(spread, 'mouse'))
    assert.equal(list.getAttribute('aria-activedescendant'), spread.id)
    assert.equal(scrolls, 0, 'hover must not scroll the page or menu')
    assert.equal(spread.getAttribute('data-active'), 'true')
    assert.equal(spread.getAttribute('aria-selected'), 'false')
    assert.equal(moneyline.getAttribute('aria-selected'), 'true')
    await act(async () => pointAt(disabled, 'mouse'))
    assert.equal(list.getAttribute('aria-activedescendant'), spread.id)
    await act(async () => list.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Home', bubbles: true })))
    assert.equal(list.getAttribute('aria-activedescendant'), all.id, 'empty string is an option, not missing')
    await act(async () => list.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'End', bubbles: true })))
    assert.equal(scrolls, 0, 'keyboard navigation must not scroll the page or a parent drawer')
    assert.equal(list.scrollTop, 44, 'keyboard navigation brings the active row into view inside this list')
    assert.deepEqual(changes, [])
    await act(async () => list.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Enter', bubbles: true })))
    assert.deepEqual(changes, ['b'])
  } finally { await ui.close() }
})

test('coarse-pointer player picker opens for browsing without forcing the software keyboard', async () => {
  const changes: (number | 'all')[] = []
  function Fixture() { return h(PlayerPicker, { options: [{ id: 8, name: 'Player One', count: 10 }], value: 'all', onChange: next => changes.push(next), placeholder: 'All players' }) }
  const ui = await mount(Fixture)
  try {
    touchOnly = true
    await ui.open()
    const list = document.querySelector<HTMLElement>('[role="listbox"]')!
    const search = document.querySelector<HTMLInputElement>('input[role="combobox"]')!
    assert.ok(document.activeElement === list)
    await act(async () => search.focus())
    assert.ok(document.activeElement === search)
    await act(async () => search.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })))
    assert.ok(document.activeElement === ui.trigger())
    assert.deepEqual(changes, [])
  } finally { touchOnly = false; await ui.close() }
})

test('the visible menu mirrors composite share sort options in order with exact native change values', async () => {
  const changes: string[] = []
  function Fixture() {
    return h('form', null, h(SelectField, { name: 'sort', defaultValue: 'none', 'aria-label': 'Then by', onChange: event => changes.push(event.currentTarget.value) },
      h('option', { value: 'none' }, 'Player name'), h(PublicShareSortOptions), h('option', { value: 'game' }, 'Game time')))
  }
  const ui = await mount(Fixture)
  try {
    await ui.open()
    const visible = [...document.querySelectorAll<HTMLElement>('[role="option"]')]
    assert.deepEqual(visible.map(item => item.dataset.value), ['none', 'team_gain', 'team_loss', 'category_gain', 'category_loss', 'game'])
    assert.deepEqual(visible.map(item => item.textContent), [...ui.field().options].map(option => option.label))
    await act(async () => visible[4].click())
    assert.deepEqual(changes, ['category_loss'])
    assert.equal(new FormData(ui.form()).get('sort'), 'category_loss')
    assert.match(ui.trigger().textContent ?? '', /Category share/)
  } finally { await ui.close() }
})

test('registry changes refresh the chosen label even when the number of options is unchanged', async () => {
  function Fixture() {
    const [label, setLabel] = useState('First')
    return h('div', null, h('button', { type: 'button', onClick: () => setLabel('Updated') }, 'Rename'),
      h(SiteSelect, { 'aria-label': 'Market', defaultValue: 'a', options: [{ value: 'a', label }] }))
  }
  const ui = await mount(Fixture)
  try {
    assert.equal(ui.trigger().getAttribute('aria-label'), 'Market, First')
    await act(async () => ui.host.querySelector('button')!.click())
    assert.equal(ui.trigger().getAttribute('aria-label'), 'Market, Updated')
    assert.match(ui.trigger().textContent ?? '', /Updated/)
  } finally { await ui.close() }
})

test('the compiled empty-state selector follows the rendered search results, including disabled rows', async () => {
  function Fixture() {
    return h(SiteSelect, { 'aria-label': 'Market', defaultValue: 'a', searchable: true, options: [
      { value: 'a', label: 'Spread' }, { value: 'b', label: 'Total', disabled: true },
    ] })
  }
  const ui = await mount(Fixture)
  const style = document.createElement('style')
  try {
    await ui.open()
    const list = document.querySelector<HTMLElement>('[role="listbox"]')!
    const search = document.querySelector<HTMLInputElement>('input[role="combobox"]')!
    const empty = list.querySelector<HTMLElement>('[data-empty]')!
    style.textContent = bundle.outputFiles.filter(file => file.path.endsWith('.css')).map(file => file.text).join('\n')
    document.head.append(style)
    const type = async (value: string) => {
      Object.getOwnPropertyDescriptor(win.HTMLInputElement.prototype, 'value')!.set!.call(search, value)
      await act(async () => search.dispatchEvent(new win.Event('input', { bubbles: true })))
    }
    assert.equal(getComputedStyle(empty).display, 'none')
    await type('not a market')
    assert.equal(list.querySelector('[role="option"]'), null)
    assert.notEqual(getComputedStyle(empty).display, 'none')
    await type('total')
    assert.equal(list.querySelector('[role="option"]')?.getAttribute('aria-disabled'), 'true')
    assert.equal(getComputedStyle(empty).display, 'none')
    await type('spread')
    assert.equal(search.getAttribute('aria-activedescendant'), list.querySelector('[role="option"]')?.id)
  } finally { style.remove(); await ui.close() }
})

test('all catalog book rows carry their local mark and choosing one keeps the underlying field intact', async () => {
  const ui = await mount(() => h('form', null, h(SelectField, { name: 'book', branding: 'book', defaultValue: 'fanduel', 'aria-label': 'Sportsbook' },
    h('option', { value: 'all' }, 'All books'),
    ...SPORTSBOOKS.map(book => h('option', { key: book.key, value: book.key }, book.label)))))
  try {
    await ui.open()
    assert.equal(document.querySelector('[role=option][data-value=all] img'), null)
    for (const book of SPORTSBOOKS) {
      const row = document.querySelector('[role=option][data-value="' + book.key + '"]')
      assert.equal(row?.querySelector('img')?.getAttribute('src'), book.logo, book.key)
      assert.ok(existsSync(resolve('public', '.' + book.logo)), book.logo)
      assert.equal(row?.textContent?.trim(), book.label)
    }
    await act(async () => document.querySelector<HTMLElement>('[role=option][data-value=circa]')!.click())
    assert.equal(ui.trigger().querySelector('img')?.getAttribute('src'), '/sportsbooks/circa.png')
    assert.deepEqual(new FormData(ui.form()).getAll('book'), ['circa'])
  } finally { await ui.close() }
})

test('league-scoped team pairs survive the mirrored options path and receive fresh artwork when the same ID changes', async () => {
  function Games({ away }: { away: string }) {
    return h('option', { value: '42', 'data-team': away, 'data-opponent': 'WAS' }, away + ' @ WAS')
  }
  const ui = await mount(() => {
    const [away, setAway] = useState('LA')
    return h('div', null, h(SelectField, { branding: 'nfl', value: '42', onChange() {} }, h(Games, { away })), h('button', { id: 'update', onClick: () => setAway('JAX') }, 'Change game'))
  })
  const sources = () => Array.from(ui.trigger().querySelectorAll('img'), img => img.src.split('/').pop())
  try {
    assert.deepEqual(sources(), ['lar.png', 'wsh.png'])
    await act(async () => ui.host.querySelector<HTMLButtonElement>('#update')!.click())
    assert.deepEqual(sources(), ['jax.png', 'wsh.png'])
    await ui.open()
    assert.equal(document.querySelectorAll('[role=option] img').length, 2)
    assert.equal(ui.field().value, '42')
  } finally { await ui.close() }
})

test('team icons are specific to their league, including shared city codes and aggregate choices', async () => {
  for (const league of ['nba', 'nfl', 'mlb'] as const) {
    const ui = await mount(() => h(SiteSelect, { branding: league, value: 'DET', options: [{ value: 'all', label: 'All teams' }, { value: 'DET', label: 'Detroit' }] }))
    try {
      const src = ui.trigger().querySelector('img')?.src
      assert.ok(src)
      if (league !== 'mlb') assert.ok(src.includes('/' + league + '/'))
      await ui.open()
      assert.equal(document.querySelector('[role=option][data-value=all] img'), null)
      assert.equal(document.querySelector<HTMLImageElement>('[role=option][data-value=DET] img')?.src, src)
    } finally { await ui.close() }
  }
})

test('phone book search stays above the dock, tracks an offset keyboard and selects inside a parent drawer', async () => {
  const prior = win.visualViewport
  const viewport = Object.assign(new win.EventTarget(), { width: 390, height: 844, offsetTop: 0, offsetLeft: 0 })
  Object.defineProperty(win, 'visualViewport', { configurable: true, value: viewport })
  const dock = document.createElement('nav')
  dock.className = 'ss-mobile-dock'
  dock.getBoundingClientRect = () => win.DOMRect.fromRect({ y: 750, height: 80, width: 370 })
  document.body.append(dock)
  touchOnly = true
  const selected: string[] = [], parentKeys: string[] = []
  const ui = await mount(() => h('div', { role: 'dialog', style:{position:'fixed',zIndex:1400}, onKeyDown: event => parentKeys.push(event.key) },
    h(SiteSelect, { 'aria-label': 'Book', branding: 'book', defaultValue: 'fanduel', onValueChange: value => selected.push(value),
      options: SPORTSBOOKS.map(({ key, label }) => ({ value: key, label })) })))
  try {
    ui.trigger().getBoundingClientRect = () => win.DOMRect.fromRect({ x: 260, y: 410, height: 44, width: 100 })
    await ui.open()
    const menu = document.querySelector<HTMLElement>('.ss-select-menu')!
    const search = menu.querySelector<HTMLInputElement>('[role=combobox]')!
    assert.equal(menu.style.zIndex, '1401', 'book list must paint above its own drawer')
    assert.equal(parseFloat(menu.style.top) + parseFloat(menu.style.maxHeight), 742)
    assert.equal(parseFloat(menu.style.left) + parseFloat(menu.style.width), 382)
    assert.notEqual(document.activeElement, search)
    await act(async () => { dock.dataset.hidden = 'true' })
    assert.equal(parseFloat(menu.style.maxHeight), 320, 'hidden dock does not reserve space')
    await act(async () => {
      search.focus()
      Object.assign(viewport, { width: 245, height: 250, offsetLeft: 25, offsetTop: 300 })
      viewport.dispatchEvent(new win.Event('resize'))
    })
    assert.equal(parseFloat(menu.style.left), 33)
    assert.equal(parseFloat(menu.style.width), 229)
    assert.equal(parseFloat(menu.style.top), 308)
    assert.equal(parseFloat(menu.style.maxHeight), 234, 'short landscape view can use both sides of trigger')
    await act(async () => {
      viewport.offsetTop = 90
      viewport.dispatchEvent(new win.Event('scroll'))
    })
    assert.equal(win.innerHeight - parseFloat(menu.style.bottom), 332, 'menu remains visible if the keyboard hides the trigger')
    Object.getOwnPropertyDescriptor(win.HTMLInputElement.prototype, 'value')!.set!.call(search, 'draftkings')
    await act(async () => search.dispatchEvent(new win.Event('input', { bubbles: true })))
    assert.equal(menu.querySelectorAll('[role=option]').length, 1)
    const row = menu.querySelector<HTMLElement>('[role=option]')!
    assert.ok(row.querySelector('img[src="/sportsbooks/draftkings.png"]'))
    const mouseDown = new win.MouseEvent('mousedown', { bubbles: true, cancelable: true })
    await act(async () => row.dispatchEvent(mouseDown))
    assert.ok(mouseDown.defaultPrevented, 'row remains under the finger until click')
    await act(async () => search.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })))
    assert.deepEqual(selected, ['draftkings'])
    assert.deepEqual(parentKeys, [])
    assert.equal(document.activeElement, ui.trigger())
  } finally {
    await ui.close()
    touchOnly = false
    dock.remove()
    Object.defineProperty(win, 'visualViewport', { configurable: true, value: prior })
  }
})

after(() => dom.window.close())
