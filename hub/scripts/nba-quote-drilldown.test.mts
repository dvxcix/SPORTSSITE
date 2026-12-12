import assert from 'node:assert/strict'
import test, { after } from 'node:test'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { build } from 'esbuild'
import { act, createElement, type ComponentType } from 'react'
import type { PaintBoard, PaintProp, PaintStat } from '../src/lib/nbaPaint.ts'
import { nbaReference, nbaSelectionKey, parseNbaSelection } from '../src/lib/nbaPaint.ts'
import { nbaSelectedProps } from '../src/lib/nbaMarketSelection.ts'
import { NBA_FIRST_MARKETS } from '../src/lib/nbaFirstBasketMarkets.ts'

// Keep the scheduled board fixture before its own tip regardless of when the
// suite runs. Explicit final/closed cases still exercise their own status.
const realNow = Date.now
Date.now = () => Date.parse('2026-10-20T12:00:00Z')
after(() => { Date.now = realNow })

const require = createRequire(import.meta.url)
const { JSDOM } = require('jsdom')
const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'https://www.slipsurge.com/the-paint' })
Object.assign(globalThis, { window: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement, HTMLInputElement: dom.window.HTMLInputElement, IS_REACT_ACT_ENVIRONMENT: true })
dom.window.HTMLElement.prototype.scrollIntoView = () => {}
// Next's native-history integration publishes query changes without remounting.
for (const method of ['pushState', 'replaceState'] as const) {
  const original = dom.window.history[method].bind(dom.window.history)
  dom.window.history[method] = (...args: Parameters<History[typeof method]>) => {
    original(...args)
    dom.window.dispatchEvent(new dom.window.Event('fixture:url'))
  }
}
const { createRoot } = await import('react-dom/client')
const state = { search: '', error: false, offer: null as PaintProp | null, navigations: [] as string[], requests: [] as string[] }
;(globalThis as typeof globalThis & { nbaQuoteFixture: typeof state }).nbaQuoteFixture = state
const stubs: Record<string, string> = {
  'next/navigation': `import {useSyncExternalStore} from 'react';const subscribe=callback=>{window.addEventListener('fixture:url',callback);window.addEventListener('popstate',callback);return()=>{window.removeEventListener('fixture:url',callback);window.removeEventListener('popstate',callback)}};const snapshot=()=>window.location.search;export const useSearchParams=()=>new URLSearchParams(useSyncExternalStore(subscribe,snapshot,snapshot));export const useRouter=()=>({push(href){globalThis.nbaQuoteFixture.navigations.push(href)}})`,
  'next/link': `import React from 'react';export default function Link({children,...props}){return <a {...props}>{children}</a>}`,
  '@/components/ui/ModalSurface': `import React from 'react';export const ModalSurface=({open,label,children})=>open?<div role="dialog" aria-label={label}>{children}</div>:null`,
  '@/context/WatchlistContext': `export const useWatchlist=()=>({items:[]})`,
  '@/components/nba/NbaMatrixButton': `export const NbaMatrixButton=()=>null`,
  '@/components/nba/NbaMatrixContext': `export const NbaMatrixProvider=({children})=>children;export const NbaMatrixResults=()=>null`,
  '@/lib/nbaRefresh': `export const watchNbaRefresh=()=>()=>{}`,
  './PaintPickActions': `import React from 'react';export const PaintPickActions=({offer,side})=><button data-testid="pick" data-book={offer.vendor} data-side={side} data-type={offer.market.type} data-line={offer.line_value} data-odds={offer.market.odds??offer.market.over_odds}>Save</button>`,
  './PaintVisuals': `import React from 'react';export const CourtMark=()=>null;export const PlayerAvatar=()=>null;export const TeamLogo=()=>null;export const TrendBars=()=>null;export const ShotCourt=()=>null;export const number=(n)=>n==null?'—':n.toFixed(1);export const marketNumber=number`,
  './PaintMatchup': `export const PaintMatchup=()=>null;export const PaintMatrix=()=>null`,
  './PaintMovement': `export const PaintMovement=()=>null`,
  './PaintFirstBasket': `import React from 'react';export const PaintFirstBasket=()=><section aria-label="First Basket fixture">First Basket</section>`,
  './PaintPublic': `export const PaintPublic=()=>null`,
  './PaintDivergence': `export const PaintDivergence=()=>null`,
  './PaintSlate': `export const PaintSlate=()=>null`,
  './PaintTracking': `export const PaintTracking=()=>null`,
  './PaintEstimate': `export const PaintEstimate=()=>null`,
  './PaintShotChart': `export const PaintShotChart=()=>null`,
  './PaintMarketSupport': `export const PaintMarketSupport=()=>null`,
  './PaintResearchTools': `export const PAINT_TOOLS=[{key:'research',label:'The Court',icon:()=>null},{key:'score',label:'SlipSurge Score',icon:()=>null},{key:'first-basket',label:'First Basket',icon:()=>null}];export const PaintCheatsheets=()=>null;export const PaintUsage=()=>null;export const PaintAvailability=()=>null;export const PaintGameMarkets=()=>null;export const PaintMatchupLab=()=>null`,
}
const bundled = await build({ stdin: { contents: `export {PaintBoardClient} from './src/app/the-paint/PaintBoardClient'`, resolveDir: resolve('.'), loader: 'tsx' }, bundle: true, write: false, outfile: 'quote.cjs', platform: 'node', format: 'cjs', jsx: 'automatic', external: ['react', 'react-dom'], tsconfig: 'tsconfig.json', loader: { '.css': 'empty' }, plugins: [{ name: 'quote-fixture', setup(builder) {
  builder.onResolve({ filter: /.*/ }, args => args.path in stubs ? { path: args.path, namespace: 'stub' } : undefined)
  builder.onLoad({ filter: /.*/, namespace: 'stub' }, args => ({ contents: stubs[args.path], loader: 'tsx', resolveDir: resolve('.') }))
} }] })
const compiled = { exports: {} as { PaintBoardClient: ComponentType<{ initial: PaintBoard; games: PaintBoard['game'][]; days: string[]; date: string; initialMode?: 'pregame'|'live' }> } }
new Function('require', 'module', 'exports', bundled.outputFiles.find(file => file.path.endsWith('.cjs'))!.text)(require, compiled, compiled.exports)
const team = { id: 2, abbreviation: 'BOS', name: 'Celtics', full_name: 'Boston Celtics' }
const main: PaintProp = { id: 1, game_id: 123, player_id: 434, vendor: 'fanduel', prop_type: 'points', line_value: '20', market: { type: 'over_under', over_odds: -110, under_odds: -110 }, updated_at: '2026-10-19T14:00:00Z' }
const alt: PaintProp = { ...main, id: 2, vendor: 'draftkings', line_value: '24.5', market: { type: 'over_under', over_odds: 210, under_odds: -280 } }
const milestone: PaintProp = { ...main, id: 3, vendor: 'caesars', line_value: '30', market: { type: 'milestone', odds: 500 } }
const quarterMilestone: PaintProp = { ...milestone, id: 4, prop_type: 'points_1q', line_value: '5' }
const sameBookMilestone: PaintProp = { ...milestone, id: 5, vendor: main.vendor, line_value: main.line_value }
const tiedMilestone: PaintProp = { ...sameBookMilestone, id: 6, vendor: 'draftkings' }
const board: PaintBoard = {
  game: { id: 123, date: '2026-10-20', season: 2026, status: 'Scheduled', status_state: 'scheduled', datetime: '2026-10-20T23:00:00Z', period: 0, home_team: team, visitor_team: { ...team, id: 9, name: 'Pistons', full_name: 'Detroit Pistons' }, home_team_score: 0, visitor_team_score: 0 },
  sampleSeason: 2025, historical: false, sampleEnd: '2026-04-13', statsComplete: true, fetchedAt: '2026-10-19T14:00:00Z', issues: [],
  players: [{ id: 434, first_name: 'Test', last_name: 'Player', position: 'G', team, headshot: null, injury: null, average: { pts: 22, min: 30 }, props: [main, alt, milestone, quarterMilestone, sameBookMilestone, tiedMilestone], logs: [21, 22, 23, 24, 20].map((pts, i) => ({ id: i + 10, pts, reb: 5, ast: 4, fg3m: 2, stl: 1, blk: 0, turnover: 1, fga: 14, fgm: 8, fg3a: 6, fta: 5, ftm: 3, min: '30:00', player: { id: 434 }, team, game: { id: i + 10, date: `2026-04-${String(i + 1).padStart(2, '0')}`, status: 'Final', season: 2025, home_team_id: 2, visitor_team_id: 9 } } satisfies PaintStat)) }],
}
const originalFetch = globalThis.fetch
async function harness(view: string, side = 'over', offer: PaintProp | null = null, error = false, market = 'points', extraParams = '', initial = board, compact = false) {
  dom.window.matchMedia = () => ({ matches: compact, addEventListener() {}, removeEventListener() {} })
  state.search = `contract=${market.endsWith('_1q')||extraParams.includes('contract=milestone')?'milestone':'over_under'}&view=${view}&market=${market}&book=all&side=${side}${extraParams}`; state.offer = offer; state.error = error; state.navigations = []; state.requests = []
  window.history.replaceState(null, '', '/the-paint?' + state.search)
  globalThis.fetch = async input => {
    state.requests.push(String(input))
    assert.ok(String(input).startsWith('/the-paint/intelligence?'), String(input))
    return state.error ? Response.json({}, { status: 503 }) : Response.json({ season: 2025, ready: true, profiles: [], games: 20, fetchedAt: board.fetchedAt, stale: false, scores: [{ playerId: 434, score: 70, mm: 1, offer: state.offer, minutes: 30, production: 22, newTeam: false, marketSignals: { status: 'unavailable', signal: null } }] })
  }
  const host = document.createElement('div'); document.body.append(host)
  const root = createRoot(host)
  const render=(next:PaintBoard)=>{
    const initialMode=new URLSearchParams(state.search).get('mode')==='live'?'live':'pregame'
    root.render(createElement(compiled.exports.PaintBoardClient, { key:`${next.game.id}:${initialMode}`,initial:next,games:[next.game],days:[next.game.date],date:next.game.date,initialMode }))
  }
  await act(async () => render(initial))
  const commitNavigation=async(next:PaintBoard)=>{
    const href=state.navigations.at(-1);assert.ok(href)
    await act(async()=>{
      window.history.pushState(null,'',href)
      state.search=new URL(href,window.location.origin).search
      render(next)
    })
  }
  const click = async (element: Element | null | undefined) => { assert.ok(element); await act(async () => element.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }))) }
  const byLabel = (label: string) => [...host.querySelectorAll('button')].find(button => button.getAttribute('aria-label') === label)
  const close = async () => { await act(async () => root.unmount()); host.remove(); globalThis.fetch = originalFetch }
  return { host, click, byLabel, close, commitNavigation }
}
function assertSelected(host: Element, quote: PaintProp, side: string) {
  const dialog = host.querySelector('[role="dialog"]')!
  assert.ok(dialog)
  assert.equal(dialog.querySelector('[data-paint-entity-select="book"]')?.getAttribute('data-value'), quote.vendor)
  const pick = [...dialog.querySelectorAll('[data-testid="pick"]')].find(element => element.getAttribute('data-book') === quote.vendor && element.getAttribute('data-type') === quote.market.type && element.getAttribute('data-line') === quote.line_value)!
  assert.ok(pick)
  assert.equal(pick.getAttribute('data-book'), quote.vendor); assert.equal(pick.getAttribute('data-type'), quote.market.type)
  assert.equal(pick.getAttribute('data-line'), quote.line_value); assert.equal(pick.getAttribute('data-side'), side)
  assert.equal(new URL(window.location.href).searchParams.get('line'), quote.line_value)
  assert.equal(new URL(window.location.href).searchParams.get('side'), side)
}

