import assert from 'node:assert/strict'
import test from 'node:test'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { build } from 'esbuild'
const now = Date.now(), tip = new Date(now + 600000).toISOString(), at = new Date(now - 60000).toISOString()
const game = { id: 12, date: '2026-12-11', datetime: tip, home_team: { id: 1, abbreviation: 'BOS' }, visitor_team: { id: 2, abbreviation: 'NYK' } }
const players = [{ id: 1, first_name: 'Real', last_name: 'Player', team: game.home_team, injury: null }, { id: 2, first_name: 'Out', last_name: 'Player', team: game.visitor_team, injury: { status: 'Out' } }]
const fixture = { open: true, cross: false, rosterReads: 0, frozen: false, cutoff: tip as string | null, scope: null as unknown, game, players }
Object.assign(globalThis, { voltResearchFixture: fixture })
const stubs: Record<string, string> = {
  'server-only': '',
  '@/lib/nbaGameOverviewData': 'export const getNbaGameOverview=async()=>null;export const getNbaHeaderPrices=async()=>[]',
  '@/lib/nflGameOverviewData': 'export const getNflGameOverview=async()=>null',
  '@/lib/nbaPaintData': `const s=globalThis.voltResearchFixture;export const getPaintGame=async()=>s.game;export const getPaintSchedule=async()=>({date:s.game.date,games:[s.game]});export const getPaintResearchRoster=async()=>{s.rosterReads++;return s.players};export const getPaintPrices=async()=>{if(s.cross)s.open=false;return {props:[{player_id:1,vendor:'fanduel',prop_type:'points',line_value:'10',market:{type:'milestone',odds:120},updated_at:'${at}'}],firstBasket:[],issues:[]}};export const paintTeamLogo=()=>'/logo.png';export const artwork=async()=>({headshots:new Map()})`,
  '@/lib/nbaOddsHistoryData': 'export const getNbaQuoteOpenings=async()=>[]',
  '@/lib/nbaOddsClockData': 'export const getNbaOddsGame=async game=>game',
  '@/lib/nbaPregameResearchData': `export async function readNbaPregameResearch(){const s=globalThis.voltResearchFixture;s.frozen=true;return {value:{players:s.players}}}`,
  '@/lib/nbaOddsMode': 'export const nbaGameStart=game=>Date.parse(game.datetime);export const nbaPregameOpen=()=>globalThis.voltResearchFixture.open',
  '@/lib/nbaBoardPublicData': 'export const getNbaBoardPublicCaptures=async()=>[]',
  '@/lib/nbaBoardPublicShares': `export const nbaBoardPublicShares=()=>new Map();export const nbaBoardPublicPickTotals=()=>({'1':[{market:'points',current:{count:17,at:'${at}'},opening:{count:10,at:'2026-12-10T12:00:00Z'}}],'2':[{market:'points',current:{count:40,at:'${at}'},opening:null}]})`,
  '@/app/the-sideline/data': `const game={id:'nfl-game',gameday:'2026-12-11',home:{abbr:'KC'},away:{abbr:'BUF'}};export const getSidelineGames=async()=>({date:game.gameday,games:[game]});export const getSidelineOddsBundle=async(_g,scope)=>{globalThis.voltResearchFixture.scope=scope;return {odds:{status:'ready',players:[{id:5,name:'NFL Player',team:'KC',headshot:null,markets:[{propType:'receiving_yards',offers:[{vendor:'novig',line:25,type:'milestone',current:{odds:125},opening:{odds:110},updatedAt:'${at}'}]}]}]}}}`,
  '@/lib/nflOddsBoardClock': 'export const sharedNflOddsBoardClocks=async()=>({clocks:[{id:"nfl-game",cutoff:globalThis.voltResearchFixture.cutoff}]})',
  '@/lib/nflBoardPublicSharesData': 'export const getNflBoardPublicResearch=async()=>({series:{},pickTotals:{}})',
}
const built = await build({ stdin: { contents: "export {executeVoltTool,selectResearchRows,crossedAhead} from './src/lib/volt/research'", resolveDir: resolve('.'), loader: 'ts' }, bundle: true, write: false, platform: 'node', format: 'cjs', tsconfig: 'tsconfig.json', plugins: [{ name: 'research-fixture', setup(b) { b.onResolve({ filter: /.*/ }, args => args.path in stubs ? { path: args.path, namespace: 'stub' } : undefined); b.onLoad({ filter: /.*/, namespace: 'stub' }, args => ({ contents: stubs[args.path], loader: 'js' })) } }] })
type Tool = (name: string, value: unknown) => Promise<{ data: { rows: { name: string; quotes: { line: string; book: string; current: { odds: number }; at: string }[]; otherMarkets: { picksNow: number; pickChange: number }[] }[]; unavailablePlayers: { name: string }[]; cutoff: string }; source: { observedAt: string } }>
const target = { exports: {} as { executeVoltTool: Tool; crossedAhead: (p: any, rows: any[]) => any[] } }
new Function('module', 'exports', 'require', built.outputFiles[0].text)(target, target.exports, createRequire(import.meta.url))
test('NBA tool preserves actual prices and timestamps, never fabricates rungs, and separates out players', async () => {
  const result = await target.exports.executeVoltTool('research_game', { sport: 'nba', date: game.date, gameId: '12', market: 'points', book: 'fanduel' })
  assert.equal(result.data.rows.length, 1); assert.equal(result.data.rows[0].quotes.length, 1); assert.equal(result.data.rows[0].quotes[0].line, '10'); assert.equal(result.data.rows[0].quotes[0].current.odds, 120); assert.equal(result.data.rows[0].quotes[0].at, at); assert.equal(result.data.rows[0].otherMarkets[0].picksNow, 17); assert.equal(result.data.rows[0].otherMarkets[0].pickChange, 7); assert.equal(result.data.unavailablePlayers[0].name, 'Out Player')
})
test('after tip the NBA adapter reads the durable roster, and crossing tip mid-request fails closed', async () => {
  fixture.open = false; fixture.rosterReads = 0
  await target.exports.executeVoltTool('research_game', { sport: 'nba', date: game.date, gameId: '12', market: 'points' })
  assert.equal(fixture.frozen, true); assert.equal(fixture.rosterReads, 0)
  fixture.open = true; fixture.cross = true
  await assert.rejects(target.exports.executeVoltTool('research_game', { sport: 'nba', date: game.date, gameId: '12', market: 'points' }), /just started/)
  fixture.cross = false
})
test('NFL adapter requests full book/market scope and retains the independently verified archive cutoff', async () => {
  const result = await target.exports.executeVoltTool('research_game', { sport: 'nfl', date: game.date, gameId: 'nfl-game', market: 'receiving_yards', book: 'novig' })
  assert.deepEqual(fixture.scope, { book: 'novig', market: 'receiving_yards', full: true }); assert.equal(result.data.cutoff, tip); assert.equal(result.data.rows[0].quotes[0].book, 'novig'); assert.equal(result.data.rows[0].quotes[0].current.odds, 125)
  fixture.cutoff = null
  await assert.rejects(target.exports.executeVoltTool('research_game', { sport: 'nfl', date: game.date, gameId: 'nfl-game', market: 'receiving_yards' }), /cutoff is unverified/)
})
test('tools reject invalid dates, arbitrary endpoints and malformed scopes', async () => {
  for (const input of [{ sport: 'nba', date: '2026-02-31' }, { sport: 'nba', date: game.date, gameId: 'https://other.invalid', market: 'points' }, { sport: 'nba', date: game.date, gameId: '12', market: 'points', offset: -1 }]) await assert.rejects(target.exports.executeVoltTool('research_game', input))
})

