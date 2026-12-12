import fs from 'node:fs/promises'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

const hub = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)
const registryArg = args.indexOf('--registry')
const registryPath = registryArg >= 0 ? args[registryArg + 1] : process.env.BEUI_REGISTRY_PATH
if (!registryPath) throw new Error('Provide --registry <authenticated local registry.json>. No credential is read or accepted.')
const registry = JSON.parse(await fs.readFile(path.resolve(registryPath), 'utf8'))
if (!Array.isArray(registry.items) || registry.items.length !== 477) throw new Error('Expected the reviewed 477-entry BEUI registry.')
const output = path.join(hub, 'docs', 'design')
const generatedAt = new Date().toISOString()
const slash = value => value.replaceAll('\\', '/')
const hash = text => crypto.createHash('sha256').update(text).digest('hex')
const escape = text => String(text ?? '').replaceAll('|', '\\|').replaceAll('\n', ' ')
const configSource = await fs.readFile(path.join(hub, 'next.config.ts'), 'utf8')
const configAst = ts.createSourceFile('next.config.ts', configSource, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS)
const configuredRedirects = []
const inspectRedirects = node => {
  if (ts.isMethodDeclaration(node) && node.name.getText(configAst) === 'redirects') {
    const visit = child => {
      if (ts.isCallExpression(child) && ts.isPropertyAccessExpression(child.expression) && child.expression.name.text === 'map' && ts.isArrayLiteralExpression(child.expression.expression)) {
        const callback = child.arguments[0]
        const body = callback && ts.isArrowFunction(callback) ? callback.body : undefined
        const object = body && ts.isParenthesizedExpression(body) ? body.expression : body
        const destination = object && ts.isObjectLiteralExpression(object) ? object.properties.find(prop => ts.isPropertyAssignment(prop) && prop.name.getText(configAst) === 'destination') : undefined
        if (destination && ts.isStringLiteral(destination.initializer)) for (const prefix of child.expression.expression.elements) {
          if (ts.isStringLiteral(prefix)) configuredRedirects.push({prefix:prefix.text,destination:destination.initializer.text,source:'next.config.ts',sourceSha256:hash(configSource)})
        }
      }
      ts.forEachChild(child, visit)
    }
    visit(node)
  }
  ts.forEachChild(node, inspectRedirects)
}
inspectRedirects(configAst)
const configuredRedirect = route => configuredRedirects.find(rule => route === rule.prefix || route.startsWith(rule.prefix + '/'))
const nativePurposePath = path.join(output, 'beui-native-purpose-review-20261212.json')
let nativePurposeReview = {files:[]}
try { nativePurposeReview = JSON.parse(await fs.readFile(nativePurposePath, 'utf8')) } catch(error) { if(error.code !== 'ENOENT') throw error }
const nativePurposeFiles = new Map(nativePurposeReview.files.map(file => [file.file,file]))
const nativePurposeDependencies = new Map(await Promise.all(nativePurposeReview.files.map(async file => {
  const dependencies = [...(file.evidence?.referencedSources ?? []), ...(file.evidence?.configSource ? [{file:file.evidence.configSource,sha256:file.evidence.configSha256}] : [])]
  const changed = (await Promise.all(dependencies.map(async dependency => ({file:dependency.file,changed:hash(await fs.readFile(path.join(hub,dependency.file),'utf8'))!==dependency.sha256})))).filter(dependency=>dependency.changed).map(dependency=>dependency.file)
  return [file.file,changed]
})))

async function walk(directory) {
  const entries = await fs.readdir(directory, { withFileTypes: true })
  return (await Promise.all(entries.map(entry => entry.isDirectory() ? walk(path.join(directory, entry.name)) : path.join(directory, entry.name)))).flat().sort()
}

