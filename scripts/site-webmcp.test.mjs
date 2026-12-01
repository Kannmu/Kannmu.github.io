import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { installWebMCP } from '../docs/js/site-webmcp.js';

const base = 'https://preview.example/site/';
const canonical = 'https://kannmu.top';
const config = { root: '/site/', canonical, catalog: '/site/tools/catalog.json' };
const articlePath = 'search.json';
const toolPath = 'tools/catalog.json';
const findTools = 'kannmu_find_tools';
const searchArticles = 'kannmu_search_articles';

function browser({ lang = 'en', query = '', legacy = false } = {}) {
  const page = Object.assign(new EventTarget(), {
    location: { href: new URL('tools/' + query, base).href },
    document: { documentElement: { lang } },
  });
  const tools = new Map();
  const requests = [];
  const indexes = new Map();
  const context = {
    registerTool(tool, options) {
      assert.equal(this, context);
      assert.ok(options.signal instanceof AbortSignal);
      assert.equal(options.exposedTo, undefined);
      assert.equal(tool.annotations.readOnlyHint, true);
      assert.equal(tool.annotations.untrustedContentHint, true);
      assert.equal(tools.has(tool.name), false);
      tools.set(tool.name, tool);
      if (!legacy) {
        options.signal.addEventListener('abort', () => tools.delete(tool.name), { once: true });
        return Promise.resolve();
      }
    },
  };
  if (legacy) context.unregisterTool = (name) => tools.delete(name);
  page.fetch = async (input, options) => {
    const url = new URL(input).href;
    requests.push({ url, options });
    return { ok: indexes.has(url), json: async () => indexes.get(url) };
  };
  return { page, context, tools, requests, indexes };
}

const articleIndex = [
  { title: 'HCI notes', url: '/site/notes/hci/', note: '/original/', lang: 'en', has_translation: true, summary: true },
  { title: '\u4eba\u673a\u4ea4\u4e92', url: '/site/original/', note: '/original/', lang: 'zh-CN', topics: 'HCI' },
  { title: 'HCI external', url: 'https://example.com/hidden/', lang: 'en' },
];

const catalogIndex = {
  groups: [{ id: 'visual', name: { en: 'Calculators', 'zh-CN': '\u8ba1\u7b97\u5668' } }],
  tools: [{
    id: 'calcflow', name: 'CalcFlow', group: 'visual', url: `${canonical}/site/tools/calcflow/`,
    localized_urls: { 'zh-CN': `${canonical}/site/tools/calcflow/?lang=zh-CN` },
    summary: { en: 'Linked formulas', 'zh-CN': '\u94fe\u63a5\u7b97\u5f0f' },
    resources: { data: `${canonical}/site/tools/calcflow/data.json`, context: 'javascript:alert(1)', csv: 'https://example.com/data.csv' },
  }, {
    id: 'other', name: 'Other calculator', group: 'visual', url: '/site/tools/other/',
    localized_urls: { 'zh-CN': 'https://example.com/other/' },
  }, { id: 'outside', name: 'External calculator', group: 'visual', url: 'https://example.com/' }],
};

function transition(page, name, persisted) {
  page.dispatchEvent(Object.assign(new Event(name), { persisted }));
}

test('loader uses the preferred API, supports Navigator, and does not import in unsupported browsers', async () => {
  const template = await readFile(new URL('../docs/_includes/site-webmcp.html', import.meta.url), 'utf8');
  // Substitute the three build-time settings and replace import() with an observable loader.
  const values = ['/site/js/site-webmcp.js?v=test', config.root, config.canonical, config.catalog];
  const script = template.match(/<script>([\s\S]+)<\/script>/)[1]
    .replace(/\{\{[^}]+\}\}/g, () => JSON.stringify(values.shift())).replace('import(', 'loadModule(');
  const calls = [];
  const ready = [];
  const context = () => ({ registerTool() {}, waitForToolsUntil: (promise) => ready.push(promise) });
  const loadModule = async (url) => {
    calls.push(url);
    return { installWebMCP: (ctx) => calls.push(ctx) };
  };
  const modern = context();
  const legacy = context();
  runInNewContext(script, { document: {}, navigator: {}, loadModule });
  assert.deepEqual(calls, []);
  runInNewContext(script, { document: { modelContext: modern }, navigator: { modelContext: legacy }, loadModule });
  await ready.shift();
  runInNewContext(script, { document: {}, navigator: { modelContext: legacy }, loadModule });
  await ready.shift();
  assert.deepEqual(calls, ['/site/js/site-webmcp.js?v=test', modern, '/site/js/site-webmcp.js?v=test', legacy]);
});

