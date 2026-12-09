// Run against an isolated Jekyll preview: node scripts/site/shell/directory-smoke.mjs http://127.0.0.1:50432
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
assert.ok(process.argv[2], 'Pass the isolated Jekyll preview URL');
const base = new URL(process.argv[2]);
const browser = await chromium.launch(process.env.BROWSER_BIN ? { executablePath: process.env.BROWSER_BIN } : { channel: 'chrome' });
const failures = [];
const errors = [];
const opened = [];
const input = (page) => page.locator('#toolbox-query');
const cards = (page) => page.locator('[data-tool-card]:visible');
const active = (page) => page.evaluate(() => document.activeElement.id);
const at = (page) => new URL(page.url());

async function pageFor(path, options = {}, holdChrome) {
  const context = await browser.newContext({ serviceWorkers: 'block', reducedMotion: 'reduce', ...options });
  opened.push(context);
  await context.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== base.origin) return route.abort();
    if (holdChrome && url.pathname.endsWith('/js/site-chrome.js')) await holdChrome;
    return route.continue();
  });
  const page = await context.newPage();
  page.on('pageerror', (error) => errors.push(error.message));
  const response = await page.goto(new URL(path, base).href, { waitUntil: holdChrome ? 'commit' : 'load' });
  assert.ok(response.ok(), `Could not open ${path}`);
  if (options.javaScriptEnabled !== false) await input(page).waitFor({ state: 'visible', timeout: 4000 });
  return page;
}

async function fits(page) {
  const [width, available] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
  assert.equal(width, available, `Horizontal overflow: ${width} > ${available}`);
}

async function check(name, run) {
  try {
    await run();
    console.log(`PASS ${name}`);
  } catch (error) {
    failures.push(error);
    console.error(`FAIL ${name}: ${error.stack}`);
  }
}

