import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'

const creator='00000000-0000-4000-8000-000000000001',id='00000000-0000-4000-8000-000000000002'
const account='biz_creator',providerId='prod_owned'
const draft={id,creator_id:creator,title:'Research club',description:'Private research',price:15,product_type:'membership',billing_period_days:30,status:'draft',whop_product_id:null,whop_plan_id:null}
const providerProduct={id:providerId,account:{id:account},metadata:{slipsurge_product_id:id,slipsurge_creator_id:creator}}
function compile(path,imports){
 const module={exports:{}}
 const source=ts.transpileModule(readFileSync(new URL('../'+path,import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
 new Function('require','module','exports',source)(name=>{if(name==='server-only')return {};assert.ok(name in imports,name);return imports[name]},module,module.exports)
 return module.exports
}
const commerce=compile('src/lib/creatorCommerce.ts',{})
function fixture(options={}){
 const data={product:options.newDraft?null:{...draft,...options.product},providerProducts:options.orphan?[providerProduct]:[],calls:[],writes:[],failSave:options.failSave??null,failCheckout:options.failCheckout??false}
 const whop=async(path,body,key)=>{
  data.calls.push({path,body,key})
  if(path.startsWith('/products?'))return {data:data.providerProducts,page_info:{has_next_page:false,end_cursor:null}}
  if(path===`/products/${providerId}`)return providerProduct
  if(path==='/products'){
   assert.equal(body.account_id,account);assert.equal(body.visibility,'hidden');assert.equal(body.send_welcome_message,false)
   assert.equal(body.metadata.slipsurge_product_id,id)
   data.providerProducts=[providerProduct];return providerProduct
  }
  if(path==='/checkout_configurations'){
   // Mirrors the actual Whop rejection: a renewal cannot be created without
   // the product identity. The original implementation failed here.
   assert.equal(body.variant.product_id,providerId)
   assert.equal(body.variant.stock,0);assert.equal(body.variant.unlimited_stock,false)
   assert.equal(body.variant.visibility,'hidden');assert.equal(body.variant.application_fee_amount,undefined)
   if(data.failCheckout)throw new Error('Unknown transport result')
   return {id:'ch_owned',variant:{id:'plan_owned',product_id:providerId}}
  }
  throw new Error('Unexpected provider operation '+path)
 }
 const setup=compile('src/lib/creatorOfferProduct.ts',{'./creatorWhop':{creatorWhop:whop}})
 const admin={from(table){
  const call={table,op:'select',value:null,filters:[]}
  const query=new Proxy({}, {get(_,key){
   if(key==='then')return resolve=>{
    if(table==='users')return Promise.resolve({data:{username:'creator',whop_connected_company_id:account}}).then(resolve)
    if(call.op==='select')return Promise.resolve({data:data.product,error:null}).then(resolve)
    data.writes.push({...call})
    if(data.failSave==='product'&&call.value?.whop_product_id&&!call.value?.whop_plan_id)return Promise.resolve({error:{code:'fixture'}}).then(resolve)
    if(data.failSave==='checkout'&&call.value?.whop_plan_id)return Promise.resolve({error:{code:'fixture'}}).then(resolve)
    data.product={...data.product,...call.value};return Promise.resolve({data:data.product,error:null}).then(resolve)
   }
   return (...args)=>{if(['insert','update'].includes(key)){call.op=key;call.value=args[0]}if(['eq','is'].includes(key))call.filters.push([key,...args]);return query}
  }});return query
 }}
 const route=compile('src/app/api/creator/products/route.ts',{
  'next/server':{NextResponse:{json:(body,init)=>Response.json(body,init)}},
  '@/lib/creatorRouteAccount':{creatorRouteAccount:async()=>({userId:creator})},
  '@/lib/supabase/admin':{createAdminClient:()=>admin},'@/lib/whopPlatform':{PLATFORM_URL:'https://www.slipsurge.com'},
  '@/lib/creatorWhop':{creatorWhop:whop,getCreatorPaymentState:async()=>({canCharge:options.ready!==false})},
  '@/lib/creatorOfferProduct':setup,'@/lib/creatorCommerce':commerce,
  '@/lib/serverRateLimit':{consumeServerRateLimit:async()=>({allowed:true,available:true})},
  '@/lib/creatorWebhookConfig':{creatorDeliveryReady:async()=>options.delivery!==false},
  '@/lib/safeApiError':{safeApiError:(_scope,_cause,error,status)=>Response.json({error},{status})},'@/lib/creatorOfferStatus':{},
 })
 const run=(extra={})=>route.POST(new Request('https://www.slipsurge.com/api/creator/products',{method:'POST',body:JSON.stringify({requestId:id,title:draft.title,price:15,productType:'membership',billingDays:30,...extra})}))
 return {data,run,setup}
}

test('paid setup creates and saves the hidden product before its disabled recurring checkout',async()=>{
 const f=fixture({newDraft:true});assert.equal((await f.run()).status,200)
 assert.deepEqual(f.data.calls.map(c=>c.path.split('?')[0]),['/products','/products','/checkout_configurations'])
 assert.equal(f.data.product.whop_product_id,providerId);assert.equal(f.data.product.whop_plan_id,'plan_owned')
 assert.equal(f.data.product.status,'draft');assert.equal(f.data.product.platform_fee_amount,0)
 const checkout=f.data.calls.at(-1);assert.equal(checkout.body.variant.renewal_price,15)
 assert.equal(checkout.key,`slipsurge-offer-product-v2-${id}`,'Corrected operation cannot replay an old cached400')
})

test('product-save failure recovers the original Whop product on retry without duplication',async()=>{
 const f=fixture({failSave:'product'});assert.equal((await f.run()).status,502)
 assert.equal(f.data.calls.some(c=>c.path==='/checkout_configurations'),false)
 f.data.failSave=null;assert.equal((await f.run()).status,200)
 assert.equal(f.data.calls.filter(c=>c.path==='/products').length,1)
})

test('uncertain checkout and database-save retries keep the same product, request and saved price',async()=>{
 for(const failure of ['transport','checkout']){
  const f=fixture({failCheckout:failure==='transport',failSave:failure==='checkout'?'checkout':null})
  assert.equal((await f.run()).status,502)
  f.data.failCheckout=false;f.data.failSave=null
  assert.equal((await f.run({price:99,title:'Changed form value'})).status,200)
  const calls=f.data.calls.filter(c=>c.path==='/checkout_configurations')
  assert.equal(calls.length,2);assert.deepEqual(calls[0],calls[1]);assert.equal(calls[1].body.variant.renewal_price,15)
  assert.equal(f.data.calls.filter(c=>c.path==='/products').length,1)
 }
})

test('an older orphan product is recovered by ownership metadata, never by title alone',async()=>{
 const f=fixture({orphan:true});assert.equal((await f.run()).status,200)
 assert.equal(f.data.calls.some(c=>c.path==='/products'),false)
})

test('verification, signed delivery, ownership and archive gates precede provider creation',async()=>{
 for(const [options,status] of [[{ready:false},409],[{delivery:false},503],[{product:{creator_id:'other'}},404],[{product:{status:'archived'}},409]]){
  const f=fixture(options);assert.equal((await f.run()).status,status);assert.equal(f.data.calls.length,0)
 }
})

test('one-time access uses the same real product and exact selected access period',async()=>{
 const f=fixture({product:{product_type:'one_time',billing_period_days:90}})
 assert.equal((await f.run({productType:'one_time',billingDays:90})).status,200)
 const variant=f.data.calls.at(-1).body.variant
 assert.equal(variant.product_id,providerId);assert.equal(variant.expiration_days,90)
 assert.equal(variant.renewal_price,undefined);assert.equal(variant.billing_period,undefined)
})

test('ambiguous or incomplete product history fails closed instead of creating another product',async()=>{
 for(const value of [{data:[providerProduct,providerProduct],page_info:{has_next_page:false,end_cursor:null}},{data:[],page_info:{has_next_page:true,end_cursor:null}}]){
  let creates=0
  const api=compile('src/lib/creatorOfferProduct.ts',{'./creatorWhop':{creatorWhop:async(_path,body)=>{if(body)creates++;return value}}})
  await assert.rejects(api.creatorOfferProduct(draft,account));assert.equal(creates,0)
 }
})

test('saved product identity must belong to the exact creator account and draft',async()=>{
 const other={...providerProduct,account:{id:'biz_other'}}
 const api=compile('src/lib/creatorOfferProduct.ts',{'./creatorWhop':{creatorWhop:async()=>other}})
 await assert.rejects(api.creatorOfferProduct({...draft,whop_product_id:providerId},account))
})
