import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import ts from 'typescript'
import { creatorBrowserRouteImport } from './creator-route-fixture.mjs'
import {NextRequest,NextResponse} from 'next/server.js'
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8')
function compile(path,imports={}){const module={exports:{}};new Function('require','module','exports',ts.transpileModule(read(path),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(name=>{if(name==='server-only')return {};if(name in imports)return imports[name];const value=creatorBrowserRouteImport(name,compile,imports);assert.ok(value,'Unexpected import '+name);return value},module,module.exports);return module.exports}
const {communityCollections,communityMatches}=compile('src/lib/communityCollections.ts')
const owner='00000000-0000-4000-8000-000000000001',id='00000000-0000-4000-8000-000000000201',id2='00000000-0000-4000-8000-000000000202',product='00000000-0000-4000-8000-000000000301'
const group=(extra={})=>({id,name:'Film Room',slug:'film-room',owner_id:owner,creator_product_id:null,access_type:'free',is_public:true,description:'NBA film research',sport:'NBA',member_count:2,avatar_url:null,emoji:null,...extra})
test('ten creators with two access spaces are ten member destinations, with every space preserved',()=>{
 const groups=Array.from({length:10},(_,i)=>[group({id:'free'+i,owner_id:'creator'+i}),group({id:'paid'+i,owner_id:'creator'+i,access_type:'paid'})]).flat()
 const cards=communityCollections(groups,groups.map(row=>row.id),'member');assert.equal(cards.length,10);assert.equal(cards.filter(card=>card.joined).length,10);assert.equal(cards.flatMap(card=>card.spaces).length,20)
})
test('a joined creator never gets a second discovery card, and joined space leads over an unjoined offer',()=>{const cards=communityCollections([group(),group({id:id2,access_type:'paid',creator_product_id:product})],[id],'member');assert.equal(cards.length,1);assert.equal(cards[0].joined,true);assert.equal(cards[0].primary.id,id);assert.equal(cards[0].spaces.length,2)})
test('matching names across creators never combine and matching IDs never duplicate',()=>{const rows=[group(),group(),group({id:id2,owner_id:'other'})];assert.equal(communityCollections(rows,[],'member').length,2);assert.equal(communityCollections(rows,[],'member').flatMap(row=>row.spaces).length,2)})
test('an invitation is reachable inside the same creator entry without inventing membership',()=>{const cards=communityCollections([group()],[id],'member',[group({id:id2,is_public:false,invitationId:'invite'})]);assert.equal(cards.length,1);assert.equal(cards[0].spaces[0].id,id);assert.equal(cards[0].spaces.find(row=>row.id===id2).invitationId,'invite')})
test('filters match the actual space including access and sport',()=>{const paid=group({access_type:'paid'});assert.equal(communityMatches(paid,' film ','paid','NBA'),true);assert.equal(communityMatches(paid,'film','free','NBA'),false);assert.equal(communityMatches(paid,'film','paid','NFL'),false)})
function fixture(options={}){
 const calls=[],rpc=[],store={creator_id:owner,name:'Film Room',bio:'A community for player research',sports:['NBA'],status:'draft',access_mode:'free',product_id:null,community_id:null,...options.store}
 const groups=options.groups??[group()]
 const admin={from(table){const call={table,filters:[]};calls.push(call);const q=new Proxy({},{get:(_,method)=>method==='then'?(yes,no)=>Promise.resolve(call.operation?{data:null,error:null}:table==='creator_storefronts'?{data:store,error:null}:table==='creator_products'?{data:options.badProduct?null:{id:product,whop_plan_id:'plan'},error:null}:{data:options.queryError?null:groups,error:options.queryError?{code:'failed'}:null}).then(yes,no):(...args)=>{if(method==='update'){call.operation=method;call.values=args[0]}else if(method!=='select')call.filters.push([method,...args]);return q}});return q}}
 const mod=compile('src/app/api/creator/storefront/community/route.ts',{'next/server':{NextRequest,NextResponse},'@/lib/supabase/server':{createClient:async()=>({auth:{getUser:async()=>({data:{user:options.anonymous?null:{id:owner}}})},rpc:async(name,args)=>{rpc.push({name,args});return{data:[{group_id:id2,group_slug:args.p_slug}],error:null}}})},'@/lib/supabase/admin':{createAdminClient:()=>admin},'@/lib/creatorStorefront':compile('src/lib/creatorStorefront.ts'),'@/lib/serverRateLimit':{consumeServerRateLimit:async()=>({available:true,allowed:true})}})
 return {calls,rpc,run:(body={},origin='https://www.slipsurge.com')=>mod.POST(new NextRequest('https://www.slipsurge.com/api/creator/storefront/community',{method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify(body)}))}
}
test('a compatible existing community is linked without creating or editing a group',async()=>{const f=fixture();assert.equal((await f.run()).status,200);assert.equal(f.rpc.length,0);assert.equal(f.calls.find(call=>call.operation).values.community_id,id);assert.ok(f.calls.find(call=>call.table==='groups').filters.some(filter=>filter[1]==='owner_id'&&filter[2]===owner))})
test('ambiguous communities require a choice rather than silently adding another',async()=>{const f=fixture({groups:[group(),group({id:id2})]});assert.equal((await f.run()).status,409);assert.equal(f.rpc.length,0);assert.equal(f.calls.some(call=>call.operation),false)})
test('cross-owner IDs and different access levels cannot be linked',async()=>{for(const communityId of [id2,id]){const f=fixture({groups:[group({access_type:'paid',creator_product_id:product})]});assert.equal((await f.run({communityId})).status,403);assert.equal(f.rpc.length,0)}})
test('paid reuse requires the exact verified owned membership',async()=>{const options={store:{access_mode:'paid',product_id:product},groups:[group({access_type:'paid',creator_product_id:product})]};const good=fixture(options);assert.equal((await good.run({communityId:id})).status,200);assert.equal(good.rpc.length,0);const bad=fixture({...options,badProduct:true});assert.equal((await bad.run({communityId:id})).status,409)})
test('explicit new creates a private space only when no recovered setup space exists',async()=>{const f=fixture();assert.equal((await f.run({communityId:'new'})).status,200);assert.equal(f.rpc[0].name,'create_community_group');assert.equal(f.rpc[0].args.p_is_public,false);const recovered=fixture({groups:[group({slug:'club-'+owner.replaceAll('-','')})]});assert.equal((await recovered.run({communityId:'new'})).status,200);assert.equal(recovered.rpc.length,0)})

test('a paid membership gets a distinct resumable URL without changing an existing free space',async()=>{
 const free=group({slug:'club-'+owner.replaceAll('-','')}),slug='club-'+product.replaceAll('-','')
 const f=fixture({store:{access_mode:'paid',product_id:product},groups:[free]})
 assert.equal((await f.run({communityId:'new'})).status,200)
 assert.equal(f.rpc[0].args.p_slug,slug);assert.equal(f.rpc[0].args.p_creator_product_id,product)
 assert.equal(f.calls.some(call=>call.table==='groups'&&call.operation),false)
 const retry=fixture({store:{access_mode:'paid',product_id:product},groups:[free,group({id:id2,slug,access_type:'paid',creator_product_id:product})]})
 assert.equal((await retry.run({communityId:'new'})).status,200);assert.equal(retry.rpc.length,0)
 assert.equal(retry.calls.find(call=>call.operation).values.community_id,id2)
 const legacy=fixture({store:{access_mode:'paid',product_id:product},groups:[group({slug:'club-'+owner.replaceAll('-',''),access_type:'paid',creator_product_id:product})]})
 assert.equal((await legacy.run({communityId:'new'})).status,200);assert.equal(legacy.rpc.length,0)
})
test('published stores cannot relink to a different community during draft editing',async()=>{const f=fixture({store:{status:'published',community_id:id},groups:[group(),group({id:id2})]});assert.equal((await f.run({communityId:id2})).status,409);assert.equal(f.calls.some(call=>call.operation),false)})
test('bad origin, anonymous access, malformed choices and lookup failures cause no mutations',async()=>{for(const [options,body,origin]of [[{}, {},'https://other.test'],[{anonymous:true},{},undefined],[{},{communityId:'not-an-id'},undefined],[{},{owner_id:owner},undefined],[{queryError:true},{},undefined]]){const f=fixture(options),response=await f.run(body,origin);assert.ok(response.status>=400);assert.equal(f.rpc.length,0);assert.equal(f.calls.some(call=>call.operation),false)}})
