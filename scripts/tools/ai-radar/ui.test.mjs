import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildFacetOptions, facetValues, filterRows, nextSort, normalizeSearch,
  readQueryState, sortRows, writeQueryState,
} from '../../../public/tools/shared/ai-radar.mjs';

const name = { key: 'name', type: 'text' };
const weight = { key: 'weight', type: 'number' };
const date = { key: 'published', type: 'date' };
const facets = [{ key: 'provider' }, { key: 'modality', separator: '|' }];
const rows = [
  {
    id: 'alpha-1',
    cells: { name: 'Café 10', weight: 12, published: '2025-01-02T08:06:00Z', provider: 'vendor-a', modality: 'image|text' },
    display: { name: 'Café 10', weight: '12 MB', provider: '甲 & 乙', modality: '图像 · 文本' },
    tokens: { modality: new Map([['image', '图像'], ['text', '文本']]) },
  },
  {
    id: 'alpha-2',
    cells: { name: 'Cafe 2', weight: 2.5, published: '2025-01-02T08:01:00Z', provider: 'vendor-a', modality: 'text' },
    display: { name: 'Cafe 2', weight: '2.5 MB', provider: '甲 & 乙', modality: '文本' },
    tokens: { modality: new Map([['text', '文本']]) },
  },
  { id: 'nulls', cells: { name: null, weight: null, published: null, provider: null, modality: null } },
  { id: 'beta', cells: { name: 'Z9', weight: 0, published: '2025-01-02', provider: 'vendor-b', modality: 'audio|text' } },
  { id: 'tie', cells: { name: 'Z10', weight: 2.5, published: '2025-01-01', provider: 'vendor-b', modality: 'audio' } },
];
const ids = (selected) => selected.map(({ id }) => id);

function state(query = '', filters = []) {
  return { query, filters: new Map(filters), sort: '', dir: 'asc' };
}

test('search matches all terms across localized, raw and id values', () => {
  assert.equal(normalizeSearch('ＣａｆÉ'), 'cafe');
  assert.deepEqual(ids(filterRows(rows, state(' CAFE 10 '), facets)), ['alpha-1']);
  assert.deepEqual(ids(filterRows(rows, state('图像 vendor-a alpha-1'), facets, 'zh-CN')), ['alpha-1']);
  assert.deepEqual(ids(filterRows(rows, state('vendor-a audio'), facets)), []);
  assert.equal(filterRows(rows, state(), facets), rows);
});

test('facets combine across columns and match an exact individual modality', () => {
  assert.deepEqual(facetValues(' image | image | | text ', '|'), ['image', 'text']);
  assert.deepEqual(facetValues('image|text'), ['image|text']);
  assert.deepEqual(facetValues(0), ['0']);
  assert.deepEqual(facetValues(null, '|'), []);
  assert.deepEqual(ids(filterRows(rows, state('', [['modality', 'image']]), facets)), ['alpha-1']);
  assert.deepEqual(ids(filterRows(rows, state('cafe', [['provider', 'vendor-a'], ['modality', 'text']]), facets)), ['alpha-1', 'alpha-2']);
  assert.deepEqual(ids(filterRows(rows, state('', [['modality', 'tex']]), facets)), []);
});

test('partial translations do not restrict raw facet matches', () => {
  const partial = { ...rows[0], tokens: { modality: new Map([['text', '文本']]) } };
  const image = state('', [['modality', 'image']]);
  assert.deepEqual(filterRows([partial], image, facets), [partial]);
});

test('facet options keep raw identities while showing translated scalar and token labels', () => {
  const options = buildFacetOptions(rows, facets, 'zh-CN');
  assert.equal(options.get('provider').size, 2);
  assert.equal(options.get('provider').get('vendor-a'), '甲 & 乙');
  assert.equal(options.get('modality').size, 3);
  assert.equal(options.get('modality').get('image'), '图像');
  assert.equal(options.get('modality').get('audio'), 'audio');
  assert.equal(options.get('modality').has('image|text'), false);
});

test('sort uses unformatted numbers, keeps equal rows stable, and places missing values last both ways', () => {
  assert.deepEqual(ids(sortRows(rows, weight, 'asc')), ['beta', 'alpha-2', 'tie', 'alpha-1', 'nulls']);
  assert.deepEqual(ids(sortRows(rows, weight, 'desc')), ['alpha-1', 'alpha-2', 'tie', 'beta', 'nulls']);
  assert.deepEqual(ids(rows), ['alpha-1', 'alpha-2', 'nulls', 'beta', 'tie']);
  assert.equal(sortRows(rows, undefined, 'asc'), rows);
});

test('UTC day and timestamp sort by time rather than displayed labels', () => {
  assert.deepEqual(ids(sortRows(rows, date, 'desc')), ['alpha-1', 'alpha-2', 'beta', 'tie', 'nulls']);
});

test('text sort collates visible labels with natural number order', () => {
  assert.deepEqual(ids(sortRows(rows, name, 'asc')), ['alpha-2', 'alpha-1', 'beta', 'tie', 'nulls']);
  const localized = [{ id: 'first', cells: { name: 'abc' }, display: { name: 'Zulu' } }, { id: 'second', cells: { name: 'xyz' }, display: { name: 'Alpha' } }];
  assert.deepEqual(ids(sortRows(localized, name, 'asc')), ['second', 'first']);
  assert.equal(nextSort(state(), name).dir, 'asc');
  assert.equal(nextSort(nextSort(state(), name), name).dir, 'desc');
  assert.equal(nextSort(nextSort(state(), name), weight).dir, 'asc');
});

test('shared query restores raw filter selections and preserves unrelated parameters', () => {
  const options = buildFacetOptions(rows, facets);
  const picked = { ...state('图像 + a&b', [['provider', 'vendor-a'], ['modality', 'image']]), sort: weight.key, dir: 'desc' };
  const encoded = writeQueryState('?utm_source=test&f.stale=gone&q=old', picked);
  assert.equal(new URLSearchParams(encoded).get('utm_source'), 'test');
  assert.equal(new URLSearchParams(encoded).has('f.stale'), false);
  assert.deepEqual(readQueryState(encoded, [name, weight, date], options), picked);
  assert.equal(writeQueryState(encoded, state()), 'utm_source=test');
});

test('deep links ignore unknown state and constrain the search length', () => {
  const input = `q=${'x'.repeat(200)}&sort=nonexistent&dir=desc&f.modality=texture&f.unknown=ok`;
  const restored = readQueryState(input, [name], buildFacetOptions(rows, facets));
  assert.equal(restored.query.length, 160);
  assert.equal(restored.sort, '');
  assert.equal(restored.dir, 'asc');
  assert.equal(restored.filters.size, 0);
});
