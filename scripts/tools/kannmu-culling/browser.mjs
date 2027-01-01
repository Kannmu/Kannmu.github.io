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
  const { pathname, search } = new URL(req.url, 'http://127.0.0.1');
  const url = decodeURIComponent(pathname);
  traffic.push({ method: req.method, url, search });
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

async function gateScoreReplies(page) {
  // Intercept delivery, not computation: load and per-photo replies come from the
  // actual worker and model. Keep the fixture local to the live-pool scenario.
  await page.addInitScript(workerPath => {
    const NativeWorker = globalThis.Worker;
    const held = [];
    const forwarded = new WeakSet();
    const submitted = [];
    let holdLoad = true;
    globalThis.cullReplies = {
      held: () => held.map(({ key }) => key),
      submitted: () => [...submitted],
      release(key) {
        const i = held.findIndex(entry => entry.key === key);
        if (i === -1) throw new Error(`No worker reply waiting for ${key}`);
        const [{ worker, event }] = held.splice(i, 1);
        if (key === 'load') holdLoad = false;
        forwarded.add(event);
        worker.dispatchEvent(event);
        return event.data.result?.score;
      },
    };
    globalThis.Worker = class extends NativeWorker {
      #request;
      #scoring;
      constructor(url, options) {
        super(url, options);
        this.#scoring = new URL(url, location.href).pathname === workerPath;
        if (!this.#scoring) return;
        this.addEventListener('message', event => {
          if (forwarded.has(event)) return;
          const { method, name } = this.#request ?? {};
          if (method !== 'score' && !(holdLoad && method === 'load')) return;
          event.stopImmediatePropagation();
          held.push({ key: name ?? method, worker: this, event: new MessageEvent('message', { data: event.data }) });
        });
      }
      postMessage(message, transfer) {
        if (this.#scoring) {
          this.#request = { method: message.method, name: message.blob?.name };
          if (message.method === 'score') submitted.push(this.#request.name);
        }
        if (transfer === undefined) return super.postMessage(message);
        return super.postMessage(message, transfer);
      }
    };
  }, root + 'worker.mjs');
  return {
    wait: key => page.waitForFunction(key => globalThis.cullReplies.held().includes(key), key),
    release: key => page.evaluate(key => globalThis.cullReplies.release(key), key),
    submitted: () => page.evaluate(() => globalThis.cullReplies.submitted()),
  };
}

async function checkLivePool(page, out, payloads, uiNames, uiScores) {
  const gate = await gateScoreReplies(page);
  await page.goto(origin + root);
  const gallery = page.locator('[data-cull-gallery]');
  const cards = gallery.locator('.cull-card');
  const scored = gallery.locator('.cull-card[data-score]');
  const names = locator => locator.locator('.cull-name').allTextContents();
  const card = name => cards.filter({ has: page.getByText(name, { exact: true }) });
  const scores = () => scored.evaluateAll(nodes => nodes.map(node => Number(node.dataset.score)));
  const selected = () => names(cards.filter({ has: page.locator('[data-cull-select]:checked') }));
  const finished = (ranked, skipped = 0) => page.getByText(`${ranked} ranked, ${skipped} skipped.`, { exact: true }).waitFor();
  const remove = page.getByRole('button', { name: 'Remove selected' }).and(page.locator('[data-cull-delete]'));
  const stop = page.locator('[data-cull-stop]');
  const csv = page.locator('[data-cull-csv]');
  const picker = page.getByRole('button', { name: 'Add photos' });
  async function add(...files) {
    const chooser = page.waitForEvent('filechooser');
    await picker.click();
    await (await chooser).setFiles(files);
  }
  async function releasePhoto(photo) {
    await gate.wait(photo.name);
    const actual = await gate.release(photo.name);
    assert.ok(Number.isFinite(actual), `Expected real model result for ${photo.name}`);
  }
  async function csvText() {
    const download = page.waitForEvent('download');
    await csv.click();
    return readFile(await (await download).path(), 'utf8');
  }
  const photo = (name, rank) => {
    const source = payloads.find(entry => entry.name === uiNames[rank]);
    return { ...source, name: `${name}.${extname(source.name).slice(1)}` };
  };
  const low = photo('first-low', 3), high = photo('first-high', 0);
  const before = photo('append-before', 1), late = photo('remove-in-flight', 2);
  const between = photo('append-between', 2), paused = photo('append-while-paused', 3);

  await add(low, high);
  await gate.wait('load');
  await card(low.name).getByText('Queued', { exact: true }).waitFor();
  await add(before, late);
  await card(late.name).getByText('Queued', { exact: true }).waitFor();
  assert.deepEqual(await names(cards), [low.name, high.name, before.name, late.name]);
  assert.equal(await scored.count(), 0);
  assert.deepEqual(await gate.submitted(), []);
  await gate.release('load');

  await releasePhoto(low);
  await scored.first().waitFor();
  await gate.wait(high.name);
  assert.deepEqual(await names(scored), [low.name]);
  assert.deepEqual(await scores(), [uiScores[3]]);
  assert.ok(await stop.isVisible(), 'partial results must appear while scoring is still active');
  const partialCSV = await csvText();
  assert.ok(partialCSV.includes(low.name));
  assert.ok(!partialCSV.includes(high.name));

  const lowCheckbox = card(low.name).getByRole('checkbox', { name: `Select photo: ${low.name}` });
  await lowCheckbox.check();
  await add(between);
  await card(between.name).getByText('Queued', { exact: true }).waitFor();
  await releasePhoto(high);
  await gate.wait(before.name);
  await page.waitForFunction(name => document.querySelector('.cull-card[data-score] .cull-name')?.textContent === name, high.name);
  assert.deepEqual(await names(scored), [high.name, low.name]);
  assert.deepEqual(await scores(), [uiScores[0], uiScores[3]]);
  assert.deepEqual(await selected(), [low.name], 'selection follows identity when a new photo outranks it');
  await lowCheckbox.uncheck();

  await releasePhoto(before);
  await gate.wait(late.name);
  await card(late.name).getByText('Queued', { exact: true }).waitFor();
  await card(late.name).getByRole('checkbox', { name: `Select photo: ${late.name}` }).check();
  await remove.click();
  await card(late.name).waitFor({ state: 'detached' });
  await releasePhoto(late); // Deliver the real success after its original row has gone.
  await gate.wait(between.name);
  assert.equal(await card(late.name).count(), 0);
  assert.deepEqual(await names(scored), [high.name, before.name, low.name]);
  const beforeStop = await scores();

  await stop.click();
  const resume = page.getByRole('button', { name: 'Resume scoring' });
  await resume.waitFor();
  await releasePhoto(between); // This reply belongs to the stopped run.
  await page.locator('[data-cull-drop] h2').evaluate((target, payload) => {
    const dataTransfer = new DataTransfer();
    const bytes = Uint8Array.from(atob(payload.base64), char => char.charCodeAt(0));
    dataTransfer.items.add(new File([bytes], payload.name, { type: payload.mimeType }));
    const event = new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer });
    if (target.dispatchEvent(event)) throw new Error('Photo drop was not accepted');
  }, { name: paused.name, mimeType: paused.mimeType, base64: paused.buffer.toString('base64') });
  await card(paused.name).getByText('Paused', { exact: true }).waitFor();
  await card(between.name).getByText('Paused', { exact: true }).waitFor();
  assert.deepEqual(await scores(), beforeStop);
  const beforeResume = [low.name, high.name, before.name, late.name, between.name];
  assert.deepEqual(await gate.submitted(), beforeResume);
  await resume.click();
  await releasePhoto(between);
  await releasePhoto(paused);
  await finished(5);
  assert.deepEqual(await gate.submitted(), [...beforeResume, between.name, paused.name], 'resume should only score pending items');
  assert.deepEqual(await scores(), [uiScores[0], uiScores[1], uiScores[2], uiScores[3], uiScores[3]]);
  assert.ok(!(await csvText()).includes(late.name));

  // Add a folder after completion; the earlier picker entries stay in the pool.
  const after = photo('append-after', 1);
  const folder = resolve(out, 'pool-append');
  await mkdir(resolve(folder, 'nested'), { recursive: true });
  await writeFile(resolve(folder, 'nested', after.name), after.buffer);
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Add folder' }).click();
  await (await chooser).setFiles(folder);
  await releasePhoto(after);
  await finished(6);
  assert.deepEqual(await gate.submitted(), [...beforeResume, between.name, paused.name, after.name]);
  assert.ok((await names(scored)).includes(`pool-append/nested/${after.name}`));
  assert.deepEqual(await scores(), [uiScores[0], uiScores[1], uiScores[1], uiScores[2], uiScores[3], uiScores[3]]);

  // Use real pointer input and start over the gutter, not a clickable card.
  await scored.first().scrollIntoViewIfNeeded();
  const [first, second, third] = await Promise.all([0, 1, 2].map(index => scored.nth(index).boundingBox()));
  assert.ok(first.y === second.y && second.y === third.y && third.x > second.x + second.width,
    'rectangle fixture requires three cards and a gutter on the first row');
  const x = (second.x + second.width + third.x) / 2, y = first.y + 5;
  assert.equal(await gallery.evaluate((el, point) => document.elementFromPoint(...point) === el, [x, y]), true);
  const rectangleNames = (await names(scored)).slice(0, 2);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(first.x + first.width / 2, first.y + first.height / 2, { steps: 10 });
  await page.locator('[data-cull-overlay]').waitFor();
  await page.mouse.up();
  assert.deepEqual(await selected(), rectangleNames);
  assert.equal(await page.getByRole('dialog').isVisible(), false);
  await remove.click();
  await finished(4);
  assert.deepEqual(await selected(), []);
  const remaining = await names(scored);
  assert.ok(rectangleNames.every(name => !remaining.includes(name)));

  // Reach a real named checkbox through Tab; Space must toggle it without opening preview.
  const keyboardName = remaining[0];
  const checkbox = card(keyboardName).getByRole('checkbox', { name: `Select photo: ${keyboardName}` });
  assert.equal(await checkbox.evaluate(node => node instanceof HTMLInputElement && node.type === 'checkbox'), true);
  await csv.focus();
  const focused = () => checkbox.evaluate(node => document.activeElement === node);
  for (let step = 0; step < 12 && !(await focused()); step++) await page.keyboard.press('Tab');
  assert.equal(await focused(), true, 'selection checkbox must be reachable with Tab');
  assert.equal(await checkbox.evaluate(node => node.matches(':focus-visible')), true);
  await page.keyboard.press('Space');
  assert.deepEqual(await selected(), [keyboardName]);
  await page.keyboard.press('Space');
  assert.deepEqual(await selected(), []);
  await page.keyboard.press('Space');
  assert.equal(await page.getByRole('dialog').isVisible(), false);
  await page.keyboard.press('Delete');
  await finished(3);
  assert.deepEqual(await names(scored), remaining.slice(1));
  const remainingCSV = await csvText();
  for (const removed of [...rectangleNames, keyboardName, late.name]) assert.ok(!remainingCSV.includes(removed));
  assert.ok(remaining.slice(1).every(name => remainingCSV.includes(name)));
  await page.getByRole('button', { name: 'Clear pool' }).click();
  assert.equal(await cards.count(), 0);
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
  await page.getByRole('button', { name: 'Add photos' }).waitFor();
  assert.ok(!traffic.some(({ url }) => url === root + 'model.json'), 'first paint should not load the model');
  const appAssets = [root + 'app.mjs', root + 'rank.mjs', '/tools/shared/marquee-selection.mjs',
    '/tools/shared/csv-export.mjs', '/tools/shared/file-intake.mjs'];
  const [appFingerprint, ...dependencies] = appAssets.map(path => traffic.filter(({ url }) => url === path).map(({ search }) => search));
  assert.equal(appFingerprint.length, 1, 'entry must load once');
  assert.match(appFingerprint[0], /^\?v=[0-9a-f]{12}$/);
  for (const [index, fingerprints] of dependencies.entries()) {
    assert.deepEqual(fingerprints, appFingerprint, `${appAssets[index + 1]} must use the entry fingerprint`);
  }
  checked.moduleFingerprint = appFingerprint[0].slice(3);
  const inputImages = await synthetic(page);
  const suffix = ['jpg', 'png', 'webp', 'jpg'];
  const payloads = inputImages.map(({ bytes, type }, i) => ({ name: `${i === 0 ? '=example' : 'shot-' + i}.${suffix[i]}`, mimeType: type, buffer: Buffer.from(bytes, 'base64') }));
  const cards = page.locator('.cull-card');
  const scored = page.locator('.cull-card[data-score]');
  const galleryNames = () => cards.locator('.cull-name').allTextContents();
  const galleryScores = () => scored.evaluateAll(nodes => nodes.map(x => Number(x.dataset.score)));
  const picker = page.getByRole('button', { name: 'Add photos' });
  await picker.focus();
  await page.keyboard.press('Tab'); await page.keyboard.press('Shift+Tab');
  assert.equal(await picker.evaluate(element => getComputedStyle(element).outlineStyle), 'solid');
  const fileChooser = page.waitForEvent('filechooser');
  await picker.press('Enter');
  await (await fileChooser).setFiles([...payloads, { name: 'invalid.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('not a jpeg') }]);
  await page.getByText('4 ranked, 1 skipped.').waitFor();
  assert.equal(await cards.count(), 5);
  assert.equal(await scored.count(), 4);
  assert.equal(await cards.filter({ has: page.getByText('invalid.jpg', { exact: true }) }).getAttribute('data-score'), null);
  const uiScores = await galleryScores(), uiNames = await scored.locator('.cull-name').allTextContents();
  const poolNames = await galleryNames();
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
  assert.deepEqual(await galleryNames(), poolNames, 'agent input must not affect local photos');

  const { page: live } = await context({ viewport: { width: 1240, height: 900 }, acceptDownloads: true });
  await checkLivePool(live, out, payloads, uiNames, uiScores);
  checked.livePool = ['append before/during/after scoring', 'live ranking and CSV', 'rectangle and button removal',
    'in-flight removal and late reply', 'stop and resume pending photos', 'keyboard checkbox and Delete'];

  assert.equal(await page.locator('a[hreflang="zh-CN"]').count(), 1);
  const zhLink = page.locator('a[hreflang="zh-CN"]');
  await zhLink.click();
  await page.getByRole('button', { name: '添加照片', exact: true }).waitFor();
  assert.equal(await page.locator('html').getAttribute('lang'), 'zh-CN');
  const tools = page.locator('#siteNav').getByRole('link', { name: '工具', exact: true });
  assert.equal(await tools.getAttribute('href'), '/zh/tools/');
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
  await page.getByRole('button', { name: '添加文件夹' }).click();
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
  await page.getByRole('button', { name: '清空照片池' }).click();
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
  assert.deepEqual(await mobile.locator('.cull-card[data-score]').evaluateAll(nodes => nodes.map(x => Number(x.dataset.score))), uiScores);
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
  assert.equal(await offline.locator('.cull-card').count(), payloads.length, 'load failure keeps photos in the pool');
  assert.equal(await offline.locator('.cull-card[data-score]').count(), 0);
  await offline.unroute(`**${root}model.json`);
  await offline.getByRole('button', { name: 'Retry scoring' }).click();
  await offline.getByText('4 ranked, 0 skipped.').waitFor();
  checked.retry = true;
  const { page: noJs } = await context({ javaScriptEnabled: false });
  await noJs.goto(origin + root);
  await noJs.locator('noscript [data-tool-fallback]').getByText('each readable photo gets a score from 0 to 100').waitFor();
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
