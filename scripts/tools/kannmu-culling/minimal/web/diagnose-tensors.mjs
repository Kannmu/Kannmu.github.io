// Diagnostic only. Do not call this when measuring any of the formal gates.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { TOOL_PATH, fileDigest, privateExisting, putPrivate, serialize } from './lib.mjs';
import { openPreview } from './preview.mjs';
import { assertNetwork, assertRuntime, browserPage, launch } from './qa-utils.mjs';

const [root, manifestName, output] = process.argv.slice(2);
assert.ok(root && manifestName && output);
const manifest = JSON.parse(await readFile(await privateExisting(root, manifestName), 'utf8'));
assert.equal(manifest.diagnostic_only, true);
const preview = await openPreview({runRoot: root});
let browser;
try {
  assert.equal(manifest.int8_sha256, preview.artifact.sha256);
  assert.equal(manifest.web_fingerprint_sha256, preview.fingerprint_sha256);
  browser = await launch();
  const temp = await browserPage(browser, preview.origin);
  const samples = [];
  try {
    await temp.navigate();
    const { page } = temp;
    await page.evaluate(async tool => {
      const {openProcessor} = await import(tool + 'rank.mjs');
      globalThis.qaProc = await openProcessor();
      await qaProc.run('load');
      const element = document.createElement('input');
      element.id = 'qa-original'; element.type = 'file'; document.body.append(element);
    }, TOOL_PATH);
    assertRuntime(await page.evaluate(() => qaProc.run('info')), preview);
    for (const f of manifest.fixtures) {
      const image = await privateExisting(root, f.path);
      if (await fileDigest(image) !== f.sha256) throw new Error('Changed diagnostic original');
      await page.locator('#qa-original').setInputFiles(image);
      samples.push(await page.evaluate(async row => {
        const bytes = Uint8Array.from(atob(row.pillow_rgb_base64), c => c.charCodeAt(0));
        const blob = document.querySelector('#qa-original').files[0];
        const t = performance.now();
        const canvas = await qaProc.run('prepare', blob);
        const elapsed = performance.now() - t;
        if (canvas.length !== bytes.length) throw new Error('Canvas disagrees with tensor shape');
        const [pillowScore, nativeScore] = [await qaProc.run('timedInference', bytes), await qaProc.run('timedInference', canvas)];
        let diff = 0, max = 0;
        for (let i=0; i<canvas.length; i++) {
          const d = Math.abs(canvas[i] - bytes[i]); diff += d; max = Math.max(max, d);
        }
        return {id: row.id, sha256: row.sha256, pillow_torch_fp32: row.python_score,
          pillow_ort_cpu_int8: row.python_int8_score, pillow_wasm_int8: pillowScore.score,
          canvas_wasm_int8: nativeScore.score, browser_prepare_round_trip_ms_diagnostic_only: elapsed,
          rgb_pixel_mae_pillow_vs_canvas: diff / canvas.length, maximum_rgb_channel_delta: max,
          same_tensor_quantization_delta: row.python_int8_score - row.python_score,
          same_tensor_runtime_delta: pillowScore.score - row.python_int8_score,
          same_browser_native_preprocessing_delta: nativeScore.score - pillowScore.score};
      }, f));
    }
    await temp.page.evaluate(() => qaProc.close());
    assertNetwork(temp, preview, 0);
  } finally { await temp.context.close(); }
  await putPrivate(root, output, serialize({diagnostic_only: true, is_P2: false, is_L1: false,
    int8_sha256: preview.artifact.sha256, web_fingerprint_sha256: preview.fingerprint_sha256,
    browser: browser.version(), samples}));
} finally { await browser?.close(); await preview.close(); }
