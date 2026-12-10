import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readdir, readFile, rm, stat, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { setImmediate as turn } from 'node:timers/promises';
import { checkSnapshots, createRequests, refreshTools, validateConfig, validateSnapshot } from './core.mjs';
import { loadCollector, toolIds } from './manifest.mjs';
import { run } from './refresh.mjs';

const oldTime = '2026-01-01T00:00:00.000Z';
const now = new Date('2026-01-02T00:00:00.000Z');
const silent = { log() {}, error() {} };
const snapshotPath = (id) => `src/data/site/ai_radar/${id}.json`;

function config(id, related = []) {
  const locale = { title: 'Test', description: 'Description', eyebrow: 'Radar', table_title: 'Data', chart_title: 'Chart',
    method: 'Test method', columns: { kind: 'Kind', count: 'Count', date: 'Date' }, metrics: { total: 'Total' }, values: {} };
  return { id, accent: '#A14B3C', chart_type: 'timeline', columns: [
    { key: 'kind', type: 'text' }, { key: 'count', type: 'number' }, { key: 'date', type: 'date' },
  ], filters: [{ key: 'kind', separator: '|' }], related, en: locale, zh: structuredClone(locale) };
}

function payload(count = 1) {
  return {
    sources: [{ name: 'Fixture', url: 'https://data.example/' }],
    metrics: [{ key: 'total', value: count }],
    chart: [{ label: '2026-01', value: count }],
    rows: [{ id: 'row-1', cells: { kind: 'text|image', count, date: '2026-01-01T00:00:00.123456Z' } }],
  };
}

const snapshot = (id) => ({ schema_version: 1, tool_id: id, updated_at: oldTime, ...payload() });

