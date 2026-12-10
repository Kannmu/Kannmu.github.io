import assert from 'node:assert/strict';
import test from 'node:test';
import { selectMetThumbnails, validateSnapshot } from './validate.mjs';

const source = { name: 'Example provider', url: 'https://example.test/source' };
const base = (id) => ({ schema_version: 1, id, as_of: '2024-02-29', sources: [source] });
const coverage = { coverage_start: '2024-01-01', coverage_end: '2024-12-31' };
const metId = 'met-chinese-art';

function metObject(objectId, hex = 'a') {
  const hash = hex.repeat(64);
  return {
    object_id: objectId,
    accession_number: '2024.100',
    object_url: 'https://www.metmuseum.org/art/collection/search/123',
    thumbnail: { path: `thumbs/${objectId}-${hash}.jpg`, sha256: hash, width: 160, height: 120 },
  };
}

const metSnapshot = (...objects) => ({ ...base(metId), objects });
const worktreePath = (item) => `public/tools/${metId}/${item.thumbnail.path}`;

const examples = {
  'china-holiday-planner': {
    ...base('china-holiday-planner'), ...coverage,
    years: [{ year: 2024, published_on: '2023-10-25', official_url: source.url, data_url: source.url, events: [{}] }],
  },
  'china-trip-weather': {
    ...base('china-trip-weather'), ...coverage,
    cities: [{ id: 'beijing', api_url: source.url, months: Array.from({ length: 12 }, () => ({})) }],
  },
  'china-photo-light': {
    ...base('china-photo-light'), ...coverage,
    cities: [{ id: 'beijing' }], dates: ['2024-02-29'], days: { '2024-02-29': {} },
  },
  'rmb-trip-fx': {
    ...base('rmb-trip-fx'), ...coverage,
    currencies: [{ code: 'USD', rate: { cny_per_unit: 7.14, units_per_cny: 0.14 } }],
    observations: [{ date: '2024-02-29', rates: { USD: '1.1', CNY: '7.8' } }],
  },
  [metId]: metSnapshot(metObject(123)),
};

test('all five snapshots carry dated data and a source URL', () => {
  for (const [id, value] of Object.entries(examples)) assert.doesNotThrow(() => validateSnapshot(id, value));
  assert.throws(() => validateSnapshot('__proto__', {}), /Unknown/);
  assert.throws(() => validateSnapshot(metId, { ...examples[metId], id: 'other' }), /tool ID/);
  assert.throws(() => validateSnapshot(metId, { ...examples[metId], schema_version: 2 }), /schema version 1/);
  assert.throws(() => validateSnapshot(metId, { ...examples[metId], as_of: '2023-02-29' }), /as_of date/);
  assert.throws(() => validateSnapshot(metId, { ...examples[metId], sources: [] }), /sources/);
  for (const url of ['file:///local.jpg', 'https://user:password@example.test/']) {
    assert.throws(() => validateSnapshot(metId, { ...examples[metId], sources: [{ ...source, url }] }), /HTTPS URL/);
  }
});

test('coverage is ordered and each tool has its required payload', () => {
  const holiday = examples['china-holiday-planner'];
  const weather = examples['china-trip-weather'];
  const photo = examples['china-photo-light'];
  const fx = examples['rmb-trip-fx'];
  assert.throws(() => validateSnapshot(holiday.id, { ...holiday, coverage_start: '2025-01-01' }), /coverage_start/);
  assert.throws(() => validateSnapshot(holiday.id, { ...holiday, years: [] }), /holiday years/);
  assert.throws(() => validateSnapshot(weather.id, { ...weather, cities: [{ ...weather.cities[0], months: [] }] }), /12 months/);
  assert.throws(() => validateSnapshot(photo.id, { ...photo, days: {} }), /daily results/);
  assert.throws(() => validateSnapshot(photo.id, { ...photo, dates: ['2025-01-01'] }), /covered dates/);
  assert.throws(() => validateSnapshot(fx.id, { ...fx, currencies: [{ code: 'USD', rate: 0 }] }), /FX observations/);
  assert.throws(() => validateSnapshot(fx.id, { ...fx, observations: [] }), /FX observations/);
});

test('Met allowlist admits only current regular JPEGs and tracked deleted references', () => {
  const current = metObject(1, 'b');
  const removed = worktreePath(metObject(1, 'a'));
  const oldRetained = metObject(2);
  const untracked = metObject(3);
  const userFile = worktreePath(metObject(4));
  const tracked = new Set([removed, worktreePath(oldRetained), userFile]);
  const fileKind = (path) => [worktreePath(current), worktreePath(oldRetained), userFile].includes(path) ? 'file' : 'missing';
  assert.deepEqual(selectMetThumbnails(metSnapshot(current), metSnapshot(metObject(1, 'a'), oldRetained, untracked), tracked, fileKind),
    [removed, worktreePath(current)]);
  assert.deepEqual(selectMetThumbnails(metSnapshot(current), null, tracked, fileKind), [worktreePath(current)]);
  assert.throws(() => selectMetThumbnails(metSnapshot(current), null, tracked, () => 'missing'), /regular Met thumbnail/);
  assert.throws(() => selectMetThumbnails(metSnapshot(current), null, tracked, () => 'other'), /regular Met thumbnail/);
});

test('Met manifest rejects filenames that do not encode the row ID and SHA-256', () => {
  const item = metObject(123);
  for (const path of [
    '../other.jpg', 'thumbs/../outside.jpg', 'thumbs/*', 'thumbs/123.jpg',
    `thumbs/124-${item.thumbnail.sha256}.jpg`, `thumbs/123-${'f'.repeat(64)}.jpg`,
  ]) {
    const malformed = { ...item, thumbnail: { ...item.thumbnail, path } };
    assert.throws(() => validateSnapshot(metId, metSnapshot(malformed)), /Invalid thumbnail/);
    assert.throws(() => selectMetThumbnails(metSnapshot(item), metSnapshot(malformed), new Set(), () => 'file'),
      /Invalid thumbnail/);
  }
  assert.throws(() => validateSnapshot(metId, metSnapshot(item, item)), /unique positive Met object IDs/);
});
