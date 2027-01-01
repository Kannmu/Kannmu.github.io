import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createSaveStore } from '../../../public/games/shared/incremental/save.mjs';
import { rules, tap, buy, GOAL, advance } from '../../../public/games/ladder-moon/rules.mjs';

const origin = new URL(process.argv[2]);
assert.ok(['127.0.0.1','localhost'].includes(origin.hostname));
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({ executablePath: process.env.CHROME });
const url = new URL('/games/ladder-moon/', origin).href;
const store = createSaveStore(rules);
const errors = [];
async function open(page, path = url) {
  page.on('pageerror', e => errors.push(e.message));
  page.setDefaultTimeout(5000);
  await page.goto(path, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#climb:enabled');
}
const state = page => page.evaluate(key => JSON.parse(localStorage.getItem(key)).state, store.key);
const accept = page => page.once('dialog', d => d.accept());
const cancel = page => page.once('dialog', d => d.dismiss());
const show = (page, id) => page.locator(`[data-panel=${id}]`).click();
const close = page => page.keyboard.press('Escape');
const fits = async page => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth &&
  [...document.querySelectorAll('.lm-shop button')].every(b => b.scrollWidth <= b.clientWidth + 1)));

try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, colorScheme: 'light', acceptDownloads: true });
  const page = await context.newPage();
  await open(page);
  await fits(page);
  assert.ok(await page.locator('.inc-card').first().isDisabled());
  await page.locator('#climb').focus();
  for (let i = 0; i < 8; i++) await page.keyboard.press('Space');
  await page.locator('.inc-card').first().press('Enter');
  assert.equal((await state(page)).levels[0], 1);
  const other = await page.locator('[data-site-language]').first().getAttribute('href');
  assert.equal(new URL(other, url).href, url + 'zh/');
  await page.goto(url + 'zh/');
  await page.reload();
  await page.waitForSelector('#climb:enabled');
  assert.equal(await page.locator('.lm-count').first().textContent(), '1');
  assert.equal(await page.locator('h1').innerText(), '用梯子登月');
  const checkpoint = await page.evaluate(key => {
    localStorage.setItem('test-other-game', 'safe');
    window.dispatchEvent(new PageTransitionEvent('pagehide'));
    const { savedAt, state } = JSON.parse(localStorage.getItem(key));
    const original = Date.now;
    // Stay off the floor-to-centimetres boundary: 60.01 s at 0.18 m/s yields 10.8018 m.
    Date.now = () => savedAt + 60_010;
    try { window.dispatchEvent(new PageTransitionEvent('pageshow')); }
    finally { Date.now = original; }
    return state;
  }, store.key);
  const resumed = await state(page);
  assert.ok(Math.abs(resumed.away - checkpoint.away - 60.01) < 1e-8);
  assert.ok(Math.abs(resumed.height - checkpoint.height - 10.8018) < 1e-8);
  assert.match(await page.locator('#flash').textContent(), /离线.*\+10\.8 米/);
  await show(page, 'log');
  assert.ok(await page.locator('.inc-stats dd').count() >= 10);
  await close(page);
  await show(page, 'prizes');
  assert.ok(await page.locator('[data-unlocked=true]').count() >= 2);
  await close(page);
  await show(page, 'saves');
  const downloading = page.waitForEvent('download');
  await page.click('#export');
  const file = await (await downloading).path();
  assert.ok(store.decode(await readFile(file, 'utf8')).ok);
  cancel(page); await page.click('#reset');
  assert.equal((await state(page)).levels[0], 1);
  accept(page); await page.click('#reset');
  assert.equal((await state(page)).height, 0);
  cancel(page); await page.setInputFiles('#file', file);
  await page.waitForTimeout(100);
  assert.equal((await state(page)).height, 0);
  accept(page); await page.setInputFiles('#file', file);
  await page.waitForFunction(() => document.querySelector('#result').textContent.includes('恢复'));
  assert.equal((await state(page)).levels[0], 1);
  assert.equal(await page.evaluate(() => localStorage.getItem('test-other-game')), 'safe');
  await close(page);

  // A second tab settles the same slot. The stale tab must offer export rather than overwrite it.
  const second = await context.newPage();
  await open(second);
  await second.click('.inc-card:first-child');
  await page.bringToFront();
  await page.click('.inc-card:first-child');
  await page.waitForSelector('#warning:not([hidden])');
  assert.match(await page.locator('#warning').textContent(), /另一标签页/);
  await context.close();

  for (const [lang, colorScheme] of [['', 'dark'], ['zh/', 'light']]) {
    const mobile = await browser.newPage({ viewport: { width: 360, height: 780 }, hasTouch: true, isMobile: true, colorScheme });
    await open(mobile, url + lang);
    await fits(mobile);
    const article = await mobile.getAttribute('[data-companion-article]', 'href');
    const link = await mobile.getAttribute('.lm-links a', 'href');
    const catalog = await mobile.request.get(new URL(link, url).href);
    assert.ok((await catalog.text()).includes(`href="/games/ladder-moon/${lang}"`));
    const story = await mobile.request.get(new URL(article, url).href);
    assert.ok((await story.text()).includes(`href="/games/ladder-moon/${lang}"`));
    await mobile.tap('#climb');
    assert.match(await mobile.locator('#height').innerText(), /0.5/);
    await show(mobile, 'saves');
    const start = Array.from({ length: 10 }).reduce(tap, rules.createState());
    let run = buy(start, 0);
    while (run.height < GOAL / 3) {
      assert.ok(run.time < 8 * 3600, 'simulation stalled');
      for (let i = 9; i >= 0; i--) run = buy(run, i, Infinity);
      run = advance(run, 120, { offline: false });
    }
    const upload = async s => {
      const save = store.encode(s, Date.now());
      assert.ok(save.ok);
      accept(mobile);
      await mobile.setInputFiles('#file', { name: 'climb.json', mimeType: 'application/json', buffer: Buffer.from(save.text) });
      await mobile.waitForFunction(() => document.querySelector('#result').textContent.length > 0);
      await close(mobile);
    };
    await upload(run);
    await mobile.tap('#comet');
    assert.equal((await state(mobile)).bursts, 1);
    await mobile.tap('.lm-batch button:nth-child(2)');
    await fits(mobile);
    await show(mobile, 'saves');
    await upload(advance(run, 28800, { offline: true }));
    await mobile.tap('#return');
    await close(mobile);
    assert.equal((await state(mobile)).height, GOAL);
    await mobile.tap('#return');
    await mobile.tap('#again');
    assert.equal((await state(mobile)).rounds, 1);
    await mobile.tap('#climb');
    assert.match(await mobile.locator('#height').innerText(), /1.25/);
    await mobile.click('.lm-bar a');
    await mobile.waitForURL(url + lang + 'guide/');
    assert.equal(new URL(await mobile.getAttribute('#back-to-ladder', 'href'), url).href, url + lang);
    await mobile.close();
  }
  const denied = await browser.newPage();
  await denied.addInitScript(() => { Storage.prototype.setItem = () => { throw new DOMException('Denied'); }; });
  await open(denied);
  await denied.locator('#climb').click({ clickCount: 8 });
  await denied.click('.inc-card:first-child');
  assert.match(await denied.locator('#warning').textContent(), /Export/);
  assert.equal(await denied.locator('.lm-count').first().textContent(), '1');
  assert.deepEqual(errors, []);
  console.log('Ladder to the Moon: browser checks passed');
} finally { await browser.close(); }