test('same-game sidebar navigation replaces the internally selected tool without remounting the Court', async () => {
  const ui = await harness('ladders', 'over', null, false, 'points', '&contract=milestone&mode=live')
  try {
    assert.ok(ui.host.querySelector('[aria-label="Ladder player"]'))
    await ui.click(ui.host.querySelector('button[aria-label^="NBA tools:"]'))
    const workspace = ui.host.querySelector('[role="dialog"][aria-label="NBA research tools"]')!
    assert.ok(workspace)
    await ui.click([...workspace.querySelectorAll('button')].find(button=>/First basket/i.test(button.textContent??'')))
    assert.ok(ui.host.querySelector('[aria-label="First Basket fixture"]'))
    assert.equal(new URL(window.location.href).searchParams.get('view'), 'first-basket')
    const sidebar = new URL(window.location.href)
    sidebar.searchParams.set('view', 'ladders')
    await act(async()=>window.history.pushState(null, '', sidebar))
    assert.ok(ui.host.querySelector('[aria-label="Ladder player"]'), 'the existing mounted board must follow the sidebar URL')
    assert.equal(ui.host.querySelector('[aria-label="First Basket fixture"]'), null)
    assert.equal(ui.host.querySelector('[aria-label="NBA odds mode"] [aria-pressed="true"]')?.textContent, 'Live')
    assert.equal(new URL(window.location.href).searchParams.get('contract'), 'milestone')
    await ui.click([...ui.host.querySelectorAll('button')].find(button=>button.textContent==='+MM'))
    assert.equal(new URL(window.location.href).searchParams.get('view'), 'research')
    assert.equal(new URL(window.location.href).searchParams.get('sort'), 'mm')
    assert.ok(ui.byLabel('Analyze Test Player, Boston Celtics'), 'changing sort and workspace together keeps the requested workspace')
    await act(async()=>{
      window.history.replaceState(null, '', '?view=first-basket&mode=live')
      window.dispatchEvent(new dom.window.PopStateEvent('popstate'))
    })
    assert.ok(ui.host.querySelector('[aria-label="First Basket fixture"]'), 'browser history also selects the requested tool')
    await act(async()=>window.history.pushState(null, '', '?view=unknown&mode=live'))
    assert.equal(ui.host.querySelector('[aria-label="First Basket fixture"]'), null)
    assert.ok(ui.byLabel('Analyze Test Player, Boston Celtics'), 'an unknown tool safely returns to the player board')
  } finally { await ui.close() }
})

