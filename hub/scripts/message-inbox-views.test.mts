import assert from 'node:assert/strict'
import test from 'node:test'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { build } from 'esbuild'
import { act, createElement as h } from 'react'

const require = createRequire(import.meta.url)
const fixture = { fail: false, writes: [] as Record<string, unknown>[] }
Object.assign(globalThis, { inboxViewFixture: fixture })
const stubs: Record<string,string> = {
  'next/link': `import React from 'react';export default function Link(props){return <a {...props}/>}`,
  '@/components/social/MemberAvatar': `export function MemberAvatar({name}){return <span>{name}</span>}`,
  '@/components/social/EmojiText': `export function EmojiText({text}){return text}`,
  '@/components/layout/PageState': `export function PageState({title}){return <p role="status">{title}</p>}`,
  '@/lib/supabase/client': `export const createClient=()=>({from:()=>({upsert:async value=>{globalThis.inboxViewFixture.writes.push(value);return {error:globalThis.inboxViewFixture.fail?new Error('Offline'):null}}})})`,
}
const bundle=await build({entryPoints:['src/components/social/MessageInbox.tsx'],bundle:true,write:false,platform:'node',format:'cjs',jsx:'automatic',external:['react','react-dom'],plugins:[{name:'inbox-views',setup(b){b.onResolve({filter:/.*/},a=>stubs[a.path]?{path:a.path,namespace:'stub'}:undefined);b.onLoad({filter:/.*/,namespace:'stub'},a=>({contents:stubs[a.path],loader:'tsx',resolveDir:resolve('.')}))}}]})
const compiled={exports:{} as {MessageInbox:typeof import('../src/components/social/MessageInbox').MessageInbox}}
new Function('require','module','exports',bundle.outputFiles[0].text)(require,compiled,compiled.exports)

async function mount(withRead = false){
  const {JSDOM}=require('jsdom'),dom=new JSDOM('<div id="root"></div>',{url:'https://www.slipsurge.com/messages'})
  Object.assign(globalThis,{window:dom.window,document:dom.window.document,HTMLElement:dom.window.HTMLElement,IS_REACT_ACT_ENVIRONMENT:true})
  const {createRoot}=await import('react-dom/client'),root=createRoot(document.getElementById('root')!)
  const partner={id:'partner',username:'jordan',displayName:'Jordan',avatarUrl:null,avatarRingColor:null,avatarRingStyle:null}
  await act(async()=>root.render(h(compiled.exports.MessageInbox,{currentUserId:'owner',conversations:[
    ...(withRead ? [{id:'read',content:'Late slate',createdAt:'2030-11-20T14:00:00Z',unreadCount:0,lastIsMine:false,isRequest:false,partner:{...partner,id:'other', username:'ash'}}] : []),
    {id:'dm',content:'Points research',createdAt:'2030-11-20T12:00:00Z',unreadCount:2,lastIsMine:false,isRequest:true,partner}],groupConversations:[{id:'group',name:'Sunday slate',lastMessage:'Game chat',updatedAt:'2030-11-20T12:00:00Z',unreadCount:1,members:[partner]}]})))
  return {async close(){await act(async()=>root.unmount());dom.window.close();fixture.fail=false;fixture.writes=[]}}
}
const click=async(element:Element)=>act(async()=>{element.dispatchEvent(new window.MouseEvent('click',{bubbles:true}))})
const tab=(name:string)=>[...document.querySelectorAll('[role=tab]')].find(e=>e.textContent?.trim().startsWith(name))!
async function fill(value:string){await act(async()=>{const input=document.querySelector('input')!;Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value')!.set!.call(input,value);input.dispatchEvent(new window.Event('input',{bubbles:true}))})}

test('one inbox finds group conversations, isolates requests and preserves no-match recovery',async()=>{
  const ui=await mount()
  try{
    assert.ok(document.querySelector('a[href="/messages/group/group"]'))
    assert.equal(document.querySelector('a[href="/messages/jordan"]'),null)
    assert.doesNotMatch(document.body.textContent!,/No messages yet/)
    await fill('sunday');assert.ok(document.querySelector('a[href="/messages/group/group"]'))
    await fill('no-match');assert.match(document.querySelector('[role=status]')!.textContent!,/No matching/)
    await fill('');await click(tab('Requests'));assert.ok(document.querySelector('a[href="/messages/jordan"]'));assert.equal(document.querySelector('a[href="/messages/group/group"]'),null)
    await click(tab('Groups'));assert.ok(document.querySelector('a[href="/messages/group/group"]'))
  }finally{await ui.close()}
})

test('failed request acceptance stays retryable and successful acceptance enters Direct for this owner only',async()=>{
  const ui=await mount()
  try{
    await click(tab('Requests'));fixture.fail=true
    await click([...document.querySelectorAll('button')].find(e=>e.textContent?.trim()==='Accept')!)
    assert.match(document.querySelector('[role=alert]')!.textContent!,/Try again/)
    assert.ok(document.querySelector('a[href="/messages/jordan"]'))
    fixture.fail=false;await click([...document.querySelectorAll('button')].find(e=>e.textContent?.trim()==='Accept')!)
    assert.equal(document.querySelector('a[href="/messages/jordan"]'),null)
    assert.deepEqual(fixture.writes.map(({user_id,partner_id,status})=>({user_id,partner_id,status})),[{user_id:'owner',partner_id:'partner',status:'accepted'},{user_id:'owner',partner_id:'partner',status:'accepted'}])
    await click(tab('Direct'));assert.ok(document.querySelector('a[href="/messages/jordan"]'))
    assert.equal(document.querySelector('a[href="/messages/group/group"]'),null)
  }finally{await ui.close()}
})

test('inbox interleaves groups and DMs by recency, filters unread and keeps requests isolated', async () => {
  const ui = await mount(true)
  try {
    const links = () => [...document.querySelectorAll('.ss-conversation-list a')].map(link => link.getAttribute('href'))
    assert.deepEqual(links(), ['/messages/ash', '/messages/group/group'])
    await click(document.querySelector('button[aria-pressed=false]')!)
    assert.deepEqual(links(), ['/messages/group/group'])
    await click(tab('Direct'))
    assert.ok(document.body.textContent?.includes('All caught up'))
    await click(tab('Requests'))
    assert.deepEqual(links(), ['/messages/jordan'])
    await click(tab('Inbox'))
    await click(document.querySelector('button[aria-pressed=true]')!)
    assert.deepEqual(links(), ['/messages/ash', '/messages/group/group'])
    assert.equal(fixture.writes.length, 0)
  } finally { await ui.close() }
})
