import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { access, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import test from 'node:test';
import { areaRGB } from '../../../docs/tools/kannmu-culling/area-rgb.mjs';
import { compareScores, rankPhotos, rankingCSV } from '../../../docs/tools/kannmu-culling/rank.mjs';
import { registerCulling } from '../../../docs/tools/kannmu-culling/webmcp.mjs';

const app = new URL('../../../docs/tools/kannmu-culling/', import.meta.url);
const featureModule = new URL('../../../docs/tools/shared/composition-features.mjs', import.meta.url);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');

test('box downsampling integrates fractional source pixels and rounds ties to even', () => {
  const image = values => Uint8ClampedArray.from(values.flatMap(value => [value, value, value, 255]));
  const resample = areaRGB(2);
  assert.deepEqual([...resample(image([0, 60, 120, 120, 180, 240]), 3, 2)], [20, 20, 20, 100, 100, 100, 140, 140, 140, 220, 220, 220]);
  assert.deepEqual([...areaRGB(1)(image([4, 5]), 2, 1)], [4, 4, 4]);
  assert.ok(resample(image([5]), 1, 1).every(value => value === 5));
});

function fixture(hidden = 0) {
  const features = 501;
  const floats = features * 2 + (hidden ? hidden * (features + 2) : features) + 1;
  const bytes = Buffer.alloc(10 + 4 * floats);
  bytes.write('KCU1');
  bytes.writeUInt16LE(40, 4);
  bytes.writeUInt16LE(features, 6);
  bytes.writeUInt16LE(hidden, 8);
  for (let i = features; i < 2 * features; i++) bytes.writeFloatLE(1, 10 + 4 * i);
  bytes.writeFloatLE(1, 10 + 4 * (2 * features));
  if (hidden) bytes.writeFloatLE(1, 10 + 4 * (floats - 2));
  return bytes;
}

function manifest(binary, hidden) {
  const sha256 = sha(binary);
  return { schema: 1, version: 'test-fixture', viewSide: 40, features: 501, hidden, bytes: binary.length,
    sha256, artifact: `culling-${sha256.slice(0, 12)}.bin`, calibration: { slope: 1, intercept: 0 } };
}

function inject(t, meta, binary) {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push(url.href);
    assert.equal(options.credentials, 'omit');
    assert.equal(options.mode, 'same-origin');
    assert.equal(options.redirect, 'error');
    return url.pathname.endsWith('/model.json') ? Response.json(meta) : new Response(binary);
  });
  return calls;
}

async function isolatedModel(id) { return import(new URL(`model.mjs?${id}`, app)); }

for (const hidden of [0, 1]) test(`loads ${hidden ? 'ReLU' : 'linear'} KCU1 model and preserves score order`, async t => {
  const binary = fixture(hidden);
  const calls = inject(t, manifest(binary, hidden), binary);
  const { loadScorer } = await isolatedModel(hidden);
  const [a, b] = await Promise.all([loadScorer(), loadScorer()]);
  assert.equal(a, b);
  assert.equal(calls.length, 2);
  const black = a.scoreView(new Uint8Array(4_800), 1);
  const white = a.scoreView(new Uint8ClampedArray(4_800).fill(255), 1);
  assert.equal(black.score, 50);
  assert.ok(white.score > 70 && white.score < 80);
  assert.throws(() => a.scoreView(new Uint8Array(4), 1), TypeError);
  assert.throws(() => a.scoreView(new Uint8Array(4_800), -1), TypeError);
});

test('invalid manifest, artifact digest and float values cannot produce scores and retry is supported', async t => {
  const binary = fixture(0), meta = manifest(binary, 0);
  const { loadScorer } = await isolatedModel('failure');
  let calls = inject(t, { ...meta, artifact: '../bad.bin' }, binary);
  await assert.rejects(loadScorer(), /manifest/);
  assert.equal(calls.length, 1);
  t.mock.restoreAll();
  const corrupt = Buffer.from(binary);
  corrupt[19] ^= 1;
  inject(t, meta, corrupt);
  await assert.rejects(loadScorer(), /fingerprint/);
  t.mock.restoreAll();
  const nan = Buffer.from(binary);
  nan.writeFloatLE(NaN, 10);
  inject(t, manifest(nan, 0), nan);
  await assert.rejects(loadScorer(), /weights/);
  t.mock.restoreAll();
  calls = inject(t, meta, binary);
  assert.equal((await loadScorer()).version, 'test-fixture');
  assert.equal(calls.length, 2);
});

