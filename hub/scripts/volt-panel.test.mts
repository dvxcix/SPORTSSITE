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
  'next/navigation': "export const usePathname=()=>'/the-paint';export const useSearchParams=()=>new URLSearchParams('date=2026-12-10&game=24975417&market=points')",
  'next/dynamic': "export default function dynamic(){return ()=>null}",
  'next/link': "import React from 'react';export default function Link(props){return <a {...props}/>}",
  '@/components/ui/ModalSurface': "import React from 'react';export function ModalSurface({open,children}){return open?<section role='dialog'>{children}</section>:null}",
  '@/components/ui/SafeImage': "import React from 'react';export function SafeImage(props){return <img {...props}/>}",
}
const built = await build({ stdin: { contents: "export {VoltPanel} from './src/components/volt/VoltPanel';export {VoltAnswer} from './src/components/volt/VoltAnswer';export {VoltResearchCard} from './src/components/volt/VoltResearchCard'", resolveDir: resolve('.'), loader: 'tsx' }, bundle: true, write: false, outfile: 'panel.cjs', platform: 'node', format: 'cjs', jsx: 'automatic', external: ['react', 'react-dom'], tsconfig: 'tsconfig.json', loader: { '.css': 'empty' }, plugins: [{ name: 'panel-fixture', setup(b) { b.onResolve({ filter: /.*/ }, args => args.path in mocks ? { path: args.path, namespace: 'stub' } : undefined); b.onLoad({ filter: /.*/, namespace: 'stub' }, args => ({ contents: mocks[args.path], loader: 'tsx' })) } }] })
const target = { exports: {} as { VoltAnswer: React.ComponentType<{text:string}>; VoltPanel: React.ComponentType<{ open: boolean; onClose: () => void }>; VoltResearchCard: React.ComponentType<{source:unknown;onClose:()=>void;onAsk:(prompt:string)=>void;busy:boolean}> } }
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

test('Analyze follows the card’s exact saved game and date, and source details stay closed by default', async()=>{
  const root=createRoot(document.body),questions:string[]=[]
  const source={id:'proof',sport:'nfl',title:'MIN at NE',href:'/the-sideline?date=2026-12-10&game=2026_14_MIN_NE',observedAt:'2026-12-11T01:00:00Z',note:'pregame research 1 matching players',artifact:{kind:'players',market:'receiving_yards',players:[{id:'one',name:'Test Receiver',team:'MIN',image:null,teamLogo:null,shares:null,picks:null,otherMarkets:[],quotes:[]}]}}
  try{
    await act(async()=>root.render(createElement(target.exports.VoltResearchCard,{source,onClose:()=>{},onAsk:prompt=>questions.push(prompt),busy:false})))
    assert.equal(document.querySelector('details')?.open,false)
    assert.doesNotMatch(document.body.textContent??'',/pregame research 1 matching players|Observed Dec/)
    const analyze=[...document.querySelectorAll('button')].find(button=>button.textContent?.trim()==='Analyze')!
    await act(async()=>analyze.click())
    assert.equal(questions.length,1);assert.match(questions[0],/Test Receiver, game 2026_14_MIN_NE on 2026-12-10 and market receiving_yards/)
  }finally{await act(async()=>root.unmount())}
})

