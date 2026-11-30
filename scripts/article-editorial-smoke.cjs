const assert = require('node:assert/strict');
const { resolve } = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_CORE || require.resolve('playwright-core', {
  paths: [process.cwd(), resolve('.tooling')],
}));

const origin = process.argv.slice(2).find((arg) => !arg.startsWith('--')) || 'http://127.0.0.1:4188';
const archiveOnly = process.argv.includes('--archive-only');
const original = '/2023/06/30/Eye-tracking-and-eye-expression/';
const summary = '/en/eye-tracking-and-eye-expression/';

async function verifyArchive(page, go, prefix, zh) {
  await go(`${prefix}/archive/?from=smoke&tag=${encodeURIComponent('眼动追踪')}`);
  const controls = page.locator('[data-arc-controls]');
  const tag = page.locator('[data-arc-filter="Eye tracking"]');
  await controls.waitFor();
  await tag.waitFor();
  assert.equal(await tag.getAttribute('aria-pressed'), 'true');
  assert.equal(await page.locator('[data-arc-filter="眼动追踪"]').count(), 0);
  assert.equal(await page.locator('[data-arc-row]:visible').count(), 1);
  assert.equal(await page.locator('[data-arc-year-link]:visible').count(), 1);

  const archiveQuery = page.locator('#ar-q');
  const status = page.locator('[data-arc-status]');
  const query = zh ? '柔性电极' : 'not a real article topic 378291';
  await archiveQuery.dispatchEvent('compositionstart');
  await archiveQuery.fill(query);
  assert.equal(new URL(page.url()).searchParams.get('q'), null);
  await archiveQuery.dispatchEvent('compositionend');
  await page.waitForFunction((value) => new URL(location.href).searchParams.get('q') === value, query);
  assert.equal(await status.innerText(), zh ? '1 篇文章' : 'No matching articles.');
  assert.equal(new URL(page.url()).searchParams.get('from'), 'smoke');
  if (zh) {
    await archiveQuery.fill('not a real article topic 378291');
    await archiveQuery.press('Enter');
  }
  const reset = page.locator('[data-arc-reset]');
  await reset.focus();
  await reset.press('Enter');
  assert.equal(await archiveQuery.inputValue(), '');
  assert.equal(await archiveQuery.evaluate((el) => el === document.activeElement), true);
  assert.equal(new URL(page.url()).searchParams.get('tag'), null);
  assert.ok(await page.locator('[data-arc-row]:visible').count() > 1);

  const disclosure = page.locator('[data-arc-more]');
  const disclosureSummary = disclosure.locator('summary');
  if (await disclosure.evaluate((node) => node.open)) await disclosureSummary.press('Space');
  await disclosureSummary.press('Enter');
  assert.equal(await disclosure.evaluate((node) => node.open), true);
  await page.keyboard.press('Tab');
  const activeChip = disclosure.locator('[data-arc-filter]').first();
  assert.equal(await activeChip.evaluate((node) => node === document.activeElement), true);
  await activeChip.press('Space');
  assert.equal(await activeChip.getAttribute('aria-pressed'), 'true');
  await disclosureSummary.press('Space');
  assert.equal(await disclosure.evaluate((node) => node.open), false);
  assert.ok((await disclosureSummary.textContent()).includes((await activeChip.textContent()).trim()));
  const yearLink = page.locator('[data-arc-year-link]:visible');
  const year = await yearLink.getAttribute('href');
  await yearLink.press('Enter');
  await page.waitForFunction((target) => location.hash === target && document.activeElement.id === target.slice(1), year);
  await page.keyboard.press('Tab');
  assert.equal(await page.locator(`${year} [data-arc-row]:visible a`).evaluate((node) => node === document.activeElement), true);

  if (!zh) {
    await go('/archive/?lang=en');
    const english = page.locator('[data-arc-row] a[href^="/en/genplant/"]');
    assert.equal(new URL(await english.getAttribute('href'), origin).searchParams.get('lang'), 'en');
    await page.evaluate(() => localStorage.setItem('kannmu:language', 'zh-CN'));
    await english.click();
    await page.waitForURL('**/en/genplant/?lang=en');
    assert.equal(await page.locator('html').getAttribute('lang'), 'en');
    await page.evaluate(() => localStorage.removeItem('kannmu:language'));
    await go(summary);
    const originalLink = page.locator('[data-article-original]');
    assert.equal(await originalLink.getAttribute('href'), original);
    assert.equal(await originalLink.getAttribute('hreflang'), 'zh-CN');
    await originalLink.click();
    await page.waitForURL(`**${original}`);
    const summaryLink = page.locator(`.rd-translation a[href="${summary}"]`);
    assert.equal(await summaryLink.getAttribute('hreflang'), 'en');
    await summaryLink.click();
    await page.waitForURL(`**${summary}`);
  }
}