test('sportsbook quote drilldown keeps exact main, alt, milestone and Under contracts across different books', async () => {
  for (const [quote, side, target] of [[main, 'over', 'O 20'], [alt, 'over', 'O 24.5'], [alt, 'under', 'U 24.5'], [quarterMilestone, 'over', '5+']] as const) {
    const ui = await harness('odds', side, null, false, quote.prop_type, quote.market.type==='milestone'?'&contract=milestone':'')
    try {
      const button = ui.byLabel(`Analyze Test Player, ${target}, ${quote.vendor}`)
      assert.ok(button, `${quote.vendor} ${side} ${target}: ${[...ui.host.querySelectorAll('button[aria-label]')].map(button => button.getAttribute('aria-label')).join('; ')}`)
      await ui.click(button)
      assertSelected(ui.host, quote, side)
      assert.equal(ui.host.querySelector('[role="dialog"] footer'), null)
      const active = [...ui.host.querySelectorAll('[role="dialog"] button[aria-pressed="true"]')].map(button => button.textContent)
      assert.ok(active.includes(quote.market.type === 'milestone' ? 'Milestones' : 'Alt O/U'))
    } finally { await ui.close() }
  }
})

test('a historical odds board deep link cannot save a withdrawn milestone', async () => {
  const ui=await harness('research','over',null,false,'points','&contract=milestone&player=434&panel=ladder&line=99&type=milestone')
  try {
    const dialog=ui.host.querySelector('[role="dialog"]');assert.ok(dialog)
    assert.equal(dialog.querySelector('[data-testid="pick"][data-line="99"]'),null)
    assert.equal(dialog.querySelector('[data-testid="pick"][data-type="milestone"][data-line="99"]'),null)
  } finally { await ui.close() }
})