test('current-game shortcuts send structured research actions without duplicate generic choices', async () => {
  const original = globalThis.fetch, root = createRoot(document.body), sparkId = '00000000-0000-4000-8000-000000000001'; let submitted: Record<string, unknown> | null = null
  dom.reconfigure({ url: 'https://www.slipsurge.com/the-paint?date=2026-12-10&game=24975417&market=points' })
  globalThis.fetch = (async (url, init) => {
    if (url === '/api/volt/run') { submitted = JSON.parse(String(init?.body)); return new Response('{"type":"done"}\n') }
    if (init?.method === 'POST') return Response.json({ chat: { id: sparkId, spark_id: sparkId } })
    return Response.json({ sparks: [{ id: sparkId, name: 'VOLT', color: '#b4f64a', jersey: 'nba', number: 7 }], chats: [], usage: { requests: 0, inputTokens: 0, outputTokens: 0, estimatedCostUsd: 0, toolCalls: 0, uncertainRequests: 0 }, providerReady: true, paidCredits: false })
  }) as typeof fetch
  try {
    await act(async () => root.render(createElement(target.exports.VoltPanel, { open: true, onClose: () => {} })))
    const buttons = [...document.querySelectorAll('button')]
    assert.ok(buttons.some(b => b.textContent === 'Game lines'))
    assert.ok(!buttons.some(b => b.textContent === 'Show me today’s NBA slate'))
    await act(async () => { buttons.find(b => b.textContent === 'Team share losses')!.click(); await new Promise(resolve => setTimeout(resolve, 0)) })
    const request = submitted as Record<string, unknown> | null
    assert.ok(request)
    assert.equal(request.action, 'team_loss')
    assert.deepEqual(request.context, { sport: 'nba', date: '2026-12-10', game: '24975417', market: 'points' })
  } finally { await act(async () => root.unmount()); globalThis.fetch = original; dom.reconfigure({ url: 'https://www.slipsurge.com' }) }
})

test('member usage shows remaining allowance, not administrator costs or token accounting',async()=>{
 const original=globalThis.fetch,root=createRoot(document.body),id='00000000-0000-4000-8000-000000000001'
 globalThis.fetch=(async()=>Response.json({sparks:[{id,name:'VOLT',color:'#b4f64a',jersey:'nba',number:7}],chats:[],providerReady:true,paidCredits:false,memberUsage:{status:'active',available:3250,extra:1000,monthly:{total:2500,remaining:2250,endsAt:'2027-01-11T00:00:00Z',renews:true,name:'VOLT Plus'},checkoutEnabled:false,offers:[{key:'topup',name:'1,000 credits',kind:'topup',credits:1000,priceCents:600}]}})) as typeof fetch
 try{
  await act(async()=>root.render(createElement(target.exports.VoltPanel,{open:true,onClose:()=>{}})))
  const usage=[...document.querySelectorAll('button')].find(b=>b.textContent==='Usage')!
  assert.equal(usage.getAttribute('aria-label'), 'Usage, 90% remaining this month')
  assert.equal(usage.querySelector('circle:last-child')?.getAttribute('stroke-dasharray'), '90 100')
  assert.equal(usage.type, 'button')
  assert.equal([...document.querySelectorAll('form button')].find(b=>b.textContent==='New chat')?.getAttribute('type'), 'button')
  await act(async()=>usage.click())
  assert.equal(document.querySelector('[role="meter"]')?.getAttribute('aria-valuenow'),'90')
  assert.match(document.body.textContent??'',/90%/);assert.match(document.body.textContent??'',new RegExp(`${(2250).toLocaleString()} of ${(2500).toLocaleString()}`.replaceAll('.', '\\.')))
  assert.doesNotMatch(document.body.textContent??'',/Provider|tokens|estimatedCost|Opus|Private evaluation|Research tools/)
  await act(async()=>{[...document.querySelectorAll('button')].find(b=>b.textContent==='Top-ups')!.click()})
  assert.equal(([...document.querySelectorAll('button')].find(b=>b.textContent==='Add usage') as HTMLButtonElement).disabled,true)
 }finally{await act(async()=>root.unmount());globalThis.fetch=original}
})


test('included Ultimate credits have their own balance and never expose cancellation of the base membership as a VOLT plan',async()=>{
 const original=globalThis.fetch,root=createRoot(document.body),id='00000000-0000-4000-8000-000000000001'
 globalThis.fetch=(async()=>Response.json({sparks:[{id,name:'VOLT',color:'#b4f64a',jersey:'nba',number:7}],chats:[],providerReady:true,paidCredits:false,memberUsage:{status:'active',available:2400,extra:1000,monthly:null,included:{total:1667,remaining:1400,endsAt:'2027-01-11T00:00:00Z',renews:true,retailCents:1000},checkoutEnabled:false,offers:[]}})) as typeof fetch
 try{
  await act(async()=>root.render(createElement(target.exports.VoltPanel,{open:true,onClose:()=>{}})))
  await act(async()=>{[...document.querySelectorAll('button')].find(b=>b.textContent==='Usage')!.click()})
  assert.equal(document.querySelector('[role="meter"]')?.getAttribute('aria-valuenow'),'83')
  assert.match(document.body.textContent??'',/Included with Ultimate|\$10 in monthly VOLT credits/)
  assert.equal([...document.querySelectorAll('button')].some(b=>b.textContent==='Manage monthly plan'),false)
  assert.doesNotMatch(document.body.textContent??'',/Provider cost|tokens|Advanced/)
 }finally{await act(async()=>root.unmount());globalThis.fetch=original}
})

