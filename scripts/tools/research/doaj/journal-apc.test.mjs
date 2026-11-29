import assert from 'node:assert/strict';
import test from 'node:test';
import {filterCharges, indexCharges, selectSavedIds} from '../../../../docs/tools/journal-apc-compare/app.mjs';

const price = (amount, currency) => ({amount, currency});
const record = (title, apc_status, apc_amounts = [], properties = {}) => ({title, alternate_title: '', apc_status, apc_amounts, ...properties});
const rows = [
  record('A', 'priced', [price(30, 'EUR'), price(120, 'USD'), price(200, 'USD')]),
  record('B', 'none', [], {has_other_fees: true}),
  record('C', 'unknown'),
  record('D', 'priced', [price(50, 'EUR'), price(150, 'USD')], {print_issn: '1932-6203'}),
  record('E', 'priced', [price(1, 'GBP')]),
];
const index = indexCharges(rows);
const match = (query) => filterCharges(index, query).rows.map(row => row.title);

test('uses the highest selected currency quote, with inclusive bounds', () => {
  assert.deepEqual(match({currency: 'USD', min: '150', max: '200', sort: 'asc'}), ['D', 'A']);
  assert.deepEqual(match({currency: 'USD', max: '150'}), ['D']);
  assert.deepEqual(match({currency: 'EUR', sort: 'desc'}), ['D', 'A']);
  assert.equal(filterCharges(index, {currency: 'USD', min: '50', max: '30'}).valid, false);
  assert.equal(filterCharges(index, {currency: 'USD', min: '-1'}).valid, false);
});

test('does not mix currencies for price order or treat other fees as APC', () => {
  assert.deepEqual(match({sort: 'asc', max: '5'}), ['A', 'B', 'C', 'D', 'E']);
  assert.deepEqual(match({apc: 'none'}), ['B']);
  assert.deepEqual(match({apc: 'unknown'}), ['C']);
  assert.deepEqual(match({q: '19326203'}), ['D']);
});

test('shortlist skips obsolete IDs and duplicates and caps comparisons at eight', () => {
  const current = Array.from({length: 10}, (_, i) => `id${i}`);
  assert.deepEqual(selectSavedIds(['obsolete', current[0], ...current], new Set(current)), current.slice(0, 8));
  assert.deepEqual(selectSavedIds({id: current[0]}, new Set(current)), []);
});
