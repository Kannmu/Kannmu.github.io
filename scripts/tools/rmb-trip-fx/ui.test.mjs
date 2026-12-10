import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parseAmount, quote, readState, stateURL } from '../../../public/tools/rmb-trip-fx/core.mjs';

const data = JSON.parse(readFileSync(new URL('../../../src/data/site/rmb_trip_fx.json', import.meta.url), 'utf8'));
const { currencies, input_bounds: bounds } = data;

test('input bounds include zero and the exact cap; malformed amounts are rejected', () => {
  for (const [input, expected] of [['0', 0], ['1000000000', 1e9], ['.01', .01], ['100.20', 100.2]]) {
    assert.equal(parseAmount(input, bounds), expected);
  }
  for (const input of [null, '', '1e4', '-1', '1000000000.01', '1,000', '0.001', 'Infinity', '0x20']) {
    assert.equal(parseAmount(input, bounds), null, input);
  }
});

test('URL parameters round-trip and bad values fall back independently', () => {
  const saved = { currency: 'KRW', mode: 'from-cny', days: '90', amount: 100.25 };
  const url = stateURL('https://example.org/tools/rmb-trip-fx/zh/', saved);
  assert.deepEqual(readState(url.searchParams, currencies, bounds), saved);
  assert.deepEqual(readState(new URLSearchParams('currency=MOP&days=89&mode=bogus&amount=0'), currencies, bounds), {
    currency: 'JPY', days: '30', mode: 'to-cny', amount: 0,
  });
  assert.equal(readState(new URLSearchParams('currency=krw&amount=bogus'), currencies, bounds).amount,
    currencies.find(row => row.code === 'KRW').sample.meal.local);
  assert.equal(readState(new URLSearchParams('mode=from-cny'), currencies, bounds).amount, 1000);
});

test('the latest result and reciprocal ranges use matching output units', () => {
  const yen = currencies.find(row => row.code === 'JPY');
  const direct = quote(yen, 10000, 'to-cny', '90');
  const inverse = quote(yen, direct.current, 'from-cny', '90');
  assert.equal(direct.outputUnit, 'CNY');
  assert.equal(inverse.outputUnit, 'JPY');
  assert.ok(Math.abs(inverse.current - 10000) < 1e-5);
  assert.ok(direct.min <= direct.current && direct.current <= direct.max);
  assert.ok(inverse.min <= inverse.current && inverse.current <= inverse.max);
  assert.ok(Math.abs(inverse.min - direct.current / yen.windows['90'].max_cny_per_unit) < 1e-5);
  assert.equal(quote(yen, 0, 'to-cny', '30').position, 50);
});
