import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { gzipSync } from 'node:zlib';

const scripts = fileURLToPath(new URL('./', import.meta.url));
const read = (path) => readFileSync(path, 'utf8');
function put(path, contents) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, typeof contents === 'string' ? contents : JSON.stringify(contents));
}

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'kannmu tools '));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const cli = join(root, 'scripts/tools/cli.mjs');
  mkdirSync(dirname(cli), { recursive: true });
  for (const item of ['cli.mjs', 'catalog.mjs', 'templates']) cpSync(join(scripts, item), join(dirname(cli), item), { recursive: true });
  cpSync(join(scripts, '../../docs/tools/shared'), join(root, 'docs/tools/shared'), { recursive: true });
  const catalog = join(root, 'docs/_data/tools.json');
  put(catalog, { groups: [{ id: 'data', name: '数据', en: 'Data', icon: 'chart', subgroups: [
    { id: 'general', name: '通用', en: 'General' }, { id: 'formats', name: '格式', en: 'Formats' },
  ] }], tools: [] });
  put(join(root, 'docs/_data/route_aliases.json'), []);
  put(join(root, 'docs/_routes.json'), { exclude: [] });
  const app = (id) => join(root, 'local/tools', id);
  const web = (id) => join(root, 'docs/tools', id);
  const run = (args, expected = 0) => {
    const result = spawnSync(process.execPath, [cli, ...args], { cwd: root, encoding: 'utf8' });
    assert.equal(result.status, expected, result.stderr || result.stdout);
    return result;
  };
  const metadata = (id, extra = {}) => put(join(app(id), 'tool.json'), {
    name: `${id} & <Example>`, group: 'data', subgroup: 'general', category: 'Test', description: 'Example tool',
    mark: id.slice(0, 2).toUpperCase(), tags: ['example'], access: 'Local',
    ...(existsSync(join(app(id), 'main.js')) ? {
      copy: { name: `${id} & <Example>`, description: 'Example tool', zh: { name: '工具示例', description: '示例说明' } },
      guide: { en: { intro: 'Try the example.', steps: ['Enter text.'] }, 'zh-CN': { intro: '试用示例。', steps: ['输入文本。'] } },
    } : {}), ...extra,
  });
  const publishCustom = (id, driver = 'prebuilt') => {
    put(join(app(id), 'build.json'), { driver, shell: 'custom' });
    return run(['publish', id]);
  };
  return { root, catalog, app, web, run, metadata, publishCustom };
}

test('scaffold and publish multiple native tools, keeping workspaces private', (t) => {
  const { root, catalog, app, web, run, metadata } = fixture(t);
  run(['new', 'bad-shelf', '--subgroup', 'missing'], 1);
  run(['new', 'text-count', 'json-format', '--group', 'data', '--subgroup', 'formats']);
  assert.equal(JSON.parse(read(join(app('json-format'), 'tool.json'))).subgroup, 'formats');
  run(['publish', '--all'], 1); // Incomplete drafts are not public.
  assert.equal(existsSync(web('text-count')), false);
  put(join(app('draft-only'), '_xiaohongshu', 'notes.md'), 'Do not publish this draft.');
  metadata('text-count', { legacy: ['/Old Text/dist/'] });
  metadata('json-format');
  put(join(app('text-count'), '.env.local'), 'PRIVATE_EXAMPLE=not-published');
  run(['publish', '--all']);
  for (const id of ['text-count', 'json-format']) {
    const english = read(join(web(id), 'index.html'));
    const chinese = read(join(web(id), 'zh/index.html'));
    assert.match(english, /lang: "en"/);
    assert.match(chinese, /lang: "zh-CN"/);
    for (const route of [english, chinese]) {
      assert.match(route, /layout: standalone-tool[\s\S]*tool_js: "\/tools\/shared\/boot\.js"/);
      assert.doesNotMatch(route, /<html|kt-header/);
    }
    assert.ok(existsSync(join(web(id), 'app.js')));
    assert.equal(existsSync(join(web(id), '.env.local')), false);
    assert.equal(existsSync(join(web(id), 'tool.json')), false);
  }
  assert.equal(JSON.parse(read(catalog)).tools.length, 2);
  const alias = join(root, 'docs/Old Text/dist/index.html');
  const page = read(alias);
  assert.match(page, /rel="canonical" href="https:\/\/kannmu\.top\/tools\/text-count\/"/);
  assert.match(page, /<noscript><meta http-equiv="refresh" content="0; url=\{\{ '\/tools\/text-count\/' \| relative_url \}\}"/);
  assert.doesNotMatch(page, /<script[^>]*\ssrc=/);
  const [, script] = page.match(/<script data-destination="[^"]+">([^<]+)<\/script>/);
  const redirects = [];
  runInNewContext(script, {
    document: { currentScript: { dataset: { destination: '/preview/tools/text-count/' } } },
    location: { search: '?lang=zh-CN&source=a%2Bb', hash: '#example', replace: (target) => redirects.push(target) },
  });
  assert.deepEqual(redirects, ['/preview/tools/text-count/?lang=zh-CN&source=a%2Bb#example']);
  const edge = join(root, 'docs/_redirects');
  const rules = read(edge);
  assert.deepEqual(rules.trimEnd().split('\n').slice(1), [
    '/Old%20Text/dist/ /tools/text-count/ 301',
    '/Old%20Text/dist /tools/text-count/ 301',
    '/Old%20Text/dist/index.html /tools/text-count/ 301',
  ]);
  put(alias, page.replace(/\n/g, '\r\n'));
  put(edge, rules.replace(/\n/g, '\r\n'));
  run(['check']);
  put(edge, rules.replace('301', '302'));
  assert.match(run(['check'], 1).stderr, /Outdated Cloudflare Pages redirects/);
  run(['redirects']);
  run(['check']);
});

