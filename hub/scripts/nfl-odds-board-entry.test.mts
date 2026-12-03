import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'

const state={heavy:0,denied:false,reject:false}
;(globalThis as typeof globalThis & {nflEntry:typeof state}).nflEntry=state
const stubs:Record<string,string>={
  'next/navigation':`export const notFound=()=>{throw Error('denied')}`,
  '@/lib/nflAccess':`export const requireNflAccess=async()=>globalThis.nflEntry.denied?{error:{status:403}}:{userId:'member'}`,
  '@/lib/supabase/authErrors':`export class AuthTemporarilyUnavailableError extends Error{}`,
  '@/lib/researchPreferencesServer':`export const readResearchPreferences=async()=>({preferences:{books:['draftkings'],primaryBook:'draftkings'}})`,
  '@/lib/publicWorkspaceScope':`export const publicWorkspaceScope=()=>null;export const publicWorkspaceGames=games=>games`,
  '@/lib/publicResearchPreview':`export const readPreviewContext=()=>null`,
  '@/lib/nflPregameResearchData':`export const nflPregameOpen=()=>false`,
  '@/lib/nflSample':`export const defaultNflSample=()=> 'regular';export const parseNflSample=v=>v;export const nflSampleReference=()=>({label:'Season'})`,
  './data':`export const getSidelineGames=async()=>({date:'2026-11-26',days:[],games:[{id:'saved-game',gameday:'2026-11-26',season:2026,away:{abbr:'GB'},home:{abbr:'LA'}}]});export const getSidelineOddsBundle=async()=>{globalThis.nflEntry.heavy++;if(globalThis.nflEntry.reject)throw Error('upstream unavailable');return new Promise(()=>{})};export const getCachedSidelineBoardLens=getSidelineOddsBundle;export const getCachedSidelineCheatsheetLens=getSidelineOddsBundle;export const getSidelinePregameWeather=getSidelineOddsBundle`,
  '@/lib/nflTouchdownFeed':`export const getNflTouchdownFeed=()=>{globalThis.nflEntry.heavy++;return new Promise(()=>{})}`,
  '@/lib/nflSidelineFinalsServer':`export const readNflVerifiedPlayerResults=()=>{globalThis.nflEntry.heavy++;return new Promise(()=>{})}`,
  '@/lib/nflPublicResultsServer':`export const getNflPublicResults=async()=>null`,
}
for(const name of ['SidelineBoardClient','SidelineResearchClient','SidelineNavigation','SidelineMatchupLab','SidelineCheatsheets','NflPregameBoundary','NflLastSeen','NflOddsBoardWorkspace','NflGameSummary'])stubs['./'+name]=`export function ${name}(){return null}`
stubs['@/components/sideline/NflScorerBadges']='export function LiveNflScorerProvider(){return null}'
const built=await build({stdin:{contents:"export {default} from './src/app/the-sideline/page'",resolveDir:resolve('.'),loader:'tsx'},bundle:true,write:false,outfile:'nfl-entry.cjs',platform:'node',format:'cjs',jsx:'automatic',external:['react'],tsconfig:'tsconfig.json',loader:{'.css':'empty'},plugins:[{name:'entry-fixture',setup(b){b.onResolve({filter:/.*/},a=>a.path in stubs?{path:a.path,namespace:'stub'}:undefined);b.onLoad({filter:/.*/,namespace:'stub'},a=>({contents:stubs[a.path],loader:'js'}))}}]})
const fixture={exports:{} as {default:(p:{searchParams:Promise<Record<string,string>>})=>Promise<{props:{children:Array<{type:{name:string};props:Record<string,unknown>}>}}>}}
new Function('module','exports','require',built.outputFiles[0].text)(fixture,fixture.exports,createRequire(import.meta.url))

test('NFL slate entry returns the real board workspace before unresolved matchup research, preserving game and book',async()=>{
 const result=await fixture.exports.default({searchParams:Promise.resolve({view:'odds-board',date:'2026-11-26',game:'saved-game',book:'draftkings'})})
 assert.equal(state.heavy,0)
 const workspace=result.props.children[1]
 assert.equal(workspace.type.name,'NflOddsBoardWorkspace')
 assert.equal((workspace.props.game as {id:string}).id,'saved-game')
 assert.equal(workspace.props.initialBook,'draftkings')
 assert.deepEqual(workspace.props.preferences,{books:['draftkings'],primaryBook:'draftkings'})
 assert.ok(workspace.props.children,'The real game summary streams independently, rather than disappearing')
})
test('the fast NFL entry still rejects members without NFL access',async()=>{
 state.denied=true
 try{await assert.rejects(fixture.exports.default({searchParams:Promise.resolve({view:'odds-board'})}),/denied/);assert.equal(state.heavy,0)}finally{state.denied=false}
})

test('a failed optional game summary cannot replace the independent slate board with a page error',async()=>{
 state.reject=true
 try{
  const result=await fixture.exports.default({searchParams:Promise.resolve({view:'odds-board'})})
  const workspace=result.props.children[1]
  const suspense=workspace.props.children as {props:{children:{type:(props:unknown)=>Promise<{props:{role:string;children:string}}>;props:unknown}}}
  const child=suspense.props.children
  const fallback=await child.type(child.props)
  assert.equal(fallback.props.role,'status')
  assert.equal(fallback.props.children,'Game markets are temporarily unavailable.')
  assert.equal(workspace.type.name,'NflOddsBoardWorkspace')
 }finally{state.reject=false}
})
