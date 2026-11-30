const assert = require('node:assert/strict');
const { resolve } = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_CORE || require.resolve('playwright-core', {
  paths: [process.cwd(), resolve('.tooling')],
}));

const origin = process.argv[2] || 'http://127.0.0.1:4188';
const original = '/2023/06/30/Eye-tracking-and-eye-expression/';
const summary = '/en/eye-tracking-and-eye-expression/';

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

      await go(`${prefix}/archive/?from=smoke&tag=${encodeURIComponent('眼动追踪')}`);
      const tag = page.locator('[data-arc-filter="Eye tracking"]');
      await tag.waitFor();
      assert.equal(await tag.getAttribute('aria-pressed'), 'true');
      assert.equal(await page.locator('[data-arc-filter="眼动追踪"]').count(), 0);
      assert.equal(await page.locator('[data-arc-row]:visible').count(), 1);
      assert.equal(await page.locator('[data-arc-year-link]:visible').count(), 1);
      const archiveQuery = page.locator('#ar-q');
      await archiveQuery.fill(zh ? '柔性电极' : 'not a real article topic 378291');
      const status = page.locator('[data-arc-status]');
      assert.equal(await status.innerText(), zh ? '1 篇文章' : 'No matching articles.');
      assert.equal(new URL(page.url()).searchParams.get('from'), 'smoke');
      assert.equal(new URL(page.url()).searchParams.get('q'), await archiveQuery.inputValue());
      if (!zh) {
        await page.locator('[data-arc-reset]').click();
        assert.equal(await archiveQuery.inputValue(), '');
        assert.equal(new URL(page.url()).searchParams.get('tag'), null);
        assert.ok(await page.locator('[data-arc-row]:visible').count() > 1);
      }

      await go(`${prefix}/about/`);
      assert.match(await page.locator('#news time').first().innerText(), zh ? /^\d{4}年\d+月\d+日$/ : /^\w{3} \d+, \d{4}$/);
      const paper = page.locator('#fan2024blink');
      assert.match(await paper.locator('.pub__venue').innerText(), zh ? /文章编号 102489/ : /Article 102489/);
      assert.match(await paper.locator('.pub__badges').textContent(), zh ? /眼动追踪/ : /Eye tracking/);
      assert.equal(await paper.locator('.pub__title a').getAttribute('lang'), 'en');
      await paper.locator('[data-toggle-pub]').click();
      assert.equal(await paper.locator('[data-toggle-pub]').getAttribute('aria-expanded'), 'true');
      assert.equal(await paper.locator('.pub__abstract').getAttribute('aria-hidden'), 'false');
      await page.close();
      console.log(`${zh ? 'zh-CN (390px)' : 'en (1280px)'}: home dates, search IME and keyboard, archive state and About passed.`);
    }
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
