import assert from 'node:assert/strict'
import test from 'node:test'
import fs from 'node:fs/promises'
import path from 'node:path'
import { createRequire } from 'node:module'
import { buildAuditItems } from '../src/app/design-review/full-audit/coverage'
import { measureFrame } from '../src/app/design-review/full-audit/frameHealth'

const require=createRequire(import.meta.url),{JSDOM}=require('jsdom')
const read=async(file:string)=>JSON.parse(await fs.readFile(file,'utf8'))
const routes=await read('review/beui-route-coverage-20261212.json')
const catalog=await read('review/catalog.json')
const inventory=await read('src/app/design-review/visual-audit/inventory.json')
const items=buildAuditItems(routes.routes,catalog,inventory)

async function walk(directory:string):Promise<string[]>{const entries=await fs.readdir(directory,{withFileTypes:true});return(await Promise.all(entries.map(entry=>entry.isDirectory()?walk(path.join(directory,entry.name)):path.join(directory,entry.name)))).flat()}

test('all actual page sources have current-scope audit rows, including missing admin and gated settings pages',async()=>{
  const pages=(await walk('src/app')).filter(file=>path.basename(file)==='page.tsx').map(file=>file.replaceAll('\\','/'))
  const covered=new Set(items.map(item=>item.source))
  for(const file of pages)assert.ok(covered.has(file),file)
  for(const href of ['/admin/media-privacy','/admin/volt','/settings/volt'])assert.equal(items.find(item=>item.href===href)?.role,'admin')
  assert.equal(items.find(item=>item.href==='/onboarding')?.role,'onboarding')
  assert.ok(items.every(item=>item.status==='Pending current BEUI browser review'))
  assert.ok(items.every(item=>!item.href.includes('[')), 'dynamic routes need existing representative records')
})

test('redirects and retired route exclusions retain routing proof without recursive audit frames',()=>{
  assert.equal(items.find(item=>item.href==='/markets')?.kind,'redirect only')
  const retired=items.filter(item=>item.kind==='Legacy redirect only')
  assert.ok(retired.some(item=>item.href.startsWith('/forum')))
  for(const item of retired){assert.ok(['/groups','/admin/groups'].includes(item.redirect?.destination??''));assert.equal(item.redirect?.source,'next.config.ts');assert.match(item.redirect?.sourceSha256??'',/^[a-f0-9]{64}$/)}
  for(const href of ['/design-review','/design-review/visual-audit','/design-review/full-audit'])assert.equal(items.find(item=>item.href===href)?.inspectionOnly,true,href)
  assert.equal(items.find(item=>item.source==='src/app/players/[id]/page.tsx')?.href,'/players/592450')
  assert.ok(items.some(item=>item.href==='/research?date=2030-11-20'))
  assert.ok(items.some(item=>item.href.startsWith('/the-paint?')&&item.href.includes('game=900001')))
})

test('NFL drawer, tool, lane and cheatsheet rows require the actual interaction state',()=>{
  const expected=inventory.filter((row:{id:string})=>/^nfl-(drawer|tool|matchup|cheatsheet|edge):/.test(row.id))
  for(const row of expected){const actual=items.find(item=>item.id===row.id);assert.ok(actual,row.id);assert.ok(actual.instructions,row.id);assert.equal(actual.role,'member')}
  assert.equal(items.filter(item=>item.id.startsWith('nfl-drawer:')&&item.expectedDialog).length,3)
  assert.ok(items.some(item=>item.href.includes('view=touchdowns')))
  assert.ok(items.some(item=>item.href.includes('mode=cheatsheets')))
})

/** Layout rectangles below are explicit unit fixtures, not browser/visual evidence. */
function frame(html:string,url='https://slipsurge.invalid/feed?reviewTheme=light'){
  const dom=new JSDOM('<!doctype html><html data-theme="light" data-appearance-ready="true"><body>'+html+'</body></html>',{url,pretendToBeVisual:true})
  const win=dom.window
  Object.defineProperty(win,'innerWidth',{value:390})
  Object.defineProperty(win.document.documentElement,'scrollWidth',{value:390,configurable:true})
  win.HTMLElement.prototype.getClientRects=function(this:HTMLElement){return this.closest('[hidden],[inert],[aria-hidden="true"]')?[]:[this.getBoundingClientRect()]}
  win.HTMLElement.prototype.getBoundingClientRect=function(this:HTMLElement){return win.DOMRect.fromRect({x:0,y:0,width:Number(this.getAttribute('data-width')??200),height:Number(this.getAttribute('data-height')??48)})}
  return{dom,win,close:()=>dom.window.close()}
}

