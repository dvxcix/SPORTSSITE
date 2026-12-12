import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import postcss from 'postcss'

const dugout = readFileSync(new URL('../src/components/dugout/DugoutClient.tsx', import.meta.url), 'utf8')
const player = readFileSync(new URL('../src/components/dugout/PlayerRow.module.css', import.meta.url), 'utf8')
const css = readFileSync(new URL('../src/app/globals.css', import.meta.url), 'utf8')
test('Dugout and Recap avoid collapsed borders with sticky player cells', () => {
  const tables = dugout.split('\n').filter(line => line.includes('<table') && line.includes('dugout-dense-table'))
  assert.equal(tables.length, 2)
  for (const table of tables) {
    assert.match(table, /borderCollapse: 'separate'/)
    assert.match(table, /borderSpacing: 0/)
  }
})
test('touch paint isolation is shared by both pages, without row virtualization', () => {
  // Both dense tables render the same sticky player cell. Its paint policy is
  // composed from a shared, unconditional rule, including on coarse pointers.
  const tables = dugout.match(/<table[^>]*dugout-dense-table[\s\S]*?<\/table>/g) ?? []
  assert.equal(tables.length, 2)
  for (const table of tables) assert.match(table, /<BatterRowEl\b/)
  assert.match(dugout, /import playerRowStyles from '\.\/PlayerRow\.module\.css'/)
  const identity = dugout.match(/<td\b[\s\S]*?<\/td>/g)?.find(cell => cell.includes('dg-sticky-col ${playerRowStyles.cell}'))
  assert.ok(identity, 'the player cell must receive the composed class')
  assert.match(identity, /position:\s*'sticky',\s*left:\s*0\b/)
  function declarations(source: string, selector: string) {
    const rule = postcss.parse(source).nodes.find((node): node is postcss.Rule => node.type === 'rule' && node.selector === selector)
    assert.ok(rule, selector + ' must apply at every viewport')
    return new Map(rule.nodes.filter((node): node is postcss.Declaration => node.type === 'decl').map(node => [node.prop, node.value]))
  }
  assert.match(declarations(player, '.cell').get('composes') ?? '', /^pinned from ['"]\.\.\/ui\/StickyTableCell\.module\.css['"]$/)
  const shared = readFileSync(new URL('../src/components/ui/StickyTableCell.module.css', import.meta.url), 'utf8')
  const pinned = declarations(shared, '.pinned')
  assert.equal(pinned.get('isolation'), 'isolate')
  assert.equal(pinned.get('content-visibility'), 'visible')
  assert.equal(pinned.get('contain'), 'none')
  assert.equal(pinned.get('transform'), 'translateZ(0)')
  assert.equal(pinned.get('backface-visibility'), 'hidden')
})
test('Dugout row actions and message reactions keep independent touch targets', () => {
  const conversations = readFileSync(new URL('../src/components/social/MemberJourney.module.css', import.meta.url), 'utf8')
  for (const [sheet, selector] of [
    [player, '.actions.actions.actions>button'],
    [conversations, '.conversation :global(.ss-dm-reactions > button)'],
    [conversations, '.conversation :global(.ss-message-reactions > button)'],
  ]) {
    const bounds = new Map<string,string>()
    postcss.parse(sheet).walkRules(rule => {
      if (!rule.selectors.includes(selector)) return
      const touch = rule.parent?.type === 'atrule' && (rule.parent as postcss.AtRule).params.includes('any-pointer')
      rule.walkDecls('min-height', decl => { bounds.set(touch ? 'mobile' : 'desktop', decl.value) })
      if (touch) rule.walkDecls('min-width', decl => { bounds.set('width', decl.value) })
    })
    assert.deepEqual([bounds.get('width'), bounds.get('mobile')], ['44px', '44px'], selector)
    assert.ok(parseFloat(bounds.get('desktop')!) >= 28, selector)
  }
})
test('42px profile treatment hides profile copy as well as chevron', () => {
  const compact = css.slice(css.indexOf('.ss-topbar-profile-trigger { width: 42px'))
  assert.match(compact.slice(0, 650), /\.ss-topbar-profile-trigger > svg \{ display: none; \}/)
  assert.match(compact.slice(0, 650), /\.ss-topbar-profile-trigger \.ss-topbar-profile-copy \{ display: none !important; \}/)
})
