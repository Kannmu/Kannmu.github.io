const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');

const origin = process.argv.slice(2).find((arg) => !arg.startsWith('--')) || 'http://127.0.0.1:4188';
const archiveOnly = process.argv.includes('--archive-only');
const original = '/zh/2023/06/30/Eye-tracking-and-eye-expression/';
const summary = '/en/eye-tracking-and-eye-expression/';

async function verifyArchive(page, go, prefix, zh) {
  await go(`${prefix}/archive/?from=smoke&tag=${encodeURIComponent('眼动追踪')}`);
  await page.locator('[data-toolbox="articles"][data-ready]').waitFor();
  const topic = page.locator('[data-topic]');
  assert.equal(await topic.inputValue(), 'Eye tracking');
  const rows = page.locator('[data-tool-card]:visible');
  assert.equal(await rows.count(), 1);
  const query = page.locator('#toolbox-query');
  await query.dispatchEvent('compositionstart');
  await query.fill('柔性电极');
  assert.equal(new URL(page.url()).searchParams.get('q'), null);
  await query.dispatchEvent('compositionend');
  await page.waitForFunction(() => new URL(location.href).searchParams.get('q') === '柔性电极');
  assert.equal(await rows.count(), 1);
  const bookmark = rows.locator('[data-directory-favorite]');
  await bookmark.press('Space');
  assert.equal(await bookmark.getAttribute('aria-pressed'), 'true');
  await page.reload();
  const favorites = page.locator('[data-directory-favorites]');
  await favorites.locator('summary').press('Enter');
  assert.equal(await favorites.locator('.toolbox-favorite-link').getAttribute('href'), new URL(zh ? original : summary, origin).href);
  await favorites.locator('[data-favorite-remove]').press('Enter');
  assert.equal(await bookmark.getAttribute('aria-pressed'), 'false');
  await page.keyboard.press('Escape');
  await query.fill('not a real article topic 378291');
  await query.press('Enter');
  await page.locator('[data-reset]').press('Enter');
  assert.equal(await query.inputValue(), '');
  assert.equal(await query.evaluate(el => el === document.activeElement), true);
  assert.equal(new URL(page.url()).searchParams.get('tag'), null);
  assert.equal(new URL(page.url()).searchParams.get('from'), 'smoke');
  assert.ok(await rows.count() > 1);
  await topic.selectOption('Python');
  assert.equal(new URL(page.url()).searchParams.get('tag'), 'Python');
  await go(`${prefix}/archive/#sp-arc-2023`);
  assert.equal(await page.locator('#sp-arc-2023 details').first().evaluate(el => el.open), true);

  if (!zh) {
    await go('/archive/?lang=en');
    const english = page.locator('[data-tool-card] a[href^="/en/genplant/"]');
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
    assert.ok(await page.locator('[data-tool-card]:visible').count() > 1);
    await page.locator('.toolbox-toc-toggle').click();
    const year = page.locator('a[href="#sp-arc-2023"]');
    await year.click();
    await page.waitForURL('**/#sp-arc-2023');
    await page.goto(new URL('/archive/', origin).href);
    await page.locator('main a[aria-label="RSS"]').press('Enter');
    await page.waitForURL('**/feed/');
    const feed = page.locator('link[type="application/rss+xml"]').first();
    const feedUrl = new URL(new URL(await feed.getAttribute('href'), origin).pathname, origin);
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
    assert.equal(parsed.language, 'en');
    assert.equal(new URL(parsed.link).pathname, '/archive/');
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
      assert.equal(await page.locator(`.station[href="${prefix}/archive/"]`).count(), 1);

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
      await page.waitForFunction(expected => document.getElementById('search-status').textContent === expected, zh ? '没有找到结果。' : 'No results found.');
      await page.keyboard.press('Escape');

      await go(`${prefix}/about/`);
      await page.locator('.profile-keys [aria-controls="news"]').click();
      assert.match(await page.locator('#news time').first().innerText(), zh ? /^\d{4}年\d+月\d+日$/ : /^\w{3} \d+, \d{4}$/);
      await page.locator('.profile-keys [aria-controls="publications"]').click();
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
