// Loopback-only journey review. Real creator wizard; synthetic HTTP responses.
// No provider credentials, financial operations or member data.
import { createServer } from 'node:http'
import { readFileSync, existsSync, statSync } from 'node:fs'
import { resolve, sep } from 'node:path'
import { build } from 'esbuild'

const bundled=await build({
 stdin:{resolveDir:process.cwd(),loader:'tsx',contents:`
 import React,{useState} from 'react';import {createRoot} from 'react-dom/client';
 import {CreatorStoreSetup} from './src/components/creator/CreatorStoreSetup';
 function Fixture(){const [open,setOpen]=useState(false),[data,setData]=useState(null),[light,setLight]=useState(false),[saved,setSaved]=useState(null);
 async function launch(){const r=await fetch('/fixture/state');setData(await r.json());setOpen(true)}
 return <main><h1>Local creator journey review</h1><p>Synthetic store and payments; no Whop account or transaction is created.</p>
 <button onClick={()=>{document.documentElement.dataset.theme=light?'dark':'light';setLight(!light)}}>Use {light?'dark':'light'} theme</button>
 <button onClick={launch}>Open store setup</button><output aria-label="Saved setup">{saved?JSON.stringify({step:saved.setup_step,status:saved.status,product:saved.product_id}):'Not saved'}</output>
 {open&&<CreatorStoreSetup store={data.store} products={data.products} groups={data.groups} profile={{username:'qa-creator',display_name:'Research club',bio:'Player research and thoughtful game-day conversations.'}} mlbAccess={false} testAccount={false} onSaved={setSaved} onClose={()=>setOpen(false)}/>}</main>}
 createRoot(document.getElementById('root')).render(<Fixture/>);`},
 bundle:true,write:false,outdir:'.artifacts/creator-payment-fixture',platform:'browser',format:'iife',jsx:'automatic',tsconfig:'tsconfig.json',define:{'process.env.NODE_ENV':'"development"'},
 plugins:[{name:'local-payment-boundaries',setup(b){
  const stubs:Record<string,string>={
   'next/dynamic':'import React from "react";export default function dynamic(){return function Verification(){return <p>Provider verification is outside this local fixture.</p>}}',
   '@/components/ui/SafeImage':'import React from "react";export function SafeImage({fallback,src,...props}){return src?<img src={src} {...props}/>:<span>{fallback}</span>}',
   '@/lib/uploadMedia':'export async function uploadMedia(){return {error:"Uploads are outside this local fixture."}}',
  }
  b.onResolve({filter:/^(next\/dynamic|@\/components\/ui\/SafeImage|@\/lib\/uploadMedia)$/},a=>({path:a.path,namespace:'fixture'}))
  b.onLoad({filter:/.*/,namespace:'fixture'},a=>({contents:stubs[a.path],loader:'tsx',resolveDir:process.cwd()}))
 }}],
})
const js=bundled.outputFiles.find(file=>file.path.endsWith('.js'))!.text
const css=readFileSync(resolve('src/app/framework.css'),'utf8')+'\n'+bundled.outputFiles.find(file=>file.path.endsWith('.css'))!.text
const creator='00000000-0000-4000-8000-000000000001',groupId='00000000-0000-4000-8000-000000000003'
let store:Record<string,unknown>|null=null,products:Record<string,unknown>[]=[],productAttempts=0,communityAttempts=0
const calls:Record<string,unknown>[]=[]
createServer(async(req,res)=>{
 const url=new URL(req.url??'/','http://127.0.0.1:4194')
 const json=(body:unknown,status=200)=>{res.statusCode=status;res.setHeader('content-type','application/json');res.end(JSON.stringify(body))}
 if(url.pathname==='/fixture/state')return json({store,products,groups:[],calls})
 if(url.pathname.startsWith('/api/creator/')){
  let text='';for await(const chunk of req)text+=chunk
  const body=text?JSON.parse(text):{}
  calls.push({path:url.pathname,body})
  if(url.pathname==='/api/creator/status')return json({canCharge:true,canPayout:true,status:'ready'})
  if(url.pathname==='/api/creator/storefront'){
   const next:Record<string,unknown>={creator_id:creator,status:'draft',community_id:null,...store,...body};delete next.action
   if(body.action==='publish'){
    if(!next.community_id)return json({error:'Create your member community before publishing.'},409)
    next.status='published'
   }
   store=next;return json({store})
  }
  if(url.pathname==='/api/creator/products'){
   productAttempts++
   if(!products.length)products=[{id:body.requestId,title:body.title,description:body.description,price:body.price,product_type:body.productType,billing_period_days:body.billingDays,status:'draft'}]
   if(productAttempts===1)return json({error:'Your draft is saved. Payment setup could not finish; retry to resume this offer.'},502)
   products[0].whop_plan_id='plan_fixture';return json({id:products[0].id,status:'draft'})
  }
  if(url.pathname==='/api/creator/storefront/community'){
   communityAttempts++
   if(store?.access_mode==='paid'&&communityAttempts===1)return json({error:'Your community could not be created. Retry to check and resume it.'},409)
   if(store)store.community_id=groupId
   return json({group:{id:groupId},reused:communityAttempts>1})
  }
  return json({error:'Unsupported local fixture operation'},404)
 }
 if(url.pathname==='/app.js'){res.setHeader('content-type','text/javascript');return res.end(js)}
 if(url.pathname==='/app.css'){res.setHeader('content-type','text/css');return res.end(css+'\n*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text-1);font-family:Arial,sans-serif}main{padding:24px}main>button{margin:8px;padding:12px}output{display:block;overflow-wrap:anywhere}')}
 const root=resolve('public'),asset=resolve(root,'.'+url.pathname)
 if(asset.startsWith(root+sep)&&existsSync(asset)&&statSync(asset).isFile()){res.setHeader('content-type',asset.endsWith('.svg')?'image/svg+xml':asset.endsWith('.png')?'image/png':'image/webp');return res.end(readFileSync(asset))}
 res.setHeader('content-type','text/html; charset=utf-8');res.end('<!doctype html><html lang="en" data-theme="dark"><head><title>Local creator payment journey</title><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/app.css"></head><body><div id="root"></div><script src="/app.js"></script></body></html>')
}).listen(4194,'127.0.0.1',()=>console.log('Local creator journey: http://127.0.0.1:4194'))
