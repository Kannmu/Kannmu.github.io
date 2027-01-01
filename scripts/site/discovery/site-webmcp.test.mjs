import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { installWebMCP } from '../../../public/js/site-webmcp.js';
import { pageOf, registerWebMCP, schema } from '../../../public/js/webmcp.mjs';

const base = 'https://preview.example/site/';
const canonical = 'https://kannmu.com';
const config = { root: '/site/', canonical, catalog: '/site/tools/catalog.json' };
const articlePath = 'search.json';
const toolPath = 'tools/catalog.json';
const findTools = 'kannmu_find_tools';
const searchArticles = 'kannmu_search_articles';

function browser({ lang = 'en', query = '' } = {}) {
  const page = Object.assign(new EventTarget(), { location: { href: new URL('tools/' + query, base).href } });
  const tools = new Map();
  const requests = [];
  const indexes = new Map();
  const context = {
    registerTool(tool, options) {
      assert.equal(this, context);
      assert.ok(options.signal instanceof AbortSignal);
      assert.equal(options.exposedTo, undefined);
      assert.equal(tool.annotations.readOnlyHint, tool.name !== 'speak');
      assert.equal(tool.inputSchema.additionalProperties, false);
      assert.equal(tool.outputSchema.additionalProperties, false);
      assert.equal(tools.has(tool.name), false);
      tools.set(tool.name, tool);
      options.signal.addEventListener('abort', () => tools.delete(tool.name), { once: true });
      return Promise.resolve();
    },
  };
  page.document = { documentElement: { lang }, modelContext: context, defaultView: page };
  page.fetch = async (input, options) => {
    const url = new URL(input).href;
    requests.push({ url, options });
    return { ok: indexes.has(url), json: async () => indexes.get(url) };
  };
  return { page, context, tools, requests, indexes };
}

const articleIndex = [
  { title: 'HCI notes', url: '/site/notes/hci/', note: '/original/', lang: 'en', has_translation: true, summary: true },
  { title: '人机交互', url: '/site/original/', note: '/original/', lang: 'zh-CN', topics: 'HCI' },
  { title: 'HCI external', url: 'https://example.com/hidden/', lang: 'en' },
];

const catalogIndex = {
  groups: [{ id: 'visual', name: { en: 'Calculators', 'zh-CN': '计算器' } }],
  tools: [{
    id: 'calcflow', name: 'CalcFlow', group: 'visual', url: `${canonical}/site/tools/calcflow/`,
    localized_urls: { 'zh-CN': `${canonical}/site/tools/calcflow/zh/` }, tags: ['Bill splitting'],
    summary: { en: 'Linked formulas', 'zh-CN': '链接算式' },
    resources: { data: `${canonical}/site/tools/calcflow/data.json`, overview: '/site/tools/calcflow/summary.json',
      context: 'javascript:alert(1)', csv: 'https://example.com/data.csv' },
  }, {
    id: 'other', name: 'Other calculator', group: 'visual', url: '/site/tools/other/',
    localized_urls: { 'zh-CN': 'https://example.com/other/' },
  }, { id: 'outside', name: 'External calculator', group: 'visual', url: 'https://example.com/' }],
};

function transition(page, name, persisted) {
  page.dispatchEvent(Object.assign(new Event(name), { persisted }));
}

