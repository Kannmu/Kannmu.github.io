// Diagnostic only. Runs against the pinned-pretrain prototype; produces no release gate statuses.
import assert from 'node:assert/strict';
import { parseArgs } from 'node:util';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { TOOL_PATH, putPrivate, privateRoot, serialize, within } from './lib.mjs';
import { openPreview } from './preview.mjs';
import { assertNetwork, assertRuntime, browserPage, CHROMIUM_FLAGS, distribution, done, launch, nativeClient, pickerFiles, viewRows } from './qa-utils.mjs';
import { diagnosticFolder, diagnosticNative } from './measure.mjs';
import { jpegFacts } from './fixtures.mjs';

const { values } = parseArgs({ options: { 'run-root': { type: 'string' }, out: { type: 'string', default: 'preflight/browser-diagnostic/smoke.json' } } });
if (!values['run-root']) throw new Error('Usage: smoke.mjs --run-root PATH [--out PATH]');
const root = await privateRoot(values['run-root']);
const preview = await openPreview({ runRoot: root, diagnostic: true });
let browser;
try {
  browser = await launch();
  const temp = await browserPage(browser, preview.origin);
  const { page, context } = temp;
  const client = await nativeClient(context, page);
  await temp.navigate();
  const tool = client.checked();
  const inputs = await page.evaluate(() => Promise.all(Array.from({ length: 5 }, (_, i) => {
    const canvas = new OffscreenCanvas(400 + i * 19, 305 + i * 33);
    const c = canvas.getContext('2d');
    const gradient = c.createLinearGradient(0, 0, canvas.width, canvas.height);
    gradient.addColorStop(0, `rgb(${80 + i * 31} 165 44)`);
    gradient.addColorStop(1, `rgb(39 ${80 + i * 20} 197)`);
    c.fillStyle = gradient;
    c.fillRect(0, 0, canvas.width, canvas.height);
    c.fillStyle = '#ddd';
    c.fillRect(17 + 27 * i, 50, 81, 110);
    return canvas.convertToBlob({ type: 'image/jpeg', quality: .87 }).then(blob => blob.arrayBuffer())
      .then(b => Array.from(new Uint8Array(b)));
  })));
  const names = inputs.slice(0, 4).map((_, i) => `smoke-${i}.jpg`);
  const shared = inputs.slice(0, names.length);
  await pickerFiles(page, '[data-cull-pick]', shared.map((data, i) => ({ name: names[i], buffer: Buffer.from(data), mimeType: 'image/jpeg' })));
  await done(page, shared.length);
  const ui = await viewRows(page);
  const first = page.locator('.cull-card button').first();
  await first.click();
  await page.locator('dialog[open] img[src^="blob:"]').waitFor();
  await page.keyboard.press('Escape');
  const sent = await client.call(tool, { photos: shared.map((data, i) => ({ id: names[i], imageBase64: Buffer.from(data).toString('base64') })), limit: shared.length });
  assert.equal(sent.status, 'Completed', sent.error);
  assert.deepEqual(sent.output.rows, ui);
  assert.equal(sent.output.modelVersion, preview.artifact.sha256);
  const latency = await page.evaluate(async path => {
    const { openProcessor } = await import(`${path}rank.mjs`);
    const worker = await openProcessor();
    try {
      await worker.run('load');
      const details = await worker.run('info');
      const rgb = new Uint8Array(252 * 252 * 3);
      let rng = 43537;
      for (let i = 0; i < rgb.length; i++) { rng ^= rng << 13; rng ^= rng >>> 17; rng ^= rng << 5; rgb[i] = rng & 255; }
      for (let i = 0; i < 3; i++) await worker.run('timedInference', rgb);
      const samples = [];
      for (let i = 0; i < 12; i++) samples.push(await worker.run('timedInference', rgb));
      return { samples, runtime: details, pixelBytes: rgb.length };
    } catch (error) { throw new Error(`${error.message}: ${error.cause ?? ''}`); }
    finally { worker.close(); }
  }, TOOL_PATH);
  assertRuntime(latency.runtime, preview);
  assertNetwork(temp, preview, 0);
  await context.close();
  const scratch = await mkdtemp(join(root, 'preflight/browser-diagnostic/synthetic-'));
  let isolation, folder;
  try {
    await mkdir(join(scratch, 'nested'));
    await mkdir(join(scratch, 'nested/deeper'));
    const locations = ['shot-0.jpg', 'nested/shot-1.jpg', 'nested/deeper/shot-2.jpg', 'nested/shot-3.jpg', 'shot-4.jpg'];
    const entries = [];
    for (const [i, path] of locations.entries()) {
      const absolute = join(scratch, path), data = Buffer.from(inputs[i]);
      await writeFile(absolute, data, { mode: 0o600 });
      entries.push({ id: `mcp-${i}`, path, absolute, file_bytes: data.length, sha256: createHash('sha256').update(data).digest('hex'), ...jpegFacts(data) });
    }
    isolation = await diagnosticNative(browser, preview, { webmcp: entries, latency: [], parity: [], warmup: [] });
    assert.equal(isolation.max_absolute_score_delta, 0);
    assert.equal(isolation.page_file_isolation, true);
    folder = await diagnosticFolder(browser, preview, { folder: { root: scratch, files: entries } });
  } finally {
    if (await realpath(scratch) !== scratch || !within(join(root, 'preflight/browser-diagnostic'), scratch)) throw new Error('Bad diagnostic cleanup path');
    await rm(scratch, { recursive: true });
  }
  const out = { diagnostic_only: true, model_sha256: preview.artifact.sha256, web_fingerprint_sha256: preview.fingerprint_sha256,
    browser_version: browser.version(), browser_flags: CHROMIUM_FLAGS, runtime: latency.runtime,
    synthetic_jpeg_scores_exact_ui_to_native_tool: true, number_of_shared_synthetic_jpegs: shared.length,
    synthetic_webmcp_isolation: isolation, synthetic_small_nested_folder: folder,
    tensor_rng: 'xorshift32 from 43537', tensor_elements: latency.pixelBytes, excluded_warmup_calls: 3,
    single_thread_model_only_ms: distribution(latency.samples.map(row => row.milliseconds)), samples: latency.samples,
    network_violations: temp.network, page_errors: temp.errors, model_bytes: preview.artifact.bytes };
  await putPrivate(root, values.out, serialize(out));
  console.log(serialize(out));
  assert.ok(folder.bounded_memory_no_observed_leak, `Diagnostic folder memory checks: ${JSON.stringify(folder.memory_checks)}`);
} finally { await browser?.close(); await preview.close(); }