test('a board deep link uses the destination game and its actual current exact quote', async () => {
  for(const gameId of [123,124]) {
    const current={...sameBookMilestone,game_id:gameId,market:{type:'milestone' as const,odds:180}}
    const destination={...board,game:{...board.game,id:gameId},players:board.players.map(player=>({...player,props:[current]}))}
    const ui=await harness('research','over',null,false,'points',`&contract=milestone&game=${gameId}&player=434&panel=ladder&line=20&type=milestone`,destination)
    try {
      const dialog=ui.host.querySelector('[role="dialog"]');assert.ok(dialog)
      const pick=dialog.querySelector('[data-testid="pick"][data-book="fanduel"][data-type="milestone"][data-line="20"]');assert.ok(pick)
      assert.equal(pick.getAttribute('data-odds'),'180')
    } finally { await ui.close() }
  }
})

test('sportsbook headers keep real logos and accessible names without repeated team or vendor text', async () => {
  const ui = await harness('odds')
  try {
    const header = ui.host.querySelector('button[aria-label="Sort FanDuel odds"]')!
    assert.ok(header)
    assert.equal(header.textContent, '')
    assert.equal(header.querySelector('img')?.getAttribute('src'), '/sportsbooks/fanduel.ico')
    assert.equal(ui.host.querySelector('tbody th button small'), null)
    await ui.click([...ui.host.querySelectorAll('tbody th button')].find(button => button.textContent?.includes('Test Player')))
    const dialog = ui.host.querySelector('[role="dialog"]')!
    const ladderHeader = dialog.querySelector('th[aria-label="FanDuel"]')!
    assert.ok(ladderHeader)
    assert.equal(ladderHeader.textContent, '')
    assert.equal(ladderHeader.querySelector('img')?.getAttribute('src'), '/sportsbooks/fanduel.ico')
    assert.ok(dialog.querySelectorAll('[data-testid="pick"]').length > 0)
  } finally { await ui.close() }
})

