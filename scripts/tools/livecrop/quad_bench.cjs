// Optional QA dependency only: Playwright Core via NODE_PATH; desktop Chrome installed.
// node quad_bench.cjs RUN/parity.json [site-root]; stdout is the measurement report.
const {chromium} = require('playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');

async function main() {
  assert.ok(process.argv[2], 'Provide the parity.json emitted by quad_train.py test');
  const fixture = JSON.parse(await fs.readFile(process.argv[2], 'utf8'));
  const root = path.resolve(process.argv[3] ?? path.join(__dirname, '../../../docs'));
  const requested = new Map();
  const server = http.createServer(async (req, res) => {
    const route = new URL(req.url, 'http://localhost').pathname;
    if (route === '/') return res.writeHead(200, {'content-type':'text/html'}).end('<meta charset="utf-8"><title>Quad Model QA</title>');
    const name = /^\/tools\/livecrop\/([A-Za-z0-9._-]+\.(bin|mjs))$/.exec(route);
    if (!name) return res.writeHead(404).end();
    try {
      const bytes = await fs.readFile(path.join(root, 'tools/livecrop', name[1]));
      requested.set(name[1], (requested.get(name[1]) ?? 0) + 1);
      res.writeHead(200, {'content-type':name[2] === 'mjs' ? 'text/javascript' : 'application/octet-stream',
        'cache-control':'no-store'}).end(bytes);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  let browser;
  try {
    browser = await chromium.launch({channel:'chrome', headless:true});
    const page = await browser.newPage();
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    const report = await page.evaluate(async ({png, expected, confidence}) => {
      const path = '/tools/livecrop/';
      const {QUAD_MODEL_FILE, loadQuadModel, predictQuad, suggestQuads} = await import(path+'quad-model.mjs');
      const {validQuad, outputSize} = await import(path+'quad.mjs');
      const c = document.createElement('canvas');
      c.height = c.width = 96;
      const ctx = c.getContext('2d', {willReadFrequently:true});
      const pixels = [];
      for (const src of png) {
        const image = new Image();
        image.src = `data:image/png;base64,${src}`;
        await image.decode();
        ctx.drawImage(image, 0, 0);
        pixels.push(ctx.getImageData(0, 0, 96, 96).data);
      }
      const coldStart = performance.now();
      await suggestQuads(pixels[0], 1200, 800, 0);
      const coldLoopbackMs = performance.now() - coldStart;
      const model = await loadQuadModel();
      const rows = [];
      for (let idx = 0; idx < pixels.length; idx++) {
        const pred = predictQuad(model, pixels[idx]);
        const q = (await suggestQuads(pixels[idx], 1200, 800, 0)).choices[0];
        const fixedRatio = (await suggestQuads(pixels[idx], 1200, 800, .8)).choices[0];
        const quad = q?.quad;
        rows.push({kind:q?.kind, valid:validQuad(quad), fixed_ratio_kind:fixedRatio?.kind,
          fixed_ratio_size:outputSize(fixedRatio.quad, 1200, 800, .8),
          normalized_top_slope:quad[3]-quad[1],
          diagonal_midpoint_distance:.5*Math.hypot(quad[0]+quad[4]-quad[2]-quad[6], quad[1]+quad[5]-quad[3]-quad[7]),
          corner_max_abs:Math.max(...pred.quad.map((v,i) => Math.abs(v - expected[idx][i]))),
          gate_max_abs:Math.abs(pred.confidence-confidence[idx]), score:pred.confidence});
      }
      const stats = times => {
        times.sort((a,b) => a-b);
        return {p50_ms:times[Math.ceil(times.length*.5)-1], p95_ms:times[Math.ceil(times.length*.95)-1]};
      };
      const timings = {quad:[], candidates:[]};
      const warmups = 30, runs = 120;
      // Alternate across held-out fixtures to exercise both gated and fallback paths.
      for (let i = 0; i < warmups + runs; i++) {
        const rgb = pixels[i % pixels.length];
        let start = performance.now();
        predictQuad(model, rgb);
        const dtQuad = performance.now()-start;
        start = performance.now();
        await suggestQuads(rgb, 1200, 800, .8);
        const dtCandidates = performance.now()-start;
        if (i >= warmups) {
          timings.quad.push(dtQuad);
          timings.candidates.push(dtCandidates);
        }
      }
      return {model_file:QUAD_MODEL_FILE, frames:pixels.length, warmup_runs:warmups, measured_runs:runs,
        backend:'CPU JavaScript', cold_loopback_fetch_unpack_and_candidates_ms:coldLoopbackMs,
        warm_quad_prediction:stats(timings.quad), warm_all_candidates:stats(timings.candidates),
        scope:'Warm timings exclude image decode, network transfer and warping. Cold timing includes localhost model downloads only, not internet latency.',
        fixtures:rows};
    }, {png:fixture.png_hex.map(s => Buffer.from(s, 'hex').toString('base64')),
      expected:fixture.quad, confidence:fixture.confidence});
    assert.equal(requested.get(report.model_file), 1);
    assert.ok(report.fixtures.every(row => row.valid && row.corner_max_abs < 2e-5 && row.gate_max_abs < 2e-5));
    const verified = report.fixtures.filter(row => row.kind === 'correction' && row.fixed_ratio_kind === 'correction' &&
      Math.abs(row.normalized_top_slope) > .015 && row.diagonal_midpoint_distance > .008);
    assert.ok(verified.length >= 1, 'expected at least one real held-out fixture with a rotated, projective correction');
    assert.ok(report.fixtures.some(row => row.kind === 'crop'));
    for (const row of verified) assert.ok(Math.abs(row.fixed_ratio_size.width/row.fixed_ratio_size.height-.8) < .01);
    Object.assign(report, {cpu:os.cpus()[0].model, os:`${os.platform()} ${os.release()}`, chromium:browser.version(),
      accepted_rotated_projective_fixtures:verified.length});
    console.log(JSON.stringify(report, null, 2));
  } finally {
    await browser?.close();
    await new Promise(resolve => server.close(resolve));
  }
}

main().catch(err => { console.error(err); process.exitCode = 1; });
