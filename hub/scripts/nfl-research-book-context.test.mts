import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import type { SidelineOddsBoard } from '../src/lib/nflOddsTypes'
import { DEFAULT_RESEARCH_PREFERENCES } from '../src/lib/researchPreferences'
const require=createRequire(import.meta.url),{JSDOM}=require('jsdom')
const bundle=await build({stdin:{contents:"export {SidelineResearchClient} from './src/app/the-sideline/SidelineResearchClient'",resolveDir:resolve('.'),loader:'tsx'},bundle:true,write:false,outfile:'nfl-book-context.cjs',platform:'node',format:'cjs',jsx:'automatic',external:['react','react-dom'],loader:{'.css':'empty'},tsconfig:'tsconfig.json',plugins:[{name:'boundaries',setup(b){
 const stubs:Record<string,string>={
  'next/link':'import React from "react";export default function Link({prefetch,...props}){return <a {...props}/>}',
  'next/image':'import React from "react";export default function Image({unoptimized,...props}){return <img {...props}/>}',
  '@/lib/watchBookUpdates':'export const watchBookUpdates=()=>()=>{}',
 }
 b.onResolve({filter:/.*/},a=>a.path in stubs?{path:a.path,namespace:'fixture'}:undefined)
 b.onLoad({filter:/.*/,namespace:'fixture'},a=>({contents:stubs[a.path],loader:'tsx',resolveDir:resolve('.')}))
}}]})
const compiled={exports:{} as {SidelineResearchClient:typeof import('../src/app/the-sideline/SidelineResearchClient').SidelineResearchClient}}
new Function('module','exports','require',bundle.outputFiles[0].text)(compiled,compiled.exports,require)
const board={bdlGameId:1,status:'ready',source:'snapshot',capturedAt:'2026-12-02T18:00:00Z',gameLines:[],players:[{id:7,name:'Test Player',team:'SEA',position:'WR',markets:[{key:'receiving_yards:49.5:over_under',propType:'receiving_yards',label:'Receiving yards',category:'receiving',line:49.5,offers:['fanduel','draftkings','novig','prophetx'].map((vendor,index)=>({vendor,type:'over_under',line:49.5,openingLine:49.5,current:{over:110+index},opening:null,updatedAt:'2026-12-02T18:00:00Z'}))}]}]} as SidelineOddsBoard
const view=(initialBook?:string)=>new JSDOM(renderToStaticMarkup(createElement(compiled.exports.SidelineResearchClient,{board,boardHref:'/the-sideline',title:'Fixture',mode:'markets',teams:[],initialBook,initialPreferences:{...DEFAULT_RESEARCH_PREFERENCES,books:['fanduel','draftkings']}}))).window.document
test('Sportsbooks honors the explicit book carried by research navigation',()=>{
 for(const book of ['novig','prophetx']){
  const doc=view(book),cards=[...doc.querySelectorAll('article')]
  assert.equal(cards.length,1);assert.equal(cards[0].querySelectorAll('time').length,1)
  assert.ok(cards[0].querySelector(`img[alt="${book==='novig'?'Novig':'ProphetX'} logo"]`))
  assert.equal(cards[0].querySelector('img[alt="FanDuel logo"]'),null)
 }
})
test('an unquoted requested book stays empty instead of substituting preferred prices',()=>{
 const doc=view('stake');assert.equal(doc.querySelectorAll('article').length,0)
  assert.match(doc.body.textContent??'',/No captured data matches this view/)
})
test('without an explicit book the saved comparison defaults remain available',()=>{
 const doc=view();assert.equal(doc.querySelector('article')?.querySelectorAll('time').length,2)
})
