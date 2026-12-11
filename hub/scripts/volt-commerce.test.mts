import assert from 'node:assert/strict'
import test from 'node:test'
import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import {build} from 'esbuild'
import {VOLT_OFFERS} from '../src/lib/volt/member.ts'
import {voltWhopIdentity} from '../src/lib/volt/whopIdentity.ts'
let rows:Record<string,unknown>[]=[]
const db={from(){let patch:Record<string,unknown>|null=null;const filters:Array<(r:Record<string,unknown>)=>boolean>=[];const result=()=>{const found=rows.filter(r=>filters.every(f=>f(r)));if(patch)found.forEach(r=>Object.assign(r,patch));return {data:structuredClone(found),error:null}};const q={select(){return q},order(){return q},update(v:Record<string,unknown>){patch=v;return q},eq(k:string,v:unknown){filters.push(r=>r[k]===v);return q},in(k:string,vs:unknown[]){filters.push(r=>vs.includes(r[k]));return q},async maybeSingle(){const r=result();return {...r,data:r.data[0]??null}},then(done:(v:unknown)=>unknown){return Promise.resolve(result()).then(done)}};return q}}
Object.assign(globalThis,{voltCommerceDb:db})
const built=await build({stdin:{contents:"export {prepareVoltBilling,verifyVoltOffer} from './src/lib/volt/commerce'",loader:'ts',resolveDir:resolve('.')},bundle:true,write:false,platform:'node',format:'cjs',tsconfig:'tsconfig.json',plugins:[{name:'catalog-fixture',setup(b){b.onResolve({filter:/^(server-only|@\/lib\/supabase\/admin)$/},a=>({path:a.path,namespace:'stub'}));b.onLoad({filter:/.*/,namespace:'stub'},a=>({contents:a.path==='server-only'?'':'export const createAdminClient=()=>globalThis.voltCommerceDb',loader:'js'}))}}]})
const target={exports:{} as {prepareVoltBilling:()=>Promise<unknown>;verifyVoltOffer:(offer:(typeof VOLT_OFFERS)[number],account:string,product:string,variant:string)=>Promise<unknown>}}
new Function('module','exports','require','process',built.outputFiles[0].text)(target,target.exports,createRequire(import.meta.url),{env:{WHOP_API_KEY:'synthetic-test-key',WHOP_COMPANY_ID:'biz_owned'}})

test('expanded Whop identities are accepted only when every provided reference agrees',()=>{
 assert.equal(voltWhopIdentity({account:{id:'biz_owned'}},'account'),'biz_owned')
 assert.equal(voltWhopIdentity({product_id:'prod_owned',product:{id:'prod_owned'}},'product'),'prod_owned')
 assert.throws(()=>voltWhopIdentity({account_id:'biz_owned',account:{id:'biz_foreign'}},'account'),/conflict/)
 assert.throws(()=>voltWhopIdentity({account:{name:'not an id'}},'account'),/unavailable/)
})
test('Whop drafts use the real expanded response contract, zero stock and one reusable product',async()=>{
 rows=VOLT_OFFERS.map(o=>({offer_key:o.key,credits:o.credits,price_cents:o.priceCents,provisioning_state:'pending',enabled:false,whop_product_id:null,whop_variant_id:null}))
 const original=globalThis.fetch,posts:Array<{path:string;body:Record<string,unknown>;key:string|null}>=[],variants=new Map<string,Record<string,unknown>>()
 globalThis.fetch=(async(url,init)=>{
  const path=new URL(String(url)).pathname.replace('/api/v1',''),body=init?.body?JSON.parse(String(init.body)):null
  if(body)posts.push({path,body,key:new Headers(init?.headers).get('Idempotency-Key')})
  if(path==='/accounts/biz_owned')return Response.json({id:'biz_owned'})
  if(path==='/products'){assert.equal(body.visibility,'hidden');return Response.json({id:'prod_owned',account:{id:'biz_owned'}})}
  if(path==='/variants'){
   assert.equal(body.stock,0);assert.equal(body.unlimited_stock,false);assert.equal(body.visibility,'hidden');assert.equal(body.allow_multiple_quantity,false);assert.equal(body.adaptive_pricing_enabled,false)
   const id='plan_'+String(variants.size+1),value={...body,id,account:{id:'biz_owned'},account_id:undefined,product:{id:'prod_owned'},product_id:undefined};variants.set(id,value);return Response.json(value)
  }
  if(path.startsWith('/variants/')){const variant=variants.get(path.split('/').at(-1)!)!;if(body){assert.equal(init?.method,'PATCH');assert.deepEqual(body,{adaptive_pricing_enabled:false});Object.assign(variant,body)}return Response.json(variant)}
  throw Error('Unexpected provider request')
 }) as typeof fetch
 try{
  assert.deepEqual(await target.exports.prepareVoltBilling(),{prepared:true});assert.equal(posts.length,4);assert.ok(posts.every(p=>p.key?.startsWith('volt:')))
  assert.equal(posts.filter(p=>p.path==='/variants'&&p.body.billing_type==='renewal').length,2)
  for(const p of posts.filter(p=>p.body.billing_type==='renewal'))assert.equal(p.body.initial_price,0)
  assert.ok(rows.every(r=>r.enabled===false&&r.provisioning_state==='ready'&&r.whop_product_id==='prod_owned'&&String(r.whop_variant_id).startsWith('plan_')))
  await target.exports.prepareVoltBilling();assert.equal(posts.length,4)
  variants.get('plan_1')!.adaptive_pricing_enabled=true
  await assert.rejects(target.exports.verifyVoltOffer(VOLT_OFFERS[0],'biz_owned','prod_owned','plan_1'),/configured USD/)
  await target.exports.prepareVoltBilling();assert.equal(posts.length,5);assert.equal(variants.get('plan_1')!.adaptive_pricing_enabled,false)
  assert.ok(rows.every(r=>r.enabled===false));assert.equal(variants.get('plan_1')!.stock,0)
  variants.get('plan_1')!.adaptive_pricing_enabled=true;variants.get('plan_1')!.stock=1
  await assert.rejects(target.exports.prepareVoltBilling(),/remain closed/);assert.equal(posts.length,5)
 }finally{globalThis.fetch=original}
})
