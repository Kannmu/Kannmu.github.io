import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import test from 'node:test';
const program = readFileSync(new URL('../../../public/js/site-locale.js', import.meta.url), 'utf8');
const worker = readFileSync(new URL('../../../functions/site-locale.js', import.meta.url), 'utf8');
const { onRequestGet } = await import(`data:text/javascript,${encodeURIComponent(worker)}`);
const origin = 'https://kannmu.com';
const key = 'kannmu:language';
const detectedKey = 'kannmu:detected-language';

function visit(path, { country = 'US', saved = null, query = false, offline = false, online, browser = null, chinese = '/zh/tools/', session = new Map(), attributes = {} } = {}) {
  const storage = new Map(saved ? [[key, saved]] : []);
  const changes = [];
  const requests = [];
  const location = {
    href: origin + path,
    replace: (url) => changes.push(url.replace(origin, '')),
  };
  let click, notify;
  const root = {
    lang: path.startsWith('/zh/') ? 'zh-CN' : 'en',
    hasAttribute: (name) => Object.hasOwn(attributes, name),
  };
  runInNewContext(program, {
    URL, AbortSignal, location, navigator: { onLine: online, languages: [browser] },
    localStorage: {
      getItem: (name) => storage.get(name),
      setItem: (name, value) => storage.set(name, value),
    },
    sessionStorage: {
      getItem: (name) => session.get(name),
      setItem: (name, value) => session.set(name, value),
    },
    MutationObserver: class { constructor(callback) { notify = callback; } observe() {} },
    fetch: async (url) => {
      requests.push(url.pathname);
      if (offline) throw new Error('offline');
      return onRequestGet({ request: { cf: { country } } });
    },
    document: {
      documentElement: root,
      currentScript: { dataset: {}, hasAttribute: (name) => (name === 'data-locale-query' && query) || (name === 'data-locale-browser' && !!browser) },
      querySelector: (selector) => {
        if (selector.includes('zh-CN')) return chinese ? { href: origin + chinese } : null;
        return { href: `${origin}/tools/` };
      },
      addEventListener: (name, handler) => { if (name === 'click') click = handler; },
    },
  });
  return {
    changes, requests, storage,
    choose(hreflang, path) {
      const anchor = { hreflang, href: origin + path };
      click({ button: 0, target: { closest: () => anchor } });
      return anchor.href.replace(origin, '');
    },
    switchInPlace(language) {
      const next = new URL(location.href);
      next.searchParams.set('lang', language);
      location.href = next.href;
      root.lang = language;
      notify();
    },
  };
}

const settle = () => new Promise((resolve) => setImmediate(resolve));

test('the edge maps mainland China to Chinese and keeps its response private', async () => {
  for (const [country, language] of [['CN', 'zh-CN'], ['US', 'en'], ['HK', 'en'], [undefined, 'en']]) {
    const result = onRequestGet({ request: { cf: country ? { country } : undefined, headers: { 'CF-IPCountry': 'CN' } } });
    assert.deepEqual(await result.json(), { language });
    assert.match(result.headers.get('cache-control'), /no-store/);
    assert.equal(result.headers.get('x-robots-tag'), 'noindex');
  }
});

test('geolocation is used for bilingual default URLs without storing it as a preference', async () => {
  const mainland = visit('/tools/?q=photo#sp-tools-index', { country: 'CN' });
  const abroad = visit('/tools/');
  const disconnected = visit('/tools/', { online: false });
  const single = visit('/only-in-english/', { country: 'CN', chinese: null });
  await settle();
  assert.deepEqual(mainland.changes, ['/zh/tools/?q=photo#sp-tools-index']);
  assert.deepEqual(mainland.requests, ['/site-locale']);
  assert.equal(mainland.storage.size, 0);
  assert.deepEqual(abroad.changes, []);
  assert.deepEqual(disconnected.changes, []);
  assert.deepEqual(disconnected.requests, []);
  assert.deepEqual(single.requests, []);
});