test('loader waits on the selected WebMCP API and skips unsupported browsers and article frames', async () => {
  const { default: loader } = await import('../../../src/render/site-webmcp.js');
  const template = loader({ site: { url: config.canonical, tool_catalog_path: config.catalog,
    asset_versions: { site_webmcp_js: 'test', tts_runtime: 'speech-test' } } });
  const script = template.match(/<script>([\s\S]+)<\/script>/)[1].replace('import(', 'loadModule(');
  const calls = [];
  const legacyReady = [], modernReady = [];
  const legacy = { registerTool() {}, waitForToolsUntil: (promise) => legacyReady.push(promise) };
  const modern = { registerTool() {}, waitForToolsUntil: (promise) => modernReady.push(promise) };
  const loadModule = async (url) => {
    calls.push(url);
    return { installWebMCP: (settings) => calls.push(settings.catalog, settings.ttsVersion) };
  };
  const root = (attributes = {}) => ({ hasAttribute: (name) => Object.hasOwn(attributes, name) });
  const documentElement = root();
  runInNewContext(script, { window: {}, document: { documentElement }, navigator: { modelContext: legacy }, loadModule });
  assert.deepEqual(calls, []);
  runInNewContext(script, { window: { toolManager: {} }, document: { documentElement, modelContext: legacy }, loadModule });
  assert.equal(legacyReady.length, 1);
  await legacyReady.shift();
  for (const document of [{ documentElement }, { documentElement, modelContext: legacy }]) {
    runInNewContext(script, { window: { toolManager: modern }, document, loadModule });
    assert.equal(modernReady.length, 1);
    assert.equal(legacyReady.length, 0);
    await modernReady.shift();
  }
  assert.deepEqual(calls, Array.from({ length: 3 }, () => ['/js/site-webmcp.js?v=test', config.catalog, 'speech-test']).flat());

  calls.length = 0;
  runInNewContext(script, {
    window: { toolManager: modern },
    document: { documentElement: root({ 'data-article-frame': '' }), modelContext: legacy },
    loadModule,
  });
  assert.deepEqual(calls, []);
  assert.deepEqual(modernReady, []);
  assert.deepEqual(legacyReady, []);
});

test('catalog lookup is lazy, pins the fetch, and returns localized machine links', async () => {
  const { page, tools, requests, indexes } = browser({ query: '?lang=zh-CN' });
  indexes.set(base + toolPath, catalogIndex);
  await installWebMCP(config, page);
  assert.deepEqual([...tools.keys()], [findTools, searchArticles, 'speak']);
  assert.deepEqual(requests, []);
  const execute = tools.get(findTools).execute;
  const zh = await execute({ query: '算式' });
  assert.deepEqual(zh, {
    directoryUrl: base + 'zh/tools/',
    results: [{ id: 'calcflow', title: 'CalcFlow', url: `${canonical}/site/tools/calcflow/zh/`, language: 'zh-CN',
      dataUrl: `${canonical}/site/tools/calcflow/data.json`, overviewUrl: base + 'tools/calcflow/summary.json' }],
  });
  assert.equal((await execute({ query: 'bill spl' })).results[0].id, 'calcflow');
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
  const { page, tools, requests, indexes } = browser({ lang: 'zh-CN' });
  indexes.set(base + articlePath, [...articleIndex, { title: 'HCI tool', type: 'tool', url: '/site/tools/hci/' }]);
  await installWebMCP(config, page);
  const execute = tools.get(searchArticles).execute;
  assert.deepEqual(await execute({ query: 'HCI' }), {
    results: [{ title: '人机交互', url: base + 'original/', language: 'zh-CN' }], directoryUrl: base + 'zh/archive/',
  });
  assert.deepEqual(await execute({ query: 'HCI', language: 'en' }), {
    results: [{ title: 'HCI notes', url: base + 'notes/hci/?lang=en', language: 'en', summary: true }],
    directoryUrl: base + 'archive/',
  });
  assert.deepEqual((await execute({ query: 'nonexistent' })).results, []);
  assert.ok(requests.every(({ url }) => url === base + articlePath));
});

test('search results stay within the output character budget', async () => {
  const { page, tools, indexes } = browser();
  indexes.set(base + toolPath, { tools: Array.from({ length: 5 }, (_, id) => ({
    id: `tool-${id}`, name: `Tool ${id}`, url: `/site/tools/${'x'.repeat(600)}-${id}/`,
  })) });
  await installWebMCP(config, page);
  const output = await tools.get(findTools).execute({ query: 'tool', limit: 5 });
  assert.equal(output.results.length, 2);
  assert.ok(JSON.stringify(output).length <= 1500);
});

