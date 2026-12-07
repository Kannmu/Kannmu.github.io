import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { gzipSync } from 'node:zlib';

const docs = new URL('../../../docs/', import.meta.url);
const base = new URL('tools/tactile-field/', docs);
const text = (relative, root = base) => readFileSync(new URL(relative, root), 'utf8');
const shell = () => text('_includes/static-tools/shells/tactile-field.html', docs);
const manifest = () => JSON.parse(text('info.json'));
const worker = () => text('tf-worker.js');

test('both locale routes publish the same seed and blueprint contract as the discovery registry', () => {
  const info = manifest();
  const query = JSON.parse(text('_data/tool_query.json', docs))['tactile-field'];
  assert.equal(info.schema_version, query.schema);
  assert.equal(info.published_at, query.date);
  assert.ok(!('generator_version' in info));
  assert.deepEqual(info.entry, { en: './', 'zh-CN': './zh/' });
  assert.deepEqual(info[query.rows].map(item => item.id), ['singular', 'deck', 'overlay']);
  assert.equal(info[query.rows].length, query.count);
  assert.equal(info.seed.prefix, 'X');
  assert.match(info.seed.example, /^#X-[0-9A-HJKMNP-TV-Z]{5,7}$/);
  assert.deepEqual(info.seed.acceptedLegacyPrefixes, ['M', 'L', 'G', 'K', 'P', 'S']);
  assert.match(info.published_at, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/);
  assert.match(text('index.html'), /layout: localized-app\r?\npermalink: \/tools\/tactile-field\/\r?\n[\s\S]+?lang: en\b/);
  assert.match(text('zh/index.html'), /layout: localized-app\r?\npermalink: \/tools\/tactile-field\/zh\/\r?\n[\s\S]+?lang: zh-CN\b/);
  for (const route of ['index.html', 'zh/index.html']) assert.match(text(route), /^no_ads: true$/m);
  const context = text('llms.txt');
  assert.ok(context.includes(info.seed.example) && context.includes(query.browser_actions[0]));
  assert.doesNotMatch(context, /generator version|six families/i);
});

test('worker and shell point to the same pinned runtime files; site assets fit the tool budget', () => {
  const source = worker(), html = shell();
  assert.match(source, /^const FINGERPRINT = "[a-f0-9]{16}";/m);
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
  // Count both shell responses conservatively here; a built-site check below the publisher
  // can additionally measure the fully expanded Jekyll navigation markup.
  const extra = ['index.html', 'zh/index.html', 'llms.txt', 'info.json'].reduce((sum, path) =>
    sum + gzipSync(readFileSync(new URL(path, base)), { level: 9 }).length, 2 * gzipSync(html).length);
  assert.ok(gzip + extra <= 185_000, `${gzip + extra} compressed tool bytes including both shells`);
  if (process.env.TACTILE_FIELD_BUILT_SITE) {
    const root = join(process.env.TACTILE_FIELD_BUILT_SITE, 'tools', 'tactile-field');
    const files = readdirSync(root, { recursive: true, withFileTypes: true }).filter(file => file.isFile());
    const bytes = files.reduce((total, file) => total + gzipSync(readFileSync(join(file.parentPath, file.name)), { level: 9 }).length, 0);
    assert.ok(bytes <= 185_000, `${bytes} bytes including rendered HTML in both languages`);
    console.info(`Complete built tool: ${files.length} responses, ${bytes} gzip bytes (both language routes)`);
  }
  const pinned = source.match(/webmcp\.mjs\?h=[a-f0-9]{12}/)?.[0];
  assert.ok(pinned && html.includes(pinned));
  assert.match(html, /data-webmcp-url=/);
  assert.match(text('webmcp.mjs'), /tactile_field_describe_seed/);
});

test('published WebMCP bridge exposes the compiler description and accepts all share prefixes', async (t) => {
  const { registerActions } = await import(new URL('webmcp.mjs', base));
  let tool;
  const prior = Object.getOwnPropertyDescriptor(globalThis, 'document');
  Object.defineProperty(globalThis, 'document', { configurable: true, value: { modelContext: {
    registerTool(definition) { tool = definition; },
  } } });
  t.after(() => prior ? Object.defineProperty(globalThis, 'document', prior) : delete globalThis.document);
  const blueprint = { paradigm: 'overlay', symmetry: 'mirror', boundary: 'box', nodes: ['wheel', 'bar'],
    laws: ['test-law'], transducers: ['test-transducer'], wlHash: 'feedcafe', hint: ['Turn the wheel.', '转动轮子。'] };
  const seeded = [];
  const registration = registerActions({
    parseToyCode: code => ['X', 'M', 'L', 'G', 'K', 'P', 'S'].includes(code[0].toUpperCase()) ? { code: code.toUpperCase() } : undefined,
    lookForToy: () => ({ material: 'wood', palette: { background: '#aeaabb' } }),
    describeMachine: seed => { seeded.push(seed.code); return blueprint; },
  });
  await registration.ready;
  try {
    assert.equal(tool.annotations.readOnlyHint, true);
    for (const prefix of ['X', ...manifest().seed.acceptedLegacyPrefixes]) {
      const code = `${prefix}-4K9P2`, result = await tool.execute({ code: code.toLowerCase() });
      assert.deepEqual(result, { code, family: prefix, material: 'wood', backgroundColor: '#aeaabb', ...blueprint });
      assert.equal(seeded.at(-1), code);
    }
    await assert.rejects(() => tool.execute({ code: 'Q-4K9P2' }), /share code/);
    await assert.rejects(() => tool.execute({ code: 'X-4K9P2', play: true }), /unexpected property/);
  } finally { registration.dispose(); }
});
