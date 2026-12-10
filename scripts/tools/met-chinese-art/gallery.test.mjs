import test from 'node:test';
import assert from 'node:assert/strict';
import { matches, readFilters, writeFilters } from '../../../public/tools/met-chinese-art/app.js';

const materials = new Set(['pottery', 'jade-stone']);
const periods = new Set(['neolithic', 'division-tang']);

test('uses independent fallbacks for unsupported filter values', () => {
  assert.deepEqual(readFilters(new URLSearchParams(), materials, periods), { material: '', period: '' });
  assert.deepEqual(readFilters(new URLSearchParams('material=unknown&period=neolithic'), materials, periods),
    { material: '', period: 'neolithic' });
});

test('the gallery uses the intersection of both filters', () => {
  const item = { material: 'pottery', period: 'division-tang' };
  assert.equal(matches(item, { material: 'pottery', period: 'division-tang' }), true);
  assert.equal(matches(item, { material: 'pottery', period: 'neolithic' }), false);
  assert.equal(matches(item, { material: '', period: 'division-tang' }), true);
  assert.equal(matches(item, { material: '', period: '' }), true);
});

test('filters round trip without dropping other query parameters', () => {
  const params = new URLSearchParams('material=jade-stone&ref=test&period=neolithic');
  writeFilters(params, { material: 'pottery', period: '' });
  assert.equal(params.toString(), 'material=pottery&ref=test');
  writeFilters(params, { material: '', period: '' });
  assert.equal(params.toString(), 'ref=test');
});