test('hosted return reconciles the owned checkout and refreshes credits only after server confirmation',async()=>{
 const original=globalThis.fetch,root=createRoot(document.body),id='00000000-0000-4000-8000-000000000001';let verified=false,reconciled=false
 dom.reconfigure({url:'https://www.slipsurge.com/settings/volt?checkout='+id+'&keep=1'})
 globalThis.fetch=(async(url,init)=>{
  if(url==='/api/volt/reconcile'){assert.equal(JSON.parse(String(init?.body)).checkoutId,id);reconciled=true;return Response.json({checked:true})}
  if(String(url).startsWith('/api/volt/checkout?')){assert.equal(reconciled,true);verified=true;return Response.json({status:'fulfilled'})}
  return Response.json({sparks:[{id,name:'VOLT',color:'#b4f64a',jersey:'nba',number:7}],chats:[],providerReady:true,paidCredits:false,memberUsage:{status:'active',available:verified?1000:0,extra:verified?1000:0,monthly:null,checkoutEnabled:false,offers:[]}})
 }) as typeof fetch
 try{await act(async()=>root.render(createElement(target.exports.VoltPanel,{open:true,onClose:()=>{}})));await act(async()=>{[...document.querySelectorAll('button')].find(b=>b.textContent==='Usage')!.click()});assert.equal(verified,true);assert.match(document.body.textContent??'',/Usage added/);assert.equal(window.location.search,'?keep=1');assert.doesNotMatch(document.body.textContent??'',/Provider cost|tokens/)}finally{await act(async()=>root.unmount());globalThis.fetch=original;dom.reconfigure({url:'https://www.slipsurge.com'})}
})
test('expired monthly allocation still offers owned payment management and a failed cancellation stays retryable',async()=>{
 const original=globalThis.fetch,root=createRoot(document.body),id='00000000-0000-4000-8000-000000000001';let canceled=false
 globalThis.fetch=(async(url,init)=>{
  if(url==='/api/volt/plan'&&init?.method==='POST'){canceled=true;return Response.json({error:'Renewal change could not be confirmed.'},{status:503})}
  if(url==='/api/volt/plan')return Response.json({status:'past_due',renews:true,endsAt:'2026-01-11T00:00:00Z',manageUrl:'https://whop.com/billing/manage/mber_owned'})
  return Response.json({sparks:[{id,name:'VOLT',color:'#b4f64a',jersey:'nba',number:7}],chats:[],providerReady:true,paidCredits:false,memberUsage:{status:'inactive',available:0,extra:0,monthly:null,hasMonthlyPlan:true,checkoutEnabled:false,offers:[]}})
 }) as typeof fetch
 try{await act(async()=>root.render(createElement(target.exports.VoltPanel,{open:true,onClose:()=>{}})));await act(async()=>{[...document.querySelectorAll('button')].find(b=>b.textContent==='Usage')!.click()});await act(async()=>{[...document.querySelectorAll('button')].find(b=>b.textContent==='Manage monthly plan')!.click()});assert.match(document.body.textContent??'',/renewal payment needs attention/);assert.ok(document.querySelector('a[href="https://whop.com/billing/manage/mber_owned"]'));await act(async()=>{[...document.querySelectorAll('button')].find(b=>b.textContent==='Stop monthly renewal')!.click()});assert.equal(canceled,true);assert.match(document.body.textContent??'',/could not be confirmed/);assert.equal([...document.querySelectorAll('button')].find(b=>b.textContent==='Stop monthly renewal')?.disabled,false)}finally{await act(async()=>root.unmount());globalThis.fetch=original}
})
test('model and saved text cannot render executable HTML or model-supplied links',async()=>{
 const root=createRoot(document.body)
 try{await act(async()=>root.render(createElement(target.exports.VoltAnswer,{text:'<img src=x onerror=alert(1)>\n\n<script>alert(1)</script>\n\n**javascript:alert(1)**'})));assert.equal(document.querySelectorAll('img,script,a,iframe').length,0);assert.match(document.body.textContent??'',/<script>/)}finally{await act(async()=>root.unmount())}
})
test('saved chats filter by title and open without waiting for a preference write', async () => {
  const original = globalThis.fetch, root = createRoot(document.body), id = '00000000-0000-4000-8000-000000000001'
  globalThis.fetch = (async (url, init) => {
    if (url === '/api/volt/preferences' && init?.method === 'POST') return new Promise(() => {})
    if (String(url).includes('?chat=')) return Response.json({ runs: [{ id, chat_id: id, prompt: 'Who gained rebounds?', answer: 'The saved answer.', sources: [], status: 'complete' }] })
    return Response.json({ sparks: [{ id, name: 'VOLT', color: '#b4f64a', jersey: 'nba', number: 7 }], chats: [{ id, spark_id: id, title: 'Rebound movement', updated_at: '2026-12-11T12:00:00Z' }], providerReady: true })
  }) as typeof fetch
  try {
    await act(async () => root.render(createElement(target.exports.VoltPanel, { open: true, onClose: () => {} })))
    await act(async () => (document.querySelector('[aria-label="Saved chats"]') as HTMLButtonElement).click())
    const search = document.querySelector<HTMLInputElement>('input[type="search"]')!
    const value = Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value')!
    await act(async () => { value.set!.call(search, 'no match'); search.dispatchEvent(new dom.window.Event('input', { bubbles: true })) })
    assert.match(document.body.textContent ?? '', /No matching conversations/)
    await act(async () => { value.set!.call(search, 'rebound'); search.dispatchEvent(new dom.window.Event('input', { bubbles: true })) })
    await act(async () => [...document.querySelectorAll('button')].find(button => button.textContent?.includes('Rebound movement'))!.click())
    assert.match(document.body.textContent ?? '', /The saved answer/)
    assert.doesNotMatch(document.body.textContent ?? '', /Opening your conversation/)
    assert.equal((document.querySelector('textarea') as HTMLTextAreaElement).disabled, false)
  } finally { await act(async () => root.unmount()); globalThis.fetch = original }
})

