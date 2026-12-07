import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { gzipSync } from 'node:zlib';

const docs = new URL('../../../docs/', import.meta.url);
const base = new URL('tools/tactile-field/', docs);
const text = (relative, root = base) => readFileSync(new URL(relative, root), 'utf8');
const shell = () => text('_includes/static-tools/shells/tactile-field.html', docs);
const manifest = () => JSON.parse(text('info.json'));
const worker = () => text('tf-worker.js');

test('Tactile Field ships two matching localized-app routes and a versioned public manifest', () => {
  const info = manifest();
  assert.equal(info.schema_version, 1);
  assert.equal(info.generator_version, 3);
  assert.deepEqual(info.entry, { en: './', 'zh-CN': './zh/' });
  assert.deepEqual(info.families.map(f => f.id), ['M', 'L', 'G', 'K', 'P', 'S']);
  for (const f of info.families) assert.match(f.seed, new RegExp(`^${f.id}-[0-9A-HJKMNP-TV-Z]{5,7}$`));
  assert.match(info.published_at, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/);
  assert.match(text('index.html'), /layout: localized-app\r?\npermalink: \/tools\/tactile-field\/\r?\n[\s\S]+?lang: en\b/);
  assert.match(text('zh/index.html'), /layout: localized-app\r?\npermalink: \/tools\/tactile-field\/zh\/\r?\n[\s\S]+?lang: zh-CN\b/);
  for (const route of ['index.html', 'zh/index.html']) assert.match(text(route), /^no_ads: true$/m);
  assert.match(text('llms.txt'), /Generator version: 3\b/);
});

test('worker and shell point to the same pinned runtime files; site assets fit the tool budget', () => {
  const source = worker(), html = shell();
  assert.match(source, /^const VERSION = "[a-f0-9]{16}";/m);
  assert.match(source, /^const SITE = true;/m);
  assert.match(source, /new URL\('zh\/', scope\)/);
  assert.match(source, /tactile-field:\$\{self\.registration\.scope\}/);
  const paths = JSON.parse(source.match(/^const ASSETS = (\[.*\]);$/m)[1]);
  const assetDir = readdirSync(new URL('assets/', base)).map(p => `assets/${p}`).sort();
  assert.deepEqual([...paths].sort(), assetDir);
  assert.deepEqual(paths.map(p => p.split('.').at(-1)).sort(), ['css', 'js']);
  for (const p of paths) assert.ok(html.includes(p), p);
  let gzip = 0;
  for (const p of [...paths, 'tf-worker.js', 'webmcp.mjs']) gzip += gzipSync(readFileSync(new URL(p, base)), { level: 9 }).length;
  assert.ok(gzip <= 140_000, `${gzip} compressed bytes`);
  assert.match(source, /webmcp\.mjs\?v=[a-f0-9]{12}/);
  assert.match(html, /data-webmcp-url=/);
  assert.match(text('webmcp.mjs'), /tactile_field_describe_seed/);
});
