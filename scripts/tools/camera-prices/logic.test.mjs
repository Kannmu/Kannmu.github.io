import test from 'node:test';
import assert from 'node:assert/strict';
import { modelMatch, currencyFor, historyFor, quoteResult, observations } from '../../../public/tools/camera-prices/logic.js';

const now = Date.parse('2026-11-29T13:00:00Z');
const current = { source: 'soldcomps', date: '2026-11-13', end: '2026-11-14', scope: 'fixed', median: 1880, low: 1800, high: 1949.99, count: 89 };

test('aliases, mixed language, and full-width characters find the exact generation', () => {
  const model = { id: 'ricoh-gr-iii', name: 'GR III', brand: 'Ricoh', zh: '理光', aliases: ['GR3'] };
  assert.equal(modelMatch(model, '理光 ＧＲ３'), 4);
  assert.equal(modelMatch(model, 'Ricoh GR III'), 4);
  assert.equal(modelMatch(model, 'GR IIIx'), 0);
});

test('compares against the actual quartile edges; rejects invalid quotes', () => {
  const result = (input) => quoteResult(input, current, 'us-sold', now);
  assert.equal(result('1799.99').status, 'below');
  assert.equal(result('1800').status, 'within');
  assert.deepEqual(result('1880'), { status: 'within', delta: 0 });
  assert.equal(result('1949.99').status, 'within');
  assert.equal(result('1950').status, 'above');
  for (const invalid of ['0', '-4', '1e3', '50.001', 'Infinity', '10000001']) assert.equal(result(invalid).status, 'invalid');
});

test('withholds judgments when dates, coverage, or scopes are not suitable', () => {
  assert.equal(quoteResult('1000', current, 'cn-archive', now).status, 'archived');
  assert.equal(quoteResult('1000', null, 'cn-sold', now).status, 'missing');
  assert.equal(quoteResult('1000', { ...current, count: 13 }, 'us-sold', now).status, 'small');
  assert.equal(quoteResult('1000', { ...current, scope: 'mixed' }, 'us-sold', now).status, 'mixed');
  assert.equal(quoteResult('1000', { ...current, end: '2026-09-05' }, 'us-sold', now).status, 'stale');
  assert.deepEqual(quoteResult('1000', { ...current, median: undefined }, 'us-sold', now), { status: 'below', delta: null });
});

test('isolates markets and does not splice unlike history series', () => {
  const data = { archive: { series: { camera: [2000] } }, models: { camera: { 'us-sold': [current] } } };
  assert.deepEqual(observations(data, 'camera', 'cn-archive'), [2000]);
  assert.deepEqual(observations(data, 'camera', 'cn-ask'), []);
  assert.deepEqual(observations(data, 'camera', 'us-sold'), [current]);
  assert.equal(currencyFor('cn-archive'), 'CNY');
  assert.equal(currencyFor('us-sold'), 'USD');
  const same = { ...current, date: '2026-09-02' };
  const rows = [{ ...same, scope: 'mixed' }, same, { ...same, source: 'retro' }, current];
  assert.deepEqual(historyFor(rows, 30, now), [current]);
  assert.deepEqual(historyFor(rows, 0, now), [same, current]);
});
