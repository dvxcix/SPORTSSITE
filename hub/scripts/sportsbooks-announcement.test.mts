import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {PGlite} from '@electric-sql/pglite'
import {changelogStillUrl,isChangelogVideo} from '../src/lib/changelogMedia'
import {SPORTSBOOKS} from '../src/lib/sportsbooks'

const root='docs/operations/announcements/',entry=JSON.parse(readFileSync(root+'sportsbooks-25-20261203.json','utf8'))
const manifest=JSON.parse(readFileSync(root+'sportsbooks-25-20261203-assets.json','utf8'))
const sql=readFileSync(root+'publish-sportsbooks-25-20261203.sql','utf8')
test('all27 artwork brands have existing member-facing book identities, with protected Novig counted once',()=>{
 const labels=new Set(SPORTSBOOKS.map(book=>book.label))
 assert.equal(manifest.books.length,27);assert.equal(new Set(manifest.books).size,27)
 for(const book of manifest.books)assert.ok(labels.has(book),book)
 assert.equal(manifest.books.filter((book:string)=>book.startsWith('Novig')).length,1)
 assert.ok(manifest.books.includes('Caesars'))
})
test('copied GIF, MP4, WebP and poster match the reviewed artwork hashes and dimensions',()=>{
 for(const file of manifest.files){const bytes=readFileSync('public'+file.path);assert.equal(bytes.length,file.bytes);assert.equal(createHash('sha256').update(bytes).digest('hex'),file.sha256)}
 assert.equal(manifest.width,1040);assert.equal(manifest.height,440);assert.equal(manifest.duration_seconds,12)
 assert.deepEqual(entry.screenshot_urls,['/images/changelog/sportsbooks-25-20261203.gif'])
})
test('native/reduced-motion fallback retains prior screenshots and maps only known animation formats',()=>{
 assert.equal(changelogStillUrl(entry.screenshot_urls[0]),'/images/changelog/sportsbooks-25-20261203.png')
 assert.equal(changelogStillUrl('/images/changelog/sportsbooks-25-20261203.webp'),'/images/changelog/sportsbooks-25-20261203.png')
 for(const url of ['/images/changelog/older.webp','/images/changelog/existing.png','https://example.test/a.webp'])assert.equal(changelogStillUrl(url),url)
 assert.equal(isChangelogVideo('/images/changelog/art.MP4?v=1'),true)
 assert.equal(isChangelogVideo('/images/changelog/art.png?name=.mp4x'),false)
 assert.equal(isChangelogVideo('/images/changelog/art.png?name=.mp4'),false)
})
const previous='00000000-0000-4000-8000-000000000001'
async function database(){const db=new PGlite();await db.exec(`create table changelog_entries(id uuid primary key,title text,description text,how_to_use text,screenshot_urls text[],audience_tier text,is_active boolean,created_by uuid,created_at timestamptz default now());create table changelog_dismissals(entry_id uuid,user_id uuid);insert into changelog_entries(id,title,is_active) values('${previous}','Earlier release',true);insert into changelog_dismissals values('${previous}','00000000-0000-4000-8000-000000000002');`);return db}
test('publication refuses to run without the explicit post-preview approval marker',async()=>{
 const db=await database();try{await assert.rejects(db.exec(sql),/Owner approval/);await db.exec('rollback');assert.equal((await db.query<{n:number}>('select count(*)::int as n from changelog_entries')).rows[0].n,1)}finally{await db.close()}
})
test('approved publication matches the payload exactly, permits safe retries and preserves older entries/dismissals',async()=>{
 const db=await database();try{
  await db.query("select set_config('slipsurge.approved_announcement',$1,false)",[entry.id]);await db.exec(sql);await db.exec(sql)
  const row=(await db.query('select id,title,description,how_to_use,screenshot_urls,audience_tier,is_active,created_by from changelog_entries where id=$1',[entry.id])).rows[0]
  assert.deepEqual(row,entry);assert.equal((await db.query<{n:number}>('select count(*)::int as n from changelog_entries')).rows[0].n,2)
  assert.deepEqual((await db.query('select entry_id from changelog_dismissals')).rows,[{entry_id:previous}])
 }finally{await db.close()}
})
test('conflicting title or changed existing payload abort instead of overwriting or resetting publication',async()=>{
 for(const conflict of ['title','payload']){const db=await database();try{
  await db.query("select set_config('slipsurge.approved_announcement',$1,false)",[entry.id])
  if(conflict==='title')await db.query('update changelog_entries set title=$1 where id=$2',[entry.title,previous])
  else await db.query('insert into changelog_entries(id,title,description,is_active) values($1,$2,$3,true)',[entry.id,entry.title,'Different copy'])
  await assert.rejects(db.exec(sql),conflict==='title'?/Another announcement/:/does not match/);await db.exec('rollback')
  assert.equal((await db.query<{n:number}>('select count(*)::int as n from changelog_dismissals')).rows[0].n,1)
 }finally{await db.close()}}
})
