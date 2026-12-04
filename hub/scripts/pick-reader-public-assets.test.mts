import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import ts from 'typescript';
import { unstable_doesMiddlewareMatch } from 'next/experimental/testing/server';

const require = createRequire(import.meta.url);
const compiled = ts.transpileModule(readFileSync('src/proxy.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
}).outputText;
const exports: { config?: { matcher: string[] } } = {};
new Function('require', 'exports', compiled)((id: string) => id === 'next/server' ? require(id) : {}, exports);
const matches = (url: string) => unstable_doesMiddlewareMatch({ config: exports.config!, nextConfig: {}, url });

test('only generated local OCR worker, engine and language files skip the session proxy', () => {
  const files = ['worker.min.js', 'lang/eng.traineddata.gz', ...readdirSync('public/ocr/pick-reader-v1/core').map(file => 'core/' + file)];
  for (const file of files) assert.equal(matches('/ocr/pick-reader-v1/' + file), false, file);
  for (const path of ['/ocr/pick-reader-v2/worker.min.js', '/ocr/pick-reader-v1/other.js', '/ocr/pick-reader-v1/worker.min.js/private', '/api/composer/nba-games', '/api/ocr/test.png', '/players/test.png', '/settings', '/feed']) {
    assert.equal(matches(path), true, path);
  }
});
