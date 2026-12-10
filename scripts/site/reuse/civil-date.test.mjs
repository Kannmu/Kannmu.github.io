import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isValidCivilDate, parseCivilDateUtc } from '../../../public/tools/shared/civil-date.mjs';

test('only canonical Gregorian dates round-trip through UTC midnight', () => {
  for (const [value, expected] of [
    ['0000-02-29', -62162121600000], ['0099-01-01', -59042995200000],
    ['1582-10-10', -12219724800000], ['1969-12-31', -86400000],
    ['1970-01-01', 0], ['2000-02-29', 951782400000], ['9999-12-31', 253402214400000],
  ]) {
    assert.equal(parseCivilDateUtc(value), expected, value);
    assert.equal(new Date(expected).toISOString(), `${value}T00:00:00.000Z`);
    assert.equal(isValidCivilDate(value), true, value);
  }
});

test('rejects rollover, malformed input, and input objects without coercion', () => {
  const notString = { toString() { assert.fail('must not coerce date inputs'); } };
  for (const value of ['1900-02-29', '2100-02-29', '2027-02-29', '2026-04-31', '2026-00-01', '2026-13-01', '2026-01-00',
    '2026-01-32', '2026-2-01', '2026-02-1', '26-02-01', '10000-01-01', '+002026-01-01', '２０２６-０１-０１',
    '', '2026-01-01\n', '2026-01-01\u2028', ' 2026-01-01', '2026-01-01 ', '2026-01-01T00:00:00Z', '2026-01-01+08:00',
    null, undefined, 1767225600000, new Date(0), new String('2026-01-01'), ['2026-01-01'], notString]) {
    assert.ok(Number.isNaN(parseCivilDateUtc(value)));
    assert.equal(isValidCivilDate(value), false);
  }
});
