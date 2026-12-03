// Local, credential-free preview of the actual member popup and UpdateCenter.
import { createServer } from 'node:http'
import { readFileSync, existsSync, statSync } from 'node:fs'
import { resolve, sep } from 'node:path'
import { build } from 'esbuild'
import postcss from 'postcss'
import tailwind from '@tailwindcss/postcss'

const entry=JSON.parse(readFileSync('docs/operations/announcements/sportsbooks-25-20261203.json','utf8'))
// Keep this independent preview usable while another task switches branches.
const artwork=new Map(['gif','mp4','png','webp'].map(ext=>{const name='/images/changelog/sportsbooks-25-20261203.'+ext;return [name,readFileSync('public'+name)]}))
const bundle=await build({stdin:{resolveDir:process.cwd(),loader:'tsx',contents:`
 import React,{useState} from 'react';import {createRoot} from 'react-dom/client';
 import {Modal} from './src/components/ui/Modal';import {ChangelogPopupBody} from './src/components/layout/ChangelogPopupBody';import {UpdateCenter} from './src/components/layout/UpdateCenter';
 const entry=${JSON.stringify(entry)};
 const originalMedia=window.matchMedia.bind(window),events=new EventTarget();let reduced=false;
 window.matchMedia=(q)=>q==='(prefers-reduced-motion: reduce)'?{get matches(){return reduced},media:q,addEventListener:(...args)=>events.addEventListener(...args),removeEventListener:(...args)=>events.removeEventListener(...args)}:originalMedia(q);
 function Preview(){const [open,setOpen]=useState(false),[light,setLight]=useState(false),[reduce,setReduce]=useState(false);
 return <main className="preview"><h1>What’s new preview</h1><p>Local review only. No announcement or dismissal is saved.</p>
 <div className="actions"><button onClick={()=>{document.documentElement.dataset.theme=light?'dark':'light';setLight(!light)}}>Use {light?'dark':'light'} theme</button><button onClick={()=>setOpen(true)}>Preview member popup</button><UpdateCenter/>
 <button aria-pressed={reduce} onClick={()=>{reduced=!reduce;setReduce(!reduce);events.dispatchEvent(new Event('change'))}}>Simulate reduced motion</button></div>
 {open&&<Modal maxWidth={520} label="What's new in SlipSurge" onClose={()=>setOpen(false)}><ChangelogPopupBody {...entry} onDismiss={()=>setOpen(false)}/></Modal>}</main>}
 createRoot(document.getElementById('root')).render(<Preview/>);`},bundle:true,write:false,outdir:'.artifacts/sportsbooks-announcement-fixture',platform:'browser',format:'iife',jsx:'automatic',tsconfig:'tsconfig.json',define:{'process.env.NODE_ENV':'"development"'},plugins:[{name:'announcement-boundaries',setup(b){
  const stubs:Record<string,string>={
   'next/link':'import React from "react";export default function Link({prefetch,...props}){return <a {...props}/>}',
   '@/context/AuthContext':'export const useAuth=()=>({profile:{account_type:"user"}})',
   '@/lib/supabase/client':'export const createClient=()=>({from(name){if(name!=="changelog_entries")throw Error("Unsupported preview table");const query={select(){return query},eq(){return query},order(){return query},limit(){return fetch("/preview-entry").then(r=>r.json()).then(data=>({data:[data],error:null}))}};return query}})',
  }
  b.onResolve({filter:/^(next\/link|@\/context\/AuthContext|@\/lib\/supabase\/client)$/},a=>({path:a.path,namespace:'preview'}))
  b.onLoad({filter:/.*/,namespace:'preview'},a=>({contents:stubs[a.path],loader:'tsx',resolveDir:process.cwd()}))
 }}]})
const js=bundle.outputFiles.find(file=>file.path.endsWith('.js'))!.text
const utilities=await postcss([tailwind({base:process.cwd()})]).process('@import "tailwindcss";',{from:resolve('src/announcement-preview.css')})
const css=utilities.css+'\n'+readFileSync('src/app/framework.css','utf8')+'\n'+bundle.outputFiles.find(file=>file.path.endsWith('.css'))!.text+'\n*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text-1);font-family:Inter,Arial,sans-serif}.preview{max-width:900px;margin:auto;padding:32px}.preview h1{font-size:28px}.preview>p{margin:12px 0 24px;color:var(--text-2)}.actions{display:flex;flex-wrap:wrap;gap:12px}.actions>button{width:auto;min-height:44px;padding:10px 16px;border:1px solid var(--border);border-radius:8px;color:var(--text-1);background:var(--surface);cursor:pointer}'
createServer((req,res)=>{
 const url=new URL(req.url??'/','http://localhost:4195')
 if(url.pathname==='/preview-entry'){res.setHeader('content-type','application/json');return res.end(JSON.stringify({...entry,created_at:'2026-12-03T12:30:00Z',updated_at:'2026-12-03T12:30:00Z'}))}
 if(url.pathname==='/app.js'){res.setHeader('content-type','text/javascript');return res.end(js)}
 if(url.pathname==='/app.css'){res.setHeader('content-type','text/css');return res.end(css)}
 const root=resolve('public'),asset=resolve(root,'.'+url.pathname)
 if(artwork.has(url.pathname)||asset.startsWith(root+sep)&&existsSync(asset)&&statSync(asset).isFile()){
  const bytes=artwork.get(url.pathname)??readFileSync(asset);res.setHeader('content-type',asset.endsWith('.mp4')?'video/mp4':asset.endsWith('.gif')?'image/gif':asset.endsWith('.png')?'image/png':asset.endsWith('.webp')?'image/webp':'application/octet-stream')
  const range=req.headers.range?.match(/^bytes=(\d+)-(\d*)$/)
  if(range){const start=Number(range[1]),end=range[2]?Math.min(Number(range[2]),bytes.length-1):bytes.length-1;res.statusCode=206;res.setHeader('content-range',`bytes ${start}-${end}/${bytes.length}`);res.setHeader('content-length',end-start+1);return res.end(bytes.subarray(start,end+1))}
  return res.end(bytes)
 }
 res.setHeader('content-type','text/html; charset=utf-8');res.end('<!doctype html><html lang="en" data-theme="dark"><head><title>SlipSurge sportsbook announcement preview</title><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/app.css"></head><body><div id="root"></div><script src="/app.js"></script></body></html>')
}).listen(4195,'127.0.0.1',()=>console.log('Announcement preview: http://localhost:4195'))