function workerDouble(t) {
  const actions = [];
  const counters = { created: 0, closed: 0 };
  function replace(key, value) {
    const prior = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true });
    t.after(() => prior ? Object.defineProperty(globalThis, key, prior) : Reflect.deleteProperty(globalThis, key));
  }
  replace('OffscreenCanvas', class {});
  replace('Worker', class {
    constructor() { counters.created++; }
    terminate() { this.closed = true; counters.closed++; }
    postMessage({ method, blob }) {
      actions.push(method);
      queueMicrotask(async () => {
        if (this.closed) return;
        if (method === 'ready') this.onmessage({ data: { result: true } });
        if (method === 'load') this.onmessage({ data: { result: 'test-fixture' } });
        if (method === 'score') {
          const bytes = new Uint8Array(await blob.arrayBuffer());
          if (this.closed) return;
          const result = bytes[0] === 255 ? { error: 'decode' } : { result: { logit: bytes[0], score: bytes[0] / 3 } };
          this.onmessage({ data: result });
        }
      });
    }
  });
  return { actions, counters };
}

test('ordered results keep tied input order, isolate image errors and retain completed scores on stop', async t => {
  const { counters } = workerDouble(t);
  const entries = [20, 200, 200, 255, 0].map((x, i) => ({ id: `photo-${i}`, blob: new Blob([Uint8Array.of(x)]) }));
  const batch = await rankPhotos(entries);
  assert.deepEqual(batch.ranked.map(x => x.index), [1, 2, 0, 4]);
  assert.deepEqual(batch.issues, [{ id: 'photo-3', index: 3, reason: 'decode' }]);
  assert.equal(batch.version, 'test-fixture');
  assert.equal(compareScores({ logit: 8, index: 1 }, { logit: 8, index: 8 }), -7);
  const controller = new AbortController();
  const partial = await rankPhotos(entries, {
    signal: controller.signal, onProgress: done => { if (done === 2) controller.abort(); },
  });
  assert.ok(partial.cancelled);
  assert.deepEqual(partial.ranked.map(x => x.index), [1, 0]);
  assert.deepEqual(counters, { created: 2, closed: 2 });
});

test('CSV distinguishes skipped/zero scores and neutralizes spreadsheet formula names', () => {
  const csv = rankingCSV({ version: 'v1', ranked: [{ index: 0, score: 0 }], issues: [{ index: 1, reason: 'type' }] },
    [{ id: ' =1+"x".jpg' }, { id: '坏.png' }]);
  assert.equal(csv, '\ufeffrank,photo,score,model_version,issue\r\n1,"\' =1+""x"".jpg",0.00,"v1",\r\n,"坏.png",,"v1","type"\r\n');
});

test('WebMCP validates byte inputs, returns a bounded ranked projection and unregisters on abort', async t => {
  const { actions } = workerDouble(t);
  const controller = new AbortController(), view = new EventTarget();
  let tool;
  assert.equal(registerCulling({ document: {} }), undefined);
  const binding = registerCulling({ signal: controller.signal, document: { defaultView: view, modelContext: {
    registerTool(value, { signal }) { tool = value; signal.addEventListener('abort', () => { tool = null; }); },
  } } });
  await binding.ready;
  assert.equal(tool.name, 'kannmu_culling_rank');
  assert.equal(tool.annotations.readOnlyHint, true);
  await assert.rejects(tool.execute({ photos: [{ id: 'a', imageBase64: 'https://example.test/x.jpg' }] }), /base64/);
  await assert.rejects(tool.execute({ photos: [{ id: 'a', imageBase64: 'AA==', path: 'file.txt' }] }), /unexpected property/);
  await assert.rejects(tool.execute({ photos: [{ id: 'a', imageBase64: 'AA==' }, { id: 'a', imageBase64: 'AA==' }] }), /unique/);
  const large = 'A'.repeat(349_524);
  await assert.rejects(tool.execute({ photos: ['a','b','c','d'].map(id => ({ id, imageBase64: large })) }), /fewer or smaller/);
  assert.deepEqual(actions, []);
  const input = { photos: [{ id: 'low', imageBase64: 'AA==' }, { id: 'high', imageBase64: 'yA==' }, { id: 'broken', imageBase64: '/w==' }], limit: 1 };
  const page = await tool.execute(input);
  assert.deepEqual(page, { modelVersion: 'test-fixture', requested: 3, total: 2, offset: 0, limit: 1,
    returned: 1, nextOffset: 1, rows: [{ id: 'high', rank: 1, score: 66.67 }], issues: [{ id: 'broken', reason: 'decode' }] });
  assert.deepEqual((await tool.execute({ ...input, offset: page.nextOffset })).rows, [{ id: 'low', rank: 2, score: 0 }]);
  const old = tool;
  controller.abort();
  assert.equal(tool, null);
  await assert.rejects(old.execute(input), { name: 'AbortError' });
});

