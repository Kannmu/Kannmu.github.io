import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';

import { PADDING, SIDE } from './native-resize.mjs';

const [playwright, chrome, manifest] = process.argv.slice(2);
const { chromium } = createRequire(import.meta.url)(resolve(playwright));
const kernels = ['BILINEAR', 'BICUBIC', 'LANCZOS', 'BOX'];
const qualities = ['medium', 'high'];
const repeats = 3;
const warmupPerQuality = 2;
const flags = ['--enable-automation', '--disable-gpu', '--disable-webgpu', '--disable-accelerated-2d-canvas', '--disable-background-networking'];
const casesDir = dirname(manifest);

const worker = `
import { createNativePreprocessor } from './native-resize.mjs';
const preps = Object.fromEntries(['medium','high'].map(canvasQuality => [canvasQuality, createNativePreprocessor({ canvasQuality })]));
self.onmessage = async ({ data: { source, mime, repetitions, reverse } }) => {
  try {
    const ordered = reverse ? ['high','medium'] : ['medium','high'];
    const result = Object.fromEntries(ordered.map(name => [name, { samples: [] }]));
    for (let i = 0; i < repetitions; i++) {
      for (const quality of i % 2 ? [...ordered].reverse() : ordered) {
        // A fresh encoded Blob each measurement; transfer and file I/O are not in the interval.
        const blob = new Blob([source], { type: mime });
        const start = performance.now();
        const pixels = await preps[quality](blob, { includeGeometry: true });
        const elapsed = performance.now() - start;
        if (!(elapsed >= 0)) throw new Error('Bad clock reading');
        const row = result[quality];
        row.samples.push(elapsed);
        if (!row.pixels) row.pixels = pixels;
        else if (!pixels.rgb.every((value, i) => value === row.pixels.rgb[i])) throw new Error('Non-deterministic RGB pixels');
      }
    }
    self.postMessage({ result }, ordered.map(q => result[q].pixels.rgb.buffer));
  } catch (error) {
    self.postMessage({ error: String(error.stack ?? error) });
  }
};`;

function startProbeServer(source) {
  const routes = new Map([
    ['/', ['text/html; charset=utf-8', '<!doctype html><meta charset=utf-8><title>Private resize-only probe</title>']],
    ['/worker.mjs', ['text/javascript; charset=utf-8', worker]],
    ['/native-resize.mjs', ['text/javascript; charset=utf-8', source]],
  ]);
  return createServer((request, response) => {
    const asset = routes.get(request.url);
    if (!asset || request.method !== 'GET') return response.writeHead(404).end();
    response.writeHead(200, { 'Content-Type': asset[0], 'Cache-Control': 'no-store' }).end(asset[1]);
  });
}

async function run(page, bytes, mime, repetitions, reverse) {
  return page.evaluate(async ({ bytes, mime, repetitions, reverse }) => {
    const worker = globalThis.probeWorker;
    const source = Uint8Array.fromBase64 ? Uint8Array.fromBase64(bytes) : Uint8Array.from(atob(bytes), x => x.charCodeAt(0));
    const outcome = await new Promise((ok, fail) => {
      worker.onmessage = event => ok(event.data);
      worker.onerror = event => fail(new Error(event.message));
      worker.postMessage({ source, mime, repetitions, reverse }, [source.buffer]);
    });
    if (!outcome.result) throw new Error(outcome.error);
    for (const choice of Object.values(outcome.result)) {
      const rgb = choice.pixels.rgb;
      if (rgb.toBase64) choice.pixels.rgb = rgb.toBase64();
      else {
        let binary = '';
        for (let i = 0; i < rgb.length; i += 0x8000) binary += String.fromCharCode(...rgb.subarray(i, i + 0x8000));
        choice.pixels.rgb = btoa(binary);
      }
    }
    return outcome.result;
  }, { bytes: bytes.toString('base64'), mime, repetitions, reverse });
}

const hashBytes = v => createHash('sha256').update(v).digest('hex');
const geometryKeys = ['width', 'height', 'x', 'y', 'fittedWidth', 'fittedHeight'];

