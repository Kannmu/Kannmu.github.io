import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import test from 'node:test';
import { fitPhoto, letterboxRGB } from '../../../docs/tools/kannmu-culling/area-rgb.mjs';
import { compareScores, rankPhotos, rankingCSV } from '../../../docs/tools/kannmu-culling/rank.mjs';
import { registerCulling } from '../../../docs/tools/kannmu-culling/webmcp.mjs';

const app = new URL('../../../docs/tools/kannmu-culling/', import.meta.url);
const runtime = new URL('runtime/ort/', app);
const wasmName = 'ort-wasm-simd-threaded.wasm';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const wasm = await readFile(new URL(wasmName, runtime));
const side = 32;
const pad = [124, 116, 104];
const inputName = 'input';
const outputName = 'score';

test('oriented whole-frame letterbox fits without upscaling and packs uint8 NHWC', () => {
  assert.deepEqual(fitPhoto(5_000, 2_500, 224), [224, 112]);
  assert.deepEqual(fitPhoto(2_500, 5_000, 224), [112, 224]);
  assert.deepEqual(fitPhoto(16_384, 1, 224), [224, 1]);
  assert.deepEqual(fitPhoto(3, 2, 4), [3, 2]);
  const rgba = Uint8ClampedArray.of(1, 2, 3, 255, 4, 5, 6, 255, 7, 8, 9, 255);
  assert.deepEqual(letterboxRGB(rgba, 3, 1, 4), Uint8Array.of(
    ...pad, ...pad, ...pad, ...pad,
    1, 2, 3, 4, 5, 6, 7, 8, 9, ...pad,
    ...pad, ...pad, ...pad, ...pad,
    ...pad, ...pad, ...pad, ...pad,
  ));
  assert.deepEqual(letterboxRGB(rgba, 1, 3, 4), Uint8Array.of(
    ...pad, 1, 2, 3, ...pad, ...pad,
    ...pad, 4, 5, 6, ...pad, ...pad,
    ...pad, 7, 8, 9, ...pad, ...pad,
    ...pad, ...pad, ...pad, ...pad,
  ));
});

// A tiny ONNX opset-17 fixture with a fixed uint8 NHWC input. It returns the
// mean pixel value scaled into 0–100, mirroring the packaged graph's one input
// and one score output. No learned weights, Python packages or native ORT.
function varint(value) {
  const bytes = [];
  for (; value > 127; value = Math.floor(value / 128)) bytes.push((value & 127) | 128);
  return Buffer.from([...bytes, value]);
}
const cat = (...fields) => Buffer.concat(fields);
const int = (field, value) => cat(varint(field * 8), varint(value));
function message(field, payload) {
  const bytes = Buffer.from(payload);
  return cat(varint(field * 8 + 2), varint(bytes.length), bytes);
}
function info(name, type, dims) {
  return cat(message(1, name), message(2, message(1,
    cat(int(1, type), message(2, cat(...dims.map(dim => message(1, int(1, dim)))))),
  )));
}
function node(op, inputs, output, ...attrs) {
  return message(1, cat(...inputs.map(input => message(1, input)), message(2, output),
    message(4, op), ...attrs.map(attr => message(5, attr))));
}
function scalar(name, type, bytes) {
  return message(5, cat(int(2, type), message(8, name), message(9, bytes)));
}
function fixture({ input = inputName, size = side, quantized = false, nan = false } = {}) {
  const out = Buffer.alloc(4);
  out.writeFloatLE(nan ? NaN : quantized ? 100 : 100 / 255);
  const quantScale = Buffer.alloc(4);
  quantScale.writeFloatLE(1 / 255);
  const toFloat = cat(message(1, 'to'), int(3, 1), int(20, 2));
  const noKeep = cat(message(1, 'keepdims'), int(3, 0), int(20, 2));
  const axes = cat(message(1, 'axes'), ...[1, 2, 3].map(axis => int(8, axis)), int(20, 7));
  const graph = cat(
    quantized ? node('DequantizeLinear', [input, 'qscale', 'zero'], 'pixels') : node('Cast', [input], 'pixels', toFloat),
    node('ReduceMean', ['pixels'], 'mean', noKeep, axes),
    node('Mul', ['mean', 'out'], outputName),
    message(2, 'culling-test'), scalar('out', 1, out), scalar('qscale', 1, quantScale), scalar('zero', 2, [0]),
    message(11, info(input, 2, [1, size, size, 3])), message(12, info(outputName, 1, [1])),
  );
  return cat(int(1, 9), message(7, graph), message(8, int(2, 17)));
}

