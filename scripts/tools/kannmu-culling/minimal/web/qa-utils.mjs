import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { TOOL_PATH } from './lib.mjs';

export const CHROMIUM_FLAGS = [
  '--disable-gpu', '--disable-webgpu', '--disable-accelerated-2d-canvas', '--disable-background-networking',
  '--enable-features=WebMCP,WebMCPTesting,DevToolsWebMCPSupport', '--enable-blink-features=WebMCP',
];

export async function launch() {
  const { PLAYWRIGHT_ROOT, CHROME_PATH } = process.env;
  if (!PLAYWRIGHT_ROOT || !CHROME_PATH) throw new Error('Set PLAYWRIGHT_ROOT and CHROME_PATH to the pinned Niu-Lab browser tools');
  const { chromium } = createRequire(import.meta.url)(PLAYWRIGHT_ROOT);
  return chromium.launch({ executablePath: CHROME_PATH, args: CHROMIUM_FLAGS });
}

export async function browserPage(browser, origin) {
  const context = await browser.newContext({ locale: 'en-US', viewport: { width: 1240, height: 900 }, acceptDownloads: true, serviceWorkers: 'block' });
  const network = { external: 0, nonRead: 0, websocket: 0 };
  context.on('request', request => {
    if (!request.url().startsWith(origin + '/')) network.external++;
    if (!['GET', 'HEAD'].includes(request.method()) || request.postData() !== null) network.nonRead++;
  });
  await context.route('**/*', route => route.request().url().startsWith(origin + '/') &&
    ['GET', 'HEAD'].includes(route.request().method()) ? route.continue() : route.abort());
  const page = await context.newPage();
  page.on('websocket', () => network.websocket++);
  const crashes = [], errors = [];
  page.on('crash', () => crashes.push('Chromium reported a page crash'));
  page.on('pageerror', error => errors.push(error.message));
  page.setDefaultTimeout(25_000);
  async function navigate(path = TOOL_PATH) {
    const response = await page.goto(origin + path);
    if (!response?.ok()) throw new Error(`Private preview returned ${response?.status()}`);
    await page.locator('[data-cull-pick]').waitFor();
  }
  return { context, page, network, crashes, errors, navigate };
}

export function assertRuntime(value, preview) {
  assert.equal(value.backend, 'wasm');
  assert.equal(value.requestedBackend, 'wasm');
  assert.deepEqual(value.executionProviders, ['wasm']);
  assert.equal(value.numThreads, 1);
  assert.equal(value.proxy, false);
  assert.equal(value.ortVersion, '1.31.1');
  assert.equal(value.modelSha256, preview.artifact.sha256);
  assert.equal(value.resizeSha256, preview.resize_sha256);
}

function percentile(sorted, fraction) {
  const position = (sorted.length - 1) * fraction;
  const below = Math.floor(position), above = Math.ceil(position);
  return sorted[below] + (sorted[above] - sorted[below]) * (position - below);
}

export function distribution(values) {
  if (!values.length || values.some(x => !Number.isFinite(x))) throw new Error('Invalid measurement data');
  const sorted = [...values].sort((a, b) => a - b);
  return { n: sorted.length, min: sorted[0], median: percentile(sorted, .5), p95: percentile(sorted, .95),
    max: sorted.at(-1), mean: sorted.reduce((total, x) => total + x, 0) / sorted.length };
}

function averageRanks(values) {
  const order = values.map((value, i) => ({ value, i })).sort((a, b) => a.value - b.value);
  const ranks = new Float64Array(order.length);
  for (let from = 0; from < order.length;) {
    let to = from + 1;
    while (to < order.length && order[to].value === order[from].value) to++;
    for (let p = from; p < to; p++) ranks[order[p].i] = (from + 1 + to) / 2;
    from = to;
  }
  return ranks;
}

export function spearman(a, b) {
  if (a.length !== b.length || a.length < 2 || [...a, ...b].some(value => !Number.isFinite(value))) throw new Error('Invalid Spearman inputs');
  const x = averageRanks(a), y = averageRanks(b), center = (a.length + 1) / 2;
  let xy = 0, xx = 0, yy = 0;
  for (let i = 0; i < a.length; i++) {
    const dx = x[i] - center, dy = y[i] - center;
    xy += dx * dy; xx += dx * dx; yy += dy * dy;
  }
  return xx && yy ? Math.max(-1, Math.min(1, xy / Math.sqrt(xx * yy))) : null;
}

export async function pickerFiles(page, selector, files) {
  // Use the real native file chooser for the actual UI tests.
  const [chosen] = await Promise.all([page.waitForEvent('filechooser'), page.locator(selector).click()]);
  await chosen.setFiles(files);
}

export async function done(page, n) {
  const status = page.locator('[data-cull-status]');
  await page.waitForFunction(() => {
    const text = document.querySelector('[data-cull-status]')?.textContent;
    return text?.includes(' ranked, ') || text?.startsWith('Could not ') || text?.startsWith('No photos');
  }, undefined, { timeout: 900_000 });
  const actual = await status.textContent();
  const expected = `${n.toLocaleString('en-US')} ranked, 0 skipped.`;
  if (actual !== expected) {
    const issues = await page.locator('[data-cull-issues] li').allTextContents();
    const error = new Error(`Expected ${expected} Actual: ${actual}`);
    error.measured = { expected_images: n, actual_status: actual, issue_examples: issues };
    throw error;
  }
}

export async function viewRows(page) {
  return page.locator('.cull-card').evaluateAll(nodes => nodes.map(node => ({
    id: node.querySelector('.cull-name').textContent,
    rank: Number(node.querySelector('[data-rank]').textContent.slice(1).replaceAll(',', '')),
    score: Number(node.dataset.score),
  })));
}

export async function nativeClient(context, page) {
  const cdp = await context.newCDPSession(page);
  const tools = [], deliveries = new Map(), waiters = new Map();
  cdp.on('WebMCP.toolsAdded', event => tools.push(...event.tools));
  cdp.on('WebMCP.toolResponded', event => {
    const waiter = waiters.get(event.invocationId);
    if (waiter) { waiters.delete(event.invocationId); waiter(event); }
    else deliveries.set(event.invocationId, event);
  });
  await cdp.send('WebMCP.enable');
  return {
    cdp,
    checked() {
      const tool = tools.find(row => row.name === 'kannmu_culling_rank');
      assert.ok(tool, 'Native Chromium WebMCP did not register the Culling tool');
      return tool;
    },
    async call(tool, input) {
      const { invocationId } = await cdp.send('WebMCP.invokeTool', { frameId: tool.frameId,
        ...(tool.toolId ? { toolId: tool.toolId } : { toolName: tool.name }), input });
      let event = deliveries.get(invocationId);
      if (event) deliveries.delete(invocationId);
      else event = await new Promise((resolve, reject) => {
        const timeout = setTimeout(() => { waiters.delete(invocationId); reject(new Error('WebMCP timed out')); }, 30_000);
        waiters.set(invocationId, value => { clearTimeout(timeout); resolve(value); });
      });
      return { status: event.status, error: event.errorText,
        output: event.status === 'Completed' && typeof event.output === 'string' ? JSON.parse(event.output) : event.output };
    },
  };
}

export function assertNetwork(temp, preview, start) {
  assert.deepEqual(temp.network, { external: 0, nonRead: 0, websocket: 0 });
  assert.deepEqual(temp.crashes, []);
  assert.deepEqual(temp.errors, []);
  assert.ok(preview.traffic.slice(start).every(row => ['GET', 'HEAD'].includes(row.method) && row.status === 200), 'Unexpected network request or read outside the static allowlist');
}
