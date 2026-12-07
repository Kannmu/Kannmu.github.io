import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { createRequire } from 'node:module';
import { once } from 'node:events';
import { performance } from 'node:perf_hooks';

const [siteArg, outArg] = process.argv.slice(2);
assert.ok(siteArg && outArg && process.env.PLAYWRIGHT_ROOT);
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_ROOT);
const site = resolve(siteArg), out = resolve(outArg);
const root = '/tools/kannmu-culling/';
const model = JSON.parse(await readFile(resolve(site, '.' + root, 'model.json'), 'utf8'));
assert.equal(model.status, 'released');
const contentType = { '.html': 'text/html;charset=utf-8', '.css': 'text/css;charset=utf-8', '.mjs': 'text/javascript;charset=utf-8', '.js': 'text/javascript;charset=utf-8', '.json': 'application/json;charset=utf-8', '.svg': 'image/svg+xml', '.txt': 'text/plain;charset=utf-8', '.wasm': 'application/wasm' };
const traffic = [];
const server = createServer(async (req, res) => {
  const url = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
  traffic.push({ method: req.method, url });
  if (!['GET', 'HEAD'].includes(req.method)) { res.writeHead(405).end(); return; }
  try {
    let path = resolve(site, '.' + url);
    if (!path.startsWith(site + sep)) { res.writeHead(403).end(); return; }
    let info = await stat(path);
    if (info.isDirectory()) { path = resolve(path, 'index.html'); info = await stat(path); }
    res.writeHead(200, { 'Content-Type': contentType[extname(path)] ?? 'application/octet-stream', 'Content-Length': info.size });
    if (req.method === 'HEAD') res.end(); else createReadStream(path).pipe(res);
  } catch { res.writeHead(404).end(); }
});
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const origin = `http://127.0.0.1:${server.address().port}`;
const flags = ['--disable-gpu'];
if (process.env.CULLING_NATIVE === '1') flags.push('--enable-features=WebMCP,WebMCPTesting,DevToolsWebMCPSupport', '--enable-blink-features=WebMCP');
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: flags });
const checked = {};
const contexts = [];
const errors = [];
async function context(options) {
  const ctx = await browser.newContext(options);
  contexts.push(ctx);
  await ctx.route('**/*', route => route.request().url().startsWith(origin) ? route.continue() : route.abort());
  const page = await ctx.newPage();
  page.on('pageerror', error => errors.push(error.message));
  page.setDefaultTimeout(13_000);
  return { ctx, page };
}
function synthetic(page) {
  return page.evaluate(() => [0, 1, 2, 3].map((id) => {
    const canvas = document.createElement('canvas'); canvas.width = 120 + id * 20; canvas.height = 96;
    const ctx = canvas.getContext('2d');
    if (id === 0) {
      ctx.fillStyle = '#aaa'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    } else if (id === 1) {
      const fill = ctx.createLinearGradient(0, 0, 0, canvas.height);
      fill.addColorStop(0, '#7697b4'); fill.addColorStop(1, '#e2ba80');
      ctx.fillStyle = fill; ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#324b4a'; ctx.beginPath(); ctx.moveTo(0, 90); ctx.lineTo(107, 40); ctx.lineTo(190, 96); ctx.fill();
    } else {
      for (let x = 0; x < canvas.width; x += 2) for (let y = 0; y < canvas.height; y += 2) {
        ctx.fillStyle = `rgb(${(x * (33 + id) + y * 17) & 255} ${(x * 99 + y * 33) & 255} ${(x * 40 + y * 73) & 255})`;
        ctx.fillRect(x, y, 2, 2);
      }
    }
    const type = ['image/jpeg', 'image/png', 'image/webp', 'image/jpeg'][id];
    return { type, bytes: canvas.toDataURL(type).split(',')[1] };
  }));
}