const nativeTags = new Set(['button', 'input', 'select', 'textarea', 'details', 'summary', 'dialog', 'a'])
const wrapperTags = new Set(['Button', 'Pressable', 'ButtonLink', 'StatefulButton', 'SiteInput', 'SiteSelect', 'SelectField', 'Switch', 'ModalSurface', 'Modal', 'FloatingSurface', 'Tabs', 'TabsTrigger', 'AnimatedSelect', 'AnimatedSelectTrigger', 'AnimatedDropdown', 'NumberedFaq', 'Link', 'MotionLink', 'DiscoveryLink', 'AuthSubmit', 'ProviderButton'])
const reviewedPublicFiles = new Set([
  'src/components/auth/AuthExperience.tsx', 'src/components/auth/AuthPlayerArtwork.tsx', 'src/components/auth/AuthShell.tsx',
  'src/components/onboarding/OnboardingFlow.tsx', 'src/components/marketing/NumberedFaq.tsx', 'src/components/marketing/PublicSiteHeader.tsx',
  'src/components/marketing/InfoPageShell.tsx', 'src/components/marketing/LandingPage.tsx', 'src/components/marketing/DiscoveryLink.tsx',
  'src/components/marketing/PublicCommunities.tsx', 'src/components/marketing/PublicResearchWorkbench.tsx',
  'src/components/layout/PageState.tsx', 'src/components/layout/DataRouteState.tsx',
  'src/app/auth/login/page.tsx', 'src/app/auth/register/page.tsx', 'src/app/auth/forgot-password/page.tsx', 'src/app/auth/reset-password/page.tsx',
  'src/app/auth/desktop/start/page.tsx', 'src/app/auth/desktop/complete/page.tsx', 'src/app/auth/whop/complete/page.tsx',
  'src/app/onboarding/page.tsx', 'src/app/pricing/page.tsx', 'src/app/pricing/PricingClient.tsx', 'src/app/pricing/PricingCheckoutButton.tsx',
  'src/app/about/page.tsx', 'src/app/faq/page.tsx', 'src/app/support/page.tsx', 'src/app/terms/page.tsx', 'src/app/privacy/page.tsx',
  'src/app/responsible-gambling/page.tsx', 'src/app/error.tsx', 'src/app/global-error.tsx', 'src/app/loading.tsx', 'src/app/not-found.tsx',
])
function ownerOf(file) {
  if (reviewedPublicFiles.has(file)) return 'public/account entry and shared fallbacks'
  if (/\/components\/(social|chat|groups|community|profile)\/|\/app\/(feed|messages|profile|groups|community|channels|notifications)\//.test('/' + file)) return 'member/social journey'
  if (/\/components\/(admin|creator|settings|marketplace)\/|\/app\/(admin|creators|settings|marketplace)\//.test('/' + file)) return 'business/settings/admin workspaces'
  return 'root/shared/research or nonvisual support'
}
function attribute(node, name) {
  const attr = node.attributes.properties.find(prop => ts.isJsxAttribute(prop) && prop.name.getText() === name)
  if (!attr) return undefined
  if (!attr.initializer) return true
  if (ts.isStringLiteral(attr.initializer)) return attr.initializer.text
  const expression = ts.isJsxExpression(attr.initializer) ? attr.initializer.expression : null
  return expression && ts.isStringLiteral(expression) ? expression.text : 'dynamic'
}
function controlEvidence(node, ast) {
  const handlers = new Set()
  const bindings = {}
  for (const prop of node.attributes.properties) {
    if (!ts.isJsxAttribute(prop)) continue
    const name = prop.name.getText(ast)
    const expression = prop.initializer && ts.isJsxExpression(prop.initializer) ? prop.initializer.expression : null
    if (['value', 'checked'].includes(name) && expression) bindings[name] = ts.isIdentifier(expression) || ts.isPropertyAccessExpression(expression) ? expression.getText(ast) : 'dynamic expression'
    if (!/^on[A-Z]/.test(name) || !expression) continue
    if (ts.isIdentifier(expression)) handlers.add(name + ':' + expression.getText(ast))
    const visit = child => { if (ts.isCallExpression(child)) handlers.add(name + ':' + child.expression.getText(ast)); ts.forEachChild(child, visit) }
    visit(expression)
  }
  const caption = ts.isJsxElement(node.parent) ? node.parent.children.filter(ts.isJsxText).map(child=>child.text.trim()).filter(Boolean).join(' ').replace(/\s+/g,' ').slice(0,100) : ''
  return { caption, ariaLabel: attribute(node,'aria-label') ?? null, title:attribute(node,'title') ?? null, placeholder:attribute(node,'placeholder') ?? null, role:attribute(node,'role') ?? null, constraints:['required','readOnly','disabled','min','max','step','rows','maxLength','inputMode','autoComplete'].filter(name=>attribute(node,name)!==undefined), bindings, handlers:[...handlers] }
}
function controlsOf(file, source) {
  if (!file.endsWith('.tsx')) return []
  const ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const controls = []
  const visit = node => {
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const sourceTag = node.tagName.getText(ast)
      const tag = sourceTag.startsWith('motion.') ? sourceTag.slice(7) : sourceTag
      if (nativeTags.has(tag) || wrapperTags.has(tag) || /(?:Button|Input|Select|Switch|Modal|Dropdown|Picker)$/.test(tag)) {
        const type = attribute(node, 'type')
        const line = ast.getLineAndCharacterOfPosition(node.getStart(ast)).line + 1
        let purpose = 'Shared/licensed component call; verify rendered state and behavior.'
        let decision = 'wrapper in source; visual pending'
        if (nativeTags.has(tag)) {
          if (/\/components\/(motion|premium)\//.test(file) || /\/components\/ui\/Pressable\.tsx$/.test(file)) { purpose = 'Native host element inside a licensed primitive; required for browser semantics.'; decision = 'native kept: primitive implementation' }
          else if (tag === 'input' && ['file', 'hidden'].includes(type)) { purpose = type === 'file' ? 'Native file selection preserves the platform picker and upload contract.' : 'Native hidden field preserves browser form submission.'; decision = 'native kept: platform/form behavior' }
          else if (tag === 'select' && /SelectField\.tsx$/.test(file)) { purpose = 'Native successful form field, validation, ref and multiple/listbox fallback behind the licensed control.'; decision = 'native kept: native form adapter' }
          else if (tag === 'details' || tag === 'summary') { purpose = 'Native disclosure supplies keyboard and expanded semantics; visual craft remains reviewable.'; decision = 'native kept: disclosure semantics; visual pending' }
          else if (tag === 'a') { purpose = 'Native link preserves navigation, anchor, download or external action semantics.'; decision = 'native kept: link semantics; visual pending' }
          else if (tag === 'textarea' && reviewedPublicFiles.has(file)) { purpose = 'Reviewed onboarding biography field: preserve native multiline/rows/maxLength/change semantics with the shared themed ss-input styling; licensed single-line Input is not a multiline replacement.'; decision = 'native kept: reviewed multiline semantics; rendered pending' }
          else if (tag === 'textarea') { purpose = 'Native multiline entry semantics; shared visual/control adoption must be checked.'; decision = 'native multiline: visual review pending' }
          else { purpose = 'No keep decision inferred. Review this exact control for licensed replacement or a documented native exception.'; decision = 'native control pending review' }
        }
        const controlSha256 = hash(node.getText(ast))
        const fileReview = nativePurposeFiles.get(file)
        const review = fileReview?.sourceSha256 === hash(source) && !nativePurposeDependencies.get(file)?.length ? fileReview.controls.find(control=>control.controlSha256===controlSha256&&control.tag===tag&&control.type===(type??null)) : undefined
        if(review) {decision=review.decision;purpose=review.purpose}
        controls.push({ tag, sourceTag, type: type ?? null, line, name: attribute(node, 'name') ?? null, id: attribute(node, 'id') ?? null, controlSha256, evidence:controlEvidence(node,ast), decision, purpose, ...(review?{implementationStatus:review.implementationStatus,requiredSourceWork:review.requiredSourceWork??[],reviewEvidence:fileReview.evidence}:{}), sourceReview: review ? 'exact source and control hashes match the specific native-purpose review; visual pending' : reviewedPublicFiles.has(file) ? 'public scope native/control purpose reviewed; rendered evidence pending' : 'owning domain review pending' })
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(ast)
  return controls
}

const families = [
  ['native applications', /^(native-)/, null, 'The licensed native-app examples are outside this web cosmetic release. Do not introduce native features.'],
  ['catalog illustrations', /^illustration-/, null, 'Owner requires actual SlipSurge/player/team/league/book artwork. Do not replace those assets with catalog sample illustrations.'],
  ['crypto products', /^(crypto-|perps-|tokenomics-|token-presale|governance-|airdrop-)/, null, 'No corresponding crypto product is authorized. Do not add tokens, trading or financial data.'],
  ['employment', /^careers-/, null, 'No careers/hiring flow exists in the web source inventory.'],
  ['model controls', /^(model-picker|context-window|knowledge-ai|eval-results)/, null, 'Owner rejects model/version/effort implementation controls in customer UI. Do not add catalog model selectors.'],
  ['voice products', /^voice-/, /\/volt\//, 'Conditional visual reference only where an existing voice surface is present; no new voice capability.'],
  ['auth and onboarding', /^(auth-|onboarding-|step-form-|animated-step-form|questionnaire)/, /\/(auth|onboarding)\//, 'Adapt controls/stage motion to existing real providers, validation and draft behavior.'],
  ['pricing and checkout', /^(pricing|ai-pricing|checkout-|balance-card|receipt$|invoice)/, /\/(pricing|creators|marketplace|settings\/membership|settings\/.*billing)/, 'Use only actual existing plan/offer/wallet data and payment behavior; no new pricing or commerce mechanics.'],
  ['navigation', /^(navbar-|sidebar-|dialog-command|morphic-command)/, /\/(layout|marketing|research|dugout|the-paint|the-sideline)\//, 'Map navigation/command patterns to existing destinations; preserve current routes and access.'],
  ['social and notifications', /^(messenger|emoji-|notification-|profile-card|team-invite|invite-card|referral-|leaderboard$)/, /\/(chat|social|messages|notifications|profile|leaderboard|groups|community|creator)\//, 'Adapt to existing members, conversations, invitations and notifications without fabricated identities.'],
  ['files and media', /^(file-|image-gallery-|flip-card|folder-card|story-card|blog-|collab-doc)/, /\/(media|social|stories|blog|pages|chat|onboarding|profile)\//, 'Pattern applies only to actual existing media/content surfaces; do not revive retired navigation or invent content.'],
  ['settings and integrations', /^(settings-|api-keys|integration-|integrations-|mcp-connectors|cookie-consent)/, /\/(settings|admin|creator)\//, 'Adapt existing settings/connections. A catalog example does not authorize new integrations, keys, consent or tracking behavior.'],
  ['tables and comparisons', /^(data-table|responsive-data-table|before-after-|bar-comparison|feature-comparison|workflow-comparison|head-to-head-|tiled-comparison|spotlight-comparison|period-comparison)/, /\/(dugout|the-paint|the-sideline|the-public|nba|nfl|research|admin|creator|sports)\//, 'Use actual existing sports/admin table values, sorting and access; no synthetic comparison data.'],
  ['charts and measured summaries', /^(kpi-|stats-|stacked-bar|segmented-meter|sparkline|performance-report|team-performance|date-range-|mrr-|saas-kpis|revenue-|churn-|top-pages|traffic-|experiment-|realtime-|user-journeys|retention-|credit-|usage-)/, /\/(charts|research|dugout|the-paint|the-sideline|admin|creators|profile)\//, 'Conditional visual pattern for actual measured values only. Never copy sample KPIs, percentages or invented progress.'],
  ['recovery and empty states', /^(empty-state-|not-found-|status-)/, /\/(layout|ui)\/|\/(error|global-error|loading|not-found)\.tsx$/, 'Adapt existing loading/empty/error/retry paths with truthful status and actual brand art.'],
  ['overlays and controls', /^(animated-modal|animated-dropdown|animated-select|morphic-tooltip|morphic-card-modal|flip-card-modal|alternating-text|blur-highlight|progressive-blur|compact-card)/, /\/components\/|\.tsx$/, 'Use licensed interaction primitives while preserving existing events, keyboard, focus and forms.'],
  ['marketing and information', /^(hero-|features-|content-|footer-|faq-|cta-|about-|contact-|newsletter-|waitlist-|logo-cloud-|trust-|social-proof-|testimonials-|case-studies-|use-cases-|how-it-works-|product-tour|app-showcase|announcement-|roadmap-|changelog-|team-|bento-showcase|what-we-offer-|whats-new|knowledge-help-center|docs-article|legal-page)/, /\/marketing\/|\/(about|faq|support|terms|privacy|responsible-gambling|pricing|auth)\//, 'Adapt only to real SlipSurge content/artwork and existing actions. No invented testimonials, trust claims, customers or waitlist.'],
  ['search and identity backdrop', /^(search-results|studio-background)/, /\/(search|brand|layout|ui)\//, 'Conditional visual treatment around existing search/brand surfaces; preserve actual assets and useful controls, no decorative catalog data.'],
  ['agent workflows', /^(agent-|ai-|tool-approval|background-agents|research-sources|diff-review|prompt-library)/, /\/(volt|research|admin)\//, 'Conditional pattern for existing workflows only. Preserve sports cards and omit model/effort metadata and fictional agent runs.'],
  ['operations and workspaces', /^(audit-|approval-|kanban-|log-|saas-dashboard|finance-dashboard|store-dashboard|support-dashboard|team-capacity|goals-dashboard|delivery-|conversion-|deployments-|anomaly-|segment-|webhooks-|calendar-|appointment-|ecommerce-|trading-terminal)/, /\/(admin|creators|marketplace|events|workspace)\//, 'Conditional existing admin/business pattern only; do not add sample workspaces, jobs, payments or operational actions.'],
]
function familyOf(slug) { return families.find(([, match]) => match.test(slug)) ?? ['unmatched catalog entry', /.*/, null, 'No automatic relevance decision. Explicit product/source review is required before applying this pattern.'] }
const relativeFiles = (await walk(path.join(hub, 'src'))).filter(file => /\.(tsx?|css)$/.test(file))
const files = await Promise.all(relativeFiles.map(async absolute => {
  const file = slash(path.relative(hub, absolute))
  const source = await fs.readFile(absolute, 'utf8')
  const routeMatch = file.match(/^src\/app\/(.*?)(page|layout|loading|error|global-error|not-found|route)\.(tsx?|css)$/)
  const route = routeMatch ? '/' + routeMatch[1].split('/').filter(part => part && !/^\(.+\)$/.test(part)).join('/') : null
  const kind = /\/route\.tsx?$/.test(file) ? 'backend route: no cosmetic change' : /\.(css)$/.test(file) ? 'stylesheet: visual support' : routeMatch ? `route ${routeMatch[2]}` : file.startsWith('src/components/') && file.endsWith('.tsx') ? 'component' : 'support source: no cosmetic change inferred'
  const controls = controlsOf(file, source)
  return { file, route, kind, sha256: hash(source), controls, source }
}))
const uiFiles = files.filter(file => file.file.endsWith('.tsx') && !file.kind.startsWith('backend') || file.kind.startsWith('stylesheet'))
const relevance = registry.items.map(item => {
  const [family, , matcher, reason] = familyOf(item.name)
  const matched = matcher ? uiFiles.filter(file => matcher.test('/' + file.file)).map(file => file.file) : []
  const sourceReferences = uiFiles.filter(file => file.file.includes(item.name) || (file.source.includes('data-beui-block') && (file.source.includes(`'${item.name}'`) || file.source.includes(`"${item.name}"`)))).map(file => file.file)
  return { slug: item.name, title: item.title, type: item.type, family, relevance: matcher ? matched.length ? 'applicable pattern; existing source candidates' : 'conditional; no matching source candidate' : family === 'unmatched catalog entry' ? 'manual relevance review pending' : 'not applicable to authorized web release', reason, sourceReferences, candidateFiles: matched, implementationStatus: sourceReferences.length ? 'source reference present; rendered/behavior review pending' : matcher && matched.length ? 'implementation/review pending' : 'not applied', visualStatus: 'not certified by this inventory' }
})
const countBy = (values, pick) => values.reduce((result, value) => { const key = pick(value); result[key] = (result[key] ?? 0) + 1; return result }, {})
const allControls = files.flatMap(file => file.controls.map(control => ({ file: file.file, ...control })))
const nativePurposeCoverage = {matchedControls:allControls.filter(control=>control.reviewEvidence).length,unreviewedControls:allControls.filter(control=>['native control pending review','native multiline: visual review pending'].includes(control.decision)).length,sourceGaps:allControls.filter(control=>control.requiredSourceWork?.length).length,staleFiles:nativePurposeReview.files.filter(review=>files.some(file=>file.file===review.file&&file.sha256!==review.sourceSha256)||nativePurposeDependencies.get(review.file)?.length).map(file=>file.file),status:'Source purpose only. Exact source/control and referenced stylesheet/routing hashes must match. Kept native controls and private/retired exclusions still require applicable rendered/behavior evidence; source gaps remain explicit.'}
const plainFiles = files.map(file => ({ file: file.file, route: file.route, kind: file.kind, owner: ownerOf(file.file), sha256: file.sha256, controls: file.controls, catalogFamilies: [...new Set(relevance.filter(item => item.candidateFiles.includes(file.file)).map(item => item.family))], reviewStatus: /backend|support source/.test(file.kind) ? 'nonvisual behavior retained; excluded from cosmetic certification' : reviewedPublicFiles.has(file.file) ? 'public source/purpose reviewed; scoped checks passed; browser evidence pending' : 'implementation underway; owning domain/browser review pending' }))
const inventory = { generatedAt, scope: 'Every .ts, .tsx and .css file under hub/src. API/support files are tracked as nonvisual; mobile/desktop packages, test fixtures and dependencies are outside this web UI manifest.', method: 'TypeScript AST counts actual JSX controls, including conditional branches. Source candidates are relevance hints, not proof of implementation, access or visual completion.', sourceFiles: files.length, sourceKinds: countBy(files, file => file.kind), routeEntries: files.filter(file => file.route !== null).length, componentFiles: files.filter(file => file.kind === 'component').length, controls: allControls.length, controlTags: countBy(allControls, control => control.tag), decisions: countBy(allControls, control => control.decision), files: plainFiles }
const catalog = { generatedAt, registry: { name: registry.name, homepage: registry.homepage, entries: relevance.length }, status: 'Source inventory while implementation is underway. No visual pass or full-site certification is inferred.', decisions: countBy(relevance, item => item.relevance), families: countBy(relevance, item => item.family), entries: relevance }
inventory.nativePurposeCoverage = nativePurposeCoverage
const existingReviewCatalog = JSON.parse(await fs.readFile(path.join(hub,'review','catalog.json'),'utf8'))
const guestPages = new Set(['/','/about','/faq','/support','/terms','/privacy','/responsible-gambling','/pricing','/creators/apply'])
const routeCoverage = files.filter(file=>file.kind==='route page').map(file=>{
  const template=file.route || '/'
  const previous=existingReviewCatalog.find(item=>item.source===file.file)
  const ast=ts.createSourceFile(file.file,file.source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX)
  let jsx=false
  const visit=node=>{if(ts.isJsxElement(node)||ts.isJsxSelfClosingElement(node))jsx=true;ts.forEachChild(node,visit)}
  visit(ast)
  const redirectOnly=!jsx && /\bredirect\s*\(/.test(file.source)
  const redirect=configuredRedirect(template)
  const privateHarness=template.startsWith('/design-review')
  const role=template.startsWith('/admin')||template==='/settings/volt'?'admin':template==='/creators/studio'||template==='/creators/payouts'?'creator':guestPages.has(template)||template.startsWith('/auth/')||template.startsWith('/preview/')?'guest':'member'
  return{source:file.file,sourceSha256:file.sha256,template,href:previous?.href??template,role,kind:privateHarness?'private harness':redirect?'Legacy redirect only':redirectOnly?'redirect only':'page',...(redirect?{redirect}:{}),label:previous?.name??template,group:previous?.group??(template.startsWith('/admin')?'Administration':privateHarness?'Private review harness':'Platform'),inspectionOnly:['/design-review','/design-review/visual-audit','/design-review/full-audit'].includes(template),status:'Pending current BEUI browser review'}
})
if (args.includes('--routes-only')) {
  await fs.writeFile(path.join(hub,'review','beui-route-coverage-20261212.json'),JSON.stringify({generatedAt,status:'Current source coverage; no visual completion inferred',routes:routeCoverage},null,2)+'\n')
  process.stdout.write(JSON.stringify({routes:routeCoverage.length,inspectionOnly:routeCoverage.filter(route=>route.inspectionOnly).map(route=>route.template)})+'\n')
  process.exit(0)
}
if (args.includes('--audit-only')) {
  const pending = plainFiles.map(file => ({ file: file.file, sha256: file.sha256, owner: file.owner, controls: file.controls.filter(control => control.decision === 'native control pending review' || control.decision === 'native multiline: visual review pending' || !args.includes('--unreviewed-only') && control.requiredSourceWork?.length) })).filter(file => file.controls.length && (!args.includes('--root-only') || file.owner === 'root/shared/research or nonvisual support'))
  process.stdout.write(JSON.stringify({ generatedAt, files: pending.length, controls: pending.reduce((total,file)=>total+file.controls.length,0) }) + '\n')
  for (const file of pending) process.stdout.write(JSON.stringify(args.includes('--audit-evidence') ? {file:file.file,sha256:file.sha256,controls:file.controls.map(control=>({line:control.line,tag:control.tag,type:control.type,...control.evidence}))} : args.includes('--audit-summary') ? {file:file.file,sha256:file.sha256,types:countBy(file.controls,control=>control.tag+(control.type?':'+control.type:'')),lines:file.controls.map(control=>control.line)} : file) + '\n')
  process.exit(0)
}
const intro = `Generated ${generatedAt}. Source snapshot while implementation is underway. Counts are code coverage, not visual/behavior certification. Rerun after concurrent edits and attach real browser evidence separately.\n\n`
let catalogMd = '# Complete licensed BEUI relevance matrix\n\n' + intro + `All **${relevance.length}** registry entries are accounted for. Candidate files are exact current source paths in the JSON companion; a pattern match never authorizes a new feature or copying catalog sample data.\n\n| Exact catalog entry | Family | Relevance / implementation | Reason |\n| --- | --- | --- | --- |\n`
for (const item of relevance) catalogMd += `| ${escape(item.slug)} | ${escape(item.family)} | ${escape(item.relevance)}; ${escape(item.implementationStatus)} | ${escape(item.reason)} |\n`
let filesMd = '# Complete web route and component source inventory\n\n' + intro + `Scanned **${files.length}** source files, **${inventory.routeEntries}** route entries, **${inventory.componentFiles}** component files and **${allControls.length}** actual JSX controls. Every source hash, control line, native-keep purpose and mapped pattern family is in the JSON companion. API/support entries are retained and explicitly excluded from cosmetic certification.\n\n## Control coverage\n\n| Control | Occurrences |\n| --- | --- |\n`
for (const [tag, count] of Object.entries(inventory.controlTags).sort()) filesMd += `| ${tag} | ${count} |\n`
filesMd += '\n## Native decisions\n\n| Decision | Occurrences |\n| --- | --- |\n'
for (const [decision, count] of Object.entries(inventory.decisions).sort()) filesMd += `| ${escape(decision)} | ${count} |\n`
filesMd += `\nThe hash-bound native-purpose review currently matches **${nativePurposeCoverage.matchedControls}** exact control nodes. **${nativePurposeCoverage.unreviewedControls}** nodes still lack a matching purpose receipt; **${nativePurposeCoverage.sourceGaps}** reviewed nodes require explicit source work. ${nativePurposeCoverage.staleFiles.length} file receipts have changed source hashes and are not applied. See the native-purpose JSON/Markdown companions for individual reasons and exclusions. These source decisions do not certify rendered quality.\n`
filesMd += '\n## Every UI route and component\n\n| Source | Route / kind | Owner | Controls | Catalog pattern family | Status |\n| --- | --- | --- | --- | --- | --- |\n'
for (const file of plainFiles.filter(file => !/backend|support source/.test(file.kind))) filesMd += `| ${escape(file.file)} | ${escape(file.route ?? file.kind)} | ${escape(file.owner)} | ${file.controls.length} | ${escape(file.catalogFamilies.join(', ') || 'manual mapping pending')} | ${escape(file.reviewStatus)} |\n`
let nativeMd = '# Native-control purpose receipts\n\n' + intro + nativePurposeCoverage.status + `\n\nMatched exact source/control hashes: **${nativePurposeCoverage.matchedControls}**. Unreviewed current nodes: **${nativePurposeCoverage.unreviewedControls}**. Current source-work gaps: **${nativePurposeCoverage.sourceGaps}**. Stale file receipts: **${nativePurposeCoverage.staleFiles.length}**.\n\nNative calendar/time/color/range/check/radio behavior, multiline composition and compound search/ref contracts are intentional where individually documented. Translated chart/banner/drag hosts retain their existing transforms. Private QA controls and configured legacy redirects are separate exclusions. Ordinary action hosts require licensed adoption or an explicit source-backed purpose exception. The four final rail/quote-action exceptions retain referenced stylesheet hashes; changed CSS invalidates those receipts.\n\n| Current file | Source SHA-256 | Native reviewed decisions | Current source work |\n| --- | --- | --- | --- |\n`
for (const file of plainFiles.filter(file=>file.controls.some(control=>control.reviewEvidence||['native control pending review','native multiline: visual review pending'].includes(control.decision)))) {
  const controls=file.controls.filter(control=>control.reviewEvidence||['native control pending review','native multiline: visual review pending'].includes(control.decision))
  nativeMd += `| ${escape(file.file)} | ${file.sha256} | ${escape(Object.entries(countBy(controls,control=>control.decision)).map(([decision,count])=>`${count} × ${decision}`).join('; '))} | ${escape(controls.flatMap(control=>(control.requiredSourceWork??[]).map(work=>`L${control.line}: ${work}`)).join('; ') || 'Source purpose only; browser evidence pending')} |\n`
}
if(nativePurposeCoverage.staleFiles.length)nativeMd+='\nStale receipts are ignored for: '+nativePurposeCoverage.staleFiles.map(file=>'`'+file+'`').join(', ')+'. Re-review changed nodes before refreshing their receipts.\n'
await fs.mkdir(output, { recursive: true })
await Promise.all([
  fs.writeFile(path.join(output, 'beui-catalog-relevance-20261212.json'), JSON.stringify(catalog, null, 2) + '\n'),
  fs.writeFile(path.join(output, 'beui-catalog-relevance-20261212.md'), catalogMd),
  fs.writeFile(path.join(output, 'beui-source-inventory-20261212.json'), JSON.stringify(inventory, null, 2) + '\n'),
  fs.writeFile(path.join(output, 'beui-source-inventory-20261212.md'), filesMd),
  fs.writeFile(path.join(output, 'beui-native-purpose-review-20261212.md'), nativeMd),
  fs.writeFile(path.join(hub,'review','beui-route-coverage-20261212.json'),JSON.stringify({generatedAt,status:'Current source coverage; no visual completion inferred',routes:routeCoverage},null,2)+'\n'),
])
process.stdout.write(JSON.stringify({ catalogEntries: relevance.length, sourceFiles: inventory.sourceFiles, routeEntries: inventory.routeEntries, componentFiles: inventory.componentFiles, controls: inventory.controls, decisions: inventory.decisions, outputs: 'docs/design/beui-{catalog-relevance,source-inventory}-20261212.{json,md}' }, null, 2) + '\n')
