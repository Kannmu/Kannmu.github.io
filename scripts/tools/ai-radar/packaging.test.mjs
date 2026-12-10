import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { validateConfig, validateSnapshot } from './core.mjs';
import { collectors, firstPyPiUpload, latestNpmRelease, latestPyPiRelease, parseWheelFilename, wheelCoverage } from './packaging.mjs';

const utc = '2026-11-26T07:10:35.780Z';
const file = (filename, metadata = {}) => ({ filename, 'upload-time': utc, ...metadata });

function npm(name, versions, time) {
  return { name, versions, time, 'dist-tags': { latest: '1.9.0', next: '2.0.0-rc.1' } };
}

test('npm matches active stable SemVer manifests to their own publish timestamps', () => {
  const metadata = npm('@example/sdk', {
    '1.9.0': {},
    '1.10.0': {},
    '1.11.0': { deprecated: 'Withdrawn' },
    '2.0.0-rc.1': {},
  }, {
    '1.9.0': '2026-11-27T07:10:35Z',
    '1.10.0': utc,
    '1.11.0': utc,
    '2.0.0-rc.1': utc,
    '9.0.0': utc, // No longer in versions.
    modified: '2026-11-29T00:00:00Z',
  });
  const release = latestNpmRelease(metadata, '@example/sdk');
  assert.equal(release.version, '1.10.0');
  assert.equal(release.published.iso, utc);
  assert.throws(() => latestNpmRelease({ ...metadata, time: { ...metadata.time, unpublished: {} } }, '@example/sdk'), /unpublished package/);
  assert.throws(() => latestNpmRelease({ ...metadata, time: { modified: utc } }, '@example/sdk'), /Missing or invalid UTC/);
  assert.throws(() => latestNpmRelease({ ...metadata, time: { '1.10.0': '2026-02-30T01:30:00Z' } }, '@example/sdk'), /Invalid UTC/);
});

test('PyPI sorts stable epochs and post releases and does not backfill missing wheels', () => {
  const release = latestPyPiRelease({ name: 'Demo.Lib', files: [
    file('demo_lib-9.0-py3-none-any.whl'),
    file('demo_lib-1!1.9-py3-none-any.whl'),
    file('demo_lib-1!1.10-py3-none-any.whl'),
    file('demo-lib-1!1.10.post1.tar.gz'),
    file('demo_lib-1!1.10.post1-cp313-abi3-win_arm64.whl', { yanked: 'broken wheel' }),
    file('demo_lib-1!1.10.post2-py3-none-any.whl', { yanked: true }),
    file('demo_lib-1!2.0a1-py3-none-any.whl'),
    file('demo_lib-1!2.0b1-py3-none-any.whl'),
    file('demo_lib-1!2.0rc1-py3-none-any.whl'),
    file('demo_lib-1!2.0.dev1-py3-none-any.whl'),
  ] }, 'demo-lib');
  assert.equal(release.version, '1!1.10.post1');
  assert.deepEqual(release.files.map(({ filename }) => filename), ['demo-lib-1!1.10.post1.tar.gz']);
  const { cells } = wheelCoverage(release.files);
  assert.equal(cells.source_dist, 'Source only');
  assert.equal(cells.windows_arm64, 'No wheel');
  assert.equal(cells.universal, 'None');
  assert.equal(cells.python_abi, null);
});

test('PyPI uses the earliest remaining file and preserves sub-millisecond precision', () => {
  const release = latestPyPiRelease({ name: 'demo', files: [
    file('demo-2.0-py3-none-any.whl', { 'upload-time': '2026-11-26T07:10:35.780002Z' }),
    file('demo-2.0.zip', { 'upload-time': '2026-11-26T07:10:35.780001Z' }),
    file('demo-2.0.tar.gz', { 'upload-time': '2026-11-26T07:10:34Z', yanked: true }),
    file('demo-90.0+nightly-py3-none-any.whl'),
  ] }, 'demo');
  assert.equal(firstPyPiUpload(release, 'demo').iso, '2026-11-26T07:10:35.780001Z');
  assert.throws(() => firstPyPiUpload({ ...release, files: [file('demo-2.0.zip', { 'upload-time': undefined })] }, 'demo'), /Missing or invalid UTC/);
  assert.throws(() => latestPyPiRelease({ name: 'demo', files: [file('demo-2.0.zip', { yanked: true })] }, 'demo'), /No unyanked stable/);
});

