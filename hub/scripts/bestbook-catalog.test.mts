import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
import { SPORTSBOOKS } from '../src/lib/sportsbooks';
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
test('market navigation and phone layout expose history and all price/time fields without hidden tools', async () => {
  const source = await readFile('src/app/markets/MarketsClient.tsx', 'utf8'),
    css = await readFile('src/app/markets/markets.module.css', 'utf8');
  for (const label of [
    'Sportsbook',
    'Market',
    'Period',
    'Quote times',
    'History',
    'Book timestamp',
    'source first seen',
    'Previous',
    'Next',
    'Date',
  ])
    assert.ok(source.includes(label), label);
  assert.match(css, /@media\(max-width:600px\)/);
  assert.match(css, /min-height:44px/);
  assert.match(css, /focus-visible/);
  assert.match(css, /prefers-reduced-motion/);
});