test('article frames skip locale detection and redirects', async () => {
  const frame = visit('/tools/', { country: 'CN', attributes: { 'data-article-frame': '' } });
  await settle();
  assert.deepEqual(frame.requests, []);
  assert.deepEqual(frame.changes, []);
});

test('successful detection is reused per tab without overriding a chosen language', async () => {
  for (const [country, language] of [['US', 'en'], ['CN', 'zh-CN']]) {
    const session = new Map();
    const first = visit('/tools/', { country, session });
    await settle();
    assert.deepEqual(first.requests, ['/site-locale']);
    assert.equal(session.get(detectedKey), language);
    assert.equal(first.storage.size, 0);
    const next = visit('/tools/pholo/?example=1#edit', { query: true, session });
    assert.deepEqual(next.requests, []);
    assert.deepEqual(next.changes, language === 'zh-CN' ? ['/tools/pholo/?example=1&lang=zh-CN#edit'] : []);
    const explicit = visit('/tools/', { saved: 'en', session });
    assert.deepEqual(explicit.requests, []);
    assert.deepEqual(explicit.changes, []);
  }
});

test('an unavailable edge detection can be retried on the next page', async () => {
  const session = new Map();
  visit('/tools/', { offline: true, session });
  await settle();
  assert.equal(session.size, 0);
  assert.deepEqual(visit('/tools/', { session }).requests, ['/site-locale']);
});

test('manual choices persist across pages and explicit language URLs stay accessible', () => {
  const english = visit('/tools/?q=photo#top', { country: 'CN' });
  assert.equal(english.choose('zh-CN', '/zh/tools/'), '/zh/tools/?q=photo#top');
  const saved = english.storage.get(key);
  assert.equal(saved, 'zh-CN');
  assert.deepEqual(visit('/tools/', { saved }).changes, ['/zh/tools/']);
  const chinese = visit('/zh/tools/', { saved: 'en' });
  assert.deepEqual(chinese.changes, []);
  assert.deepEqual(chinese.requests, []);
  assert.equal(chinese.choose('en', '/tools/'), '/tools/');
  const again = visit('/tools/', { country: 'CN', saved: chinese.storage.get(key) });
  assert.deepEqual(again.requests, []);
  assert.deepEqual(again.changes, []);
  assert.deepEqual(visit('/tools/?lang=zh&q=calc', { saved: 'en' }).changes, ['/zh/tools/?q=calc']);
  assert.deepEqual(visit('/zh/tools/?lang=en', { saved }).changes, ['/tools/?lang=en']);
});

test('query-based tools honor explicit URLs and remember in-place language switches', async () => {
  const direct = visit('/tools/calcflow/?lang=en', { country: 'CN', saved: 'zh-CN', query: true });
  assert.deepEqual(direct.requests, []);
  assert.equal(direct.storage.get(key), 'zh-CN');
  direct.switchInPlace('zh-CN');
  direct.switchInPlace('en');
  assert.equal(direct.storage.get(key), 'en');
  assert.deepEqual(visit('/tools/pholo/?test=1#work', { saved: 'zh-CN', query: true }).changes,
    ['/tools/pholo/?test=1&lang=zh-CN#work']);
  const late = visit('/games/t-sim/', { country: 'CN', query: true });
  late.switchInPlace('en');
  await settle();
  assert.deepEqual(late.changes, []);
});

test('offline tools use local language without a lookup and preserve shared fragments', () => {
  const local = visit('/tools/dial/#dial=a', { browser: 'zh-CN', chinese: '/tools/dial/zh/' });
  assert.deepEqual(local.requests, []);
  assert.deepEqual(local.changes, ['/tools/dial/zh/#dial=a']);
  assert.deepEqual(visit('/tools/dial/', { browser: 'zh', saved: 'en' }).changes, []);
  assert.deepEqual(visit('/tools/dial/', { browser: 'de-DE' }).requests, []);
});
