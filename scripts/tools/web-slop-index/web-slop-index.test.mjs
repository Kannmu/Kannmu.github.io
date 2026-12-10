import assert from 'node:assert/strict';
import test from 'node:test';
import { lineValues, weeksInRange } from '../../../public/tools/web-slop-index/index.mjs';

test('time ranges count UTC Mondays and end at the last published week', () => {
  const all = weeksInRange('2022-01-03', '2026-11-16');
  assert.equal(all[0], '2022-01-03');
  assert.equal(all.at(-1), '2026-11-16');
  assert.deepEqual(weeksInRange('2022-01-03', '2026-11-16', 26), all.slice(-26));
  assert.deepEqual(weeksInRange('2022-01-03', '2026-11-16', 52), all.slice(-52));
  assert.deepEqual(weeksInRange('2026-11-09', '2026-11-16', 26), ['2026-11-09', '2026-11-16']);
  assert.throws(() => weeksInRange('2026-11-09', '2026-11-17'));
});

test('chart preserves missing weeks, keeps true zeros, and selects a single metric', () => {
  const weeks = weeksInRange('2026-10-19', '2026-11-09');
  const rows = [
    { week: '2026-10-19', index: 92, rolling: null },
    { week: '2026-11-02', rolling: { index: 0, unseen_rate: 15.2 } },
    { week: '2026-11-09', rolling: { index: 101.3, unseen_rate: 17 } },
  ];
  assert.deepEqual(lineValues(weeks, rows, 'index'), [null, null, 0, 101.3]);
  assert.deepEqual(lineValues(weeks, rows, 'unseen_rate'), [null, null, 15.2, 17]);
});
