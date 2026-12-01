// Offline single-frame ONNX Runtime Web/WASM model benchmark. No UI or network requests.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile, writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import os from 'node:os';
import {resolve} from 'node:path';
import {performance} from 'node:perf_hooks';

const [modelPath, reportPath, dependencyRoot] = process.argv.slice(2);
if (!modelPath || !reportPath || !dependencyRoot) {
  console.error('Usage: node snap_wasm_bench.mjs MODEL.onnx NEW_REPORT.json DIRECTORY_WITH_ORT_WEB_PACKAGE');
  process.exit(2);
}
const require = createRequire(resolve(dependencyRoot, 'package.json'));
const ort = require('onnxruntime-web/wasm');
ort.env.wasm.numThreads = 1;
ort.env.wasm.proxy = false;
const file = await readFile(modelPath);
let start = performance.now();
const session = await ort.InferenceSession.create(file, {
  executionProviders: ['wasm'], graphOptimizationLevel: 'all',
});
const sessionMs = performance.now() - start;
const side = 128;
const frames = Array.from({length: 8}, (_, k) => ({
  rgb: new ort.Tensor('float32', Float32Array.from({length: 3 * side * side}, (_, i) =>
    ((i * 73 + (i >> 7) * 11 + k * 83) & 255) / 255), [1, 3, side, side]),
  log_aspect: new ort.Tensor('float32', Float32Array.of((k - 3.5) * .17), [1, 1]),
}));
const results = [];
let firstMs = 0;
for (let i = 0; i < 142; i++) {
  start = performance.now();
  const values = await session.run(frames[i % frames.length]);
  const elapsed = performance.now() - start;
  if (!i) firstMs = elapsed;
  if (i >= 22) results.push(elapsed);
  assert.ok(values.corners.data.length >= 24 && values.corners.data.length % 8 === 0);
  assert.equal(values.log_ratios.data.length, values.corners.data.length / 8);
  assert.ok(Object.values(values).every(tensor => tensor.data.every(Number.isFinite)));
}
results.sort((a, b) => a - b);
const q = f => results[Math.ceil(f * results.length) - 1];
const report = {
  model_sha256: createHash('sha256').update(file).digest('hex'), model_bytes: file.length,
  scope: 'Desktop Node; onnxruntime-web WASM SIMD, one thread; batch 1; input tensors already built; no device claim',
  platform: `${os.platform()} ${os.arch()}`, cpu: os.cpus()[0].model,
  node: process.version, onnxruntime_web: ort.env.versions.web, threads: 1,
  session_ms: sessionMs, first_frame_ms: firstMs,
  warmups: 22, runs: results.length, p50_ms: q(.50), p95_ms: q(.95), p99_ms: q(.99),
};
await session.release();
await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`, {flag: 'wx'});
console.log(JSON.stringify(report, null, 2));
