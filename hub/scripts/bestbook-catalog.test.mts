import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
import { SPORTSBOOKS, canonicalSportsbook, sportsbookName } from '../src/lib/sportsbooks';
import { sportsbookSlipPalette } from '../src/lib/sportsbookSlip';
import { sportMatrixFactorLabel } from '../src/lib/sportMatrixPresentation';
import { PROFILE_SPORTSBOOKS } from '../src/lib/profileSportsbooks';
import { RESEARCH_BOOKS } from '../src/lib/researchPreferences';
import { NBA_MATRIX_BOOKS } from '../src/lib/nbaMatrix';
import { NFL_MATRIX_BOOKS } from '../src/lib/nflMatrix';

test('all user-facing catalogs use exactly the same stable sportsbook IDs', () => {
  const keys = SPORTSBOOKS.map((book) => book.key).sort();
  assert.deepEqual(PROFILE_SPORTSBOOKS.map((book) => book.key).sort(), keys);
  assert.deepEqual(RESEARCH_BOOKS.map((book) => book[0]).sort(), keys);
  assert.deepEqual([...NBA_MATRIX_BOOKS].sort(), keys);
  assert.deepEqual([...NFL_MATRIX_BOOKS].sort(), keys);
});

test('Circa identity works across provider, display and member preferences', () => {
  for (const alias of ['circa', 'Circa Sports', 'circa_sports']) {
    assert.equal(canonicalSportsbook(alias), 'circa');
    assert.equal(sportsbookName(alias), 'Circa Sports');
    assert.deepEqual(sportsbookSlipPalette(alias), ['#222222', '#555555']);
  }
  assert.ok(PROFILE_SPORTSBOOKS.some(book => book.key === 'circa'));
  assert.match(sportMatrixFactorLabel({ category: 'market', vendor: 'circa', propType: 'points' }), /Circa Sports/);
});
test('all catalog logos are local, exist, and SVG files contain no active content', async () => {
  for (const book of SPORTSBOOKS) {
    await access('public' + book.logo);
    if (book.logo.endsWith('.svg')) {
      const svg = await readFile('public' + book.logo, 'utf8');
      assert.doesNotMatch(
        svg,
        /<script|<foreignObject|onload=|onerror=|javascript:|<image[^>]+https?:/i,
        book.key,
      );
    }
  }
});
test('streamed books stay inside existing research workspaces with no extra markets page', async () => {
  for (const file of [
    'src/components/layout/navigationConfig.ts',
    'src/components/layout/Sidebar.tsx',
    'src/app/the-paint/PaintBoardClient.tsx',
    'src/app/the-sideline/SidelineBoardClient.tsx',
  ]) {
    assert.doesNotMatch(
      await readFile(file, 'utf8'),
      /href[:=]\s*['"]\/markets/,
    );
  }
  const page = await readFile('src/app/markets/page.tsx', 'utf8');
  assert.match(page, /redirect\(/);
  assert.doesNotMatch(page, /MarketsClient/);
  const projection = await readFile('src/lib/bestbookProjection.ts', 'utf8');
  for (const field of ['observedAt', 'changedAt', 'firstObservedAt', 'bookAt'])
    assert.ok(projection.includes(field), field);
});
