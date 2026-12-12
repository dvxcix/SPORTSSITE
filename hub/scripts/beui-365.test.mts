import { strict as assert } from 'node:assert'
import { existsSync, readFileSync } from 'node:fs'
import test from 'node:test'

const catalog = new URL('../docs/design/beui-365-20261212.md', import.meta.url)
const report = readFileSync(catalog, 'utf8')

test('December BEUI review accounts for the exact catalog and keeps its source links valid', () => {
  const groups = report.split(/^## \d+\. /m).slice(1)
  assert.equal(groups.length, 142)
  const ids = new Set<string>()
  const total = new Map<string, number>()
  for (const group of groups) {
    const rows = [...group.matchAll(/^\| (\d+) \| (.+?) \| `([a-z0-9-]+)` \| (Adapted|Existing|Reserved|Skipped) \| (.+?) \|$/gm)]
    const title = group.split('\n')[0]
    assert.ok(rows.length, title)
    const files = [...group.matchAll(/\]\((\.\.\/\.\.\/src\/[^)]+)\)/g)]
    for (const [, file] of files) assert.ok(existsSync(new URL(file, catalog)), file)
    for (const [, number, name, id, status, reason] of rows) {
      assert.equal(Number(number), ids.size + 1, name)
      assert.ok(!ids.has(id), id)
      ids.add(id)
      assert.ok(reason.length > 12, name)
      if (status === 'Adapted' || status === 'Existing') assert.ok(files.length, title)
      total.set(status, (total.get(status) ?? 0) + 1)
    }
  }
  assert.equal(ids.size, 365)
  for (const [status, count] of total) assert.ok(report.includes(status + ' (' + count + ')'), status)
})
