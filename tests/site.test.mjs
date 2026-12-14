import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import {join} from 'node:path';
const routes = JSON.parse(readFileSync('src/data/routes.json'));
const text = path => readFileSync(join('dist',path),'utf8');

test('every registered Astro route emits a file at its public URL', () => {
  for (const [route, page] of Object.entries(routes)) {
    const file = route.endsWith('/') ? route+'index.html' : route;
    assert.ok(statSync(join('dist',file)).size > 0, file);
    if (route.endsWith('.json')) JSON.parse(text(file));
    if (page.layout && page.layout !== 'moved') assert.match(text(file), /<html\b/i, file);
  }
});

test('story editions publish illustrations, accessible measurements and the reader module', () => {
  for (const route of ['/en/non-euclidean-dimension/', '/zh/2026/12/01/non-euclidean-dimension/']) {
    const page = text(route+'index.html');
    assert.equal((page.match(/data-comic-page=/g) ?? []).length,7);
    assert.ok(page.includes('data-gauge-samples') && page.includes('/assets/stories/reader.mjs'));
    assert.ok(!page.includes('import Comic from'));
  }
});

test('catalog transitions are registered and shared by the site chrome', () => {
  const stylesheet = readFileSync('public/css/site-transitions.css', 'utf8');
  const chrome = readFileSync('src/render/site-chrome-assets.js', 'utf8');
  assert.match(stylesheet, /@view-transition\s*\{\s*navigation:\s*auto/);
  assert.match(stylesheet, /prefers-reduced-motion:\s*no-preference/);
  assert.match(chrome, /site-transitions\.css/);
});
