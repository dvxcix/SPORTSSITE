import assert from 'node:assert/strict'
import test from 'node:test'
import { navigationDestinations, navigationMatches, navigationShortcuts } from '../src/components/layout/navigationSearch.ts'
import { researchNavigationHref } from '../src/components/layout/researchNavigation.ts'

test('one search discovers every existing NBA/NFL tool by name without duplicate destinations', () => {
  assert.equal(new Set(navigationDestinations.map(item => item.href)).size, navigationDestinations.length)
  const tools = navigationDestinations.filter(item => item.sport === 'nba' || item.sport === 'nfl')
  assert.equal(tools.filter(item => item.sport === 'nba').length, 17)
  for (const tool of tools) assert.ok(navigationMatches(tool.label, { mlb: false, nfl: true }).some(item => item.href === tool.href), tool.label)
  assert.equal(navigationMatches('c', { mlb: true, nfl: true }).length, 0)
  assert.equal(navigationMatches('NBA', { mlb: false, nfl: true }, Infinity).length, 17)
  assert.ok(navigationMatches('Creator Studio', { mlb: false, nfl: false }).some(item => item.href === '/creators/studio'))
})

test('navigation search preserves league visibility and NBA upgrade boundaries', () => {
  assert.equal(navigationMatches('NFL', { mlb: false, nfl: false }).length, 0)
  assert.equal(navigationMatches('MLB', { mlb: false, nfl: true }).length, 0)
  const court = navigationMatches('The Court', { mlb: false, nfl: false }).find(item => item.href === '/the-paint')!
  assert.ok(court)
  assert.equal(researchNavigationHref(court.href, '/feed', new URLSearchParams(), false), '/pricing#plan-ultimate')
})

test('opening a searched tool retains the research game and mode without retaining an open player drawer', () => {
  const ladder = navigationMatches('NBA Ladders', { mlb: false, nfl: true }).find(item => item.href.includes('view=ladders'))!
  const href = researchNavigationHref(ladder.href, '/the-paint', new URLSearchParams('game=123&date=2026-12-11&mode=live&book=fanduel&player=456&panel=markets'), true)
  const result = new URL(href, 'https://www.slipsurge.com')
  assert.equal(result.searchParams.get('view'), 'ladders')
  for (const [key, value] of Object.entries({ game: '123', date: '2026-12-11', mode: 'live', book: 'fanduel' })) assert.equal(result.searchParams.get(key), value)
  assert.equal(result.searchParams.has('player'), false)
  assert.equal(result.searchParams.has('panel'), false)
})

test('quick access follows the active league and never offers unavailable boards', () => {
  const shortcuts = (path: string, nfl = true, nba = true) => navigationShortcuts(path, nfl, nba).map(item => item.href)
  assert.deepEqual(shortcuts('/the-sideline'), ['/the-sideline', '/the-sideline?view=odds-board', '/the-paint', '/the-paint?view=odds-board', '/picks', '/groups'])
  assert.deepEqual(shortcuts('/the-paint', false), ['/the-paint', '/the-paint?view=odds-board', '/picks', '/groups'])
  assert.deepEqual(shortcuts('/feed', true, false), ['/the-sideline', '/the-sideline?view=odds-board', '/picks', '/groups'])
  assert.deepEqual(shortcuts('/feed', false, false), ['/picks', '/groups'])
})
