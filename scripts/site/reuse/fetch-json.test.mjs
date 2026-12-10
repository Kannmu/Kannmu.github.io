import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fetchJson } from '../../../public/js/fetch-json.mjs';

const endpoint = 'https://example.test/data.json';

test('passes cache, credential and header options and keeps the response deadline default', async t => {
  const deadlines = [];
  t.mock.method(AbortSignal, 'timeout', ms => {
    deadlines.push(ms);
    return new AbortController().signal;
  });
  const requests = [];
  t.mock.method(globalThis, 'fetch', async (input, init) => {
    assert.ok(init.signal instanceof AbortSignal);
    requests.push(new Request(input, init));
    return new Response('{"name":"期刊 🗞"}');
  });
  assert.deepEqual(await fetchJson(endpoint), { name: '期刊 🗞' });
  await fetchJson(endpoint, { timeout: 12_000, cache: 'no-cache', credentials: 'omit', headers: { Accept: 'application/json' } });
  await fetchJson(new Request(endpoint, { cache: 'no-cache' }));
  assert.deepEqual(deadlines, [8000, 12000, 8000]);
  assert.deepEqual(requests.map(r => [r.cache, r.credentials, r.headers.get('Accept')]), [
    ['default', 'same-origin', null], ['no-cache', 'omit', 'application/json'], ['no-cache', 'same-origin', null],
  ]);
});

test('null timeout does not start either deadline mechanism', async t => {
  t.mock.method(AbortSignal, 'timeout', () => assert.fail('must not start the native deadline'));
  t.mock.method(globalThis, 'setTimeout', () => assert.fail('must not start a timer'));
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(url, endpoint);
    assert.equal(init.signal, undefined);
    return { ok: true, json: async () => ({ records: [] }) };
  });
  assert.deepEqual(await fetchJson(endpoint, { timeout: null }), { records: [] });
});

test('rejects unsuccessful status before reading the body and propagates invalid JSON', async t => {
  const request = t.mock.method(globalThis, 'fetch', async () => ({ ok: false, status: 503, json: () => assert.fail('must not read any body') }));
  await assert.rejects(fetchJson(endpoint, { timeout: null }), /HTTP 503/);
  request.mock.mockImplementation(async () => new Response('{invalid JSON'));
  await assert.rejects(fetchJson(endpoint, { timeout: null }), SyntaxError);
});

function manualDeadline(t) {
  const nativeTimeout = AbortSignal.timeout;
  AbortSignal.timeout = undefined;
  t.after(() => { AbortSignal.timeout = nativeTimeout; });
  const timer = {};
  t.mock.method(globalThis, 'setTimeout', (fire, duration) => {
    Object.assign(timer, { fire, duration });
    return timer;
  });
  t.mock.method(globalThis, 'clearTimeout', id => {
    assert.equal(id, timer);
    timer.cleared = true;
  });
  return timer;
}

test('fallback deadline still covers body consumption after headers', async t => {
  const timer = manualDeadline(t);
  const reading = Promise.withResolvers();
  t.mock.method(globalThis, 'fetch', async (_, { signal }) => ({ ok: true, json() {
    reading.resolve();
    return new Promise((resolve, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true }));
  } }));
  const result = fetchJson(endpoint, { timeout: 6000 });
  await reading.promise;
  assert.equal(timer.duration, 6000);
  assert.equal(timer.cleared, undefined);
  timer.fire();
  await assert.rejects(result, { name: 'TimeoutError' });
  assert.equal(timer.cleared, true);
});

test('fallback clears timers on both complete response and transport error', async t => {
  const timer = manualDeadline(t);
  const fetcher = t.mock.method(globalThis, 'fetch', async () => ({ ok: true, json: async () => 42 }));
  assert.equal(await fetchJson(endpoint), 42);
  assert.equal(timer.cleared, true);
  timer.cleared = false;
  fetcher.mock.mockImplementation(async () => { throw TypeError('network failed'); });
  await assert.rejects(fetchJson(endpoint), /network failed/);
  assert.equal(timer.cleared, true);
});