try {
  await check('The directory works before the independent site chrome script finishes', async () => {
    let releaseChrome;
    const holdChrome = new Promise((resolve) => { releaseChrome = resolve; });
    let page;
    try {
      page = await pageFor('/zh/tools/', { viewport: { width: 390, height: 844 }, isMobile: true }, holdChrome);
      assert.notEqual(await page.evaluate(() => document.readyState), 'complete');
      await input(page).fill('livecrop');
      assert.ok(await page.locator('#tool-livecrop').isVisible());
    } finally {
      releaseChrome();
    }
    await page.waitForLoadState('load');
  });

  await check('Mobile Escape closes the directory from its toggle, preserving keyboard focus', async () => {
    const page = await pageFor('/zh/tools/', { viewport: { width: 320, height: 700 }, isMobile: true, hasTouch: true, colorScheme: 'dark' });
    const toggle = page.locator('[data-toc-toggle]');
    const toc = page.locator('#toolbox-toc');
    await fits(page);
    await input(page).focus();
    await page.keyboard.press('Tab');
    assert.equal(await toggle.evaluate((node) => node === document.activeElement), true);
    await page.keyboard.press('Enter');
    assert.equal(await toc.isVisible(), true);
    await page.keyboard.press('Escape');
    assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
    assert.equal(await toggle.evaluate((node) => node === document.activeElement), true);
    await page.keyboard.press('Enter');
    await page.keyboard.press('Tab');
    assert.equal(await page.locator('[data-toc-link]').first().evaluate((node) => node === document.activeElement), true);
    await page.keyboard.press('Escape');
    assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
    assert.equal(await toggle.evaluate((node) => node === document.activeElement), true);
    await page.keyboard.press('Enter');
    const link = toc.locator('a[href="#sp-tools-visual"]');
    await link.focus();
    await page.keyboard.press('Enter');
    assert.equal(at(page).hash, '#sp-tools-visual');
    assert.equal(await active(page), 'sp-tools-visual');
    assert.equal(await toc.isHidden(), true);
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => !!document.activeElement.closest('#sp-tools-visual')), true);
  });

  await check('Search URL drops an excluded anchor but preserves unrelated parameters and native hash history', async () => {
    const page = await pageFor('/tools/?keep=1');
    const initialHistory = await page.evaluate(() => history.length);
    const link = page.locator('a[href="#sp-tools-life"]');
    await link.focus();
    await page.keyboard.press('Enter');
    assert.equal(at(page).hash, '#sp-tools-life');
    await input(page).fill('  livecrop  ');
    assert.ok(await page.locator('#tool-livecrop').isVisible());
    assert.equal(at(page).searchParams.get('q'), 'livecrop');
    assert.equal(at(page).searchParams.get('keep'), '1');
    assert.equal(at(page).hash, '');
    assert.equal(await page.evaluate(() => history.length), initialHistory + 1);
    await page.reload();
    assert.equal(await input(page).inputValue(), 'livecrop');
    assert.ok(await page.locator('#tool-livecrop').isVisible());
    await page.goBack();
    assert.equal(await input(page).inputValue(), '');
    assert.ok(await page.locator('#sp-tools-life').isVisible());
    await page.goForward();
    await input(page).waitFor({ state: 'visible' });
    assert.equal(await input(page).inputValue(), 'livecrop');
    assert.ok(await page.locator('#tool-livecrop').isVisible());
    const shelf = await page.locator('#tool-livecrop').evaluate((node) => node.closest('[data-shelf]').id);
    await page.locator(`a[href="#${shelf}"]`).click();
    await page.waitForURL((url) => url.hash === `#${shelf}`);
    await input(page).press('End');
    await input(page).press('Backspace');
    assert.equal(at(page).hash, `#${shelf}`);
    assert.equal(at(page).searchParams.get('q'), 'livecro');
    assert.ok(await page.locator(`#${shelf}`).isVisible());
  });

  await check('A direct link to a filtered-out category lands on search, not midway down the page', async () => {
    const page = await pageFor('/tools/?q=livecrop#sp-tools-life');
    assert.ok(await page.locator('#sp-tools-life').isHidden());
    assert.equal(at(page).hash, '#sp-tools-life');
    await page.waitForFunction(() => {
      const input = document.querySelector('#toolbox-query').getBoundingClientRect();
      return input.top >= parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) - 1 && input.bottom < innerHeight;
    }, { }, { timeout: 2500 });
  });

  await check('Unchanged trimmed input does not mutate the result tree', async () => {
    const page = await pageFor('/tools/?q=livecrop');
    const data = await input(page).evaluate((element) => {
      const area = document.querySelector('.toolbox-main');
      const observer = new MutationObserver(() => {});
      observer.observe(area, { attributes: true, childList: true, subtree: true });
      element.value += ' ';
      element.dispatchEvent(new InputEvent('input', { bubbles: true }));
      const changes = observer.takeRecords().length;
      observer.disconnect();
      return changes;
    });
    console.log(`  Result mutations after trailing whitespace: ${data}`);
    assert.equal(data, 0);
    assert.equal(at(page).searchParams.get('q'), 'livecrop');
  });

  await check('Chinese IME, localized empty state, and keyboard reset at 320px', async () => {
    const page = await pageFor('/zh/tools/', { viewport: { width: 320, height: 700 }, isMobile: true, hasTouch: true });
    const field = input(page);
    await field.focus();
    const previewCount = await cards(page).count();
    await field.evaluate((node) => {
      node.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
      node.value = 'caijian';
      node.dispatchEvent(new InputEvent('input', { bubbles: true, isComposing: true }));
      node.dispatchEvent(new InputEvent('input', { bubbles: true }));
      node.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'Escape' }));
    });
    assert.equal(await field.inputValue(), 'caijian');
    assert.equal(await cards(page).count(), previewCount);
    assert.equal(at(page).searchParams.has('q'), false);
    await field.evaluate((node) => {
      node.value = '\u88c1\u526a';
      node.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data: node.value }));
      node.dispatchEvent(new InputEvent('input', { bubbles: true }));
    });
    assert.equal(at(page).searchParams.get('q'), '\u88c1\u526a');
    assert.ok(await page.locator('#tool-livecrop').isVisible());
    await field.fill('zzqqqvvvzzqqqvvv');
    assert.ok(await page.locator('.toolbox-empty').isVisible());
    assert.equal(await cards(page).count(), 0);
    assert.equal(await page.getByRole('status').filter({ hasText: '\u6ca1\u6709\u627e\u5230\u5de5\u5177' }).count(), 1);
    assert.ok(await page.locator('[data-favorites-only]').isVisible());
    assert.ok(await page.locator('[data-reset]').isVisible());
    await fits(page);
    await page.locator('[data-reset]').focus();
    await page.keyboard.press('Enter');
    assert.equal(await active(page), 'toolbox-query');
    assert.equal(at(page).searchParams.has('q'), false);
    assert.equal(await cards(page).count(), previewCount);
  });

  await check('Hidden-card deep links and bilingual no-JS links remain intact', async () => {
    const js = await pageFor('/tools/');
    const card = js.locator('[data-tool-card]:not([data-preview])').first();
    const id = await card.getAttribute('id');
    assert.ok(id);
    assert.ok(await card.isHidden());
    await js.goto(new URL(`/tools/#${id}`, base).href);
    assert.ok(await card.isVisible());
    const legacy = await pageFor('/tools/?group=visual&sp=3&keep=1');
    assert.equal(at(legacy).hash, '#sp-tools-visual');
    assert.equal(at(legacy).searchParams.get('keep'), '1');
    assert.equal(at(legacy).searchParams.has('group'), false);
    assert.equal(at(legacy).searchParams.has('sp'), false);
    for (const path of ['/tools/', '/zh/tools/']) {
      const page = await pageFor(`${path}#${id}`, { javaScriptEnabled: false, viewport: { width: 320, height: 700 }, isMobile: true });
      assert.equal(await input(page).isHidden(), true);
      assert.ok(await page.locator(`#${id}`).isVisible());
      const total = await page.locator('[data-tool-card]').count();
      assert.equal(total, await cards(page).count());
      assert.ok(total > 30);
      const anchor = page.locator('a[href="#sp-tools-life"]');
      assert.ok(await anchor.isVisible());
      await anchor.click();
      assert.equal(at(page).hash, '#sp-tools-life');
      await fits(page);
      console.log(`  ${path}: ${total} cards visible without JS`);
    }
  });
} finally {
  for (const context of opened) await context.close();
  await browser.close();
}
assert.deepEqual(errors, [], 'Uncaught page errors');
assert.equal(failures.length, 0, `${failures.length} browser checks failed`);
