import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import ts from 'typescript'
import {publicPickCoverage,publicPickRecovery} from '../src/lib/publicPickCoverage.ts'

const now=Date.parse('2026-12-08T23:30:00Z')
const row=(sport:'nba'|'nfl'='nba',extra={})=>({sport,game_id:'1',game_date:'2026-12-08',scheduled_at:'2026-12-09T00:00:00Z',cutoff_at:'2026-12-09T00:00:00Z',observed_at:null,started:false,...extra})
async function fixture(options:{denied?:boolean;status?:number;throwFetch?:boolean;healed?:boolean;rows?:ReturnType<typeof row>[]}={}){
 const requests:{url:string;init:RequestInit}[]=[],reads:number[]=[]
 const source=await readFile(new URL('../src/app/api/cron/public-pick-coverage/route.ts',import.meta.url),'utf8')
 const output=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
 const imports:Record<string,unknown>={
  'next/server':{NextResponse:{json:Response.json}},'@/lib/cron-auth':{requireBrowserbaseCronAuth:()=>options.denied?Response.json({error:'Unauthorized'},{status:401}):null},
  '@/lib/pipelineHealth':{withPipelineHealth:(_name:string,run:unknown)=>run},'@/lib/nbaSharedCache':{nbaSharedCache:async(_key:string,_ttl:number,_stale:number,load:()=>Promise<unknown>)=>({value:await load()})},
  '@/lib/platform':{PLATFORM_URL:'https://fixture.test'},'@/lib/publicPickCoverage':{publicPickRecovery},
  '@/lib/publicPickCoverageData':{readPublicPickCoverage:async()=>{
   reads.push(1)
   return publicPickCoverage((options.rows??[row()]).map(item=>reads.length>1&&options.healed?{...item,observed_at:'2026-12-08T23:29:00Z'}:item),now)
  }},
 }
 const target={exports:{} as {GET:(req:Request)=>Promise<Response>}}
 new Function('require','exports','module','process','fetch','console',output)((id:string)=>{assert.ok(id in imports,id);return imports[id]},target.exports,target,
  {env:{CRON_SECRET:'fixture-only'}},async(url:string,init:RequestInit)=>{requests.push({url,init});if(options.throwFetch)throw Error('Network failed');return Response.json({games:1},{status:options.status??200})},{error:()=>{}})
 const response=await target.exports.GET(new Request('https://fixture.test/api/cron/public-pick-coverage'))
 return{response,body:await response.json(),requests,reads}
}
test('unauthorized watchdog requests do not read data or launch collectors',async()=>{
 const f=await fixture({denied:true});assert.equal(f.response.status,401);assert.equal(f.reads.length,0);assert.equal(f.requests.length,0)
})
test('successful dispatch must be followed by verified source evidence',async()=>{
 const f=await fixture({healed:true})
 assert.equal(f.response.status,200);assert.equal(f.reads.length,2);assert.equal(f.requests.length,1)
 assert.equal(f.requests[0].url,'https://fixture.test/api/cron/poll-pikkit-nba-picks?games=1')
 assert.equal((f.requests[0].init.headers as Record<string,string>)['x-slipsurge-trigger'],'coverage-watchdog')
 assert.equal(f.body.coverage[0].status,'current')
})
test('HTTP success without evidence, budget deferral and unknown dispatch results stay unhealthy',async()=>{
 for(const options of [{},{status:425},{throwFetch:true}]){
  const f=await fixture(options);assert.equal(f.response.status,503);assert.equal(f.body.failed,1);assert.equal(f.body.coverage[0].status,'missing');assert.equal(f.requests.length,1)
 }
})
test('clock conflicts, invalid starts, started games and the final scraper safety margin never launch',async()=>{
 for(const extra of [{cutoff_at:'2026-12-08T05:00:00Z'},{scheduled_at:null,cutoff_at:null},{started:true},
  {scheduled_at:'2026-12-08T23:35:00Z',cutoff_at:'2026-12-08T23:35:00Z'}]){
  const f=await fixture({rows:[row('nba',extra)]});assert.equal(f.requests.length,0)
 }
})
test('NFL recovery delegates the bounded exact game selection and preserves dispatcher admission',async()=>{
 const f=await fixture({rows:[row('nfl',{game_id:'2026_14_BUF_NE'})],healed:true})
 assert.equal(f.response.status,200)
 assert.equal(f.requests[0].url,'https://fixture.test/api/cron/poll-pikkit-nfl-picks?games=2026_14_BUF_NE')
})
