import assert from 'node:assert/strict';
import { createHash, webcrypto } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { performance } from 'node:perf_hooks';
import { test } from 'node:test';

const moduleUrl = new URL('../../../public/tools/livecrop/auto-critic.mjs', import.meta.url);
const manifestUrl = new URL('./auto-model.json', moduleUrl);
const meta = JSON.parse(await readFile(manifestUrl, 'utf8'));
const weightUrl = new URL(meta.artifact, moduleUrl);
const raw = await readFile(weightUrl);
if (!globalThis.crypto) Object.defineProperty(globalThis, 'crypto', { value: webcrypto });

function fixture(id, side, Type = Uint8Array) {
  const rgb = new Type(side * side * 3);
  let n = 0;
  for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) for (let c = 0; c < 3; c++) {
    rgb[n++] = id === 0 ? 128 : id === 1 ? (x * 5 + c * 23) % 256 :
      id === 2 ? 255 * ((Math.floor(x / 4) + Math.floor(y / 5) + c) % 2) :
      (x * (id + 1) + y * (3 * id + 1) + c * 61 + (x * y) % (id * 7)) % 256;
  }
  return rgb;
}

function mockFetch(t, manifest = meta, weights = raw) {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push([url.href, options.cache]);
    return url.href === manifestUrl.href ? Response.json(manifest) : new Response(weights);
  });
  return calls;
}

function digest(buf) {
  return createHash('sha256').update(buf).digest('hex');
}

function manifestFor(buf) {
  const sha256 = digest(buf);
  return { ...meta, sha256, artifact: `auto-critic-${sha256.slice(0, 12)}.bin` };
}

async function importCritic(tag) {
  const url = new URL(moduleUrl);
  url.search = tag;
  return import(url.href);
}

function rejectsView(critic, model, type, ratio) {
  assert.throws(() => critic.scoreView(model, type, ratio), /Invalid rendered composition view/);
}

test('versioned weights load once, Python fixtures agree, and input validation is strict', async (t) => {
  assert.equal(raw.length, meta.bytes);
  assert.equal(digest(raw), meta.sha256);
  const calls = mockFetch(t);
  const critic = await importCritic('parity');
  const { VIEW_SIDE: side, loadCritic, scoreView } = critic;
  const [a, b] = await Promise.all([loadCritic(), loadCritic()]);
  assert.equal(a, b);
  assert.deepEqual(calls, [[manifestUrl.href, 'no-cache'], [weightUrl.href, 'force-cache']]);
  let maxError = 0;
  for (const { id, ratio, expected } of meta.fixtures) {
    const rgb = fixture(id, side, id % 2 ? Uint8Array : Uint8ClampedArray);
    const got = scoreView(a, rgb, ratio);
    assert.ok(Number.isFinite(got));
    maxError = Math.max(maxError, Math.abs(got - expected));
    assert.ok(Math.abs(got - expected) <= 2e-4, `fixture ${id}: expected ${expected}, got ${got}`);
  }
  t.diagnostic(`maximum Python/JS absolute error ${maxError.toExponential(3)}`);
  rejectsView(critic, a, new Uint8Array(10), 1);
  rejectsView(critic, a, new Uint16Array(side * side * 3), 1);
  for (const ratio of [0, -1, Infinity, NaN]) rejectsView(critic, a, fixture(0, side), ratio);
  assert.equal(scoreView(a, fixture(0, side)), scoreView(a, fixture(0, side), 1));

  const batch = Array.from({ length: 350 }, (_, i) => fixture(i + 2, side));
  for (const rgb of batch) scoreView(a, rgb, 1.2);
  const elapsed = [];
  for (let k = 0; k < 5; k++) {
    const then = performance.now();
    let sum = 0;
    for (let i = 0; i < batch.length; i++) sum += scoreView(a, batch[i], .5 + (i % 9) / 4);
    elapsed.push(performance.now() - then);
    assert.ok(Number.isFinite(sum));
  }
  // Diagnostic only: developer machine speeds and CI contention vary.
  t.diagnostic(`350 candidate scores, median ${elapsed.sort((a, b) => a - b)[2].toFixed(1)} ms`);
});

test('loader rejects malformed manifest, length, header, digest and NaN; failures permit retry', async (t) => {
  const calls = mockFetch(t, { ...meta, artifact: '../bad.bin' });
  await assert.rejects((await importCritic('bad-meta')).loadCritic(), /Invalid composition model manifest/);
  assert.equal(calls.length, 1, 'invalid manifest must not trigger binary fetch');
  t.mock.restoreAll();

  for (const [tag, altered, described, expected] of [
    ['short', raw.subarray(0, -1), meta, /length/],
    ['header', raw.map((v, i) => i === 0 ? 0 : v), meta, /header/],
    ['digest', raw.map((v, i) => i === 20 ? v ^ 1 : v), meta, /fingerprint/],
  ]) {
    const critic = await importCritic(tag);
    mockFetch(t, described, altered);
    await assert.rejects(critic.loadCritic(), expected);
    t.mock.restoreAll();
    mockFetch(t);
    assert.ok(await critic.loadCritic());
    t.mock.restoreAll();
  }
  const nan = Buffer.from(raw);
  nan.writeFloatLE(NaN, 10);
  const critic = await importCritic('bad-floats');
  mockFetch(t, manifestFor(nan), nan);
  await assert.rejects(critic.loadCritic(), /Invalid composition model values/);
});
