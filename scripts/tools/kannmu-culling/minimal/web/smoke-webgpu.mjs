// Diagnostic only. Verify explicit GPU selection and CPU fallback without recording any timing gates.
import assert from 'node:assert/strict';
import { parseArgs } from 'node:util';
import { TOOL_PATH, putPrivate, privateRoot, serialize } from './lib.mjs';
import { openPreview } from './preview.mjs';
import { assertNetwork, browserPage, launch } from './qa-utils.mjs';

const { values } = parseArgs({ options: { 'run-root': { type: 'string' } } });
if (!values['run-root']) throw new Error('Usage: smoke-webgpu.mjs --run-root PATH');
const root = await privateRoot(values['run-root']);
const preview = await openPreview({ runRoot: root, diagnostic: true, webgpu: true });
let browser;
try {
  browser = await launch(); // Verify real GPU-disabled fallback deterministically.
  const t = await browserPage(browser, preview.origin);
  await t.navigate();
  const result = await t.page.evaluate(async path => {
    const { openProcessor } = await import(`${path}rank.mjs`);
    const proc = await openProcessor();
    try {
      await proc.run('load');
      const runtime = await proc.run('info');
      const rgb = new Uint8Array(252 * 252 * 3).fill(123);
      const { score } = await proc.run('timedInference', rgb);
      return { runtime, score };
    } catch (error) { throw new Error(`${error.message}: ${error.cause ?? ''}`); }
    finally { proc.close(); }
  }, TOOL_PATH);
  assert.equal(result.runtime.requestedBackend, 'webgpu');
  assert.equal(result.runtime.backend, 'wasm');
  assert.equal(result.runtime.numThreads, 1);
  assert.equal(result.runtime.proxy, false);
  assert.match(result.runtime.fallback, /No WebGPU adapter/u);
  assert.equal(result.runtime.modelSha256, preview.artifact.sha256);
  assert.ok(Number.isFinite(result.score));
  assertNetwork(t, preview, 0);
  const report = { diagnostic_only: true, checked: 'Optional WebGPU request with Chromium GPU disabled: WebGPU unavailable, successful single-thread WASM fallback',
    browser_version: browser.version(), ...result };
  await putPrivate(root, 'preflight/browser-diagnostic/webgpu-fallback.json', serialize(report));
  console.log(serialize(report));
} finally { await browser?.close(); await preview.close(); }
