// Loopback visual QA only. Synthetic prices, real board controls and styles.
import { createServer } from 'node:http'
import { readFileSync,existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { build } from 'esbuild'
import { nbaPackFullBoard,nbaSelectPackedBoard } from '../src/lib/nbaFullOddsBoard'
import { oddsContract } from '../src/lib/oddsContractFormat'

const game={id:1,date:'2026-12-02',season:2026,datetime:new Date(Date.now()+3600_000).toISOString(),status:'Scheduled',status_state:'scheduled',period:0,home_team:{id:2,abbreviation:'BOS',full_name:'Boston Celtics',name:'Celtics'},visitor_team:{id:1,abbreviation:'CHA',full_name:'Charlotte Hornets',name:'Hornets'},home_team_score:0,visitor_team_score:0}
const firstPublic=new Date(Date.now()-3_600_000).toISOString()
let revision=0,observedPublic=new Date(Date.now()-600_000).toISOString()
const point=(value:number,at:string,coverage:string)=>({value,count:value*100,total:100,pool:3,at,coverage})
const shares=(index:number)=>({opening:{team:point([.2,.1,.7][index],firstPublic,'points'),category:point([.2,.5,.4][index],firstPublic,'points|assists')},previous:{team:point([.2,.1,.7][index],firstPublic,'points'),category:point([.2,.5,.4][index],firstPublic,'points|assists')},current:{team:point([revision?.08:.1,.3,.6][index],observedPublic,'points'),category:point([.5,.2,.3][index],observedPublic,'points|assists')}})
const bundled=await build({stdin:{resolveDir:process.cwd(),loader:'tsx',contents:`
import React,{useState} from 'react';import {createRoot} from 'react-dom/client';
import {PaintFullOddsBoard} from './src/app/the-paint/PaintFullOddsBoard';import {NflOddsBoard} from './src/app/the-sideline/NflOddsBoard';
function Fixture(){const [book,setBook]=useState('novig'),[market,setMarket]=useState('points'),[nflBook,setNflBook]=useState('prophetx'),[nflMarket,setNflMarket]=useState('receiving_yards');return <main><h1>Board format review</h1><p>Synthetic QA prices and public shares. Local components only; no account or source service.</p><button onClick={()=>document.documentElement.dataset.theme=document.documentElement.dataset.theme==='light'?'dark':'light'}>Switch theme</button><button onClick={async()=>{await fetch('/fixture-update',{method:'POST'});window.dispatchEvent(new Event('fixture-update'))}}>Simulate feed update</button><h2>NBA</h2><PaintFullOddsBoard date="2026-12-02" games={[${JSON.stringify(game)}]} selectedMarket={market} onMarketChange={setMarket} selectedBook={book} onBookChange={setBook}/><h2>NFL</h2><NflOddsBoard date="2026-12-02" market={nflMarket} onMarket={setNflMarket} vendor={nflBook} onVendor={setNflBook}/></main>};createRoot(document.getElementById('root')).render(<Fixture/>);`},bundle:true,write:false,outdir:'.artifacts/book-formats-fixture',platform:'browser',format:'iife',jsx:'automatic',tsconfig:'tsconfig.json',define:{'process.env.NODE_ENV':'"development"'},plugins:[{name:'local-boundaries',setup(b){
const stubs:Record<string,string>={
'next/link':'import React from "react";export default function Link({prefetch,...props}){return <a {...props}/>}',
'@/components/ui/SafeImage':'import React from "react";export function SafeImage({fallback,...props}){return props.src?<img {...props}/>:fallback}',
'@/components/nba/NbaMatrixContext':'export const useNbaMatrixMatches=()=>[]',
'@/components/nba/NbaOddsModeContext':'export const useNbaOddsMode=()=>"pregame"',
'@/lib/watchBookUpdates':'export const watchBookUpdates=(_sport,callback)=>{window.addEventListener("fixture-update",callback);return()=>window.removeEventListener("fixture-update",callback)}',
}
b.onResolve({filter:/.*/},a=>a.path in stubs?{path:a.path,namespace:'fixture'}:undefined)
b.onLoad({filter:/.*/,namespace:'fixture'},a=>({contents:stubs[a.path],loader:'tsx',resolveDir:process.cwd()}))
}}]})
const js=bundled.outputFiles.find(file=>file.path.endsWith('.js'))!.text,css=bundled.outputFiles.find(file=>file.path.endsWith('.css'))!.text,framework=readFileSync(resolve('src/app/framework.css'),'utf8')
const json=(res:import('node:http').ServerResponse,value:unknown)=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(value))}
createServer((req,res)=>{
 const url=new URL(req.url??'/','http://localhost'),params=url.searchParams,book=params.get('book')??'novig',market=params.get('market')??'points',selection=oddsContract(params.get('format') as 'auto'??'auto',book==='fanduel'),now=new Date().toISOString()
 if(url.pathname==='/fixture-update'&&req.method==='POST'){revision++;observedPublic=now;res.writeHead(204);res.end();return}
 if(url.pathname==='/the-paint/odds-board'){
  const line=selection.contract==='milestone'?20:19.5
  json(res,nbaSelectPackedBoard(nbaPackFullBoard({date:game.date,games:[game] as never,players:['Alpha','Beta','Gamma'].map((name,i)=>({id:7+i,gameId:1,first_name:'Fixture',last_name:name,position:'G',team:game.home_team,headshot:null,publicShares:shares(i)})),cells:[0,1,2].map(i=>({gameId:1,playerId:7+i,vendor:book,market,line,current:{odds:selection.side==='under'?120:[revision?140:120,-150,200][i],at:now},opening:{odds:-110,at:firstPublic},previous:{odds:-110,at:firstPublic}})),failed:[],unavailable:[],complete:true,phaseCheckedAt:Date.now(),...selection}),book));return
 }
 if(url.pathname==='/api/the-sideline/odds-board'){
  const line=selection.contract==='milestone'?50:49.5
  json(res,{date:game.date,...selection,games:[{id:'game',away:'SEA',home:'CHI',status:'ready'}],books:['fanduel','novig','prophetx'],markets:[market],market,book,quotes:['Alpha','Beta','Gamma'].map((name,i)=>['game',7+i,'Fixture '+name,'SEA','WR',market,book,line,selection.side==='under'?120:[revision?140:120,-150,200][i],now,-110,firstPublic,-110,false]),publicShares:Object.fromEntries([0,1,2].map(i=>[JSON.stringify(['game',String(7+i),'SEA']),shares(i)])),phaseToken:'a'.repeat(64),phaseObservedAt:now,availabilityObservedAt:now,nextStart:game.datetime});return
 }
 if(url.pathname==='/app.js'){res.setHeader('Content-Type','text/javascript');res.end(js);return}
 if(url.pathname==='/app.css'){res.setHeader('Content-Type','text/css');res.end(framework+'\n'+css+'\n*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text-1);font-family:Arial,sans-serif}main{padding:16px;max-width:1440px;margin:auto}button{cursor:pointer;min-height:44px}');return}
 if(/^\/sportsbooks\/[a-z0-9]+\.(webp|svg|png)$/.test(url.pathname)){const path=resolve('public'+url.pathname);if(existsSync(path)){res.setHeader('Content-Type',url.pathname.endsWith('.svg')?'image/svg+xml':'image/webp');res.end(readFileSync(path));return}}
 res.setHeader('Content-Type','text/html');res.end('<!doctype html><html lang="en" data-theme="light"><head><title>Local book format review</title><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/app.css"></head><body><div id="root"></div><script src="/app.js"></script></body></html>')
}).listen(4193,'127.0.0.1',()=>console.log('Book format fixture: http://127.0.0.1:4193'))
