import assert from 'node:assert/strict'
import test from 'node:test'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { build } from 'esbuild'
const s={gate:false,fail:0,scope:false,calls:[] as number[],roster:0,saved:0,clock:0,keys:[] as string[],cache:new Map(),games:[{id:9,datetime:'2026-12-04T19:00:00Z',date:'2026-12-04',status:'Scheduled',period:0}],noRoster:false}
Object.assign(globalThis,{firstPublicData:s})
const modules:Record<string,string>={
 'server-only':'',
 'next/server':`export const NextResponse={json:(v,o)=>Response.json(v,o)}`,
 '@/lib/paintAccess':`export async function requirePaintAccess(){return globalThis.firstPublicData.gate?{error:Response.json({error:'denied'},{status:403})}:{userId:'member'}}`,
 '@/lib/nbaPaintData':`export async function getPaintSchedule(date,exact){if(!exact)throw Error('exact schedule required');return {games:globalThis.firstPublicData.games}}`,
 '@/lib/publicWorkspaceScope':`export function publicWorkspaceGames(games){return globalThis.firstPublicData.scope?games.slice(0,1):games}`,
 './nbaOddsClockData':`export async function getNbaOddsGame(game){globalThis.firstPublicData.clock++;return {...game,datetime:game.corrected??game.datetime}}`,
 './nbaPaintData':`export async function getPaintRoster(){const s=globalThis.firstPublicData;s.roster++;if(s.noRoster)throw Error('unavailable');return [{id:1,team:{id:7}}]}`,
 './nbaPregameResearchData':`export async function readNbaPregameResearch(){const s=globalThis.firstPublicData;s.saved++;if(s.noRoster)return null;return {value:{players:[{id:1,team:{id:7}}]}}}`,
 './nbaBoardPublicData':`export async function getNbaBoardPublicCaptures(game,mode){const s=globalThis.firstPublicData;s.calls.push(game.id);if(s.fail===game.id)throw Error('unavailable');const at=mode==='live'?'2026-12-04T19:01:00Z':'2026-12-04T18:00:00Z';return [{captured_at:at,snapshot:{gameId:game.id,capturedAt:at,complete:true,normalizationVersion:'nba-public-v5',rows:[{playerId:1,market:'first_field_goal',picks:42,capturedAt:at}]}}]}`,
 './nbaSharedCache':`export async function nbaSharedCache(key,ttl,stale,load,lease){const s=globalThis.firstPublicData;s.keys.push(key);if(ttl!==30||stale!==0||lease!==25)throw Error('unexpected cache policy');if(!s.cache.has(key))s.cache.set(key,await load());return {value:s.cache.get(key)}}`,
}
const bundle=await build({stdin:{contents:`export {GET} from './src/app/the-paint/first-basket/public-shares/route';export {getNbaFirstBasketPublic} from './src/lib/nbaFirstBasketPublicData'`,resolveDir:resolve('.'),loader:'ts'},bundle:true,write:false,platform:'node',format:'cjs',tsconfig:'tsconfig.json',plugins:[{name:'fixtures',setup(b){b.onResolve({filter:/.*/},a=>a.path in modules?{path:a.path,namespace:'fixture'}:undefined);b.onLoad({filter:/.*/,namespace:'fixture'},a=>({contents:modules[a.path],loader:'js'}))}}]})
const m={exports:{} as {GET:(r:Request)=>Promise<Response>;getNbaFirstBasketPublic:(g:unknown,mode:'pregame'|'live')=>Promise<Record<string,Record<string,{picks:number;shares:{current:{team:unknown;category:unknown}}}>>>}}
new Function('require','module','exports',bundle.outputFiles[0].text)(createRequire(import.meta.url),m,m.exports)
const get=(query='date=2026-12-04')=>m.exports.GET(new Request(`https://test/the-paint/first-basket/public-shares?${query}`))
test('route gates before reads, validates inputs and scopes guest activity to the pinned game',async()=>{
 const clock=Date.now;Date.now=()=>Date.parse('2026-12-04T18:30:00Z')
 try{
  s.gate=true;s.calls=[];assert.equal((await get()).status,403);assert.deepEqual(s.calls,[]);s.gate=false
  for(const query of ['date=wrong','date=2026-02-31','date=2026-12-04&game=0','date=2026-12-04&game=no'])assert.equal((await get(query)).status,400)
  s.games.push({...s.games[0],id:10});s.scope=true
  assert.equal((await get('date=2026-12-04&game=10')).status,404)
  const response=await get(),data=await response.json();assert.equal(response.headers.get('cache-control'),'private, no-store');assert.deepEqual(Object.keys(data.activity),['9']);assert.equal(data.activity['9'].first_field_goal['1'].picks,42)
  assert.equal(s.roster,1);await get();assert.equal(s.roster,1);assert.equal(s.calls.length,1)
 }finally{Date.now=clock;s.scope=false;s.cache.clear()}
})
test('completed games use saved roster, corrected earliest tip enters the key, and missing roster never borrows today',async()=>{
 const clock=Date.now;Date.now=()=>Date.parse('2026-12-04T20:30:00Z')
 try{
  s.cache.clear();s.roster=0;s.saved=0;const game={...s.games[0],corrected:'2026-12-04T18:50:00Z'}
  const data=await m.exports.getNbaFirstBasketPublic(game,'pregame');assert.equal(data.first_field_goal['1'].picks,42);assert.equal(s.saved,1);assert.equal(s.roster,0)
  assert.match(s.keys.at(-1)!,new RegExp(`:${Date.parse(game.corrected)}:closed$`))
  s.cache.clear();s.noRoster=true;const missing=await m.exports.getNbaFirstBasketPublic(game,'pregame')
  assert.equal(missing.first_field_goal['1'].picks,42);assert.equal(missing.first_field_goal['1'].shares.current.team,null);assert.ok(missing.first_field_goal['1'].shares.current.category);assert.equal(s.roster,0)
  s.noRoster=false;const live=await m.exports.getNbaFirstBasketPublic(game,'live');assert.equal(live.first_field_goal['1'].picks,42)
 }finally{Date.now=clock;s.noRoster=false;s.cache.clear()}
})
test('one unavailable public game preserves successful game data without failing or reading quote resources',async()=>{
 const clock=Date.now;Date.now=()=>Date.parse('2026-12-04T18:30:00Z')
 try{s.fail=10;const response=await get(),data=await response.json();assert.equal(response.status,200);assert.deepEqual(data.failed,[10]);assert.equal(data.activity['9'].first_field_goal['1'].picks,42);assert.equal(data.activity['10'],undefined)}finally{s.fail=0;Date.now=clock;s.cache.clear()}
})