test('milestone targets filter the board and preserve exact N+ pick contracts and URL state', async () => {
  const ui=await harness('research','over',null,false,'points','&contract=milestone&target=20')
  try {
    assert.ok(ui.byLabel('Analyze Test Player, 20+, fanduel'))
    assert.ok(!ui.byLabel('Analyze Test Player, O 20, fanduel'))
    assert.ok(ui.host.querySelector('[aria-label="NBA exact target"]'))
    const target=ui.host.querySelector('select[aria-label="NBA exact target"]') as HTMLSelectElement
    await act(async()=>{target.value='30';target.dispatchEvent(new dom.window.Event('change',{bubbles:true}))})
    assert.equal(new URL(window.location.href).searchParams.get('target'),'30')
    assert.ok(ui.byLabel('Analyze Test Player, 30+, caesars'))
    assert.ok(!ui.byLabel('Analyze Test Player, 20+, fanduel'))
    await ui.click(ui.byLabel('Analyze Test Player, 30+, caesars'))
    assertSelected(ui.host,milestone,'over')
  }finally{await ui.close()}
})

test('milestone preference retains exact binary O/U 0.5 quotes without admitting ordinary totals',()=>{
  for(const market of ['double_double','triple_double',...NBA_FIRST_MARKETS.map(item=>item.key)]){
    const binary:PaintProp={...main,prop_type:market,line_value:'0.5',market:{type:'over_under',over_odds:700,under_odds:-1000}}
    const selected=nbaSelectedProps([binary,{...binary,id:99,line_value:'1.5'}],market,{type:'milestone'})
    assert.deepEqual(selected,[binary])
    for(const side of ['over','under'] as const){
      assert.equal(nbaReference(selected,market,'all',side),binary)
      assert.deepEqual(parseNbaSelection(nbaSelectionKey(binary.player_id,binary,side)),{player_id:'bdl:434',prop_key:market,numeric_line:.5,market_side:side,type:'over_under'})
    }
    assert.deepEqual(nbaSelectedProps([binary],market,{type:'milestone',line:1}),[],'an explicit different target never becomes 0.5')
  }
  assert.deepEqual(nbaSelectedProps([main,alt,milestone],'points',{type:'milestone'}),[milestone])
})

test('default milestone board shows DD/TD Yes and No prices with exact binary save and drilldown contracts',async()=>{
  for(const market of ['double_double','triple_double']){
    const binary:PaintProp={...main,prop_type:market,line_value:'0.5',market:{type:'over_under',over_odds:700,under_odds:-1000}}
    const initial={...board,players:board.players.map(player=>({...player,props:[...player.props,binary]}))}
    const ui=await harness('research','over',null,false,market,'&contract=milestone&target=20',initial)
    try{
      assert.ok(ui.byLabel('Analyze Test Player, Yes, fanduel'))
      assert.equal(ui.host.querySelector('[aria-label="NBA market format"]'),null)
      assert.equal(ui.host.querySelector('[aria-label="NBA exact target"]'),null)
      assert.equal(new URL(window.location.href).searchParams.has('target'),false)
      const outcome=ui.host.querySelector('select[aria-label="NBA binary outcome"]') as HTMLSelectElement
      assert.ok(outcome)
      assert.deepEqual([...outcome.options].map(option=>option.textContent),['Yes','No'])
      await ui.click([...ui.host.querySelectorAll('button')].find(button=>button.textContent==='Filters'))
      const hitSide=ui.host.querySelector('select[aria-label="Hit-rate side"]') as HTMLSelectElement
      assert.deepEqual([...hitSide.options].map(option=>option.textContent),['Yes','No'])
      await act(async()=>{outcome.value='under';outcome.dispatchEvent(new dom.window.Event('change',{bubbles:true}))})
      assert.match(ui.host.textContent??'',/Hit rate · No/)
      const pick=ui.host.querySelector('[data-testid="pick"]')!
      assert.equal(pick.getAttribute('data-type'),'over_under');assert.equal(pick.getAttribute('data-line'),'0.5');assert.equal(pick.getAttribute('data-side'),'under')
      await ui.click(ui.byLabel('Analyze Test Player, No, fanduel'))
      assertSelected(ui.host,binary,'under')
    }finally{await ui.close()}
  }
})