async function verifyFeedAndFallback(browser) {
  const page = await browser.newPage({ javaScriptEnabled: false });
  try {
    const response = await page.goto(new URL('/archive/', origin).href);
    assert.equal(response.status(), 200);
    assert.equal(await page.locator('[data-arc-controls]').isHidden(), true);
    assert.ok(await page.locator('[data-arc-row]:visible').count() > 1);
    const year = page.locator('[data-arc-year-link]:visible').first();
    const href = await year.getAttribute('href');
    await year.click();
    await page.waitForURL(`**/${href}`);
    const feed = page.locator('main a[type="application/rss+xml"]');
    const feedUrl = new URL(await feed.getAttribute('href'), origin);
    const xml = await page.request.get(feedUrl.href);
    assert.equal(xml.status(), 200);
    const parsed = await page.evaluate((source) => {
      const document = new DOMParser().parseFromString(source, 'application/xml');
      const channel = document.querySelector('channel');
      return {
        error: document.querySelector('parsererror')?.textContent || null,
        language: channel?.querySelector('language')?.textContent,
        link: channel?.querySelector('link')?.textContent,
        items: Array.from(document.querySelectorAll('item'), (item) => ({
          link: item.querySelector('link').textContent,
          guid: item.querySelector('guid').textContent,
          html: item.querySelector('description').textContent,
        })),
      };
    }, await xml.text());
    assert.equal(parsed.error, null);
    assert.equal(parsed.language, 'zh-cn');
    assert.equal(new URL(parsed.link).pathname, '/zh/archive/');
    assert.ok(parsed.items.length > 0 && parsed.items.length <= 10);
    for (const item of parsed.items) {
      assert.match(item.link, /^https?:\/\//);
      assert.equal(item.link, item.guid);
      assert.doesNotMatch(item.html, /\b(?:href|src)="\//);
    }
  } finally {
    await page.close();
  }
}

(async () => {
  const browser = await chromium.launch(process.env.BROWSER_BIN ? { executablePath: process.env.BROWSER_BIN } : { channel: 'chrome' });
  try {
    for (const zh of [false, true]) {
      const page = await browser.newPage({ viewport: zh ? { width: 390, height: 844 } : { width: 1280, height: 900 } });
      const prefix = zh ? '/zh' : '';
      const go = async (path) => {
        const response = await page.goto(new URL(path, origin).href, { waitUntil: 'domcontentloaded' });
        assert.equal(response.status(), 200, path);
        assert.equal(await page.locator('html').getAttribute('lang'), zh ? 'zh-CN' : 'en');
      };
      await verifyArchive(page, go, prefix, zh);
      if (archiveOnly) {
        await page.close();
        console.log(`${zh ? 'zh-CN (390px)' : 'en (1280px)'}: archive keyboard, IME, and edition links passed.`);
        continue;
      }
      await go(`${prefix}/`);
      const dates = page.locator('#recent-posts time');
      assert.equal(await dates.count(), 6);
      assert.match(await dates.first().innerText(), zh ? /^\d{4}年\d+月\d+日$/ : /^\w{3} \d+, \d{4}$/);
      assert.match(await dates.first().getAttribute('datetime'), /^\d{4}-\d{2}-\d{2}$/);

      const open = page.locator('#searchOpen');
      const input = page.locator('#search-input');
      const dialog = page.locator('#searchPage');
      await open.waitFor();
      await open.click();
      assert.equal(await input.evaluate((el) => el === document.activeElement), true);
      await input.dispatchEvent('compositionstart');
      await input.fill(zh ? 'Flexible electrodes' : '柔性电极');
      assert.equal(await page.locator('.search-result').count(), 0);
      await input.dispatchEvent('compositionend');
      const result = page.locator(`.search-result a[href="${zh ? original : summary}"]`);
      await result.waitFor();
      assert.equal(await result.count(), 1);
      assert.equal(await result.getAttribute('hreflang'), zh ? 'zh-CN' : 'en');
      if (!zh) assert.match(await result.textContent(), /English summary/);
      const archiveLink = page.locator('[data-search-archive]');
      assert.equal(new URL(await archiveLink.getAttribute('href'), origin).searchParams.get('q'), await input.inputValue());
      await page.keyboard.press('Escape');
      await dialog.waitFor({ state: 'hidden' });
      assert.equal(await open.evaluate((el) => el === document.activeElement), true);
      await page.keyboard.press('/');
      await dialog.waitFor();
      await input.fill('not a real article topic 378291');
      await page.getByText(zh ? '没有找到匹配的文章。' : 'No matching articles.', { exact: true }).waitFor();
      await page.keyboard.press('Escape');

      await go(`${prefix}/about/`);
      assert.match(await page.locator('#news time').first().innerText(), zh ? /^\d{4}年\d+月\d+日$/ : /^\w{3} \d+, \d{4}$/);
      const paper = page.locator('#fan2024blink');
      assert.match(await paper.locator('.pub__venue').innerText(), zh ? /文章编号 102489/ : /Article 102489/);
      assert.match(await paper.locator('.pub__badges').textContent(), zh ? /眼动追踪/ : /Eye tracking/);
      assert.equal(await paper.locator('.pub__title a').getAttribute('lang'), 'en');
      const abstract = paper.locator('details.pub-disclosure');
      await abstract.locator('summary').press('Enter');
      assert.equal(await abstract.evaluate((node) => node.open), true);
      assert.equal(await abstract.locator('p').isVisible(), true);
      await page.close();
      console.log(`${zh ? 'zh-CN (390px)' : 'en (1280px)'}: home dates, search IME and keyboard, archive state and About passed.`);
    }
    await verifyFeedAndFallback(browser);
    console.log('JavaScript-off archive navigation and RSS structure/links passed.');
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