try {
  await mkdir(out, { recursive: true });
  const { ctx, page } = await context({ viewport: { width: 1240, height: 900 }, colorScheme: 'light', acceptDownloads: true });
  let cdp, nativeTools = [];
  if (process.env.CULLING_NATIVE === '1') {
    cdp = await ctx.newCDPSession(page);
    cdp.on('WebMCP.toolsAdded', ({ tools }) => { nativeTools.push(...tools); });
    await cdp.send('WebMCP.enable');
  } else {
    await page.addInitScript(() => {
      globalThis.qaTools = new Map();
      Object.defineProperty(document, 'modelContext', { value: {
        registerTool(tool, { signal }) { qaTools.set(tool.name, tool); signal.addEventListener('abort', () => qaTools.delete(tool.name)); },
      } });
    });
  }
  await page.goto(origin + root);
  await page.getByRole('button', { name: 'Choose photos' }).waitFor();
  assert.ok(!traffic.some(({ url }) => url === root + 'model.json'), 'first paint should not load the model');
  const inputImages = await synthetic(page);
  const suffix = ['jpg', 'png', 'webp', 'jpg'];
  const payloads = inputImages.map(({ bytes, type }, i) => ({ name: `${i === 0 ? '=example' : 'shot-' + i}.${suffix[i]}`, mimeType: type, buffer: Buffer.from(bytes, 'base64') }));
  const input = page.locator('[data-cull-files]');
  const cards = page.locator('.cull-card');
  const galleryNames = () => cards.locator('.cull-name').allTextContents();
  const galleryScores = () => cards.evaluateAll(nodes => nodes.map(x => Number(x.dataset.score)));
  const picker = page.getByRole('button', { name: 'Choose photos' });
  await picker.focus();
  await page.keyboard.press('Tab'); await page.keyboard.press('Shift+Tab');
  assert.equal(await picker.evaluate(element => getComputedStyle(element).outlineStyle), 'solid');
  const fileChooser = page.waitForEvent('filechooser');
  await page.keyboard.press('Enter');
  await (await fileChooser).setFiles([...payloads, { name: 'invalid.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('not a jpeg') }]);
  await page.getByText('4 ranked, 1 skipped.').waitFor();
  assert.equal(await cards.count(), 4);
  const uiScores = await galleryScores(), uiNames = await galleryNames();
  assert.deepEqual(uiScores, [...uiScores].sort((a, b) => b - a));
  assert.ok(new Set(uiScores).size > 1, 'model must not replace real scores with a constant');
  await page.locator('.cull-frame img[src]').first().waitFor();
  const first = cards.first().getByRole('button');
  await first.focus(); await page.keyboard.press('Enter');
  await page.getByRole('dialog').waitFor();
  await page.keyboard.press('Escape');
  await page.getByRole('dialog').waitFor({ state: 'hidden' });
  assert.equal(await first.evaluate(el => document.activeElement === el), true);
  await page.locator('.cull-issues summary').click();
  assert.match(await page.locator('.cull-issues li').first().textContent(), /invalid\.jpg/);
  const downloaded = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download CSV' }).click();
  const csv = await readFile(await (await downloaded).path(), 'utf8');
  assert.match(csv, /rank,photo,score,model_version,issue/);
  assert.match(csv, /'\=example\.jpg/);
  assert.match(csv, /"invalid.jpg",,"[^"]+","type"/);
  await page.screenshot({ path: resolve(out, 'en-desktop-ranked.png'), fullPage: true });

  const agentInput = { photos: inputImages.map(({ bytes }, i) => ({ id: `agent-${i}`, imageBase64: bytes })).concat({ id: 'bad', imageBase64: 'Z2FyYmFnZQ==' }), limit: 3 };
  let toolResponse;
  if (cdp) {
    const tool = nativeTools.find(t => t.name === 'kannmu_culling_rank');
    assert.ok(tool, `Native Chrome registration missing; modelContext=${await page.evaluate(() => 'modelContext' in document)}`);
    const response = once(cdp, 'WebMCP.toolResponded');
    const result = await cdp.send('WebMCP.invokeTool', { frameId: tool.frameId, ...(tool.toolId ? { toolId: tool.toolId } : { toolName: tool.name }), input: agentInput });
    const [event] = await response;
    assert.equal(event.invocationId, result.invocationId);
    assert.equal(event.status, 'Completed', event.errorText);
    toolResponse = typeof event.output === 'string' ? JSON.parse(event.output) : event.output;
    checked.nativeWebMCP = true;
  } else {
    toolResponse = await page.evaluate(input => qaTools.get('kannmu_culling_rank').execute(input), agentInput);
    assert.equal(await page.evaluate(async () => {
      const tool = qaTools.get('kannmu_culling_rank');
      try { await tool.execute({ photos: [{ id: 'rejected', imageBase64: 'file:///local.jpg' }] }); } catch { return true; }
    }), true);
    checked.mockedWebMCP = true;
  }
  assert.equal(toolResponse.nextOffset, 3);
  assert.equal(toolResponse.total, 4);
  assert.deepEqual(toolResponse.rows.map(row => row.score), uiScores.slice(0, 3));
  assert.deepEqual(toolResponse.issues, [{ id: 'bad', reason: 'type' }]);
  assert.deepEqual(await galleryNames(), uiNames, 'agent input must not affect local photos');

  assert.equal(await page.locator('a[hreflang="zh-CN"]').count(), 1);
  const zhLink = page.locator('a[hreflang="zh-CN"]');
  await zhLink.click();
  await page.getByRole('button', { name: '选择照片', exact: true }).waitFor();
  assert.equal(await page.locator('html').getAttribute('lang'), 'zh-CN');
  assert.equal(await page.getByRole('link', { name: '全部工具' }).getAttribute('href'), '/zh/tools/');
  const album = resolve(out, 'qa-album');
  await mkdir(resolve(album, 'nested'), { recursive: true });
  const count = 1001;
  for (let first = 0; first < count; first += 64) {
    await Promise.all(Array.from({ length: Math.min(64, count - first) }, (_, i) => {
      const j = i + first, entry = payloads[j % payloads.length];
      return writeFile(resolve(album, j % 4 ? 'nested' : '', `sample-${j}.${suffix[j % payloads.length]}`), entry.buffer);
    }));
  }
  await writeFile(resolve(album, 'ignored.txt'), 'not a photo');
  const start = performance.now();
  const folder = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: '选择文件夹' }).click();
  await (await folder).setFiles(album);
  await page.getByText('已排序 1,001 张，跳过 1 个文件。').waitFor({ timeout: 60_000 });
  assert.equal(await cards.count(), 30);
  assert.match((await galleryNames()).join(' '), /^qa-album\//);
  checked.folderFiles = count;
  checked.largeBatchMs = Math.round(performance.now() - start);
  await page.getByRole('button', { name: '下一页' }).click();
  assert.match(await cards.first().getAttribute('class'), /cull-card/);
  assert.equal(await cards.first().locator('[data-rank]').textContent(), '#31');
  await page.getByRole('button', { name: '上一页' }).click();
  assert.equal(await cards.first().locator('[data-rank]').textContent(), '#1');
  await page.getByRole('button', { name: '清空本批' }).click();
  assert.equal(await cards.count(), 0);
  await page.locator('[data-cull-directory]').setInputFiles(album);
  await page.getByRole('button', { name: '停止评分' }).click();
  await page.getByText(/已停止，共检查/).waitFor();
  checked.cancellation = true;

  const { page: mobile } = await context({ viewport: { width: 375, height: 810 }, colorScheme: 'dark', isMobile: true, deviceScaleFactor: 1 });
  await mobile.addInitScript(() => {
    Object.defineProperty(document, 'modelContext', { value: undefined });
    Object.defineProperty(window, 'OffscreenCanvas', { value: undefined });
  });
  await mobile.goto(origin + root + 'zh/');
  await mobile.locator('[data-cull-files]').setInputFiles(payloads);
  await mobile.getByText('已排序 4 张，跳过 0 个文件。').waitFor();
  assert.deepEqual(await mobile.locator('.cull-card').evaluateAll(nodes => nodes.map(x => Number(x.dataset.score))), uiScores);
  assert.equal(await mobile.locator('body').evaluate(body => body.scrollWidth <= document.documentElement.clientWidth), true);
  await mobile.locator('.cull-frame img[src]').first().waitFor();
  await mobile.screenshot({ path: resolve(out, 'zh-mobile-ranked.png'), fullPage: true });
  checked.fallbackMatches = true;
  for (const [locale, theme, viewport] of [['', 'dark', { width: 390, height: 844 }], ['zh/', 'light', { width: 1200, height: 900 }]]) {
    const { page: themed } = await context({ colorScheme: theme, viewport });
    await themed.goto(origin + root + locale);
    await themed.locator('[data-cull-pick]').waitFor();
    assert.equal(await themed.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
    await themed.screenshot({ path: resolve(out, `${locale ? 'zh-desktop' : 'en-mobile'}-empty.png`), fullPage: true });
  }

  const { page: offline } = await context();
  await offline.route(`**${root}model.json`, route => route.fulfill({ status: 404 }));
  await offline.goto(origin + root);
  await offline.locator('[data-cull-files]').setInputFiles(payloads);
  await offline.getByText(/Could not start or finish/).waitFor();
  assert.equal(await offline.locator('.cull-card').count(), 0);
  await offline.unroute(`**${root}model.json`);
  await offline.getByRole('button', { name: 'Retry scoring' }).click();
  await offline.getByText('4 ranked, 0 skipped.').waitFor();
  checked.retry = true;
  const { page: noJs } = await context({ javaScriptEnabled: false });
  await noJs.goto(origin + root);
  await noJs.getByText(/The browser gives each readable photo/).waitFor();
  assert.ok(!await noJs.locator('[data-cull-pick]').isVisible());
  checked.noJS = true;
  if (process.env.CULLING_PERF_DIR) {
    const { readdir } = await import('node:fs/promises');
    const dir = resolve(process.env.CULLING_PERF_DIR);
    const files = (await readdir(dir, { withFileTypes: true }))
      .filter(x => x.isFile() && /\.(jpe?g|png|webp)$/iu.test(x.name))
      .sort((a, b) => a.name < b.name ? -1 : a.name === b.name ? 0 : 1)
      .slice(0, 60).map(x => resolve(dir, x.name));
    assert.ok(files.length >= 24, 'A timing album needs at least 24 images');
    const { page: perf } = await context();
    await perf.goto(origin + root);
    await perf.evaluate(() => {
      const picker = document.createElement('input');
      picker.type = 'file'; picker.multiple = true; picker.id = 'perf-files';
      picker.hidden = true;
      document.body.append(picker);
    });
    await perf.locator('#perf-files').setInputFiles(files);
    checked.timings = await perf.evaluate(async root => {
      const { openProcessor } = await import(`${root}rank.mjs`);
      const { loadScorer } = await import(`${root}model.mjs`);
      const files = Array.from(document.querySelector('#perf-files').files);
      const stat = x => {
        const y = [...x].sort((a, b) => a - b);
        const p = q => Number(y[Math.max(0, Math.ceil(y.length*q) - 1)].toFixed(2));
        return { median: p(.5), p95: p(.95), max: p(1) };
      };
      const proc = await openProcessor();
      const times = [], pure = [], issues = {}, sizes = [];
      let initMs;
      try {
        const t = performance.now();
        await proc.run('load');
        initMs = performance.now() - t;
        let warm = false;
        for (const file of files) {
          const start = performance.now();
          try {
            const out = await proc.run('score', file);
            if (!Number.isFinite(out.logit)) throw new Error('Invalid timed inference');
            if (warm) { times.push(performance.now() - start); sizes.push(file.size); }
            warm = true;
          } catch (error) {
            if (!['size', 'decode', 'type', 'animated'].includes(error?.code)) throw error;
            issues[error.code] = (issues[error.code] ?? 0) + 1;
          }
        }
      } finally { proc.close(); }
      if (times.length < 24) throw new Error(`Not enough timed images: ${JSON.stringify(issues)}`);
      const model = await loadScorer(), pixels = new Uint8Array(model.viewSide ** 2 * 3).fill(127);
      await model.scoreView(pixels);
      for (let i = 0; i < files.length; i++) {
        const start = performance.now(); await model.scoreView(pixels); pure.push(performance.now() - start);
      }
      return { samples: times.length, excluded: issues, coldLoopbackInitMs: Number(initMs.toFixed(2)),
        photoDecodeAndScoreMs: stat(times), tensorInferenceMs: stat(pure), fileBytes: stat(sizes) };
    }, root);
  }
  assert.ok(traffic.every(({ method }) => method === 'GET' || method === 'HEAD'));
  assert.deepEqual(errors, []);
  const result = { browser: browser.version(), model: model.sha256, ...checked };
  await writeFile(resolve(out, process.env.CULLING_NATIVE === '1' ? 'browser-native.json' : 'browser.json'), JSON.stringify(result, null, 2) + '\n');
  console.log(result);
} finally {
  for (const ctx of contexts) await ctx.close();
  await browser.close();
  server.close();
}