test('ordinary player opens retain the general all-book ladder without a stale selected threshold', async () => {
  const ui = await harness('odds')
  try {
    await ui.click([...ui.host.querySelectorAll('tbody th button')].find(button => button.textContent?.includes('Test Player')))
    const dialog = ui.host.querySelector('[role="dialog"]')!
    assert.equal(dialog.querySelector('[data-paint-entity-select="book"]')?.getAttribute('data-value'), 'all')
    assert.equal(new URL(window.location.href).searchParams.has('line'), false)
    assert.equal(dialog.querySelector('footer'), null)
    assert.ok([...dialog.querySelectorAll('[data-testid="pick"]')].every(pick => pick.getAttribute('data-type') === 'milestone'))
  } finally { await ui.close() }
})

test('switching ladder contract type clears the selected URL quote and keeps only exact rung save actions', async () => {
  const ui = await harness('odds')
  try {
    await ui.click(ui.byLabel('Analyze Test Player, O 20, fanduel'))
    for (const [label, type] of [['Milestones', 'milestone'], ['Alt O/U', 'over_under']] as const) {
      const dialog = ui.host.querySelector('[role="dialog"]')!
      await ui.click([...dialog.querySelectorAll('button')].find(button => button.textContent === label))
      assert.equal(new URL(window.location.href).searchParams.has('line'), false)
      assert.equal(new URL(window.location.href).searchParams.has('type'), false)
      assert.equal([...dialog.querySelectorAll('button')].find(button => button.textContent === label)?.getAttribute('aria-pressed'), 'true')
      assert.equal(dialog.querySelector('footer'), null)
      const picks = [...dialog.querySelectorAll('[data-testid="pick"]')]
      assert.equal(picks.length, 1)
      assert.equal(picks[0].getAttribute('data-book'), main.vendor)
      assert.equal(picks[0].getAttribute('data-line'), main.line_value)
      assert.equal(picks[0].getAttribute('data-type'), type)
      assert.equal(dialog.querySelector('[data-best="true"]'), null)
      assert.doesNotMatch(dialog.textContent ?? '', /Best price/)
    }
    const dialog = ui.host.querySelector('[role="dialog"]')!
    await ui.click([...dialog.querySelectorAll('button')].find(button => button.textContent === 'Overview'))
    assert.equal(dialog.querySelector('footer [data-testid="pick"]')?.getAttribute('data-type'), 'over_under')
  } finally { await ui.close() }
})

test('ladder best-price badges require competing books at the exact line and retain tied prices', async () => {
  const ui = await harness('odds')
  try {
    await ui.click([...ui.host.querySelectorAll('tbody th button')].find(button => button.textContent?.includes('Test Player')))
    const rows = [...ui.host.querySelectorAll('[role="dialog"] tbody tr')]
    const competing = rows.find(row => row.querySelector('th')?.textContent === '20+')!
    const unique = rows.find(row => row.querySelector('th')?.textContent === '30+')!
    assert.equal(competing.querySelectorAll('[data-best="true"]').length, 2)
    assert.equal(competing.querySelectorAll('[aria-label="Best price"]').length, 2)
    assert.equal(unique.querySelectorAll('[data-best="true"]').length, 0)
    assert.equal(unique.querySelector('[aria-label="Best price"]'),null)
  } finally { await ui.close() }
})