function manifest(binary, viewSide = side) {
  const sha256 = sha(binary);
  return { schema: 3, format: 'kannmu-culling-practical-v1', arch: 'mobilenetv4-conv-small',
    input: inputName, output: outputName, preprocess: 'native-webcodecs',
    version: 'test-fixture', viewSide, padding: pad,
    bytes: binary.length, sha256, artifact: `culling-${sha256.slice(0, 12)}.onnx` };
}

function inject(t, meta, binary, { runtimeResponse = () => new Response(wasm) } = {}) {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push(url.href);
    assert.equal(options.credentials, 'omit');
    assert.equal(options.mode, 'same-origin');
    assert.equal(options.redirect, 'error');
    assert.ok(options.signal instanceof AbortSignal);
    if (url.href === new URL(wasmName, runtime).href) return runtimeResponse();
    if (url.href === new URL('model.json', app).href) return Response.json(meta);
    assert.equal(url.href, new URL(meta.artifact, app).href);
    return new Response(binary);
  });
  return calls;
}

async function isolatedModel(id) { return import(new URL(`model.mjs?${id}`, app)); }

for (const quantized of [false, true]) test(`loads ${quantized ? 'dequantized' : 'float'} ONNX in WASM and preserves score order`, async t => {
  const binary = fixture({ quantized });
  const calls = inject(t, manifest(binary), binary);
  const { loadScorer } = await isolatedModel(quantized);
  const [a, b] = await Promise.all([loadScorer(), loadScorer()]);
  assert.equal(a, b);
  assert.equal(a.viewSide, side);
  assert.deepEqual(a.padding, pad);
  assert.equal(calls.length, 3);
  const black = await a.scoreView(new Uint8Array(side * side * 3));
  const white = await a.scoreView(new Uint8ClampedArray(side * side * 3).fill(255));
  assert.deepEqual(black, { logit: 0, score: 0 });
  assert.ok(Math.abs(white.score - 100) < 1e-4 && white.logit === white.score);
  await assert.rejects(a.scoreView(new Uint8Array(4)), TypeError);
  await assert.rejects(a.scoreView(new Float32Array(side * side * 3)), TypeError);
});

test('manifest, length, digest, tensor names and runtime download fail closed and allow retry', async t => {
  const binary = fixture(), meta = manifest(binary);
  const { loadScorer } = await isolatedModel('failure');
  for (const invalid of [{ schema: 2 }, { artifact: '../bad.onnx' }, { viewSide: 0 }, { bytes: 2 ** 32 },
    { padding: [124, 116, 256] }, { preprocess: 'wasm-dct' }, { input: 'wrong' }]) {
    const calls = inject(t, { ...meta, ...invalid }, binary);
    await assert.rejects(loadScorer(), /manifest/);
    assert.equal(calls.length, 1);
    t.mock.restoreAll();
  }
  for (const changed of [binary.subarray(1), Buffer.concat([binary, binary]), Buffer.alloc(binary.length)]) {
    const calls = inject(t, meta, changed);
    await assert.rejects(loadScorer(), /length|fingerprint/);
    assert.equal(calls.length, 2);
    t.mock.restoreAll();
  }
  inject(t, meta, binary, { runtimeResponse: () => new Response(null, { status: 503 }) });
  await assert.rejects(loadScorer(), /runtime unavailable/);
  t.mock.restoreAll();
  const wrong = fixture({ input: 'wrong' });
  inject(t, manifest(wrong), wrong);
  await assert.rejects(loadScorer(), /tensor contract/);
  t.mock.restoreAll();
  inject(t, meta, binary);
  assert.equal((await loadScorer()).version, 'test-fixture');
});

test('non-finite raw score cannot become a displayed score', async t => {
  const binary = fixture({ nan: true });
  inject(t, manifest(binary), binary);
  const { loadScorer } = await isolatedModel('nan');
  const scorer = await loadScorer();
  await assert.rejects(scorer.scoreView(new Uint8Array(side * side * 3)), /score/);
});

function mockGlobal(t, key, value) {
  const prior = Object.getOwnPropertyDescriptor(globalThis, key);
  Object.defineProperty(globalThis, key, { value, configurable: true });
  t.after(() => prior ? Object.defineProperty(globalThis, key, prior) : Reflect.deleteProperty(globalThis, key));
}