test('NFL research cards retain the real portrait/team identity and expand exact book prices', async () => {
  const root = createRoot(document.body)
  const source = { id: 'nfl-books', sport: 'nfl', title: 'KC at BUF · Anytime TD', href: '/the-sideline?date=2026-12-11&game=2026_14_KC_BUF&market=anytime_td', artifact: { kind: 'players', market: 'anytime_td', players: [{ id: 'qb', name: 'Patrick Mahomes', team: 'KC', image: '/review-assets/mahomes.png', teamLogo: 'https://a.espncdn.com/i/teamlogos/nfl/500/kc.png', shares: null, picks: null, otherMarkets: [], quotes: ['fanduel', 'draftkings', 'caesars'].map((book, i) => ({ book, line: 1, type: 'milestone', current: { odds: 500 + i * 10 }, opening: { odds: 600 }, at: '2026-12-11T12:00:00Z' })) }] } }
  try {
    await act(async () => root.render(createElement(target.exports.VoltResearchCard, { source, onClose: () => {}, onAsk: () => {}, busy: false })))
    assert.equal(document.querySelector('img[alt="Patrick Mahomes"]')?.getAttribute('src'), '/review-assets/mahomes.png')
    assert.ok(document.querySelector('img[alt="KC logo"]'))
    assert.match(document.querySelector('[aria-label="Patrick Mahomes Anytime TD research"]')?.getAttribute('style') ?? '', /#E31837/)
    assert.doesNotMatch(document.body.textContent ?? '', /Caesars/)
    const more = [...document.querySelectorAll('button')].find(button => button.textContent === 'More prices')!
    await act(async () => more.click())
    assert.match(document.body.textContent ?? '', /Caesars/)
    assert.equal(more.getAttribute('aria-expanded'), 'true')
    await act(async () => more.click())
    assert.doesNotMatch(document.body.textContent ?? '', /Caesars/)
  } finally { await act(async () => root.unmount()) }
})
