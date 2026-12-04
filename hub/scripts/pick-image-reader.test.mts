import assert from 'node:assert/strict'
import test from 'node:test'
import { createRequire } from 'node:module'
import { build } from 'esbuild'
const require=createRequire(import.meta.url)
const fixture={terminated:0,closed:0,params:{} as Record<string,unknown>,pending:false,finish:()=>{},recognize:()=>Promise.resolve({data:{text:'SYNTHETIC SCAN TEST'}})}
Object.assign(globalThis,{readerFixture:fixture,location:{origin:'https://www.slipsurge.com'},createImageBitmap:async()=>({width:1000,height:2000,close:()=>fixture.closed++}),document:{createElement:()=>({width:0,height:0,getContext:()=>({drawImage:()=>{}})})}})
const built=await build({entryPoints:['src/lib/pickImageReader.ts'],bundle:true,write:false,outfile:'reader.cjs',format:'cjs',platform:'node',plugins:[{name:'reader-worker-fixture',setup(plugin){plugin.onResolve({filter:/^tesseract.js$/},()=>({path:'reader',namespace:'fixture'}));plugin.onLoad({filter:/.*/,namespace:'fixture'},()=>({contents:`export async function createWorker(language,engine,options){globalThis.readerFixture.params=options;if(globalThis.readerFixture.pending)await new Promise(resolve=>globalThis.readerFixture.finish=resolve);return{recognize:(...args)=>globalThis.readerFixture.recognize(...args),terminate:async()=>{globalThis.readerFixture.terminated++}}}`}))}}]})
const mod={exports:{} as {readPickImage:(file:File,signal:AbortSignal,progress:(value:string)=>void)=>Promise<string>}}
new Function('module','exports','require',built.outputFiles[0].text)(mod,mod.exports,require)
const file=new File(['synthetic'],'screenshot.png',{type:'image/png'})
const until=async(predicate:()=>boolean)=>{for(let i=0;i<30&&!predicate();i++)await new Promise(resolve=>setTimeout(resolve,0));assert.ok(predicate())}
test('real reader integration uses only self-hosted worker/core/language assets and releases resources',async()=>{
 fixture.terminated=0;fixture.closed=0;fixture.pending=false;fixture.recognize=()=>Promise.resolve({data:{text:'SYNTHETIC SCAN TEST'}})
 const progress:string[]=[]
 assert.equal(await mod.exports.readPickImage(file,new AbortController().signal,value=>progress.push(value)),'SYNTHETIC SCAN TEST')
 assert.equal(fixture.terminated,1);assert.equal(fixture.closed,1)
 for(const name of ['workerPath','corePath','langPath'])assert.ok(String(fixture.params[name]).startsWith('https://www.slipsurge.com/ocr/pick-reader-v1/'))
 assert.equal(fixture.params.workerBlobURL,false);assert.ok(progress.length)
})
test('cancellation while reading settles promptly and terminates the worker once',async()=>{
 fixture.terminated=0;fixture.closed=0;fixture.pending=false;let started=false
 fixture.recognize=()=>{started=true;return new Promise(()=>{})}
 const controller=new AbortController(),reading=mod.exports.readPickImage(file,controller.signal,()=>{})
 await until(()=>started);controller.abort();await assert.rejects(reading,{name:'AbortError'})
 assert.equal(fixture.terminated,1);assert.equal(fixture.closed,1)
})
test('cancellation during engine initialization also cleans up a late worker',async()=>{
 fixture.terminated=0;fixture.closed=0;fixture.pending=true;fixture.params={}
 const controller=new AbortController(),reading=mod.exports.readPickImage(file,controller.signal,()=>{})
 await until(()=>!!fixture.params.workerPath);controller.abort();await assert.rejects(reading,{name:'AbortError'})
 fixture.finish();await until(()=>fixture.terminated===1);assert.equal(fixture.closed,1);fixture.pending=false
})
test('oversized recognized output is rejected rather than silently dropping selections',async()=>{
 fixture.terminated=0;fixture.recognize=()=>Promise.resolve({data:{text:'x'.repeat(30_001)}})
 await assert.rejects(mod.exports.readPickImage(file,new AbortController().signal,()=>{}),/too much text/)
 assert.equal(fixture.terminated,1)
})
