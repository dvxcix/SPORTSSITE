import 'server-only'
import { createAdminClient } from '@/lib/supabase/admin'
import { WHOP_API_URL, whopApiHeaders } from '@/lib/whopApi'
import { VOLT_OFFERS } from './member'
import { voltWhopIdentity } from './whopIdentity'
export const VOLT_WHOP_VERSION='2026-12-09-2'
export function voltWhopAccountId(){const raw=process.env.WHOP_COMPANY_ID;if(!raw||!/^(?:biz_)?[A-Za-z0-9]+$/.test(raw))throw new Error('SlipSurge billing account is not configured.');return raw.startsWith('biz_')?raw:'biz_'+raw}
export async function voltWhop(path:string,body?:unknown,idempotencyKey?:string,method='POST'){
 const key=process.env.WHOP_API_KEY;if(!key)throw new Error('Whop is not configured.')
 const response=await fetch(WHOP_API_URL+path,{method:body?method:'GET',headers:{...whopApiHeaders(key,VOLT_WHOP_VERSION),...(body?{'Content-Type':'application/json','Idempotency-Key':idempotencyKey!}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(15000),cache:'no-store'})
 if(!response.ok)throw new Error(response.status===401||response.status===403?'Whop billing credentials need the required product permissions.':'Whop could not confirm this operation. Retry the same request.')
 return response.json()
}
export async function verifyVoltOffer(offer:(typeof VOLT_OFFERS)[number],accountId:string,productId:string,variantId:string,requireFixedCurrency=true){
 const verified=await voltWhop('/variants/'+variantId)
 if(verified.id!==variantId||voltWhopIdentity(verified,'account')!==accountId||voltWhopIdentity(verified,'product')!==productId||verified.billing_type!==(offer.kind==='monthly'?'renewal':'one_time')||verified.currency!=='usd')throw new Error('Whop offer scope verification failed.')
 const amount=(value:unknown)=>{if(typeof value==='object'&&value){const money=value as {amount?:unknown;currency?:unknown};if(money.currency!=='usd')throw new Error('Whop offer currency verification failed.');return Number(money.amount)}return Number(value)}
 if(Math.round(amount(offer.kind==='monthly'?verified.renewal_price:verified.initial_price)*100)!==offer.priceCents||offer.kind==='monthly'&&amount(verified.initial_price)!==0)throw new Error('Whop offer price verification failed.')
 if(requireFixedCurrency&&verified.adaptive_pricing_enabled!==false)throw new Error('Whop usage offers must use their configured USD price.')
 return verified
}
export async function prepareVoltBilling(){
 const db=createAdminClient(),accountId=voltWhopAccountId(),verified=await voltWhop('/accounts/'+accountId)
 if(verified.id!==accountId)throw new Error('Whop business verification failed.')
 const catalog=await db.from('volt_credit_catalog').select('*').order('offer_key');if(catalog.error)throw new Error('Usage catalog unavailable.')
 let setup=catalog.data.find(o=>o.offer_key==='plus-v1');if(!setup)throw new Error('Usage catalog unavailable.')
 if(setup.provisioning_state==='review')throw new Error('Billing setup needs review before another creation attempt.')
 if(setup.provisioning_state==='pending'){
  const claim=await db.from('volt_credit_catalog').update({provisioning_state:'creating',provisioning_id:crypto.randomUUID(),provisioning_started_at:new Date().toISOString()}).eq('offer_key','plus-v1').eq('provisioning_state','pending').select('*').maybeSingle()
  if(claim.error||!claim.data)throw new Error('Billing setup is already in progress.');setup=claim.data
 }
 // Whop remembers POST keys for24h. Never recreate blindly after that window.
 if(setup.provisioning_state!=='ready'&&(!setup.provisioning_started_at||Date.now()-Date.parse(setup.provisioning_started_at)>23*3600000)){
  await db.from('volt_credit_catalog').update({provisioning_state:'review'}).eq('offer_key','plus-v1');throw new Error('Billing setup needs reconciliation before retrying.')
 }
 let productId=setup.whop_product_id
 if(!productId){
  const product=await voltWhop('/products',{account_id:accountId,title:'VOLT usage',description:'Usage for your SlipSurge Sparks.',visibility:'hidden',metadata:{slipsurge_product:'volt_usage',version:'1'}},`volt:${setup.provisioning_id}:product`)
  if(!/^prod_[A-Za-z0-9]+$/.test(product.id)||voltWhopIdentity(product,'account')!==accountId)throw new Error('Whop product verification failed.')
  productId=product.id;const saved=await db.from('volt_credit_catalog').update({whop_product_id:productId,whop_account_id:accountId}).in('offer_key',VOLT_OFFERS.map(o=>o.key));if(saved.error)throw new Error('Whop product storage needs review.')
 }
 for(const offer of VOLT_OFFERS){
  const row=catalog.data.find(o=>o.offer_key===offer.key)
  if(!row||row.credits!==offer.credits||row.price_cents!==offer.priceCents)throw new Error('Usage catalog version mismatch.')
  let variantId=row.whop_variant_id
  if(!variantId){const variant=await voltWhop('/variants',{account_id:accountId,product_id:productId,title:offer.name,billing_type:offer.kind==='monthly'?'renewal':'one_time',initial_price:offer.kind==='monthly'?0:offer.priceCents/100,...(offer.kind==='monthly'?{billing_period:30,renewal_price:offer.priceCents/100}:{}),currency:'usd',adaptive_pricing_enabled:false,visibility:'hidden',release_method:'buy_now',allow_multiple_quantity:false,unlimited_stock:false,stock:0,metadata:{slipsurge_volt_offer_key:offer.key}},`volt:${setup.provisioning_id}:${offer.key}`);variantId=variant.id}
  if(!/^plan_[A-Za-z0-9]+$/.test(variantId))throw new Error('Whop variant verification failed.')
  const verified=await verifyVoltOffer(offer,accountId,productId,variantId,false)
  if(verified.unlimited_stock!==false||verified.stock==null||Number(verified.stock)!==0)throw new Error('Draft usage offers must remain closed for purchase.')
  if(verified.adaptive_pricing_enabled!==false){
   await voltWhop('/variants/'+variantId,{adaptive_pricing_enabled:false},`volt:${setup.provisioning_id}:${offer.key}:currency`,'PATCH')
   await verifyVoltOffer(offer,accountId,productId,variantId)
  }
  const saved=await db.from('volt_credit_catalog').update({whop_variant_id:variantId,whop_product_id:productId,whop_account_id:accountId,...(offer.key!=='plus-v1'?{provisioning_state:'ready'}:{})}).eq('offer_key',offer.key)
  if(saved.error)throw new Error('Whop offer storage needs review.')
 }
 const saved=await db.from('volt_credit_catalog').update({provisioning_state:'ready'}).eq('offer_key','plus-v1');if(saved.error)throw new Error('Billing setup storage needs review.')
 // Remain hidden at Whop and disabled locally. No public checkout is enabled.
 return {prepared:true}
}
