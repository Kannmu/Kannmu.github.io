import assert from 'node:assert/strict';
import test from 'node:test';
import { createRequestBudget, retryAfterMs } from '../../../public/tools/shared/request-budget.mjs';
import { bestFree, fetchSnapshot, filterSites, isStale, matchingBox, parseSnapshot, recommendBox, STALE_AFTER } from '../../../public/tools/seu-charging/core.mjs';

const timestamp = Date.UTC(2024, 7, 1);
const fixture = {
  code: 200, last_update_time: timestamp,
  status: { available_count: 999, stations: [
    { name: '橘园北侧', addr: '橘园北侧车棚', chargers: [
      { name: '23#', total_count: 2, sockets: [0, 2] },
      { name: '34#', total_count: 5, sockets: [1, 0, 2, '1'] },
    ] },
    { name: '东门北侧', chargers: [{ name: '1#', total_count: 2, sockets: [0, 0] }] },
  ] },
};

test('socket codes and unknowns determine counts rather than the upstream totals', () => {
  const snapshot = parseSnapshot(fixture, timestamp);
  assert.equal(snapshot.timestamp, timestamp);
  assert.deepEqual(snapshot.counts, { free: 1, busy: 4, fault: 2, unknown: 2, total: 9 });
  assert.deepEqual(snapshot.sites[0].chargers[1].outlets, ['free', 'busy', 'fault', 'unknown', 'unknown']);
});

test('search accepts local names, translations and numbers from multiple scripts', () => {
  const { sites } = parseSnapshot(fixture, timestamp);
  const aliases = { '橘园北侧': { en: 'North of Juyuan', ru: 'К северу от Цзюйюаня', ar: 'شمال جُويوان' } };
  for (const query of ['34', '34号箱', '#34', '３４＃', '٣٤', '۳۴', 'Блок 34', 'الصندوق ٣٤',
    '橘园北侧车棚', 'Juyuan north', 'Цзюйюаня', 'جويوان']) {
    assert.deepEqual(filterSites(sites, { query, aliases }).map((site) => site.name), ['橘园北侧'], query);
  }
  assert.equal(matchingBox(sites[0], '٣٤'), 1);
  assert.deepEqual(filterSites(sites, { query: '不存在' }), []);
  assert.deepEqual(filterSites(sites, { query: '东门', needed: 1 }), []);
  assert.deepEqual(filterSites(sites, { saved: new Set(['东门北侧']) }).map((site) => site.name), ['东门北侧']);
});

test('matches and ranks based on free sockets within one box, not across boxes', () => {
  const { sites } = parseSnapshot({ ...fixture, status: { stations: [
    { name: 'A', chargers: [{ name: '1#', sockets: [1, 1] }, { name: '2#', sockets: [1, 1] }] },
    { name: 'B', chargers: [{ name: '3#', sockets: [1, 1, 1] }, { name: '4#', sockets: [0] }] },
  ] } }, timestamp);
  assert.equal(sites[0].counts.free, 4);
  assert.equal(bestFree(sites[0]), 2);
  assert.deepEqual(filterSites(sites, { needed: 3 }).map((site) => site.name), ['B']);
  assert.equal(recommendBox(sites, 3).box.label, '3#');
  assert.equal(recommendBox(sites, 4), null);
  assert.equal(recommendBox(filterSites(sites, { query: '4' }), 1, '4'), null);
});

test('rejects malformed, unauthoritative or future snapshots and marks old data', () => {
  assert.throws(() => parseSnapshot({ ...fixture, code: 400 }, timestamp));
  assert.throws(() => parseSnapshot({ ...fixture, status: {} }, timestamp));
  assert.throws(() => parseSnapshot({ ...fixture, last_update_time: timestamp + 61_000 }, timestamp));
  const snapshot = parseSnapshot(fixture, timestamp);
  assert.equal(isStale(snapshot, timestamp + STALE_AFTER - 1), false);
  assert.equal(isStale(snapshot, timestamp + STALE_AFTER), true);
  assert.equal(isStale(parseSnapshot({ ...fixture, fault_info: 'Provider problem' }, timestamp), timestamp), true);
});

test('a refresh is a credential-free GET and server rate limits pause the client', async () => {
  const url = 'https://chargers.dpdns.org/api/get_status/jiulonghu';
  const response = new Response(JSON.stringify(fixture), { headers: { 'Content-Type': 'application/json' } });
  const result = await fetchSnapshot(url, async (endpoint, options) => {
    assert.equal(endpoint, url);
    for (const [key, value] of Object.entries({ method: 'GET', mode: 'cors', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer', cache: 'no-store' })) {
      assert.equal(options[key], value);
    }
    return response;
  });
  assert.equal(result.timestamp, timestamp);
  await assert.rejects(fetchSnapshot(url, async () => new Response('', { status: 429, headers: { 'Retry-After': '1800' } })), { limited: true, pause: 1_800_000 });
  await assert.rejects(fetchSnapshot(url, async () => new Response('', { status: 429 })), { limited: true, pause: 900_000 });
  await assert.rejects(fetchSnapshot(url, async () => new Response('<html>', { headers: { 'Content-Type': 'text/html' } })), /Expected JSON/);
  assert.equal(retryAfterMs(new Date(timestamp + 30_000).toUTCString(), timestamp), 30_000);
  assert.equal(retryAfterMs('invalid', timestamp), 0);
});

test('request budget is shared across reloads/tabs and gaps apply after failures', async () => {
  let time = 1000;
  let reads = 0;
  let queue = Promise.resolve();
  const backing = new Map();
  const storage = { getItem: (key) => backing.get(key), setItem: (key, value) => backing.set(key, value) };
  const locks = { request: (_, callback) => {
    const result = queue.then(callback);
    queue = result.catch(() => {});
    return result;
  } };
  const make = () => createRequestBudget({ namespace: 'test', gap: 12_000, interval: 120_000, storage, locks, now: () => time });
  const a = make();
  const b = make();
  const hit = () => { reads += 1; };
  const replies = await Promise.all([a.run('A', hit), b.run('B', hit)]);
  assert.equal(replies.filter((item) => item.started).length, 1);
  assert.equal(reads, 1);
  assert.equal(make().next('A'), 121_000);
  time += 12_000;
  await assert.rejects(b.run('B', () => { throw new Error('feed down'); }), /feed down/);
  assert.equal(b.next('B'), 133_000);
  assert.equal(a.next('C'), 25_000);
  b.pause(15 * 60_000);
  assert.equal(a.next('A'), 913_000);
  time = 913_000;
  assert.deepEqual(await b.run('A', hit, () => false), { started: false });
  assert.equal(await b.run('A', hit).then((item) => item.started), true);
});