test('catalog lookup is lazy, pins the fetch, and returns localized HTTPS links', async () => {
  const { page, context, tools, requests, indexes } = browser({ query: '?lang=zh-CN' });
  indexes.set(base + toolPath, catalogIndex);
  await installWebMCP(context, config, page);
  assert.deepEqual([...tools.keys()], [findTools, searchArticles]);
  assert.deepEqual(requests, []);
  const execute = tools.get(findTools).execute;
  const zh = await execute({ query: '\u94fe\u63a5\u7b97\u5f0f' });
  assert.deepEqual(zh, {
    directoryUrl: base + 'zh/tools/',
    results: [{ id: 'calcflow', title: 'CalcFlow', url: `${canonical}/site/tools/calcflow/?lang=zh-CN`, language: 'zh-CN',
      resources: { data: `${canonical}/site/tools/calcflow/data.json` } }],
  });
  const fallback = await execute({ query: 'other' });
  assert.equal(fallback.results[0].url, base + 'tools/other/');
  assert.equal(fallback.results[0].language, 'en');
  const capped = await execute({ query: 'calculators', language: 'en', limit: 1 });
  assert.equal(capped.results.length, 1);
  assert.equal(capped.directoryUrl, base + 'tools/');
  assert.equal(capped.results[0].url, `${canonical}/site/tools/calcflow/`);
  assert.ok(requests.every(({ url, options }) => url === base + toolPath && options.credentials === 'omit' &&
    options.mode === 'same-origin' && options.redirect === 'error'));
});

test('article search groups editions and rejects non-articles and off-site results', async () => {
  const { page, context, tools, requests, indexes } = browser({ lang: 'zh-CN' });
  indexes.set(base + articlePath, [...articleIndex, { title: 'HCI tool', type: 'tool', url: '/site/tools/hci/' }]);
  await installWebMCP(context, config, page);
  const execute = tools.get(searchArticles).execute;
  assert.deepEqual(await execute({ query: 'HCI' }), {
    results: [{ title: '\u4eba\u673a\u4ea4\u4e92', url: base + 'original/', language: 'zh-CN' }], directoryUrl: base + 'zh/archive/',
  });
  assert.deepEqual(await execute({ query: 'HCI', language: 'en' }), {
    results: [{ title: 'HCI notes', url: base + 'notes/hci/?lang=en', language: 'en', summary: true }],
    directoryUrl: base + 'archive/',
  });
  assert.deepEqual((await execute({ query: 'nonexistent' })).results, []);
  assert.ok(requests.every(({ url }) => url === base + articlePath));
});

test('search results stay within the output character budget', async () => {
  const { page, context, tools, indexes } = browser();
  indexes.set(base + toolPath, { tools: Array.from({ length: 5 }, (_, id) => ({
    id: `tool-${id}`, name: `Tool ${id}`, url: `/site/tools/${'x'.repeat(600)}-${id}/`,
  })) });
  await installWebMCP(context, config, page);
  const output = await tools.get(findTools).execute({ query: 'tool', limit: 5 });
  assert.equal(output.results.length, 2);
  assert.ok(JSON.stringify(output).length <= 1500);
});

test('invalid inputs never fetch and a transient index failure is retryable', async () => {
  const { page, context, tools, requests, indexes } = browser();
  await installWebMCP(context, config, page);
  const execute = tools.get(searchArticles).execute;
  for (const input of [{ query: 5 }, { query: '  ' }, { query: 'a'.repeat(121) }, { query: 'x', limit: 0 },
    { query: 'x', limit: 1.5 }, { query: 'x', limit: 6 }, { query: 'x', language: 'fr' }, { query: 'x', url: 'https://example.com/' }]) {
    await assert.rejects(execute(input), TypeError);
  }
  assert.equal(requests.length, 0);
  await assert.rejects(execute({ query: 'HCI' }), /index is temporarily unavailable/);
  indexes.set(base + articlePath, articleIndex);
  assert.equal((await execute({ query: 'HCI' })).results.length, 1);
});

test('an execution can be cancelled by the caller or by pagehide; bfcache restores without duplicates', async () => {
  for (const legacy of [false, true]) {
    const { page, context, tools } = browser({ legacy });
    let lastSignal;
    page.fetch = (_url, { signal }) => new Promise((_resolve, reject) => {
      lastSignal = signal;
      signal.addEventListener('abort', () => reject(signal.reason), { once: true });
    });
    await installWebMCP(context, config, page);
    transition(page, 'pageshow', false);
    const caller = new AbortController();
    const cancelled = tools.get(findTools).execute({ query: 'CalcFlow' }, { signal: caller.signal });
    caller.abort();
    await assert.rejects(cancelled, { name: 'AbortError' });
    assert.equal(lastSignal.aborted, true);
    assert.equal(tools.size, 2);
    const old = tools.get(findTools);
    const hidden = old.execute({ query: 'CalcFlow' });
    transition(page, 'pagehide', true);
    await assert.rejects(hidden, { name: 'AbortError' });
    assert.equal(tools.size, 0);
    transition(page, 'pageshow', true);
    transition(page, 'pageshow', true);
    await Promise.resolve();
    assert.equal(tools.size, 2);
    assert.notEqual(tools.get(findTools), old);
    transition(page, 'pagehide', false);
    assert.equal(tools.size, 0);
  }
});