test('published model, report and weights agree', async t => {
  const meta = JSON.parse(await readFile(new URL('model.json', app), 'utf8'));
  const report = JSON.parse(await readFile(new URL(meta.report, app), 'utf8'));
  const binary = await readFile(new URL(meta.artifact, app));
  assert.equal(meta.status, 'released');
  assert.equal(meta.license, 'Apache-2.0');
  assert.match(await readFile(new URL(meta.licenseNotice, app), 'utf8'), /SPDX: Apache-2\.0/);
  assert.match(report.training.unsplash.edition, /Unsplash Lite/);
  assert.ok(report.training.unsplash.training_rows >= 24_000);
  assert.ok(report.training.unsplash.training_rows <= report.training.unsplash.strictly_decoded);
  assert.match(meta.generatedAt, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
  assert.equal(sha(binary), meta.sha256);
  assert.equal(binary.length, meta.bytes);
  assert.equal(report.model.sha256, meta.sha256);
  assert.equal(report.release.status, meta.status);
  assert.ok((await readFile(new URL(meta.attribution, app))).length);
  inject(t, meta, binary);
  const model = await (await isolatedModel('published')).loadScorer();
  const result = model.scoreView(new Uint8Array(4_800).fill(127), 1);
  assert.ok(Number.isFinite(result.logit) && result.score >= 0 && result.score <= 100);
});

const privateDir = process.env.CULLING_MODEL_DIR;
const parityPath = process.env.CULLING_PARITY;
let candidatePresent = false;
const candidateDir = privateDir ? pathToFileURL(resolve(privateDir) + '/') : app;
try { await access(new URL('model.json', candidateDir)); candidatePresent = true; }
catch (error) { if (privateDir || error.code !== 'ENOENT') throw error; }

test('published or candidate artifact matches the independent Python tensor fixtures', { skip: !candidatePresent || !parityPath }, async t => {
  const meta = JSON.parse(await readFile(new URL('model.json', candidateDir), 'utf8'));
  const binary = await readFile(new URL(meta.artifact, candidateDir));
  const parity = JSON.parse(await readFile(resolve(parityPath), 'utf8'));
  assert.equal(parity.modelSha256, sha(binary));
  inject(t, meta, binary);
  const { loadScorer } = await isolatedModel('pytorch');
  const { appearanceFeatures } = await import(featureModule);
  const extract = appearanceFeatures();
  const model = await loadScorer();
  assert.ok(parity.fixtures.length >= 4);
  for (const row of parity.fixtures) {
    const rgb = Buffer.from(row.rgbBase64, 'base64');
    assert.equal(sha(rgb), row.rgbSha256);
    const features = extract(rgb, row.aspect);
    assert.equal(features.length, row.features.length);
    assert.ok(features.every((x, i) => Math.abs(x - row.features[i]) <= 2e-6));
    const scored = model.scoreView(rgb, row.aspect);
    assert.ok(Math.abs(scored.logit - row.logit) <= 2e-4, row.id);
    assert.ok(Math.abs(scored.score - row.score) <= 2e-3, row.id);
  }
});