test('crossings require a real previous lead, same team and comparable source clocks', () => {
 const point=(value:number,at:string)=>({value,at,count:10,total:100,pool:3,coverage:'points'});
 const row=(id:string,before:number,now:number,team='NYK')=>({id,name:id,team,shares:{opening:{team:point(before,'2026-12-10T12:00:00Z')},current:{team:point(now,'2026-12-10T18:00:00Z')}}});
 const player=row('Tracked',.4,.2),cross=row('Crossed',.2,.5),always=row('Already ahead',.5,.6),other=row('Other team',.1,.8,'BOS');
 assert.deepEqual(target.exports.crossedAhead(player,[player,cross,always,other]).map(r=>r.player),['Crossed']);
 cross.shares.current.team.at='2026-12-10T17:00:00Z';assert.equal(target.exports.crossedAhead(player,[cross]).length,0);
});

test('game moneyline tool returns a real typed artifact, retains missing splits, and rejects unsupported scope', async () => {
 fixture.open=false;
 const result=await target.exports.executeVoltTool('game_markets',{sport:'nba',date:game.date,gameId:'12',market:'moneyline'});
 const artifact=(result.source as any).artifact;
 assert.equal(artifact.kind,'nba-game');assert.equal(artifact.game.id,12);assert.equal(artifact.overview,null);assert.deepEqual(artifact.quotes,[]);
 await assert.rejects(target.exports.executeVoltTool('game_markets',{sport:'nba',date:game.date,gameId:'12',market:'guaranteed'}));
});
