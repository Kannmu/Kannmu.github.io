import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { gzipSync } from 'node:zlib';

const docs = new URL('../../../public/', import.meta.url);
const base = new URL('games/tactile-field/', docs);
const text = (relative, root = base) => readFileSync(new URL(relative, root), 'utf8');
const shell = () => text('../src/render/static-games/shells/tactile-field.js', docs);
const manifest = () => JSON.parse(text('info.json'));
const worker = () => text('tf-worker.js');

test('both locale routes publish the same seed and engine contract as the discovery registry', () => {
  const info = manifest();
  const query = JSON.parse(text('../src/data/site/game_query.json', docs))['tactile-field'];
  assert.equal(info.schema_version, query.schema);
  assert.equal(info.published_at, query.date);
  assert.ok(!('generator_version' in info));
  assert.deepEqual(info.entry, { en: './', 'zh-CN': './zh/' });
  assert.equal(info.schema_version, 2);
  assert.equal(query.rows, 'engines');
  assert.deepEqual(info.engines.map(item => item.id), ['cascade', 'linkage', 'billiard', 'sculpture']);
  for (const item of info.engines) for (const locale of ['en', 'zh-CN']) assert.ok(item[locale]?.trim());
  assert.equal(info.engines.length, query.count);
  assert.equal(info.seed.prefix, 'V');
  assert.match(info.seed.example, /^#V-[0-9A-HJKMNP-TV-Z]{5,7}$/);
  assert.deepEqual(info.seed.acceptedLegacyPrefixes, ['X', 'M', 'L', 'G', 'K', 'P', 'S']);
  assert.match(info.published_at, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/);
  const routes = JSON.parse(text('../src/data/routes.json', docs));
  for (const [lang,suffix] of [['en',''],['zh-CN','zh/']]) {
    const page = routes['/games/tactile-field/'+suffix];
    assert.equal(page.layout,'localized-game'); assert.equal(page.lang,lang); assert.equal(page.no_ads,true);
  }
  const context = text('../dist/games/tactile-field/llms.txt',docs);
  assert.ok(context.includes(info.seed.example) && context.includes(query.browser_actions[0]));
  for (const { id } of info.engines) assert.ok(context.includes(`\`${id}\``), `missing engine ${id} in machine context`);
});

test('worker and shell point to the same pinned runtime files; site assets fit the game budget', () => {
  const source = worker(), html = shell();
  assert.match(source, /^const FINGERPRINT = "[a-f0-9]{16}";/m);
  assert.match(source, /^const SITE = true;/m);
  assert.match(source, /new URL\('zh\/', scope\)/);
  assert.match(source, /tactile-field:\$\{self\.registration\.scope\}/);
  const paths = JSON.parse(source.match(/^const ASSETS = (\[.*\]);$/m)[1]);
  const assetDir = readdirSync(new URL('assets/', base)).map(p => `assets/${p}`).sort();
  assert.deepEqual([...paths].sort(), assetDir);
  assert.deepEqual(paths.map(p => p.split('.').at(-1)).sort(), ['css', 'js']);
  assert.match(source, /const pinned = ASSETS\.map\([^\n]*cache: 'force-cache'/);
  for (const p of paths) assert.ok(html.includes(p), p);
  let gzip = 0;
  for (const p of [...paths, 'tf-worker.js', 'webmcp.mjs']) gzip += gzipSync(readFileSync(new URL(p, base)), { level: 9 }).length;
  assert.ok(gzip <= 140_000, `${gzip} compressed bytes`);
  const root = join(process.env.TACTILE_FIELD_BUILT_SITE || 'dist', 'games', 'tactile-field');
  const files = readdirSync(root, {recursive:true,withFileTypes:true}).filter(entry=>entry.isFile());
  const bytes = files.reduce((total,entry)=>total+gzipSync(readFileSync(join(entry.parentPath,entry.name)), {level:9}).length,0);
  assert.ok(bytes <= 160_000, `${bytes} bytes including rendered HTML in both languages`);
  const pinned = source.match(/webmcp\.mjs\?h=[a-f0-9]{12}/)?.[0];
  assert.ok(pinned && html.includes(pinned));
  assert.match(html, /data-webmcp-url=/);
  assert.match(text('webmcp.mjs'), /tactile_field_describe_seed/);
});

test('Game shell sprite includes the Tactile Field menu and close controls', () => {
  const sprite = text('games/shared/game-icons.svg', docs);
  for (const icon of ['menu', 'x', 'arrow-left-right', 'refresh-cw', 'bookmark', 'copy', 'check']) {
    assert.match(sprite, new RegExp(`<symbol id="${icon}"`), `missing shared Game icon ${icon}`);
  }
});
test('published WebMCP bridge exposes the compiler description and accepts all share prefixes', async (t) => {
  const { registerActions } = await import(new URL('webmcp.mjs', base));
  let tool;
  const prior = Object.getOwnPropertyDescriptor(globalThis, 'document');
  Object.defineProperty(globalThis, 'document', { configurable: true, value: { modelContext: {
    registerTool(definition) { tool = definition; },
  } } });
  t.after(() => prior ? Object.defineProperty(globalThis, 'document', prior) : delete globalThis.document);
  const canonical = { code: 'V-3DB1W' };
  const description = { engine: 'linkage', prototype: 'example', gesture: 'rotate',
    name: ['Test wheel', '测试转轮'], hint: ['Turn the wheel.', '转动轮子。'], axes: { shape: 0, form: 311, law: 1023 } };
  const inputs = [];
  const prefixes = ['V', ...manifest().seed.acceptedLegacyPrefixes];
  const registration = registerActions({
    // The browser probe covers the real decoder. A distinct canonical seed here
    // catches bridges that echo the input prefix or pass raw codes to the engine.
    parseToyCode(input) {
      inputs.push(input);
      return prefixes.some(prefix => `${prefix}-4K9P2` === input.toUpperCase()) ? canonical : undefined;
    },
    lookForToy(seed) { assert.equal(seed, canonical); return { material: 'wood', palette: { background: '#aeaabb' } }; },
    describeMachine(seed) { assert.equal(seed, canonical); return description; },
  });
  await registration.ready;
  try {
    assert.equal(tool.annotations.readOnlyHint, true);
    assert.deepEqual(tool.outputSchema.properties.engine.enum, manifest().engines.map(row => row.id));
    for (const prefix of prefixes) {
      const code = `${prefix}-4K9P2`.toLowerCase();
      const result = await tool.execute({ code });
      assert.deepEqual(result, { code: canonical.code, family: 'V', material: 'wood', backgroundColor: '#aeaabb', ...description });
      assert.equal(inputs.at(-1), code);
    }
    await assert.rejects(() => tool.execute({ code: 'Q-4K9P2' }), /share code/);
    await assert.rejects(() => tool.execute({ code: 'V-4K9P2', play: true }), /unexpected property/);
    description.axes.law = 1024;
    await assert.rejects(() => tool.execute({ code: 'V-4K9P2' }), /output\.axes\.law/);
  } finally { registration.dispose(); }
});
