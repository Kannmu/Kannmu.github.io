import assert from 'node:assert/strict';
import test from 'node:test';
import { publicSnapshot, snapshotQuery, text } from '../../../public/tools/shared/data-query.mjs';
import { buildFacetOptions, filterRows, registerRadarQuery, sortRows } from '../../../public/tools/shared/ai-radar.mjs';

function context() {
  const tools = new Map();
  const view = new EventTarget();
  const document = { defaultView: view, modelContext: {
    registerTool(tool, { signal }) {
      tools.set(tool.name, tool);
      signal.addEventListener('abort', () => tools.delete(tool.name), { once: true });
    },
  } };
  return { tools, document, view };
}

test('data queries validate input and project only bounded, flat public fields', async () => {
  const { tools, document } = context();
  const name = 'kannmu_test_query';
  let runs = 0;
  snapshotQuery({ name, description: 'Public test query', params: { query: text(4) }, fields: { id: 'integer', title: 2, count: 'number' },
    select() { runs++; return [{ id: 1, title: '📷艺术', count: Infinity, private: 'do not expose' }]; },
  }, { document });
  const binding = tools.get(name);
  assert.equal(binding.inputSchema.additionalProperties, false);
  assert.equal(binding.outputSchema.properties.rows.items.additionalProperties, false);
  assert.equal(binding.annotations.readOnlyHint, true);
  await assert.rejects(binding.execute({ extra: true }), /unexpected property/);
  await assert.rejects(binding.execute({ query: 'testing' }), /invalid text length/);
  await assert.rejects(binding.execute({ limit: 26 }), /number outside/);
  assert.equal(runs, 0);
  assert.deepEqual(await binding.execute({ query: 'art' }), {
    total: 1, offset: 0, limit: 10, returned: 1, nextOffset: null, rows: [{ id: 1, title: '📷艺', count: null }],
  });
});

test('UTF-8 budget keeps paging retrievable without skipping valid rows', async () => {
  const { tools, document } = context();
  const name = 'kannmu_test_pages';
  const rows = Array.from({ length: 28 }, (_, id) => ({ id, title: '影'.repeat(1000) }));
  snapshotQuery({ name, description: 'Public test pages', fields: { id: 'integer', title: 500 }, select: () => rows }, { document });
  const ids = [];
  let offset = 0;
  do {
    const result = await tools.get(name).execute({ limit: 25, offset });
    assert.ok(new TextEncoder().encode(JSON.stringify(result)).length <= 24_000);
    assert.equal(result.returned, result.rows.length);
    assert.ok(result.returned < 25);
    ids.push(...result.rows.map(({ id }) => id));
    offset = result.nextOffset;
  } while (offset != null);
  assert.deepEqual(ids, rows.map(({ id }) => id));
});

test('lazy snapshot is same-origin, bounded, abortable, and cached only after success', async (t) => {
  const url = new URL('https://example.test/data.json');
  let started = 0;
  t.mock.method(globalThis, 'fetch', async (input, options) => {
    assert.equal(input, url);
    assert.equal(options.credentials, 'omit');
    assert.equal(options.mode, 'same-origin');
    assert.equal(options.redirect, 'error');
    started++;
    if (started === 1) return new Response('x'.repeat(33));
    if (started === 2) return new Promise((_resolve, reject) => {
      options.signal.addEventListener('abort', () => reject(options.signal.reason), { once: true });
    });
    return new Response('{"rows":[{"id":"艺术"}]}');
  });
  const read = publicSnapshot(url, (snapshot) => snapshot.rows, 32);
  assert.equal(started, 0);
  await assert.rejects(read(), /size limit/);
  const controller = new AbortController();
  const pending = read(controller.signal);
  controller.abort();
  await assert.rejects(pending, { name: 'AbortError' });
  assert.deepEqual(await read(), [{ id: '艺术' }]);
  assert.deepEqual(await read(), [{ id: '艺术' }]);
  assert.equal(started, 3);
});

test('Radar query matches UI facet, sorting and citation behavior', async (t) => {
  const { tools, document } = context();
  const before = Object.getOwnPropertyDescriptor(globalThis, 'document');
  Object.defineProperty(globalThis, 'document', { value: document, configurable: true });
  t.after(() => before ? Object.defineProperty(globalThis, 'document', before) : delete globalThis.document);
  const rows = [
    { id: 'two', sourceUrl: 'https://example.test/two', cells: { platform: 'linux|mac', builds: 2 } },
    { id: 'ten', sourceUrl: 'https://example.test/ten', cells: { platform: 'linux', builds: 10 } },
    { id: 'one', cells: { platform: 'windows', builds: 1 } },
  ];
  const columns = [{ key: 'platform', type: 'text' }, { key: 'builds', type: 'number' }];
  const facets = [{ key: 'platform', separator: '|' }];
  const locale = 'en';
  registerRadarQuery({ id: 'ai-wheel-coverage', rows, columns, facets, options: buildFacetOptions(rows, facets, locale), locale, updatedAt: '2026-12-01' });
  const output = await tools.get('kannmu_ai_wheel_coverage_search').execute({ platform: 'linux', sort: 'builds', direction: 'desc' });
  const ui = sortRows(filterRows(rows, { query: '', filters: new Map([['platform', 'linux']]) }, facets, locale), columns[1], 'desc', locale);
  assert.deepEqual(output.rows.map(({ id }) => id), ui.map(({ id }) => id));
  assert.equal(output.rows[0].sourceUrl, 'https://example.test/ten');
  assert.equal(output.updatedAt, '2026-12-01');
});