test('route migrations generate edge and non-Cloudflare HTML redirects', t => {
  const { root, run } = fixture(t);
  put(join(root, 'docs/_data/route_aliases.json'), [
    { from: '/old/', to: '/new/', pages: { '': 'en', 'wfc/zh/': 'zh-CN', 'wfc/runner.html': null } },
  ]);
  const config = join(root, 'docs/_routes.json');
  assert.match(run(['redirects'], 1).stderr, /Exclude \/old\//);
  put(config, { exclude: ['/old', '/old/*'] });
  run(['redirects']);
  const edge = read(join(root, 'docs/_redirects'));
  assert.ok(edge.includes('/old/wfc/zh/index.html /new/wfc/zh/ 301'));
  assert.ok(edge.includes('/old/wfc/runner.html /new/wfc/runner.html 301'));
  assert.equal(existsSync(join(root, 'docs/legacy-routes/old_wfc_runner.html')), false);
  assert.ok(edge.endsWith('/old/* /new/:splat 301\n'));
  const page = join(root, 'docs/legacy-routes/old_wfc_zh.html');
  assert.match(read(page), /redirect_destination: \/new\/wfc\/zh\/\nlang: zh-CN\nsitemap: false/);
  run(['check']);
  put(page, read(page).replace('/new/', '/stale/'));
  assert.match(run(['check'], 1).stderr, /Outdated site redirect/);
});

test('offline native builds include both languages and invalidate the worker after module edits', t => {
  const { app, web, run, metadata } = fixture(t);
  run(['new', 'offline-test']);
  metadata('offline-test');
  put(join(app('offline-test'), 'build.json'), { driver: 'native', offline: true });
  for (const size of [192, 512]) put(join(app('offline-test'), `assets/install-${size}.png`), 'test');
  const module = join(app('offline-test'), 'assets/engine.mjs');
  put(module, 'export const version = 1;');
  run(['publish', 'offline-test']);
  const path = web('offline-test');
  const old = read(join(path, 'sw.js'));
  assert.ok(old.includes('./app/assets/engine.mjs'));
  for (const [lang, suffix] of [['en',''], ['zh-CN','zh/']]) {
    const manifest = suffix ? 'manifest.zh.webmanifest' : 'manifest.webmanifest';
    const html = read(join(path, suffix, 'index.html'));
    assert.ok(html.includes(manifest) && html.includes('tool_entry: "/tools/offline-test/app/app.js"'));
    const m = JSON.parse(read(join(path, manifest)));
    assert.equal(m.lang, lang); assert.equal(m.start_url, './' + suffix);
    assert.ok(m.icons.every(i => existsSync(join(path, i.src))));
  }
  put(module, 'export const version = 2;'); run(['publish', 'offline-test']);
  assert.notEqual(read(join(path, 'sw.js')), old);
  run(['check']);
});

test('publishing does not replace a localized app or discard either route', (t) => {
  const { app, web, run, metadata, publishCustom } = fixture(t);
  metadata('path-tool');
  put(join(app('path-tool'), 'dist/index.html'), '<html><head></head><body></body></html>');
  publishCustom('path-tool');
  const english = join(web('path-tool'), 'index.html');
  const chinese = join(web('path-tool'), 'zh/index.html');
  put(english, '---\nlayout: localized-app\nlang: en\n---\n');
  put(chinese, '---\nlayout: localized-app\nlang: zh-CN\n---\n');
  put(join(app('path-tool'), 'main.js'), 'export const mount = () => {};');
  assert.match(run(['publish', 'path-tool'], 1).stderr, /managed Jekyll shell: path-tool/);
  assert.match(read(english), /lang: en/);
  assert.match(read(chinese), /lang: zh-CN/);
  run(['check']);
});

test('an invalid staged build cannot overwrite a working release or publish drafts', (t) => {
  const { catalog, app, web, run, metadata } = fixture(t);
  run(['new', 'stable-tool', 'new-tool']);
  metadata('stable-tool');
  metadata('new-tool');
  run(['publish', 'stable-tool']);
  const original = read(join(web('stable-tool'), 'app.js'));
  put(join(app('stable-tool'), 'main.js'), 'export const mount = () => {};');
  put(join(app('new-tool'), 'assets', '.env'), 'EXAMPLE=private');
  assert.match(run(['publish', 'stable-tool', 'new-tool'], 1).stderr, /Non-public path/);
  assert.equal(read(join(web('stable-tool'), 'app.js')), original);
  assert.equal(existsSync(web('new-tool')), false);
  assert.equal(JSON.parse(read(catalog)).tools.length, 1);
});

test('local media survives a republish but cannot enter a new public build', (t) => {
  const { app, web, run, metadata } = fixture(t);
  run(['new', 'retained-media']);
  metadata('retained-media');
  run(['publish', 'retained-media']);
  const local = join(web('retained-media'), '_xiaohongshu', 'draft', 'README.md');
  put(local, 'unpublished notes');
  run(['check']);
  put(join(app('retained-media'), 'main.js'), 'export const mount = () => {};');
  run(['publish', 'retained-media']);
  assert.equal(read(local), 'unpublished notes');
  assert.match(read(join(web('retained-media'), 'app.js')), /mount =/);

  put(join(app('retained-media'), 'assets', '_xiaohongshu', 'draft.txt'), 'do not publish');
  assert.match(run(['publish', 'retained-media'], 1).stderr, /Non-public path/);
  assert.equal(read(local), 'unpublished notes');
  assert.equal(existsSync(join(web('retained-media'), 'assets', '_xiaohongshu')), false);
});

test('the tool README survives a republish and is accepted only at the installed tool root', (t) => {
  const { app, web, run, metadata } = fixture(t);
  run(['new', 'documented-tool']);
  metadata('documented-tool');
  const guide = join(web('documented-tool'), 'README.md');
  const notes = '# Maintenance\r\n\r\nBuild and verify the tool.\r\n';
  put(guide, notes);
  run(['publish', 'documented-tool']);
  assert.equal(read(guide), notes);
  run(['check']);

  put(join(app('documented-tool'), 'assets', 'README.md'), 'Build inputs cannot add maintenance guides.');
  assert.match(run(['publish', 'documented-tool'], 1).stderr, /Unsupported build asset/);
  assert.equal(read(guide), notes);
  put(join(web('documented-tool'), 'assets', 'README.md'), 'A nested guide is outside the exclusion.');
  assert.match(run(['check'], 1).stderr, /Unsupported build asset/);
});

test('allows gzip-compressed JSON snapshots without allowing other gzip archives', (t) => {
  const { app, web, run, metadata } = fixture(t);
  run(['new', 'snapshot-tool']);
  metadata('snapshot-tool');
  const folder = join(app('snapshot-tool'), 'assets');
  mkdirSync(folder, { recursive: true });
  const snapshot = gzipSync(JSON.stringify({ version: 1 }));
  writeFileSync(join(folder, 'snapshot.v1.json.gz'), snapshot);
  run(['publish', 'snapshot-tool']);
  assert.deepEqual(readFileSync(join(web('snapshot-tool'), 'assets', 'snapshot.v1.json.gz')), snapshot);
  run(['check']);
  writeFileSync(join(folder, 'source.tar.gz'), snapshot);
  assert.match(run(['publish', 'snapshot-tool'], 1).stderr, /Unsupported build asset/);
});

test('copies ONNX inference assets but rejects training checkpoint files', (t) => {
  const { app, web, run, metadata } = fixture(t);
  run(['new', 'model-tool']);
  metadata('model-tool');
  const assets = join(app('model-tool'), 'assets');
  mkdirSync(assets, { recursive: true });
  const bytes = Buffer.of(8, 9);
  writeFileSync(join(assets, 'model.onnx'), bytes);
  run(['publish', 'model-tool']);
  assert.deepEqual(readFileSync(join(web('model-tool'), 'assets', 'model.onnx')), bytes);
  run(['check']);
  writeFileSync(join(assets, 'training.pt'), bytes);
  assert.match(run(['publish', 'model-tool'], 1).stderr, /Unsupported build asset/);
});

test('protects unmanaged redirects and rejects traversal and duplicate routes', (t) => {
  const { root, app, run, metadata } = fixture(t);
  run(['new', '../escape'], 1);
  run(['new', 'first-tool', 'second-tool']);
  metadata('first-tool', { legacy: ['/OldTool/'] });
  metadata('second-tool', { legacy: ['/oldtool/'] });
  assert.match(run(['publish', '--all'], 1).stderr, /duplicate route/);
  put(join(root, 'docs/OldTool/index.html'), 'Existing page');
  assert.match(run(['publish', 'first-tool'], 1).stderr, /overwrite a page not managed/);
  assert.equal(read(join(root, 'docs/OldTool/index.html')), 'Existing page');
  assert.ok(existsSync(join(app('second-tool'), 'main.js')));
});

test('passes the isolated output path through an npm build, including spaces', (t) => {
  const { app, web, metadata, publishCustom } = fixture(t);
  metadata('npm-tool');
  put(join(app('npm-tool'), 'package.json'), { scripts: { build: 'node build.cjs' } });
  put(join(app('npm-tool'), 'build.cjs'), `
    const fs = require('node:fs');
    const path = require('node:path');
    const output = process.argv[process.argv.indexOf('--outDir') + 1];
    if (!path.isAbsolute(output) || process.env.VITE_BASE_PATH !== './') throw Error('Expected isolated output');
    fs.mkdirSync(output, { recursive: true });
    fs.writeFileSync(path.join(output, 'index.html'), '<html>\\r\\n<head></head>\\r\\n<body>Example</body></html>');
  `);
  publishCustom('npm-tool', 'vite');
  const published = read(join(web('npm-tool'), 'index.html'));
  assert.match(published, /kannmu\.top\/tools\/npm-tool\//);
  assert.doesNotMatch(published, /\r/);
});

test('uses the shared ad include instead of source Vite tags and preserves Jekyll editorial notes', (t) => {
  const { root, app, web, run, metadata, publishCustom } = fixture(t);
  metadata('notes-tool');
  put(join(app('notes-tool'), 'dist/index.html'), '<html><head><link rel="alternate" type="application/json" href="/api/catalog.json"><script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-123"></script></head><body><div id="app"></div></body></html>');
  put(join(root, 'docs/_includes/static-tools/notes-tool.html'), '<section><h1>Worked example</h1></section>');
  assert.match(run(['publish', 'notes-tool'], 1).stderr, /New tools use the shared native shell/);
  publishCustom('notes-tool');
  const page = read(join(web('notes-tool'), 'index.html'));
  assert.match(page, /^---\nlayout: null\npermalink: \/tools\/notes-tool\/\nsitemap: true/);
  assert.match(page, /\{% include ads\.html %\}\s*[\s\S]*<\/head>/);
  assert.doesNotMatch(page, /adsbygoogle\.js|google-adsense-account/);
  assert.match(page, /href="\{\{ site\.tool_catalog_path \| relative_url \}\}"/);
  assert.doesNotMatch(page, /\/api\/catalog\.json/);
  assert.match(page, /\{% include static-tools\/notes-tool\.html %\}/);
  assert.doesNotMatch(page, /ads: true|include ad-unit\.html/);
});

test('adds one shared ad include to custom tools with and without editorial notes', (t) => {
  const { root, app, web, run, metadata } = fixture(t);
  const oldScript = '<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-123"></script>';
  const oldMeta = '<meta name="google-adsense-account" content="ca-pub-123">';
  const html = `<html><head>${oldMeta}${oldScript}${oldScript}</head><body><div id="app"></div></body></html>`;
  for (const id of ['with-notes', 'without-notes']) {
    metadata(id, { ads: true });
    put(join(app(id), 'dist/index.html'), html);
    put(join(app(id), 'build.json'), { driver: 'prebuilt', shell: 'custom' });
  }
  put(join(root, 'docs/_includes/static-tools/with-notes.html'), '<section id="tool-notes">Worked example</section>');
  run(['publish', 'with-notes', 'without-notes']);

  const managed = read(join(web('with-notes'), 'index.html'));
  assert.equal(managed.match(/\{% include ads\.html %\}/g)?.length, 1);
  assert.match(managed, /\{% include ads\.html %\}[\s\S]*<\/head>/);
  assert.match(managed, /\{% include static-tools\/with-notes\.html %\}\s*<\/body>/);
  assert.doesNotMatch(managed, /ads: true|google-adsense-account|adsbygoogle\.js|ad-unit\.html|ads\.css/);

  const page = read(join(web('without-notes'), 'index.html'));
  assert.match(page, /^---\nlayout: null\npermalink: \/tools\/without-notes\/\nsitemap: true/);
  assert.equal(page.match(/\{% include ads\.html %\}/g)?.length, 1);
  assert.doesNotMatch(page, /ads: true|google-adsense-account|include ad-unit\.html|adsbygoogle\.js/);
});

test('publishes an optional header before the tool without duplicating the footer', (t) => {
  const { root, app, web, metadata, publishCustom } = fixture(t);
  metadata('with-header', { localized_urls: { 'zh-CN': '/tools/with-header/?lang=zh-CN' } });
  put(join(app('with-header'), 'dist/index.html'), '<html><head></head><body class="example"><div id="app"></div></body></html>');
  put(join(root, 'docs/_includes/static-tools/with-header-header.html'), '<details>Quick start</details>');
  publishCustom('with-header');
  const page = read(join(web('with-header'), 'index.html'));
  assert.match(page, /<body class="example">\s*\{% include static-tools\/with-header-header\.html %\}\s*<div id="app">/);
  assert.match(page, /\{% include tool-guide-assets\.html editorial=true %\}/);
  assert.doesNotMatch(page, /include static-tools\/with-header\.html/);
});

test('republishing a query-localized tool keeps the shared language script', (t) => {
  const { app, web, metadata, publishCustom } = fixture(t);
  metadata('bilingual-tool', { localized_urls: { 'zh-CN': '/tools/bilingual-tool/?lang=zh-CN' } });
  put(join(app('bilingual-tool'), 'dist/index.html'), '<html><head><title>Example</title></head><body>Example</body></html>');
  publishCustom('bilingual-tool');
  const page = read(join(web('bilingual-tool'), 'index.html'));
  assert.match(page, /^---\nlayout: null\npermalink: \/tools\/bilingual-tool\/\nsitemap: true\n---\n<html>/);
  assert.match(page, /<head>\s*\{% include site-locale.html query=true %\}/);
});

test('appends new releases and preserves visibility and order when republishing', (t) => {
  const { root, catalog, app, web, run, metadata } = fixture(t);
  run(['new', 'first-tool', 'second-tool', 'lab-tool']);
  metadata('first-tool');
  metadata('second-tool');
  metadata('lab-tool', { legacy: ['/Old Lab/'] });
  run(['publish', 'first-tool', 'second-tool', 'lab-tool']);
  const manifest = JSON.parse(read(catalog));
  const { group, subgroup, ...unlisted } = manifest.tools.pop();
  manifest.unlisted = [unlisted];
  put(catalog, manifest);
  put(join(app('lab-tool'), 'tool.json'), { description: 'New lab copy', copy: { ...unlisted.copy, description: 'New lab copy' } });
  run(['new', 'third-tool']);
  metadata('third-tool');
  metadata('first-tool', { description: 'New first tool copy' });
  run(['publish', '--all']);

  const published = JSON.parse(read(catalog));
  assert.deepEqual(published.tools.map(({ id }) => id), ['first-tool', 'second-tool', 'third-tool']);
  assert.deepEqual(published.unlisted.map(({ id, description }) => [id, description]), [['lab-tool', 'New lab copy']]);
  assert.match(read(join(web('lab-tool'), 'index.html')), /New lab copy/);
  assert.match(read(join(root, 'docs/Old Lab/index.html')), /href="\{\{ '\/tools\/lab-tool\/' \| relative_url \}\}"/);
  run(['check']);
  metadata('third-tool', { legacy: ['/Old Lab/'] });
  assert.match(run(['publish', 'third-tool'], 1).stderr, /duplicate route/);
});

test('check rejects a missing locale on a generated tool', (t) => {
  const { web, run, metadata } = fixture(t);
  run(['new', 'shared-tool']);
  metadata('shared-tool');
  run(['publish', 'shared-tool']);
  rmSync(join(web('shared-tool'), 'zh/index.html'));
  assert.match(run(['check'], 1).stderr, /Native tool lost its shared shell or locale route/);
});
