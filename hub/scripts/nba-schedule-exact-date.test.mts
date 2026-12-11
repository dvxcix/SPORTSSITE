import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import ts from 'typescript'
import * as paint from '../src/lib/nbaPaint.ts'
import { nbaScheduleForDate, type PaintGame } from '../src/lib/nbaPaint.ts'

const game=(id:number,date:string):PaintGame=>({id,date,season:2026,status:'Scheduled',datetime:`${date}T23:00:00Z`,period:0,home_team:{id:1,abbreviation:'AAA',full_name:'Alpha',name:'Alpha'},visitor_team:{id:2,abbreviation:'BBB',full_name:'Beta',name:'Beta'},home_team_score:0,visitor_team_score:0})

test('future mixed slates preserve every Cup stage alongside normal NBA games without a date or ID exception',async()=>{
  const source=await readFile(new URL('../src/lib/nbaPaintData.ts',import.meta.url),'utf8')
  const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
  const modules:Record<string,unknown>={'server-only':{},'node:crypto':{createHash},'@/lib/balldontlie':{bdlHeaders:{}},'./nbaPaint':paint,
    './nbaSharedCache':{nbaSharedCache:async(_key:string,_ttl:number,_stale:number,load:()=>Promise<unknown>)=>({value:await load()})}}
  const fixture={exports:{} as {getPaintSchedule:(date:string,exact?:boolean)=>Promise<{games:PaintGame[]}>}}
  new Function('module','exports','require',code)(fixture,fixture.exports,(name:string)=>modules[name]??{})
  const date='2027-12-14',rows=[null,'Group Play','Quarterfinals','Semifinals','Championship'].map((ist_stage,index)=>({...game(81000+index,date),season:2027,datetime:'2027-12-15T01:00:00Z',ist_stage,postseason:false}))
  const original=globalThis.fetch
  globalThis.fetch=async input=>{
    const url=new URL(String(input));assert.equal(url.searchParams.get('season_type'),null)
    assert.equal(url.searchParams.get('start_date'),date)
    return Response.json({data:rows,meta:{next_cursor:null}})
  }
  try{
    for(const exact of [true,false])assert.deepEqual((await fixture.exports.getPaintSchedule(date,exact)).games,rows)
  }finally{globalThis.fetch=original}
})
test('explicit and current off-days never silently become the next slate',()=>{
  const result=nbaScheduleForDate('2026-11-03',[game(1,'2026-11-04'),game(2,'2026-11-05')],true,true)
  assert.equal(result.date,'2026-11-03');assert.equal(result.requestedDate,'2026-11-03');assert.deepEqual(result.games,[])
  assert.deepEqual(result.days,['2026-11-04','2026-11-05']);assert.equal(result.complete,true)
  assert.equal(nbaScheduleForDate('2026-11-03',[game(1,'2026-11-04')],true).date,'2026-11-04','non-Court schedule consumers keep their existing fallback')
})
test('historical date keeps only its exact games and an incomplete result is not certified empty',()=>{
  const result=nbaScheduleForDate('2026-11-02',[game(1,'2026-11-04'),game(2,'2026-11-02'),game(3,'2026-11-02')],false,true)
  assert.deepEqual(result.games.map(item=>item.id),[2,3]);assert.equal(result.complete,false)
})
test('the actual schedule loader preserves exact Court dates without changing next-up callers',async()=>{
  const source=await readFile(new URL('../src/lib/nbaPaintData.ts',import.meta.url),'utf8')
  const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
  const modules:Record<string,unknown>={'server-only':{},'node:crypto':{createHash},'@/lib/balldontlie':{bdlHeaders:{}},'./nbaPaint':paint,'./nbaSharedCache':{nbaSharedCache:async(_key:string,_ttl:number,_stale:number,load:()=>Promise<unknown>)=>({value:await load()})}}
  const fixture={exports:{} as {getPaintSchedule:(date:string,exact?:boolean)=>Promise<{date:string;games:PaintGame[]}>}},original=globalThis.fetch
  globalThis.fetch=async()=>Response.json({data:[game(1,'2026-11-04')],meta:{next_cursor:null}})
  try{
    new Function('module','exports','require',compiled)(fixture,fixture.exports,(name:string)=>modules[name]??{})
    const exact=await fixture.exports.getPaintSchedule('2026-11-03',true),next=await fixture.exports.getPaintSchedule('2026-11-03')
    assert.equal(exact.date,'2026-11-03');assert.deepEqual(exact.games,[])
    assert.equal(next.date,'2026-11-04');assert.equal(next.games[0].id,1)
  }finally{globalThis.fetch=original}
})

test('Cup-only dates load through the real shared schedule, including pagination, instead of falling through to tomorrow', async () => {
  const source = await readFile(new URL('../src/lib/nbaPaintData.ts', import.meta.url), 'utf8')
  const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
  const modules: Record<string, unknown> = {
    'server-only': {}, 'node:crypto': { createHash }, '@/lib/balldontlie': { bdlHeaders: {} }, './nbaPaint': paint,
    './nbaSharedCache': { nbaSharedCache: async (_key: string, _ttl: number, _stale: number, load: () => Promise<unknown>) => ({ value: await load() }) },
  }
  const fixture = { exports: {} as { getPaintSchedule: (date: string, exact?: boolean, ttl?: number) => Promise<{ date: string; requestedDate: string; games: PaintGame[]; days: string[]; complete: boolean }> } }
  const cup = { ...game(25248214, '2026-12-11'), datetime: '2026-12-12T01:00:00Z', ist_stage: 'Championship', postseason: false }
  const tomorrow = game(2, '2026-12-12'), original = globalThis.fetch
  let incomplete = false
  const seen: string[] = []
  globalThis.fetch = async (input) => {
    const url = new URL(String(input)); seen.push(url.href)
    assert.equal(url.searchParams.get('start_date'), '2026-12-11')
    assert.equal(url.searchParams.get('end_date'), '2026-12-18')
    assert.equal(url.searchParams.get('season_type'), null, 'regular silently omits the championship')
    return Response.json(url.searchParams.has('cursor')
      ? { data: [cup], meta: { next_cursor: incomplete ? 900 : null } }
      : { data: [tomorrow], meta: { next_cursor: 900 } })
  }
  try {
    new Function('module', 'exports', 'require', compiled)(fixture, fixture.exports, (name: string) => modules[name] ?? {})
    for (const [exact, ttl] of [[true, 30], [false, 120]] as const) {
      const slate = await fixture.exports.getPaintSchedule('2026-12-11', exact, ttl)
      assert.equal(slate.date, '2026-12-11'); assert.equal(slate.requestedDate, '2026-12-11')
      assert.deepEqual(slate.games, [cup]); assert.equal(slate.complete, true)
      assert.deepEqual(slate.days, ['2026-12-11', '2026-12-12'])
    }
    assert.equal(seen.length, 4)
    incomplete = true
    const partial = await fixture.exports.getPaintSchedule('2026-12-11', true)
    assert.deepEqual(partial.games, [cup]); assert.equal(partial.complete, false, 'a repeated cursor cannot certify the slate')
  } finally { globalThis.fetch = original }
})