test('invalid inputs never fetch and a transient index failure is retryable', async () => {
  const { page, tools, requests, indexes } = browser();
  await installWebMCP(config, page);
  const execute = tools.get(searchArticles).execute;
  for (const input of [{ query: 5 }, { query: '  ' }, { query: 'a'.repeat(121) }, { query: 'x', limit: 0 },
    { query: 'x', limit: 1.5 }, { query: 'x', limit: 6 }, { query: 'x', language: 'fr' }, { query: 'x', url: 'https://example.com/' },
    JSON.parse('{"query":"x","__proto__":{}}')]) {
    await assert.rejects(execute(input), TypeError);
  }
  assert.equal(requests.length, 0);
  await assert.rejects(execute({ query: 'HCI' }), /index is temporarily unavailable/);
  indexes.set(base + articlePath, articleIndex);
  assert.equal((await execute({ query: 'HCI' })).results.length, 1);
});

test('caller cancellation, pagehide and bfcache restoration use the registration signal', async () => {
  const { page, tools } = browser();
  let lastSignal;
  page.fetch = (_url, { signal }) => new Promise((_resolve, reject) => {
    lastSignal = signal;
    signal.addEventListener('abort', () => reject(signal.reason), { once: true });
  });
  await installWebMCP(config, page);
  transition(page, 'pageshow', false);
  const caller = new AbortController();
  const cancelled = tools.get(findTools).execute({ query: 'CalcFlow' }, { signal: caller.signal });
  caller.abort();
  await assert.rejects(cancelled, { name: 'AbortError' });
  assert.equal(lastSignal.aborted, true);
  assert.equal(tools.size, 3);
  const old = tools.get(findTools);
  const hidden = old.execute({ query: 'CalcFlow' });
  transition(page, 'pagehide', true);
  await assert.rejects(hidden, { name: 'AbortError' });
  assert.equal(tools.size, 0);
  transition(page, 'pageshow', true);
  transition(page, 'pageshow', true);
  assert.equal(tools.size, 3);
  assert.notEqual(tools.get(findTools), old);
  transition(page, 'pagehide', false);
  assert.equal(tools.size, 0);
});

test('the shared boundary validates outgoing rows and total UTF-8 bytes and supports abort on unmount', async () => {
  const { page, tools } = browser();
  const lifetime = new AbortController();
  const name = 'test_echo';
  await registerWebMCP({ name, description: 'Test echo', inputSchema: schema({ text: { type: 'string' } }),
    outputSchema: schema({ rows: { type: 'array', maxItems: 2, items: schema({ text: { type: 'string' } }) } }),
    execute: ({ text }) => ({ rows: text === 'invalid' ? [{ text, extra: true }] : [{ text }] }),
  }, { document: page.document, signal: lifetime.signal }).ready;
  const tool = tools.get(name);
  assert.deepEqual(await tool.execute({ text: '中文' }), { rows: [{ text: '中文' }] });
  await assert.rejects(tool.execute({ text: 'invalid' }), /output\.rows\[0\]: unexpected property/);
  await assert.rejects(tool.execute({ text: '字'.repeat(8000) }), /response is too large/);
  lifetime.abort();
  transition(page, 'pageshow', true);
  assert.equal(tools.size, 0);
  await assert.rejects(tool.execute({ text: 'old callback' }), { name: 'AbortError' });
});

test('pageOf caps long results and yields stable paging and empty semantics', () => {
  const input = Array.from({ length: 80 }, (_, i) => i);
  assert.deepEqual(pageOf(input, { offset: 75, limit: 100 }), {
    total: 80, offset: 75, limit: 25, returned: 5, nextOffset: null, rows: [75, 76, 77, 78, 79],
  });
  assert.deepEqual(pageOf([], {}), { total: 0, offset: 0, limit: 10, returned: 0, nextOffset: null, rows: [] });
  assert.equal(pageOf(input).nextOffset, 10);
});
