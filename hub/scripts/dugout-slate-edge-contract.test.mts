import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { createRequire } from 'node:module'
import ts from 'typescript'
import postcss from 'postcss'

const root = process.cwd()
const dugout = readFileSync(join(root, 'src/components/dugout/DugoutClient.tsx'), 'utf8')
const overlay = readFileSync(join(root, 'src/components/dugout/SlateEdgeOverlay.tsx'), 'utf8')
const styles = readFileSync(join(root, 'src/components/dugout/SlateEdgeOverlay.module.css'), 'utf8')

test('Slate Edge is additive and reuses the existing Dugout payload', () => {
  assert.match(dugout, /SlateEdgeOverlay/)
  assert.match(dugout, /for \(const game of \(data\?\.games \?\? \[\]\)\)/)
  assert.doesNotMatch(overlay, /fetch\(/)
  assert.match(dugout, /if \(game\.locked\) continue/)
  assert.match(dugout, /computeDugoutMomentum\(pool\)/)
  assert.match(dugout, /entriesByWindow=\{slateEdgeEntriesByWindow\}/)
  assert.match(dugout, /onWindowChange=\{setStatcastWindow\}/)
})

test('Slate Edge exposes all four full-slate analysis views', () => {
  for (const label of ['Slate Rankings', 'Matchup Lens', 'Model vs Market', 'Signal Lab']) {
    assert.ok(overlay.includes(label), `missing ${label}`)
  }
  assert.match(overlay, /onOpenPlayer/)
  assert.match(overlay, /Search player, team, or game/)
  assert.match(overlay, /className={styles\.gamePlayer}[\s\S]*EdgeMark/)
  assert.match(overlay, /className={styles\.mismatchMetrics}[\s\S]*EdgeMark/)
  assert.match(overlay, /className={styles\.signalTop}[\s\S]*EdgeMark/)
  assert.match(overlay, /Slate Edge data window/)
  assert.match(overlay, /windowSignalLeaders/)
  assert.match(overlay, /Leader · all windows/)
  assert.match(overlay, /BatterCharge/)
  assert.match(overlay, /import \{ SlipSurgeLogo \} from '@\/components\/brand\/SlipSurgeLogo'/)
  assert.match(overlay, /return <SlipSurgeLogo variant="symbol"[^>]*decorative/)
  assert.match(overlay, /GameMatchupMark/)
  assert.match(overlay, /aria-label=\{item\.awayAbbr \+ ' at ' \+ item\.homeAbbr\}/)
  assert.match(overlay, /RankMark rank=\{index \+ 1\}/)
  assert.doesNotMatch(overlay, /styles\.gameTeam/)
})

test('Slate Edge is responsive and uses the shared accessible modal', () => {
  assert.match(overlay, /<ModalSurface/)
  assert.match(overlay, /labelledBy="slate-edge-title"/)
  assert.match(styles, /@media \(max-width: 900px\)/)
  assert.match(styles, /@media \(max-width: 560px\)/)
  assert.match(styles, /\.mobileRankingList/)
  assert.match(styles, /\.tableWrap \{ display: none; \}/)
  assert.match(styles, /\.gameMatchupMark/)
  assert.match(styles, /\.rankMark/)
  assert.match(styles, /--se-muted:\s*var\(--text-2\)/)
  assert.match(styles, /--se-subtle:\s*var\(--text-3\)/)
  assert.match(styles, /prefers-reduced-motion/)
})


test('Slate Edge renders finished brand artwork in both themes at its compact and header sizes', () => {
  const require = createRequire(import.meta.url)
  const logoSource = readFileSync(join(root, 'src/components/brand/SlipSurgeLogo.tsx'), 'utf8')
  const compiled = ts.transpileModule(logoSource, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText
  const exported: Record<string, (props: { variant: string; width: number; decorative: boolean }) => { props: Record<string, unknown> }> = {}
  const Image = () => null
  new Function('require', 'exports', compiled)((specifier: string) => {
    if (specifier === 'next/image') return { default: Image }
    if (specifier === './SlipSurgeLogo.module.css') return { default: { logo: 'logo', onDark: 'on-dark', onLight: 'on-light' } }
    if (specifier === 'react/jsx-runtime') return require(specifier)
    throw new Error('Unexpected brand import: ' + specifier)
  }, exported)
  for (const [width, artwork] of [[16, 'symbol-small'], [40, 'symbol']] as const) {
    const logo = exported.SlipSurgeLogo({ variant: 'symbol', width, decorative: true })
    assert.equal(logo.props['data-brand-logo'], 'symbol')
    assert.equal(logo.props['data-appearance'], 'auto')
    assert.equal(logo.props['aria-hidden'], true)
    const images = logo.props.children as { type: unknown; props: { src: string; width: number; height: number; alt: string; className: string } }[]
    assert.equal(images.length, 2)
    for (const [index, theme] of ['dark', 'light'].entries()) {
      const image = images[index]
      assert.equal(image.type, Image)
      assert.equal(image.props.src, '/brand/2027/' + artwork + '-on-' + theme + '.svg')
      assert.equal(image.props.className, 'on-' + theme)
      assert.equal(image.props.width, width)
      assert.equal(image.props.height, width)
      assert.equal(image.props.alt, '')
      assert.match(readFileSync(join(root, 'public', image.props.src), 'utf8'), /<svg[\s>]/)
    }
  }
})

function luminance(hex: string) {
  assert.match(hex, /^#[0-9a-f]{3}([0-9a-f]{3})?$/i)
  const expanded = hex.length === 4 ? hex.slice(1).split('').map(part => part + part).join('') : hex.slice(1)
  const channels = [0, 2, 4].map(offset => parseInt(expanded.slice(offset, offset + 2), 16) / 255).map(value => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4)
  return channels[0] * .2126 + channels[1] * .7152 + channels[2] * .0722
}

test('Slate Edge small neutral labels follow theme roles and meet contrast on both base surface palettes', () => {
  const local = postcss.parse(styles)
  const panel = local.nodes.find(node => node.type === 'rule' && node.selector === '.panel') as postcss.Rule | undefined
  assert.ok(panel)
  const roles = new Map(panel.nodes.filter((node): node is postcss.Declaration => node.type === 'decl').map(node => [node.prop, node.value]))
  const framework = postcss.parse(readFileSync(join(root, 'src/app/framework.css'), 'utf8'))
  for (const [theme, selector] of [['dark', ':root,[data-theme="dark"]'], ['light', '[data-theme="light"]']]) {
    const rule = framework.nodes.find(node => node.type === 'rule' && node.selector === selector) as postcss.Rule | undefined
    assert.ok(rule, theme + ' palette must be defined')
    const tokens = new Map(rule.nodes.filter((node): node is postcss.Declaration => node.type === 'decl').map(node => [node.prop, node.value]))
    for (const [role, token] of [['--se-muted', '--text-2'], ['--se-subtle', '--text-3']]) {
      assert.equal(roles.get(role), 'var(' + token + ')')
      const foreground = luminance(tokens.get(token)!)
      for (const surface of ['--bg', '--surface', '--surface-2']) {
        const background = luminance(tokens.get(surface)!)
        const ratio = (Math.max(foreground, background) + .05) / (Math.min(foreground, background) + .05)
        assert.ok(ratio >= 4.5, theme + ' ' + role + ' on ' + surface + ' contrast ' + ratio.toFixed(2) + ' must be at least 4.5')
      }
    }
  }
})