test('scaled worker and complete-decode document paths feed the same uint8 tensor into WASM', async t => {
  const binary = fixture(), calls = inject(t, manifest(binary), binary);
  const colour = Uint8ClampedArray.of(200, 100, 50, 255), shortEdge = 2;
  const events = [];
  class Canvas {
    constructor(width, height) { this.width = width; this.height = height; }
    getContext(type) {
      assert.equal(type, '2d');
      const self = this;
      return {
        fillStyle: '#fff', imageSmoothingEnabled: false, imageSmoothingQuality: 'low',
        fillRect() {}, drawImage() {}, save() {}, restore() {}, transform() {},
        getImageData(x, y, w, h) {
          assert.deepEqual([x, y, w, h], [0, 0, self.width, self.height]);
          return { data: new Uint8ClampedArray(self.width * self.height * 4).map((_, i) => colour[i % 4]) };
        },
      };
    }
    convertToBlob() { return Promise.resolve(new Blob(['jpeg'], { type: 'image/jpeg' })); }
  }
  mockGlobal(t, 'SharedArrayBuffer', undefined);
  mockGlobal(t, 'OffscreenCanvas', Canvas);
  mockGlobal(t, 'createImageBitmap', async (_, options) => {
    assert.equal(options.imageOrientation, 'from-image');
    return { width: shortEdge, height: 1, close() { events.push('close'); } };
  });
  mockGlobal(t, 'document', { createElement: () => new Canvas() });
  // A PNG header with 2×1 pixels; the complete-decode path applies to it.
  const png = Buffer.from('89504e470d0a1a0a0000000d494844520000000200000001', 'hex');
  const result = [];
  const { createPhotoOperations } = await import(new URL('photo-ops.mjs', app));
  for (const offscreen of [true, false]) {
    const photo = createPhotoOperations({ offscreen });
    assert.equal(photo.ready(), true);
    if (offscreen) assert.deepEqual(calls, []);
    assert.equal(await photo.load(), 'test-fixture');
    assert.deepEqual(await photo.info(), { viewSide: side, padding: pad, preprocess: 'native-webcodecs' });
    await assert.rejects(photo.score(new Blob(['not a photo'])), { code: 'type' });
    result.push(await photo.score(new Blob([png], { type: 'image/png' })));
  }
  const expected = (200 + 100 + 50) / 3 * 100 / 255;
  assert.ok(Math.abs(result[0].score - expected) < 1e-3, `${result[0].score} != ${expected}`);
  assert.equal(result[0].logit, result[0].score);
  assert.deepEqual(result[0], result[1]);
  assert.deepEqual(events, ['close', 'close']);
  assert.equal(calls.length, 3);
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

const release = JSON.parse(await readFile(new URL('model.json', app), 'utf8'));

test('ships exactly one model; manifest, evaluation report and bytes agree', async t => {
  const meta = release;
  assert.equal(meta.schema, 3);
  assert.equal(meta.status, 'released');
  assert.equal(meta.format, 'kannmu-culling-practical-v1');
  assert.equal(meta.arch, 'mobilenetv4-conv-small');
  assert.equal(meta.viewSide, 192);
  assert.deepEqual(meta.padding, pad);
  assert.equal(meta.input, inputName);
  assert.equal(meta.output, outputName);
  assert.match(meta.generatedAt, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
  const modelFiles = (await readdir(app)).filter(name => /\.(?:onnx|bin|pt|pth)$/iu.test(name));
  assert.deepEqual(modelFiles, [meta.artifact]);
  const report = JSON.parse(await readFile(new URL('model-report.json', app), 'utf8'));
  assert.equal(meta.report, 'model-report.json');
  assert.equal(report.status, meta.status);
  assert.equal(report.model.sha256, meta.sha256);
  assert.equal(report.model.bytes, meta.bytes);
  assert.equal(report.model.generated_at_utc, meta.generatedAt);
  assert.equal(meta.licenseNotice, 'model-license.txt');
  assert.ok((await readFile(new URL(meta.licenseNotice, app), 'utf8')).length > 0);
  const binary = await readFile(new URL(meta.artifact, app));
  assert.equal(sha(binary), meta.sha256);
  assert.equal(binary.length, meta.bytes);
  inject(t, meta, binary);
  const model = await (await isolatedModel('packaged')).loadScorer();
  const result = await model.scoreView(new Uint8Array(meta.viewSide ** 2 * 3).fill(127));
  assert.ok(Number.isFinite(result.logit) && result.score >= 0 && result.score <= 100);
});

const parityPath = process.env.CULLING_PARITY;
test('published artifact matches the independent Python tensor fixtures', { skip: !parityPath }, async t => {
  const meta = release;
  const binary = await readFile(new URL(meta.artifact, app));
  const parity = JSON.parse(await readFile(resolve(parityPath), 'utf8'));
  assert.equal(parity.modelSha256, sha(binary));
  inject(t, meta, binary);
  const { loadScorer } = await isolatedModel('pytorch');
  const model = await loadScorer();
  assert.ok(parity.fixtures.length >= 4);
  for (const row of parity.fixtures) {
    const rgb = Buffer.from(row.rgbBase64, 'base64');
    assert.equal(rgb.length, meta.viewSide ** 2 * 3);
    assert.equal(sha(rgb), row.rgbSha256);
    const scored = await model.scoreView(rgb);
    assert.ok(Math.abs(scored.score - row.score) <= 2e-3, row.id);
  }
});
