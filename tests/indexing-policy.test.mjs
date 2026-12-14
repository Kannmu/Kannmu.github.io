import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';

test('robots policy keeps clean documents crawlable and excludes query-state URLs', async () => {
  const robots = await fs.readFile(new URL('../public/robots.txt', import.meta.url), 'utf8');

  assert.match(robots, /^Allow: \/$/m);
  assert.match(robots, /^Disallow: \/\*\?$/m);
  assert.match(robots, /^Sitemap: https:\/\/kannmu\.com\/sitemap\.xml$/m);
});
