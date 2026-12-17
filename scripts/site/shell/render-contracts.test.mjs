import assert from 'node:assert/strict';
import { test } from 'node:test';
import { versioned } from '../../../src/lib/asset-url.js';
import { localizedPages } from '../../../src/lib/localized-pages.js';
import { offlineChromeAssets } from '../../../src/lib/offline-chrome.js';
import fingerprints from '../../../src/render/module-fingerprints.js';
import toolPath from '../../../src/render/tool-path.js';
import { buildArticleSearch, findArticles } from '../../../public/js/article-search.mjs';

test('fingerprinted import maps and preload hints resolve the same path', () => {
  const path = '/js/test.mjs?lang=en#main';
  assert.equal(versioned(path), path);
  assert.equal(versioned(path, 'a b'), '/js/test.mjs?lang=en&v=a%20b#main');
  const html = fingerprints({}, { files: [path, path], fingerprint: 'ab', preload: true });
  const { imports } = JSON.parse(html.match(/<script[^>]*>(.*?)<\/script>/)[1]);
  assert.equal(imports[path], '/js/test.mjs?lang=en&v=ab#main');
  assert.equal(html.match(/modulepreload/g).length, 1);
  assert.ok(html.includes(imports[path].replace('&', '&amp;')));
});

test('translated routes keep guides, products and independent snapshots separate', () => {
  const guide = { lang: 'en', translation_key: 'guide', game_id: 'app' };
  const zh = { lang: 'zh-CN', translation_key: 'guide' };
  const game = { lang: 'zh-CN', game_id: 'app', url: '/games/app/zh/' };
  const site = { pages: [guide, game, { lang: 'zh-CN', tool_en: '/tools/app/', url: '/zh/tool/' }], posts: [zh] };
  assert.deepEqual(localizedPages(site, guide), [guide, zh]);
  assert.deepEqual(localizedPages({ pages: [guide] }, guide), [guide]);
  const options = { tool: { id: 'app' }, lang: 'zh-CN' };
  assert.equal(toolPath({ site }, options), '/zh/tool/');
  assert.equal(toolPath({ site }, { ...options, section: 'games' }), game.url);
});

test('offline shells match fingerprinted UI assets without requiring a public index', () => {
  const site = { tool_icon_path: '/icons.svg', asset_versions: { site_transitions_css: 'abc', site_search_js: 'def' } };
  const shell = offlineChromeAssets(site, { discovery: false });
  assert.ok(shell.includes('/css/site-transitions.css?v=abc'));
  assert.ok(shell.includes('/js/site-search.js?v=def'));
  assert.ok(!shell.includes('/js/article-search.mjs'));
  assert.ok(offlineChromeAssets(site).includes('/js/article-search.mjs'));
  assert.equal(new Set(shell).size, shell.length);
});

test('search ranks exact, phrase, scattered and metadata matches in stable order', () => {
  const entries = ['other', 'a + b', 'a b x', 'a b', 'a b y'].map((title, index) =>
    ({ title, url: `/${index}/`, keywords: 'a b', lang: 'en' }));
  const hits = findArticles(buildArticleSearch(entries), 'Ａ  b', 'en');
  assert.deepEqual(hits.map(hit => hit.title), ['a b', 'a b x', 'a b y', 'a + b', 'other']);
});
