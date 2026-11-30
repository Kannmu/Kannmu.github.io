// Standalone browser parity/latency QA. Requires playwright-core and installed Chrome.
const assert = require('node:assert/strict');
const {readFile} = require('node:fs/promises');
const {createServer} = require('node:http');
const {cpus} = require('node:os');
const {resolve} = require('node:path');
const {chromium} = require('playwright-core');

const root = resolve(__dirname, '../../../docs');
const files = new Set(['/tools/livecrop/quad.mjs', '/tools/livecrop/quad-warp.mjs', '/tools/shared/local-photo.mjs']);
const server = createServer(async ({url}, res) => {
  if (url === '/') return res.writeHead(200, {'Content-Type': 'text/html'}).end('<!doctype html><title>Quad warp QA</title>');
  if (url === '/favicon.ico') return res.writeHead(204).end();
  if (!files.has(url.split('?')[0])) return res.writeHead(404).end();
  try {
    const body = await readFile(resolve(root, `.${url.split('?')[0]}`));
    res.writeHead(200, {'Content-Type': 'text/javascript'}).end(body);
  } catch { res.writeHead(500).end(); }
});

async function main() {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  let browser;
  try {
    const args = process.env.CHROME_ARGS ? JSON.parse(process.env.CHROME_ARGS) : [];
    browser = await chromium.launch({channel: 'chrome', headless: true, executablePath: process.env.CHROME_PATH || undefined, args});
    const page = await browser.newPage(), errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
    const origin = `http://127.0.0.1:${server.address().port}`;
    await page.goto(origin);
    const cdp = await browser.newBrowserCDPSession();
    const system = await cdp.send('SystemInfo.getInfo');
    const data = await page.evaluate(async () => {
      const {warpQuad} = await import('/tools/livecrop/quad-warp.mjs');
      const {FULL_QUAD, quadHomography} = await import('/tools/livecrop/quad.mjs');
      const {withPhoto} = await import('/tools/shared/local-photo.mjs');
      const adapter = await navigator.gpu?.requestAdapter();
      const gpu = adapter ? Object.fromEntries(['vendor', 'architecture', 'device', 'description', 'isFallbackAdapter'].map(k => [k, adapter.info[k]])) : null;
      const canvasOf = (w, h) => Object.assign(document.createElement('canvas'), {width: w, height: h});
      const pixels = c => c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      const make = (w, h, alpha = false) => {
        const c = canvasOf(w, h), g = c.getContext('2d');
        const im = g.createImageData(w, h);
        for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) {
          im.data[i] = x % 256;
          im.data[i + 1] = y % 256;
          im.data[i + 2] = (x * 3 + y * 7) % 256;
          im.data[i + 3] = alpha ? [0, 32, 128, 220, 255][(Math.floor(x / 9) + Math.floor(y / 13)) % 5] : 255;
        }
        g.putImageData(im, 0, 0);
        return c;
      };
      const compare = (a, b) => {
        let maxAlpha = 0, maxPremul = 0, sum = 0;
        for (let i = 0; i < a.length; i += 4) {
          const da = Math.abs(a[i + 3] - b[i + 3]);
          maxAlpha = Math.max(maxAlpha, da);
          for (let j = i; j < i + 3; j++) {
            const d = Math.abs(a[j] * a[i + 3] - b[j] * b[i + 3]) / 255;
            maxPremul = Math.max(maxPremul, d);
            sum += d;
          }
        }
        return {maxAlpha, maxPremul, meanPremul: sum / (a.length * 0.75)};
      };
      const q = [.03, .06, .97, .01, .89, .94, .01, 1], rotated = [0, 1, 0, 0, 1, 0, 1, 1];
      const opaque = make(257, 173), alpha = make(257, 173, true);
      const bitmap = await createImageBitmap(alpha);
      const cases = [];
      for (const [name, source, geom, w, h] of [
        ['full', opaque, FULL_QUAD, 257, 173], ['quarter-turn', opaque, rotated, 173, 257],
        ['projective', opaque, q, 214, 157], ['alpha bitmap', bitmap, q, 214, 157],
        ['repeat alpha bitmap', bitmap, q, 214, 157], ['downsample', alpha, q, 87, 52],
        ['cropped texture origin', make(1200, 900), [.2, .18, .78, .15, .81, .91, .24, .82], 580, 670],
      ]) {
        const [[fast, result], reference] = await Promise.all([
          warpQuad(source, geom, w, h).then(res => [res.backend, res.canvas]),
          warpQuad(source, geom, w, h, {preferGPU: false}),
        ]);
        cases.push({name, backend: fast, ...compare(pixels(result), pixels(reference.canvas))});
        if (name === 'alpha bitmap') {
          const png = await new Promise(resolve => result.toBlob(resolve, 'image/png'));
          const decoded = await createImageBitmap(png), c = canvasOf(w, h);
          c.getContext('2d').drawImage(decoded, 0, 0);
          cases.push({name: 'PNG round trip', backend: fast, ...compare(pixels(c), pixels(result))});
          decoded.close();
        }
      }
      bitmap.close();
      const original = pixels(opaque), turn = pixels((await warpQuad(opaque, rotated, 173, 257, {preferGPU: false})).canvas);
      const corner = (buf, i) => Array.from(buf.slice(i * 4, i * 4 + 4));
      const orientation = [corner(original, 172 * 257), corner(turn, 0), corner(original, 0), corner(turn, 172)];
      const tileSource = canvasOf(4300, 1100), tg = tileSource.getContext('2d');
      const grad = tg.createLinearGradient(0, 0, 4300, 0);
      grad.addColorStop(0, '#000'); grad.addColorStop(1, '#fff');
      tg.fillStyle = grad; tg.fillRect(0, 0, 4300, 1100);
      const tiled = await warpQuad(tileSource, q, 4100, 1070, {preferGPU: false});
      const tileData = pixels(tiled.canvas), m = quadHomography(q);
      let tileError = 0;
      for (const x of [0, 1023, 1024, 2047, 2048, 3071, 3072, 4095, 4096, 4099]) for (const y of [0, 127, 128, 255, 256, 1023, 1024, 1069]) {
        const u = (x + .5) / 4100, v = (y + .5) / 1070, i = (y * 4100 + x) * 4;
        const value = 255 * (m[0] * u + m[1] * v + m[2]) / (m[6] * u + m[7] * v + 1);
        tileError = Math.max(tileError, Math.abs(tileData[i] - value));
        if (tileData[i + 3] !== 255) throw Error('empty CPU tile');
      }
      await new Promise(resolve => setTimeout(resolve, 0));
      const jpg = await new Promise(resolve => opaque.toBlob(resolve, 'image/jpeg'));
      const exif = Uint8Array.from('ffe1002245786966000049492a0008000000010012010300010000000600000000000000'.match(/../g), n => parseInt(n, 16));
      const exifSize = await withPhoto(new Blob([jpg.slice(0, 2), exif, jpg.slice(2)], {type: jpg.type}), async im => {
        const res = await warpQuad(im, FULL_QUAD, im.naturalWidth, im.naturalHeight);
        const ref = await warpQuad(im, FULL_QUAD, im.naturalWidth, im.naturalHeight, {preferGPU: false});
        cases.push({name: 'oriented JPEG', backend: res.backend, ...compare(pixels(res.canvas), pixels(ref.canvas))});
        return [res.canvas.width, res.canvas.height];
      });
      const benches = [];
      for (const [label, w, h, count] of [['preview', 640, 420, 16], ['export', 1920, 1320, 8]]) {
        const source = make(w + 63, h + 37);
        const timings = {webgpu: [], cpu: []};
        // Alternate implementations; record API latency with GPU copy/wait but no readback/encode.
        for (let i = -3; i < count; i++) for (const preferGPU of [true, false]) {
          const start = performance.now(), r = await warpQuad(source, q, w, h, {preferGPU}), ms = performance.now() - start;
          r.canvas.width = r.canvas.height = 1;
          if (i >= 0 && (r.backend === 'webgpu' || !preferGPU)) timings[r.backend].push(ms);
        }
        const percentile = data => {
          data.sort((a, b) => a - b);
          return data.length ? {p50: data[Math.ceil(data.length * .50) - 1], p95: data[Math.ceil(data.length * .95) - 1]} : null;
        };
        benches.push({label, size: [w, h], runs: count, webgpu: percentile(timings.webgpu), cpu: percentile(timings.cpu)});
        source.width = source.height = 1;
      }
      return {gpu, cases, orientation, tileError, exifSize, benches};
    });
    assert.deepEqual(data.orientation[0], data.orientation[1]);
    assert.deepEqual(data.orientation[2], data.orientation[3]);
    assert.deepEqual(data.exifSize, [173, 257]);
    assert.ok(data.tileError < 2, `CPU tile error ${data.tileError}`);
    const requireGPU = process.env.REQUIRE_GPU === '1';
    for (const row of data.cases) {
      if (requireGPU) assert.equal(row.backend, 'webgpu', JSON.stringify(row));
      assert.ok(row.maxAlpha <= 2 && row.maxPremul <= 3.1, JSON.stringify(row));
    }
    const resilience = await page.evaluate(async () => {
      if (!navigator.gpu || !await navigator.gpu.requestAdapter()) return null;
      const original = GPUAdapter.prototype.requestDevice, originalPop = GPUDevice.prototype.popErrorScope;
      const diagnostics = [];
      GPUDevice.prototype.popErrorScope = async function () {
        const err = await originalPop.call(this);
        if (err) diagnostics.push(err.message);
        return err;
      };
      let made = 0, device;
      // Use a new module instance so this test owns its own device and sets an artificial limit.
      GPUAdapter.prototype.requestDevice = async function (...args) {
        device = await original.apply(this, args);
        device.lost.then(info => diagnostics.push([info.reason, info.message]));
        diagnostics.push(device.limits.maxTextureDimension2D);
        if (++made === 1) Object.defineProperty(device, 'limits', {value: {maxTextureDimension2D: 64}});
        return device;
      };
      try {
        const {warpQuad} = await import('/tools/livecrop/quad-warp.mjs?device-qa');
        const c = Object.assign(document.createElement('canvas'), {width: 100, height: 100});
        c.getContext('2d').fillRect(0, 0, 100, 100);
        const q = [.1, .2, .9, .15, .8, .9, .01, .9];
        const aboveLimit = (await warpQuad(c, q, 99, 99)).backend;
        device?.destroy();
        await new Promise(resolve => setTimeout(resolve, 20));
        const immediate = (await warpQuad(c, q, 99, 99)).backend;
        await new Promise(resolve => setTimeout(resolve, 1050));
        const recovered = (await warpQuad(c, q, 99, 99)).backend;
        return {aboveLimit, immediate, recovered, made, diagnostics};
      } finally {
        GPUAdapter.prototype.requestDevice = original;
        GPUDevice.prototype.popErrorScope = originalPop;
      }
    });
    console.log(JSON.stringify({chrome: browser.version(), cpu: cpus()[0].model, adapters: system.gpu.devices, ...data, resilience, errors}, null, 2));
    if (requireGPU) {
      const {aboveLimit, immediate, recovered, made, diagnostics} = resilience;
      assert.deepEqual({aboveLimit, immediate, recovered, made}, {aboveLimit: 'cpu', immediate: 'cpu', recovered: 'webgpu', made: 2});
      assert.ok(diagnostics.some(event => Array.isArray(event) && event[0] === 'destroyed'));
    }
    assert.deepEqual(errors.filter(error => !error.includes('favicon.ico')), []);
  } finally {
    await browser?.close();
    await new Promise(resolve => server.close(resolve));
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