test('primary Line/Odds click preserves its exact reference and side while opening Overview', async () => {
  const ui = await harness('research', 'under', null, false, 'points', '&line=99&type=milestone&panel=movement&player=999')
  try {
    await ui.click(ui.byLabel('Analyze Test Player, U 20, fanduel'))
    assertSelected(ui.host, main, 'under')
    assert.equal(new URL(window.location.href).searchParams.get('panel'), 'trends')
    assert.ok([...ui.host.querySelectorAll('[role="dialog"] button[aria-pressed="true"]')].some(button => button.textContent === 'Overview'))
  } finally { await ui.close() }
})

test('ordinary desktop and mobile player opens clear an orphaned URL quote instead of selecting an unrelated threshold', async () => {
  for (const [label, compact] of [['Analyze Test Player, Boston Celtics', false], ['Analyze Test Player, Boston Celtics', true], ['Open Test Player details', false], ['Open Test Player details', true]] as const) {
    const ui = await harness('research', 'over', null, false, 'points', '&line=99&type=milestone&panel=movement&player=999', board, compact)
    try {
      assert.equal(!!ui.host.querySelector('article'), compact, 'only the active device layout renders')
      const buttons = [...ui.host.querySelectorAll('button')].filter(button => button.getAttribute('aria-label') === label)
      assert.equal(buttons.length, 1)
      await ui.click(buttons[0])
      const dialog = ui.host.querySelector('[role="dialog"]')!
      assert.equal(dialog.querySelector('[data-paint-entity-select="book"]')?.getAttribute('data-value'), 'all')
      assert.equal(new URL(window.location.href).searchParams.has('line'), false)
      assert.equal(new URL(window.location.href).searchParams.get('panel'), 'trends')
      assert.equal(dialog.querySelector('footer [data-testid="pick"]')?.getAttribute('data-line'), main.line_value)
    } finally { await ui.close() }
  }
})

test('Score quote drilldown follows its server-selected offer and preserves Under rather than a different board reference', async () => {
  const ui = await harness('score', 'under', alt)
  try {
    await ui.click(ui.byLabel('Analyze Test Player, U 24.5, draftkings'))
    assertSelected(ui.host, alt, 'under')
  } finally { await ui.close() }
})

test('Score initial failure stops the loading label and leaves a keyboard-accessible retryable region', async () => {
  const ui = await harness('score', 'over', null, true)
  try {
    assert.match(ui.host.textContent ?? '', /Matchup context could not refresh/)
    assert.doesNotMatch(ui.host.textContent ?? '', /Loading matchup context/)
    assert.ok([...ui.host.querySelectorAll('button')].some(button => button.textContent === 'Retry'))
    assert.equal(ui.host.querySelector('[role="region"][aria-label="NBA player scores and market signals"]')?.getAttribute('tabindex'), '0')
  } finally { await ui.close() }
})

test('board and player hit labels use the same push-excluded denominator as their percentage', async () => {
  const ui = await harness('research')
  try {
    const heat = ui.host.querySelector('[aria-label="4/4 hits · 1 pushes"]')!
    assert.ok(heat); assert.match(heat.textContent ?? '', /100%4\/4 · 1P/)
    await ui.click(ui.byLabel('Analyze Test Player, Boston Celtics'))
    const text = ui.host.querySelector('[role="dialog"]')?.textContent ?? ''
    assert.match(text, /100%4\/4 · 1 pushes/)
  } finally { await ui.close() }
})


test('the global NBA mode switch removes old odds while the selected mode page is pending', async () => {
  const ui = await harness('odds', 'over', null, false, 'points', '&target=24.5')
  try {
    const group = () => ui.host.querySelector('[aria-label="NBA odds mode"]')!
    assert.equal(group().querySelector('[aria-pressed="true"]')?.textContent, 'Pregame')
    assert.ok(ui.host.querySelector('[aria-label="NBA player research board"]'))
    await ui.click([...group().querySelectorAll('button')].find(button => button.textContent === 'Live'))
    assert.equal(group().querySelector('[aria-pressed="true"]')?.textContent, 'Live')
    assert.equal(ui.host.querySelector('[aria-label="NBA player research board"]'), null)
    assert.equal(ui.host.querySelector('[data-testid="pick"]'), null)
    assert.ok(ui.host.textContent?.includes('Loading live markets'))
    const query = new URL(state.navigations.at(-1)!, 'https://www.slipsurge.com').searchParams
    assert.equal(query.get('mode'), 'live'); assert.equal(query.get('view'), 'odds'); assert.equal(query.get('target'), '24.5')
  } finally { await ui.close() }
})

