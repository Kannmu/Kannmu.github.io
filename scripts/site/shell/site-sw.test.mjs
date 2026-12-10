import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const origin = 'https://kannmu.com';
const worker = readFileSync(new URL('../../../public/sw.js', import.meta.url), 'utf8');
const registration = readFileSync(new URL('../../../public/js/sw-registration.js', import.meta.url), 'utf8');
const urlOf = (request) => typeof request === 'string' ? request : request.url;

function request(path, extra = {}) {
  return { url: new URL(path, origin).href, method: 'GET', mode: 'navigate', headers: new Headers(), ...extra };
}

function response(url, body, { status = 200, headers = {}, redirected = false } = {}) {
  const result = new Response(body, { status, headers: { 'Content-Type': 'text/html', ...headers } });
  Object.defineProperties(result, { url: { value: url }, redirected: { value: redirected } });
  return result;
}

function setup() {
  const handlers = new Map(), stores = new Map(), deleted = [], requests = [], installed = [], lifecycle = [];
  const state = { fetch: (r) => response(r.url, 'Fresh page') };
  const fetch = async (...args) => { requests.push(args); return state.fetch(...args); };
  const caches = {
    delete: async (name) => { deleted.push(name); return stores.delete(name); },
    open: async (name) => {
      if (!stores.has(name)) stores.set(name, new Map());
      const store = stores.get(name);
      return {
        add: async (r) => { installed.push(r.url); store.set(r.url, response(r.url, r.url.includes('/zh/') ? '离线页面' : 'Offline page', { redirected: true })); },
        put: async (r, value) => { store.delete(r.url); store.set(r.url, value); },
        keys: async () => [...store.keys()],
        delete: async (key) => store.delete(urlOf(key)),
        match: async (r) => store.get(urlOf(r))?.clone()
      };
    }
  };
  const self = { location: new URL(origin), addEventListener: (name, fn) => handlers.set(name, fn),
    skipWaiting: () => lifecycle.push('skipWaiting'), clients: { claim: () => lifecycle.push('claim') } };
  runInNewContext(worker, { self, URL, Request, Response, caches, fetch });
  async function dispatch(name, r) {
    const tasks = [];
    let result;
    handlers.get(name)({ request: r, waitUntil: (promise) => tasks.push(promise), respondWith: (promise) => { result = promise; } });
    await Promise.all(tasks);
    return result;
  }
  return { state, requests, installed, stores, deleted, lifecycle, dispatch };
}

test('only the EN and ZH offline pages are installed; activation retires legacy caches', async () => {
  const env = setup();
  env.stores.set('an-independent-tool', new Map());
  await env.dispatch('install');
  await env.dispatch('activate');
  assert.deepEqual(env.installed, [origin + '/offline.html', origin + '/zh/offline.html']);
  assert.deepEqual(env.lifecycle, ['skipWaiting', 'claim']);
  assert.ok(env.deleted.includes('main-precache-then-runtime-v3'));
  assert.ok(env.stores.has('an-independent-tool'));
});

test('online navigations forward the exact request and return the latest content', async () => {
  const env = setup();
  const page = request('/tools/');
  await env.dispatch('fetch', page);
  env.state.fetch = (r) => response(r.url, 'Updated page');
  assert.equal(await (await env.dispatch('fetch', page)).text(), 'Updated page');
  const locale = request('/?lang=zh-CN');
  await env.dispatch('fetch', locale);
  assert.deepEqual(env.requests, [[page], [page], [locale]]);
  assert.equal(env.stores.get('main-navigation-v1').size, 1);
});

test('assets, external requests and API traffic pass through untouched', async () => {
  const env = setup();
  for (const r of [request('/css/site.css', { mode: 'cors' }), request('/api/v1/models'),
    request('/gpt-image-api'), request('/tools/catalog.json', { mode: 'same-origin' }),
    request('https://example.com/'), request('/tools/', { method: 'POST' }),
    request('/tools/', { headers: new Headers({ Authorization: 'example' }) })]) {
    assert.equal(await env.dispatch('fetch', r), undefined);
  }
  assert.equal(env.requests.length, 0);
});

test('offline reading is bounded, and errors, redirects and private responses are not stored', async () => {
  const env = setup();
  await env.dispatch('install');
  for (let n = 0; n < 26; n++) await env.dispatch('fetch', request(`/post/${n}/`));
  const store = env.stores.get('main-navigation-v1');
  assert.equal(store.size, 24);
  assert.ok(!store.has(origin + '/post/0/'));
  for (const options of [{ status: 404 }, { status: 403, headers: { 'CF-Mitigated': 'challenge' } },
    { headers: { 'Content-Type': 'application/json' } }, { headers: { 'Cache-Control': 'private' } },
    { headers: { 'Vary': 'Cookie' } }, { redirected: true }]) {
    env.state.fetch = (r) => response(r.url, 'Online answer', options);
    assert.equal(await (await env.dispatch('fetch', request('/not-cacheable/'))).text(), 'Online answer');
    assert.ok(!store.has(origin + '/not-cacheable/'));
  }
  env.state.fetch = () => { throw new TypeError('Offline'); };
  assert.equal(await (await env.dispatch('fetch', request('/post/25/'))).text(), 'Fresh page');
  const fallback = await env.dispatch('fetch', request('/never-visited/'));
  assert.equal(fallback.status, 503);
  assert.equal(fallback.redirected, false);
  assert.equal(await fallback.text(), 'Offline page');
  for (const path of ['/zh/never-visited/', '/tools/ai-prices/zh/', '/tools/calcflow/?lang=zh-CN']) {
    const zh = await env.dispatch('fetch', request(path));
    assert.equal(zh.status, 503);
    assert.equal(await zh.text(), '离线页面');
  }
});

test('registration waits for page load and idle time and checks updates directly', async () => {
  let load, idle, update;
  runInNewContext(registration, {
    document: { readyState: 'interactive' },
    window: {
      addEventListener(name, run, options) { assert.equal(name, 'load'); assert.ok(options.once); load = run; },
      requestIdleCallback(run) { idle = run; }
    },
    navigator: { serviceWorker: { register(...args) { update = args; return Promise.resolve(); } } }
  });
  assert.equal(update, undefined);
  load();
  assert.equal(update, undefined);
  await idle();
  assert.equal(update[0], '/sw.js');
  assert.equal(update[1].updateViaCache, 'none');
});
