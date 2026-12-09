import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkEntries, findEntries } from './reuse.mjs';

const entries = JSON.parse(readFileSync(new URL('./catalog.json', import.meta.url), 'utf8'));
const cli = fileURLToPath(new URL('./reuse.mjs', import.meta.url));
const ids = (items) => items.map(({ id }) => id);

test('current catalog documents every managed shared source and resolves its references', () => {
  assert.deepEqual(checkEntries(entries), []);
});

test('validator rejects duplicate ids and sources, unsafe or stale paths, and missed registrations', () => {
  const invalid = structuredClone(entries);
  const themes = invalid.find(({ id }) => id === 'site-theme');
  const tools = invalid.find(({ id }) => id === 'tool-ui');
  const coreStyle = 'docs/tools/shared/tool.css';
  tools.source = tools.source.filter((path) => path !== coreStyle);
  themes.examples.push('docs/../README.md', 'docs/no-such-file.mjs');
  invalid.push(structuredClone(themes));
  const messages = checkEntries(invalid).join('\n');
  assert.match(messages, /site-theme: duplicate id/);
  assert.match(messages, /site-theme: docs\/css\/site-palette\.css is already owned by site-theme/);
  assert.match(messages, /invalid repository path in examples: docs\/\.\.\/README\.md/);
  assert.match(messages, /examples file not found: docs\/no-such-file\.mjs/);
  assert.ok(messages.includes(`Register shared source: ${coreStyle}.`));
});

test('catalog references require the exact case of every path segment', () => {
  const invalid = structuredClone(entries);
  const layout = invalid.find(({ id }) => id === 'site-layout');
  const wrongFolder = 'docs/_includes/Site-Content/about.html';
  const wrongFile = 'docs/_includes/site-content/About.html';
  layout.examples.push(wrongFolder, wrongFile);
  assert.deepEqual(checkEntries(invalid), [
    `site-layout: examples file not found: ${wrongFolder}.`,
    `site-layout: examples file not found: ${wrongFile}.`,
  ]);
});

test('find supports bilingual AND terms, case/width normalization, file names and no match', () => {
  assert.deepEqual(ids(findEntries(entries, 'ＣＬＩＰＢＯＡＲＤ  手动复制')), ['copy-feedback']);
  assert.deepEqual(ids(findEntries(entries, 'directory-search.mjs normalize')), ['directory-search']);
  assert.deepEqual(findEntries(entries, 'triceratops-intercom'), []);
});

test('CLI returns structured lookups, useful no-match semantics and nonzero on invalid usage', () => {
  const run = (...args) => spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8' });
  const found = run('find', 'WebMCP', '--json');
  assert.equal(found.status, 0, found.stderr);
  assert.ok(ids(JSON.parse(found.stdout)).includes('webmcp'));
  assert.deepEqual(JSON.parse(run('find', 'triceratops-intercom', '--json').stdout), []);
  const shown = run('show', 'tool-ui', '--json');
  assert.equal(JSON.parse(shown.stdout).id, 'tool-ui');
  assert.equal(run('show', 'no-such-id').status, 1);
  assert.equal(run('find').status, 2);
});