test('a live NBA deep link initializes Live and requests live scores without switching at tip', async () => {
  const ui = await harness('score', 'over', milestone, false, 'points', '&mode=live')
  try {
    assert.equal(ui.host.querySelector('[aria-label="NBA odds mode"] [aria-pressed="true"]')?.textContent, 'Live')
    assert.ok(state.requests.length > 0)
    assert.ok(state.requests.every(href => new URL(href, 'https://www.slipsurge.com').searchParams.get('mode') === 'live'))
    assert.equal(new URL(window.location.href).searchParams.get('mode'), 'live')
  } finally { await ui.close() }
})

test('completed-game mode navigation owns the URL until its response commits and renders only the new prices',async()=>{
  const completed:PaintBoard={...board,game:{...board.game,status:'Final',status_state:'final',period:4},researchSnapshot:{observedAt:board.fetchedAt,source:'capture',frozen:true}}
  for(const [from,to] of [['pregame','live'],['live','pregame']] as const){
    const ui=await harness('odds','over',null,false,'points',`&mode=${from}`,completed)
    try{
      const before=window.location.href
      await ui.click([...ui.host.querySelectorAll('[aria-label="NBA odds mode"] button')].find(button=>button.textContent===(to==='live'?'Live':'Pregame')))
      assert.equal(window.location.href,before,'filter synchronization must not preempt router.push with replaceState')
      assert.match(ui.host.textContent??'',new RegExp(`Loading ${to} markets`))
      assert.equal(ui.host.querySelector('[aria-label="NBA player research board"]'),null)
      const next={...completed,oddsMode:to,players:completed.players.map(player=>({...player,props:[{...main,market:{...main.market,over_odds:777}}]}))}
      await ui.commitNavigation(next)
      assert.equal(new URL(window.location.href).searchParams.get('mode'),to)
      assert.equal(ui.host.querySelector('[aria-label="NBA odds mode"] [aria-pressed="true"]')?.textContent,to==='live'?'Live':'Pregame')
      assert.doesNotMatch(ui.host.textContent??'',/Loading (?:live|pregame) markets/)
      assert.match(ui.byLabel('Analyze Test Player, O 20, fanduel')?.textContent??'',/\+777/)
      assert.equal(ui.byLabel('Analyze Test Player, O 24.5, draftkings'),undefined)
    }finally{await ui.close()}
  }
})

test('a future-dated frozen observation is withheld even when its game has not started', async () => {
  const future: PaintBoard = { ...board, researchSnapshot: { observedAt: '2026-10-20T12:00:01Z', source: 'capture', frozen: true } }
  const ui = await harness('odds', 'over', null, false, 'points', '', future)
  try {
    assert.match(ui.host.textContent ?? '', /Pregame research is unavailable/)
    assert.equal(ui.host.querySelector('[aria-label="NBA player research board"]'), null)
    assert.equal(ui.host.querySelector('[data-testid="pick"]'), null)
  } finally { await ui.close() }
})

test('rapid mode reversals dispatch the latest selection without native history writes or mismatched prices',async()=>{
  const ui=await harness('odds')
  try{
    const before=window.location.href
    for(const label of ['Live','Pregame','Live']){
      await ui.click([...ui.host.querySelectorAll('[aria-label="NBA odds mode"] button')].find(button=>button.textContent===label))
      const selected=label.toLowerCase()
      assert.equal(new URL(state.navigations.at(-1)!,'https://www.slipsurge.com').searchParams.get('mode'),selected)
      assert.equal(window.location.href,before)
      assert.equal(ui.host.querySelector('[aria-label="NBA odds mode"] [aria-pressed="true"]')?.textContent,label)
      if(selected==='live')assert.equal(ui.host.querySelector('[aria-label="NBA player research board"]'),null)
    }
    assert.equal(state.navigations.length,3,'returning to the authoritative mode still dispatches a cancelling navigation')
    await ui.commitNavigation({...board,oddsMode:'live',players:[]})
    assert.equal(new URL(window.location.href).searchParams.get('mode'),'live')
    assert.doesNotMatch(ui.host.textContent??'',/Loading live markets/)
    assert.equal(ui.byLabel('Analyze Test Player, O 20, fanduel'),undefined)
  }finally{await ui.close()}
})
