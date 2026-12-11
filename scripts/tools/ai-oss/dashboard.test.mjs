import test from 'node:test';
import assert from 'node:assert/strict';
import { logScale, selectRows, toCSV, trendSegments } from '../../../public/tools/ai-oss/metrics.js';

const row = (id, attrs) => ({ id, name: id, category: 'mcp', source: 'seed', gapScore: null, stars: 20,
  weeklyDownloads: null, signal: 'unscored', downloadStatus: 'unmapped', starChange: null,
  issues: { opened: null, closed: null, rate: null }, ...attrs });
const options = { topic: 'all', signal: 'all', search: '', sort: 'gap', direction: -1 };
const zero = row('a/zero', { gapScore: 100, weeklyDownloads: 0, signal: 'stars' });
const unknown = row('z/unknown');
const mid = row('b/mid', { category: 'rag', gapScore: 50, weeklyDownloads: 20, signal: 'balanced', package: { name: 'haystack-ai' } });
const data = [unknown, zero, mid];

test('sorts both ways while anchoring missing observations to the end', () => {
  assert.deepEqual(selectRows(data, options), [zero, mid, unknown]);
  assert.deepEqual(selectRows(data, { ...options, sort: 'downloads', direction: 1 }), [zero, mid, unknown]);
  assert.deepEqual(selectRows(data, { ...options, direction: 1 }), [mid, zero, unknown]);
});

test('composes topic, signal and case-insensitive repository/package search', () => {
  const filtered = { ...options, topic: 'rag', signal: 'balanced', search: 'MID HaySTACK' };
  assert.deepEqual(selectRows(data, filtered), [mid]);
  assert.deepEqual(selectRows(data, { ...filtered, topic: 'agents' }), []);
});

test('log domain retains zero, null is not zero and narrow plots get bounded ticks', () => {
  const scale = logScale([0, null, 9, 10000, 10000000], 4);
  assert.equal(scale.position(0), 0);
  assert.equal(scale.position(scale.hi), 1);
  assert.ok(scale.position(9) < scale.position(10000));
  assert.ok(scale.ticks.length <= 4);
  assert.equal(logScale([null, 1000], 4).lo, 1000);
});

test('history preserves zero and does not draw across missing or skipped weeks', () => {
  const data = [
    { week: '2026-10-05', weeklyDownloads: 12 },
    { week: '2026-10-12', weeklyDownloads: null },
    { week: '2026-10-19', weeklyDownloads: 0 },
    { week: '2026-10-26', weeklyDownloads: 21 },
    { week: '2026-11-09', weeklyDownloads: 18 },
  ];
  assert.deepEqual(trendSegments(data, 'weeklyDownloads').map((part) => part.map((p) => p.value)), [[12], [0, 21], [18]]);
});

test('CSV distinguishes missing from measured zero and leaves no executable cells', () => {
  const csv = toCSV([zero, unknown, row('a/csv', { name: '=a,"b"', starChange: -6 })], '2026-11-23');
  assert.match(csv, /a\/zero,mcp,seed,100,stars,20,,0,/);
  assert.match(csv, /z\/unknown,mcp,seed,,unscored,20,,,unmapped/);
  assert.match(csv, /"'=a,""b""",mcp,seed,,unscored,20,-6/);
});
