import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_CORE || require.resolve('playwright-core', {
  paths: [process.cwd(), resolve('.tooling')],
}));
const base = new URL('/tools/reading-friction/', process.argv[2] || 'http://127.0.0.1:4000');
const output = process.env.READING_SHOTS;
const fixture = fileURLToPath(new URL('./import-sample.docx', import.meta.url));
const browser = await chromium.launch(process.env.BROWSER_BIN ? { executablePath: process.env.BROWSER_BIN } : { channel: 'chrome' });
if (output) await mkdir(output, { recursive: true });
const errors = [];
const shot = async (page, name) => { if (output) await page.screenshot({ path: resolve(output, `${name}.png`), fullPage: true }); };
const file = (name, text) => ({ name, mimeType: 'text/plain', buffer: Buffer.from(text) });
const visibleReview = page => page.locator('#rf-review-pane').waitFor({ state: 'visible' });
async function submit(page, text) {
  if (await page.locator('#rf-input').isHidden()) await page.locator('#rf-draft-tab').click();
  await page.locator('#rf-input').fill(text);
  await page.locator('#rf-run').click(); await visibleReview(page);
}
async function fits(page) {
  const sizes = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
  assert.equal(sizes[0], sizes[1], `Horizontal overflow: ${sizes}`);
}
try {
  const ctx = await browser.newContext({ viewport: { width: 1240, height: 900 }, locale: 'en-US', colorScheme: 'light' });
  const page = await ctx.newPage();
  page.on('pageerror', err => errors.push(err.message));
  const requests = [];
  ctx.on('request', req => requests.push({ url: req.url(), method: req.method() }));
  await page.goto(base.href); await page.locator('#rf-sample').click(); await visibleReview(page);
  assert.equal(await page.locator('#rf-filters button:enabled').count(), 7);
  assert.equal(await page.locator('#rf-preview').textContent(), await page.locator('#rf-input').inputValue());
  await fits(page); await shot(page, 'english');
  await page.locator('[data-filter="relative"]').click();
  assert.match(await page.locator('#rf-rewrite').textContent(), /map that the drivers reviewed/);
  await page.locator('#rf-edit').click();
  assert.equal(await page.locator('#rf-input').evaluate(e => e.value.slice(e.selectionStart, e.selectionEnd)), 'map the drivers reviewed');
  await submit(page, '🙂 The user attention budget is small.\n<script>plain text</script>');
  assert.equal(await page.locator('#rf-preview script').count(), 0);
  await page.locator('#rf-preview [data-multiple]').first().focus(); await page.keyboard.press('Enter');
  assert.ok(await page.locator('#rf-overlaps button:visible').count() > 0);
  await page.locator('#rf-overlaps button').first().click();
  const dlPromise = page.waitForEvent('download'); await page.locator('#rf-download').click();
  const dl = await dlPromise; assert.equal(dl.suggestedFilename(), 'reading-friction-notes.txt');
  assert.match(await readFile(await dl.path(), 'utf8'), /attention budget/);
  await submit(page, 'We read the book.');
  assert.equal(await page.locator('#rf-preview mark').count(), 0);
  assert.match(await page.locator('#rf-status').textContent(), /No matching patterns/);
  await page.locator('#rf-clear').click();
  assert.equal(await page.locator('#rf-input').inputValue(), '');
  assert.ok(await page.locator('#rf-run').isDisabled()); assert.ok(await page.locator('#rf-review-tab').isDisabled());
  await page.locator('#rf-file').setInputFiles(file('draft.md', '# Title\n\n**Please** calendar it.\n```\ncalendar it\n```'));
  await visibleReview(page); assert.equal(await page.locator('#rf-input').inputValue(), 'Title\n\nPlease calendar it.');
  await page.locator('#rf-file').setInputFiles(fixture);
  await page.waitForFunction(() => document.querySelector('#rf-filename').textContent === 'import-sample.docx'); await visibleReview(page);
  const expected = 'Route review\nPlease calendar the review.\n这份报告希望解释新的公交线路。\nMap\nThe school bus route map';
  assert.equal(await page.locator('#rf-input').inputValue(), expected);
  assert.equal(await page.locator('#rf-preview').textContent(), expected);
  assert.ok((await page.locator('#rf-preview mark').count()) >= 3);
  await page.locator('#rf-file').setInputFiles(file('old.doc', 'example'));
  await page.waitForFunction(() => /older Word/.test(document.querySelector('#rf-status').textContent));
  assert.equal(await page.locator('#rf-input').inputValue(), expected);
  await page.locator('#rf-file').setInputFiles(file('empty.txt', '  '));
  await page.waitForFunction(() => /No readable text/.test(document.querySelector('#rf-status').textContent));
  await page.locator('#rf-file').setInputFiles(file('corrupt.docx', 'not a zip'));
  await page.waitForFunction(() => /could not be read/.test(document.querySelector('#rf-status').textContent));
  const large = ('We read the book.\n').repeat(400) + 'Please calendar it.';
  await submit(page, large); await page.locator('#rf-prev-page').click();
  assert.ok(await page.locator('#rf-next-page').isEnabled()); await page.locator('#rf-next-page').click();
  await page.locator('#rf-draft-tab').click(); await page.locator('#rf-input').fill('a'.repeat(100_001));
  assert.ok(await page.locator('#rf-run').isDisabled()); assert.match(await page.locator('#rf-status').textContent(), /100,000/);
  assert.ok(!requests.some(r => r.method !== 'GET' || r.url.includes('calendar%20the')));
  await ctx.close();

  const mobile = await browser.newContext({ viewport: { width: 375, height: 812 }, colorScheme: 'dark', isMobile: true, hasTouch: true });
  const zh = await mobile.newPage(); zh.on('pageerror', err => errors.push(err.message));
  await zh.goto(new URL('zh/', base).href); await fits(zh);
  await zh.locator('#rf-sample').click(); await visibleReview(zh); await fits(zh);
  assert.equal(await zh.locator('#rf-filters button').count(), 4);
  await zh.locator('[data-filter="dependency"]').click();
  assert.equal(await zh.locator('#rf-note-kicker').textContent(), '中文编辑规则');
  assert.match(await zh.locator('#rf-why').textContent(), /方案/); await shot(zh, 'chinese-mobile');
  await zh.locator('#rf-draft-tab').click(); await zh.locator('#rf-file').setInputFiles(file('笔记.text', '这份报告希望解释原因。'));
  await visibleReview(zh); assert.equal(await zh.locator('#rf-quote').textContent(), '报告希望');
  await mobile.close();

  // Static asset failures must not masquerade as a complete zero-signal result.
  const offline = await browser.newContext();
  await offline.route('**/pairs.json', route => route.fulfill({ status: 503, body: '' }));
  const p = await offline.newPage(); await p.goto(base.href); await p.locator('#rf-sample').click(); await visibleReview(p);
  await p.waitForFunction(() => /reference did not load/.test(document.querySelector('#rf-status').textContent));
  assert.ok(await p.locator('#rf-run').isVisible());
  await offline.unroute('**/pairs.json'); await p.locator('#rf-run').click();
  await p.waitForFunction(() => !document.querySelector('[data-filter="pair"]').disabled);
  await offline.close();
  assert.deepEqual(errors, []);
  console.log('Browser checks passed: bilingual samples, overlaps, keyboard, editing, report, Markdown, Word, text, errors, pagination, retry, and desktop/mobile layout.');
} finally { await browser.close(); }
