import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const script = fileURLToPath(new URL('./directory-dates.mjs', import.meta.url));
const output = 'src/data/site/tool_updates.json';
const day = number => `2025-01-${String(number).padStart(2, '0')}T01:02:03Z`;

function repo(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'directory-dates-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
  git('init', '-q', '-b', 'main');
  git('config', 'user.name', 'Tool Dates');
  git('config', 'user.email', 'fixture@example.test');
  git('config', 'commit.gpgsign', 'false');
  git('config', 'core.autocrlf', 'false');
  function write(path, data) {
    const target = join(cwd, path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, data);
  }
  function config(tools) {
    write('src/data/site/tools.json', JSON.stringify({ tools, unlisted: [{ id: 'unlisted' }] }));
  }
  function commit(date, ...args) {
    execFileSync('git', args, { cwd, env: { ...process.env, GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date } });
  }
  function save(date, paths) {
    for (const [path, data] of Object.entries(paths)) write(path, data);
    git('add', '.');
    commit(date, 'commit', '-qm', 'Fixture update');
  }
  function generate(...args) {
    execFileSync(process.execPath, [script, ...args], { cwd });
    return JSON.parse(readFileSync(join(cwd, output), 'utf8'));
  }
  return { git, write, config, commit, save, generate };
}

test('uses the real UTC dates for published tool paths, including localized routes and publisher-specific files', t => {
  const r = repo(t);
  const ids = ['radar-tool', 'other', 'with-layout', 'camera-prices', 'locale', 'example'];
  r.config(ids.map(id => ({ id,
    ...(id === 'locale' && { localized_urls: { 'zh-CN': '/zh/tools/locale/?lang=zh-CN' } }),
    ...(id === 'camera-prices' && { update_paths: ['src/data/site/camera_market.json'] }),
    ...(id === 'example' && { update_paths: ['src/render/tool-examples/odd-name.js'] }),
  })));
  r.save('2025-01-01T09:02:03+08:00', Object.fromEntries([...ids, 'unlisted'].map(id => [`public/tools/${id}/index.html`, 'start'])));
  r.save(day(2), {
    'src/data/site/ai_radar/radar-tool.json': '{"update":true}',
    'src/render/static-tools/other.js': 'edited copy',
    'src/data/site/camera_market.json': '{"update":true}',
    'src/render/shells/with-layout.js': 'changed template',
    'src/render/tool-examples/odd-name.js': 'worked example',
    'public/zh/tools/locale/index.html': 'localized copy',
  });
  r.save(day(3), { 'src/data/site/radar_tool_copy.yml': 'hello: world' });
  r.save(day(4), {
    'public/tools/radar-tool-extra/index.html': 'unrelated prefix',
    'public/tools/shared/directory.js': 'redesign',
    'docs/tools.html': 'directory page',
    'src/data/site/tool_editorial_en.yml': 'directory copy',
    'src/render/site-content/tools.js': 'new directory markup',
    'src/layouts/Tool.astro': 'shared layout',
    'public/tools/unlisted/index.html': 'edited but not listed',
  });
  assert.deepEqual(r.generate(), {
    'camera-prices': day(2), example: day(2), locale: day(2), other: day(2), 'radar-tool': day(3), 'with-layout': day(2),
  });
  r.git('add', output);
  r.commit(day(5), 'commit', '-qm', 'Regenerate dates only');
  r.generate();
  assert.equal(r.git('status', '--porcelain'), '');
});

test('stamps only staged changed snapshots; regenerating from the refresh commit does not churn', t => {
  const r = repo(t);
  r.config([{ id: 'alpha' }, { id: 'beta' }, { id: 'gamma' }]);
  r.save('2025-01-01T09:02:03+08:00', {
    'src/data/site/research/alpha.json': 'original',
    'src/data/site/beta.json': 'original',
    'public/tools/gamma/assets/has space.png': 'original',
  });
  r.write('src/data/site/research/alpha.json', 'verified');
  r.write('src/data/site/beta.json', 'unverified');
  r.git('add', 'src/data/site/research/alpha.json');
  r.git('rm', 'public/tools/gamma/assets/has space.png');
  assert.deepEqual(r.generate('--staged-at', day(3)), { alpha: day(3), beta: day(1), gamma: day(3) });
  r.git('add', output);
  r.commit(day(3), 'commit', '-qm', 'Refresh snapshots and dates');
  assert.deepEqual(r.generate(), { alpha: day(3), beta: day(1), gamma: day(3) });
  assert.equal(r.git('status', '--porcelain'), 'M src/data/site/beta.json');
});

test('maintenance READMEs do not advance public update dates', t => {
  const r = repo(t);
  r.config([{ id: 'alpha' }, { id: 'beta', update_paths: ['public/tools/alpha/'] }]);
  r.save(day(1), {
    'public/tools/alpha/index.html': 'published alpha',
    'public/tools/beta/index.html': 'published beta',
  });
  const guide = 'docs/tools/alpha/README.md';
  r.save(day(2), { [guide]: '# Maintenance' });
  r.write(guide, '# Revised maintenance');
  r.git('add', guide);
  assert.deepEqual(r.generate('--staged-at', day(3)), { alpha: day(1), beta: day(1) });
});

test('uses when content lands on the publication branch and ignores unchanged staged files', t => {
  const r = repo(t);
  r.config([{ id: 'alpha' }, { id: 'beta' }]);
  r.save(day(1), { 'public/tools/alpha/index.html': 'one', 'public/tools/beta/index.html': 'one' });
  r.git('switch', '-q', '-c', 'feature');
  r.save(day(2), { 'public/tools/alpha/index.html': 'two' });
  r.git('switch', '-q', 'main');
  r.commit(day(3), 'merge', '--no-ff', '-qm', 'Publish feature', 'feature');
  r.git('add', 'public/tools/beta/index.html');
  assert.deepEqual(r.generate('--staged-at', day(4)), { alpha: day(3), beta: day(1) });
});