test('wheel parser expands compressed tags and keeps platform, ABI and Python constraints distinct', () => {
  assert.deepEqual(parseWheelFilename('Demo.Lib-1.0-2_build-py2.py3-none-macosx_10_9_universal2.whl'), {
    project: 'demo-lib', version: '1.0', python: ['py2', 'py3'], abi: ['none'], platforms: ['macosx_10_9_universal2'],
  });
  assert.equal(parseWheelFilename('demo-1.0.tar.gz'), null);
  assert.equal(parseWheelFilename('demo-1.0-invalid_build-py3-none-any.whl'), null);
  const release = latestPyPiRelease({ name: 'demo', files: [
    file('demo-1.0-cp38-abi3-manylinux2014_x86_64.musllinux_1_2_aarch64.whl', { 'requires-python': '>=3.11' }),
    file('demo-1.0-cp313-cp313t-win_arm64.whl', { 'requires-python': '>=3.11' }),
    file('demo-1.0-py3-none-macosx_10_9_universal2.whl', { 'requires-python': '>=3.11' }),
    file('demo-1.0-py3-none-win32.whl', { 'requires-python': '>=3.12' }),
    file('demo-1.0-py3-none-win_amd64.whl', { yanked: true }),
  ] }, 'demo');
  const { anyPlatform, cells } = wheelCoverage(release.files);
  assert.equal(anyPlatform, false);
  assert.equal(cells.linux_x64, 'Platform wheel');
  assert.equal(cells.linux_arm64, 'Platform wheel');
  assert.equal(cells.linux_tags, 'manylinux2014_x86_64, musllinux_1_2_aarch64');
  assert.equal(cells.windows_x64, 'No wheel');
  assert.equal(cells.windows_arm64, 'Platform wheel');
  assert.equal(cells.mac_arm64, 'Platform wheel');
  assert.equal(cells.mac_intel, 'Platform wheel');
  assert.equal(cells.universal, 'macOS universal2');
  assert.equal(cells.python_abi, 'cp313-cp313t, cp38-abi3, py3-none');
  assert.equal(cells.requires_python, '>=3.11; >=3.12');
  assert.equal(cells.source_dist, 'Not listed');
});

test('any-platform tags supplement native tags without becoming native coverage', () => {
  const release = latestPyPiRelease({ name: 'demo', files: [
    file('demo-1.0-cp313-abi3-macosx_10_9_universal.whl'),
    file('demo-1.0-py3-none-any.whl'),
    file('demo-1.0.tar.gz'),
  ] }, 'demo');
  const { anyPlatform, cells } = wheelCoverage(release.files);
  assert.equal(anyPlatform, true);
  assert.equal(cells.mac_intel, 'Platform wheel');
  assert.equal(cells.mac_arm64, 'Any-platform wheel only');
  assert.equal(cells.windows_arm64, 'Any-platform wheel only');
  assert.equal(cells.universal, 'Any platform');
  assert.equal(cells.source_dist, 'Available');
});

async function getJson(url, { headers }) {
  const { hostname, pathname } = new URL(url);
  if (hostname === 'registry.npmjs.org') {
    assert.equal(headers.Accept, 'application/json');
    return npm(decodeURIComponent(pathname.slice(1)), { '1.10.1': {} }, { '1.10.1': utc });
  }
  assert.equal(hostname, 'pypi.org');
  assert.equal(headers.Accept, 'application/vnd.pypi.simple.v1+json');
  const [, segment, name] = pathname.split('/');
  assert.equal(segment, 'simple');
  const stem = name.replaceAll('-', '_');
  const uploads = {
    openai: '2026-11-26T07:10:35.779999Z',
    replicate: '2026-11-27T07:10:35.780Z',
  };
  return { name, files: [file(`${stem}-2.0-py3-none-any.whl`, { 'upload-time': uploads[name] ?? utc })] };
}

for (const [id, collect] of Object.entries(collectors)) {
  test(`${id} returns a valid snapshot and propagates upstream errors`, async () => {
    const config = JSON.parse(await readFile(new URL(`../../../src/data/site/ai_radar_tools/${id}.json`, import.meta.url), 'utf8'));
    validateConfig(config, id, [id, ...config.related]);
    const now = new Date('2026-11-29T00:00:00Z');
    const payload = await collect({ getJson, now });
    validateSnapshot({ schema_version: 1, tool_id: id, updated_at: now.toISOString(), ...payload }, config);
    await assert.rejects(collect({ getJson: async () => { throw new Error('test upstream offline'); }, now }), /test upstream offline/);
    if (id === 'ai-sdk-release-gap') {
      assert.equal(payload.rows.length, 11);
      assert.deepEqual(payload.rows.slice(0, 2).map(({ id, cells }) => [id, cells.leading]), [['replicate', 'Python'], ['openai', 'JavaScript']]);
      assert.ok(payload.rows[1].cells.gap_days > 0);
      assert.equal(payload.rows[2].cells.leading, 'Same time');
    } else {
      assert.equal(payload.rows.length, 17);
      assert.ok(payload.chart.every(({ value }) => value === 0));
      assert.equal(payload.metrics.find(({ key }) => key === 'any_wheels').value, 17);
    }
  });
}