async function fixture(t, ids) {
  const root = await mkdtemp(join(tmpdir(), 'ai-radar-test-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const file = (id) => join(root, snapshotPath(id));
  await mkdir(join(root, 'src/data/site/ai_radar_tools'), { recursive: true });
  await mkdir(join(root, 'src/data/site/ai_radar'), { recursive: true });
  await writeFile(join(root, 'src/data/site/tools.json'), JSON.stringify({ tools: [{ id: 'existing-tool' }] }));
  for (const id of ids) {
    const other = ids.find((key) => key !== id);
    await writeFile(join(root, `src/data/site/ai_radar_tools/${id}.json`), JSON.stringify(config(id, ['existing-tool', ...(other ? [other] : [])])));
    await writeFile(file(id), `${JSON.stringify(snapshot(id))}\n`);
    await utimes(file(id), new Date(oldTime), new Date(oldTime));
  }
  return { root, file, read: (id) => readFile(file(id), 'utf8') };
}

test('validates bilingual labels, typed cells, calendar dates and HTTPS-only links', () => {
  const settings = validateConfig(config('test-tool'), 'test-tool', ['test-tool']);
  validateSnapshot(snapshot('test-tool'), settings);
  const invalid = [
    [({ rows }) => { rows[0].cells.count = '1'; }, /rows\[0\]\.cells\.count/],
    [({ rows }) => { rows[0].cells.date = '2026-02-29'; }, /cells\.date/],
    [({ rows }) => { rows[0].url = 'javascript:alert(1)'; }, /rows\[0\]\.url/],
    [({ rows }) => { rows.push(rows[0]); }, /duplicate value/],
    [({ rows }) => { delete rows[0].cells.kind; }, /missing kind/],
    [({ chart }) => { chart[0].value = Infinity; }, /nonnegative finite/],
    [({ chart }) => { chart[0].label = '2026-13'; }, /chart\[0\]\.label/],
    [({ metrics }) => { metrics[0].key = 'other'; }, /unknown metric key/],
    [({ sources }) => { sources[0].url = 'https://user:pass@data.example/'; }, /sources\[0\]\.url/],
    [(value) => { value.updated_at = '2026-01-01T00:00:00+00:00'; }, /ISO UTC/],
  ];
  for (const [modify, expected] of invalid) {
    const value = snapshot('test-tool');
    modify(value);
    assert.throws(() => validateSnapshot(value, settings), expected);
  }
  const unlocalized = config('test-tool');
  delete unlocalized.zh.metrics.total;
  assert.throws(() => validateConfig(unlocalized, 'test-tool', ['test-tool']), /missing total/);
  const duplicate = config('test-tool');
  duplicate.filters.push('kind');
  assert.throws(() => validateConfig(duplicate, 'test-tool', ['test-tool']), /duplicate value/);
});

test('HTTPS GET retries bounded transient failures and never forwards the GitHub token on a redirect', async () => {
  const calls = [];
  const waits = [];
  const requests = createRequests({ token: 'fixture-secret', sleep: async (ms) => waits.push(ms),
    fetchImpl: async (url, options) => {
      calls.push([url.origin, options]);
      if (calls.length === 1) return new Response('limited', { status: 429, headers: { 'Retry-After': '1' } });
      if (calls.length === 2) return new Response('error', { status: 503 });
      if (calls.length === 3) return new Response(null, { status: 302, headers: { Location: 'https://cdn.example/result' } });
      return Response.json({ ok: true });
    } });
  assert.deepEqual(await requests.getJson('https://api.github.com/example', {
    headers: { Accept: 'application/vnd.github+json', Authorization: 'bad-credential', Cookie: 'private' },
  }), { ok: true });
  assert.deepEqual(waits, [1000, 700]);
  assert.deepEqual(calls.map(([origin, { headers, redirect, method }]) => [origin, headers.get('authorization'), redirect, method]), [
    ['https://api.github.com', 'Bearer fixture-secret', 'manual', 'GET'],
    ['https://api.github.com', 'Bearer fixture-secret', 'manual', 'GET'],
    ['https://api.github.com', 'Bearer fixture-secret', 'manual', 'GET'],
    ['https://cdn.example', null, 'manual', 'GET'],
  ]);
  assert.ok(calls.every(([, { headers }]) => headers.get('accept') === 'application/vnd.github+json' && !headers.has('cookie')));
  await assert.rejects(requests.getText('http://cdn.example'), { code: 'url' });
  assert.equal(calls.length, 4);
});

test('HTTPS rejects terminal status, partial and empty bodies, malformed JSON, and oversized streams', async () => {
  const examples = [
    [() => new Response('absent', { status: 404 }), 'http'],
    [() => new Response('throttle', { status: 429, headers: { 'Retry-After': '45' } }), 'http'],
    [() => new Response('bad redirect', { status: 307, headers: { Location: 'http://example.com/' } }), 'redirect'],
    [() => new Response('{}', { status: 206 }), 'partial'],
    [() => new Response(null, { status: 204 }), 'empty'],
    [() => new Response('bad'), 'json'],
    [() => new Response('x', { headers: { 'Content-Length': '100' } }), 'size'],
    [() => new Response(new ReadableStream({ start(stream) {
      stream.enqueue(Uint8Array.of(1, 2, 3));
      stream.enqueue(Uint8Array.of(4, 5, 6));
      stream.close();
    } })), 'size'],
  ];
  for (const [example, code] of examples) {
    let calls = 0;
    const requests = createRequests({ maxBytes: 5, sleep: async () => assert.fail('terminal responses do not retry'),
      fetchImpl: async () => { calls += 1; return example(); } });
    await assert.rejects(requests.getJson('https://example.com'), { code });
    assert.equal(calls, 1);
  }
});

test('network queue bounds concurrency and does not block unrelated hosts behind one busy host', async () => {
  const started = [];
  const release = new Map();
  const requests = createRequests({ fetchImpl: async (url) => {
    const name = url.pathname;
    started.push(name);
    return new Promise((resolve) => release.set(name, () => resolve(new Response('ok'))));
  } });
  const paths = [['a', '/1'], ['a', '/2'], ['a', '/3'], ['b', '/4'], ['b', '/5'], ['c', '/6']];
  const done = paths.map(([host, path]) => requests.getText(`https://${host}.example${path}`));
  await turn();
  assert.deepEqual(started, ['/1', '/2', '/4', '/5']);
  release.get('/4')();
  await turn();
  assert.equal(started.at(-1), '/6');
  release.get('/1')();
  await turn();
  assert.equal(started.at(-1), '/3');
  for (const path of ['/2', '/3', '/5', '/6']) release.get(path)();
  assert.deepEqual(await Promise.all(done), Array(6).fill('ok'));
});

test('mixed result only exposes validated changed files for publication, leaving old bytes and mtime intact', async (t) => {
  const ids = ['new-data', 'unchanged', 'bad-data', 'empty-data', 'partial', 'missing'];
  const { root, file, read } = await fixture(t, ids);
  const original = await Promise.all(ids.map(read));
  const githubOutput = join(root, 'actions-output');
  const errors = [];
  const request = createRequests({ fetchImpl: async () => new Response('not JSON') });
  const collectors = {
    'new-data': ({ previous, now: supplied }) => {
      assert.equal(previous.updated_at, oldTime);
      assert.equal(supplied.toISOString(), now.toISOString());
      return payload(2);
    },
    unchanged: ({ previous }) => {
      previous.metrics[0].value = 999; // Collector context must not mutate the baseline.
      const value = payload();
      value.rows[0].cells = { count: 1, date: value.rows[0].cells.date, kind: 'text|image' };
      return value;
    },
    'bad-data': () => ({ ...payload(3), chart: [{ label: '2026-01', value: -1 }] }),
    'empty-data': () => ({ ...payload(), rows: [] }),
    partial: async ({ getJson }) => {
      try { await getJson('https://source.example/required-page'); } catch { /* Accidental partial result. */ }
      return payload(4);
    },
  };
  const options = { root, now, allIds: ids, loadCollector: (id) => collectors[id], githubOutput, requests: request,
    log: { ...silent, error: (message) => errors.push(message) } };
  assert.equal(await run([], options), 1);
  assert.deepEqual(errors.map((error) => error.split(':').slice(0, 2).join(':')), [
    'bad-data: validation/invalid', 'empty-data: validation/invalid', 'partial: collection/json', 'missing: registration/missing',
  ]);
  assert.equal(await readFile(githubOutput, 'utf8'), `changed_paths=${snapshotPath('new-data')}\n`);
  assert.deepEqual(JSON.parse(await read('new-data')), { ...snapshot('new-data'), updated_at: now.toISOString(), ...payload(2) });
  for (const [i, id] of ids.slice(1).entries()) {
    assert.equal(await read(id), original[i + 1]);
    assert.equal((await stat(file(id))).mtimeMs, Date.parse(oldTime));
  }
  assert.ok((await readdir(join(root, 'src/data/site/ai_radar'))).every((name) => name.endsWith('.json')));
  const checked = await checkSnapshots({ root, ids });
  assert.ok(checked.every(({ status }) => status === 'verified'));
  assert.equal(await run(['--only', 'empty-data,empty-data'], options), 1);
  assert.equal(await readFile(githubOutput, 'utf8'), `changed_paths=${snapshotPath('new-data')}\nchanged_paths=\n`);
});

test('offline check does not load collectors or emit publication outputs', async (t) => {
  const ids = ['local-fixture'];
  const { root, file, read } = await fixture(t, ids);
  const original = await read(ids[0]);
  const githubOutput = join(root, 'actions-output');
  const forbidden = () => assert.fail('offline check must not load an upstream or a collector');
  const options = { root, allIds: ids, loadCollector: forbidden, githubOutput, log: silent,
    requests: { getJson: forbidden, getText: forbidden } };
  assert.equal(await run(['--check'], options), 0);
  assert.equal(await read(ids[0]), original);
  assert.equal((await stat(file(ids[0]))).mtimeMs, Date.parse(oldTime));
  await assert.rejects(stat(githubOutput), { code: 'ENOENT' });
  await assert.rejects(run(['--only', '../escape'], options), /invalid tool ID/i);
});

test('expired collection and invalid previous JSON stay intact until a valid refresh replaces them', async (t) => {
  const ids = ['expired', 'recover'];
  const { root, file, read } = await fixture(t, ids);
  const old = await read('expired');
  await writeFile(file('recover'), 'invalid JSON\n');
  const failed = await refreshTools({ root, ids, now, collectionTimeoutMs: 25,
    loadCollector: (id) => id === 'expired' ? () => new Promise(() => {}) : ({ previous }) => {
      assert.equal(previous, null);
      return { ...payload(), rows: [] };
    } });
  assert.deepEqual(failed.map(({ code }) => code), ['deadline', 'invalid']);
  assert.equal(await read('expired'), old);
  assert.equal(await read('recover'), 'invalid JSON\n');
  const updated = await refreshTools({ root, ids: ['recover'], allIds: ids, now,
    loadCollector: () => ({ previous }) => { assert.equal(previous, null); return payload(3); } });
  assert.equal(updated[0].status, 'changed');
  assert.equal(JSON.parse(await read('recover')).metrics[0].value, 3);
});

test('all ten manifest IDs load an explicitly registered collector', async () => {
  assert.equal(toolIds.length, 10);
  assert.equal(new Set(toolIds).size, 10);
  for (const id of toolIds) assert.equal(typeof await loadCollector(id), 'function', id);
});