test('semantic recovery and busy nodes are recognized after copy changes, while hidden errors stay ignored',()=>{
  const error=frame('<main><section data-kind="error"><h1>Research unavailable</h1><p>Try the request again with your saved inputs.</p></section></main>')
  const busy=frame('<main><section class="ss-route-loading" aria-busy="true"><h1>Loading research</h1><p>Waiting for this view to finish loading.</p></section></main>')
  const hidden=frame('<main><h1>Your research workspace</h1><p>Saved views and notes are available here.</p><section hidden data-kind="error">We could not load the app</section></main>')
  try{assert.equal(measureFrame(error.win,true).error,true);assert.equal(measureFrame(busy.win,true).loading,true);assert.equal(measureFrame(busy.win,true).settled,false);assert.equal(measureFrame(hidden.win,true).error,false)}finally{error.close();busy.close();hidden.close()}
})

test('field accessible names and both touch-target dimensions are measured; native checkbox labels supply their real hit area',()=>{
  const ui=frame('<main><h1>Choose research filters</h1><input placeholder="Unlabelled search"><label for="named">Player search</label><input id="named"><button data-width="20" data-height="48" aria-label="Small width">X</button><label data-width="44" data-height="44"><input type="checkbox" aria-label="Select player" data-width="16" data-height="16"></label></main>')
  try{const health=measureFrame(ui.win,true);assert.deepEqual(health.unnamedFields,['input']);assert.ok(health.smallControls.some(issue=>issue.label==='Small width'&&issue.width===20));assert.ok(!health.smallControls.some(issue=>issue.label==='Select player'));assert.equal(health.unnamed,0)}finally{ui.close()}
})

test('nested native input labels supply the real hit area while div-wrapped and unlabelled small fields remain measured',()=>{
  const ui=frame('<main><h1>Research field targets</h1><label data-width="240" data-height="44">Find a player<input aria-label="Find a player" data-width="200" data-height="20"></label><div><input aria-label="Small SiteInput" data-width="180" data-height="43"></div><input aria-label="Tiny ordinary field" data-width="1" data-height="1"><label for="upload" data-width="160" data-height="44">Upload portrait</label><input id="upload" type="file" style="position:absolute;clip-path:inset(50%);overflow:hidden" data-width="1" data-height="1"><input type="file" aria-label="Orphan tiny upload" data-width="1" data-height="1"></main>')
  try{const health=measureFrame(ui.win,true),names=health.smallControls.map(issue=>issue.label);assert.ok(!names.includes('Find a player'));assert.ok(!names.includes('Upload portrait'));assert.ok(names.includes('Small SiteInput'));assert.ok(names.includes('Tiny ordinary field'));assert.ok(names.includes('Orphan tiny upload'))}finally{ui.close()}
})

test('isolated busy feedback examples do not block a loaded page, while real route fallback and scope busy states do',()=>{
  const demo=frame('<main><h1>Design system</h1><p>Available controls and field examples for this page.</p><section aria-busy="true"><h3>Loading movement</h3><p>Retrieving captured prices.</p></section><button aria-busy="true">Submit preview</button></main>')
  const route=frame('<main><section data-kind="loading" aria-busy="true"><h1>Loading player profile</h1><p>Preparing current and historical performance.</p></section></main>')
  const scope=frame('<main aria-busy="true"><h1>Loading research</h1><p>Preparing the selected game workspace.</p></main>')
  try{assert.equal(measureFrame(demo.win,true).loading,false);assert.equal(measureFrame(demo.win,true).settled,true);assert.equal(measureFrame(route.win,true).loading,true);assert.equal(measureFrame(route.win,true).settled,false);assert.equal(measureFrame(scope.win,true).loading,true)}finally{demo.close();route.close();scope.close()}
})

test('settling waits for quiet state/assets and frame metadata redacts auth tokens',()=>{
  const ui=frame('<main><h1>Your saved research workspace</h1><p>Choose an existing board to continue researching.</p></main>','https://slipsurge.invalid/auth/desktop/complete?token_hash=fixture-token&reviewTheme=light')
  try{assert.equal(measureFrame(ui.win,false).settled,false);assert.equal(measureFrame(ui.win,true).settled,true);assert.ok(!measureFrame(ui.win,true).url.includes('fixture-token'));const image=ui.win.document.createElement('img');Object.defineProperty(image,'complete',{value:false});ui.win.document.querySelector('main')!.append(image);assert.equal(measureFrame(ui.win,true).pendingImages,1);assert.equal(measureFrame(ui.win,true).settled,false)}finally{ui.close()}
})
