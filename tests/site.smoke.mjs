import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';

const routes = JSON.parse(readFileSync(new URL('../src/data/routes.json', import.meta.url), 'utf8'));
const dist = new URL('../dist/', import.meta.url);
const output = path => new URL(`.${path}`, dist);
const text = path => readFileSync(output(path), 'utf8');

before(() => {
  assert.ok(existsSync(dist), 'dist/ is missing; run npm run build or npm run check first.');
});

test('every registered Astro route emits a file at its public URL', () => {
  for (const [route, page] of Object.entries(routes)) {
    const file = route.endsWith('/') ? `${route}index.html` : route;
    assert.ok(statSync(output(file)).size > 0, file);
    if (route.endsWith('.json')) JSON.parse(text(file));
    if (page.layout && page.layout !== 'moved') assert.match(text(file), /<html\b/i, file);
  }
});

test('published game and tool bundles do not gate WebMCP on the legacy API', () => {
  for (const route of ['/tools/calcflow/', '/tools/genplant/', '/tools/pholo/', '/tools/umh-display/',
    '/games/kannmu-world/', '/games/t-sim/', '/games/tactile-field/']) {
    const script = /src="([^"]+\/assets\/index-(?:mcp-)?[\w-]+\.js)"/;
    const entry = text(`${route}index.html`).match(script)?.[1];
    assert.ok(entry?.startsWith(route), route);
    assert.equal(text(`${route}zh/index.html`).match(script)?.[1], entry);
    const bundle = text(entry);
    assert.match(bundle, /registerActions/, entry);
    assert.doesNotMatch(bundle, /\b(?:modelContext|toolManager)\b/, entry);
  }
});

test('story editions publish illustrations, accessible measurements and the reader module', () => {
  for (const route of ['/en/non-euclidean-dimension/', '/zh/2026/12/01/non-euclidean-dimension/']) {
    const page = text(`${route}index.html`);
    assert.equal((page.match(/data-comic-page=/g) ?? []).length, 7);
    assert.ok(page.includes('data-gauge-samples') && page.includes('/assets/stories/reader.mjs'));
    assert.ok(!page.includes('import Comic from'));
  }
});