function evaluatePixels(actual, reference, fitted) {
  assert.equal(actual.length, SIDE * SIDE * 3);
  assert.equal(reference.length, actual.length);
  const histogram = new Uint32Array(256), byChannel = [0, 0, 0];
  let differentPixels = 0, differentValues = 0, firstError = null, maxAbs = 0, sumAbs = 0;
  for (let y = 0, i = 0; y < SIDE; y++) {
    for (let x = 0; x < SIDE; x++) {
      const padding = x < fitted.x || x >= fitted.x + fitted.fittedWidth || y < fitted.y || y >= fitted.y + fitted.fittedHeight;
      let changed = false;
      for (let c = 0; c < 3; c++, i++) {
        if (padding && (actual[i] !== PADDING[c] || reference[i] !== PADDING[c])) throw new Error('Bad RGB padding or fit');
        const delta = Math.abs(actual[i] - reference[i]);
        histogram[delta]++;
        if (!delta) continue;
        sumAbs += delta;
        byChannel[c]++;
        differentValues++;
        changed = true;
        maxAbs = Math.max(maxAbs, delta);
        firstError ??= { x, y, channel: 'RGB'[c], pillow: reference[i], chromium: actual[i] };
      }
      if (changed) differentPixels++;
    }
  }
  return {
    pixels: SIDE * SIDE, rgb_values: actual.length, different_pixels: differentPixels, different_rgb_values: differentValues,
    different_values_by_rgb_channel: byChannel, max_absolute_byte_error: maxAbs,
    mean_absolute_byte_error: sumAbs / actual.length, absolute_byte_error_histogram:
      Object.fromEntries(Array.from(histogram.entries()).filter(([, count]) => count > 0)), first_error: firstError,
  };
}

const specs = JSON.parse(await readFile(manifest, 'utf8'));
const server = startProbeServer(await readFile(new URL('./native-resize.mjs', import.meta.url)));
let browser;
try {
  await once(server.listen(0, '127.0.0.1'), 'listening');
  const origin = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch({ executablePath: chrome, headless: true, args: flags });
  const cdp = await browser.newBrowserCDPSession();
  const command = await cdp.send('Browser.getBrowserCommandLine');
  assert(flags.every(flag => command.arguments.includes(flag)), 'CPU-only Chromium flags missing');
  await cdp.detach();
  const context = await browser.newContext({ serviceWorkers: 'block' });
  await context.route('**/*', route => route.request().url().startsWith(`${origin}/`) ? route.continue() : route.abort());
  const page = await context.newPage();
  await page.goto(origin);
  await page.evaluate(() => { globalThis.probeWorker = new Worker('/worker.mjs', { type: 'module' }); });
  await run(page, await readFile(join(casesDir, 'warmup.encoded')), 'image/jpeg', warmupPerQuality, false);
  const results = {};
  let index = 0;
  for (const spec of specs) {
    const measured = await run(page, await readFile(join(casesDir, spec.file)), spec.mime, repeats, Boolean(index++ % 2));
    const result = { chromium_preprocess_ms: {}, chromium_rgb_sha256: {}, pillow_rgb_sha256: {}, errors: {} };
    const references = await Promise.all(kernels.map(kernel => readFile(join(casesDir, `${spec.id}.${kernel}.rgb`))));
    for (const [i, kernel] of kernels.entries()) result.pillow_rgb_sha256[kernel] = hashBytes(references[i]);
    for (const quality of qualities) {
      const { samples, pixels } = measured[quality];
      for (const key of geometryKeys) assert.equal(pixels[key], spec[key], `${spec.id} ${quality} geometry ${key}`);
      assert.equal(samples.length, repeats);
      const rgb = Buffer.from(pixels.rgb, 'base64');
      result.chromium_preprocess_ms[quality] = samples;
      result.chromium_rgb_sha256[quality] = hashBytes(rgb);
      result.errors[quality] = Object.fromEntries(kernels.map((kernel, i) => [kernel, evaluatePixels(rgb, references[i], spec)]));
    }
    results[spec.id] = result;
  }
  await page.evaluate(() => globalThis.probeWorker.terminate());
  await context.close();
  process.stdout.write(JSON.stringify({ chromium_version: browser.version(), chrome_launch_flags: flags,
    repeats_per_image_per_quality: repeats, excluded_warmup_calls_per_quality: warmupPerQuality, samples: results }));
} finally {
  await browser?.close();
  server.close();
}
