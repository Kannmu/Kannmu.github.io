import assert from 'node:assert/strict';
import test from 'node:test';
import { solveWave, solveWaveSteps, WaveError } from '../../docs/games/foldlight/world-wfc.js';
import { VOLUME, adjacent, bit, index, neighbors } from '../../docs/games/foldlight/world-grid.js';
import { WALK, circulation } from '../../docs/games/foldlight/world-connect.js';

const empty = size => new Int16Array(size * 6).fill(-1);
const link = (input, a, direction, b, opposite) => {
  input[a * 6 + direction] = b;
  input[b * 6 + opposite] = a;
};
const signature = ({ code }) => code;

for (const length of [32, 33, 65, 129, 1101]) test(`AC4 resolves the last member of ${length} states`, () => {
  const topology = empty(3);
  link(topology, 0, 1, 1, 3);
  link(topology, 1, 1, 2, 3);
  const states = Array.from({ length }, (_, n) => ({ code: n === length - 1 ? 2 : 1, n }));
  const fixed = { code: 2 };
  const slots = [states, states, [fixed]];
  const solved = solveWave({ slots, neighbors: topology, signature, random: () => .5 });
  assert.deepEqual(solved.modules, [states.at(-1), states.at(-1), fixed]);
  assert.equal(solved.stats.maxDomain, length);
  assert.equal(solved.stats.observations, 0);
  assert.equal(solved.stats.removals, (length - 1) * 2);
});

test('conflict explanations skip an unrelated decision and restore support counters', () => {
  const topology = empty(5);
  link(topology, 0, 1, 1, 3);
  link(topology, 0, 4, 2, 5);
  link(topology, 0, 5, 3, 4);
  link(topology, 1, 1, 2, 3);
  link(topology, 2, 1, 3, 3);
  link(topology, 3, 0, 1, 2);
  const bad = { code: 0, weight: 150 }, good = { code: 3, weight: .001 };
  const colors = [{ code: 1 }, { code: 2 }, { code: 3, weight: .04 }];
  const unrelated = [{ code: 7, weight: 10 }, { code: 8 }];
  const inputs = { neighbors: topology, signature, slots: [[bad, good], colors, colors, colors, unrelated],
    relation: i => Number(i === 0), random: () => 0,
    fits: (a, b, d, gate) => gate ? a === 3 || b !== 3 : a === 3 || b === 3 || a !== b };
  const solved = solveWave(inputs);
  assert.equal(solved.modules[0], good);
  assert.ok(solved.modules.slice(1, 4).includes(colors[2]));
  assert.ok(solved.stats.backtracks > 0);
  assert.ok(solved.stats.backjumps > 0);
  const progress = solveWaveSteps(inputs);
  let step = progress.next();
  assert.equal(step.done, false);
  while (!step.done) step = progress.next();
  assert.deepEqual(step.value, solved);
});

test('global cardinality keeps the whole wave eligible until the last legal candidate', () => {
  const feature = { code: 2, feature: true };
  const other = { code: 1, weight: 8 };
  const slots = Array.from({ length: 10 }, () => [other, feature]);
  const rule = { min: 1, max: 1, match: state => state.feature === true };
  const board = { slots, neighbors: empty(slots.length), signature, globals: [rule] };
  const late = solveWave({ ...board, random: () => 0 });
  const early = solveWave({ ...board, random: () => .99999 });
  for (const result of [late, early]) assert.equal(result.modules.filter(s => s.feature).length, 1);
  assert.notEqual(late.modules.indexOf(feature), early.modules.indexOf(feature));
  assert.ok(late.stats.globalPrunes > 0 && early.stats.globalPrunes > 0);
});

test('articulation propagation makes the only connection mandatory and removes a potential island', () => {
  const slots = Array.from({ length: VOLUME }, () => [{ code: 0, flags: 0 }]);
  const left = index(3, 0, 4), middle = adjacent(left, 1), right = adjacent(middle, 1);
  const orphan = index(2, 2, 2);
  const path = { code: 0, flags: WALK | bit(1) | bit(3) };
  slots[left] = [{ ...path, flags: WALK | bit(1) }];
  slots[right] = [{ ...path, flags: WALK | bit(3) }];
  slots[middle] = [slots[middle][0], { ...path, flags: WALK | bit(1) }, path];
  slots[orphan] = [slots[orphan][0], { ...path, flags: WALK }];
  const solved = solveWave({ slots, neighbors, signature, flags: s => s.flags, random: () => .01, propagate: circulation(left) });
  assert.equal(solved.modules[middle], path);
  assert.equal(solved.modules[orphan].flags, 0);
  assert.equal(solved.stats.observations, 0);
  assert.ok(solved.stats.graphPrunes >= 3);
});

test('a visual rewind cannot clear a cached disconnected graph', () => {
  const root = index(2, 0, 3), orphan = index(6, 0, 3);
  const passable = i => i === root || i === orphan ? WALK : 0;
  const prune = circulation(root);
  const wave = { changed: [root, orphan], possible: passable, certain: passable, count: () => 1 };
  const conflict = { type:'disconnected-circulation', cell:orphan };
  assert.deepEqual(prune(wave), conflict);
  // Only an appearance changes: the two optimistic masks are identical.
  wave.changed = [orphan];
  assert.deepEqual(prune(wave), conflict);
});

test('budgets and impossible domains fail explicitly', () => {
  const slots = [[{ code: 0 }, { code: 1 }], [{ code: 0 }, { code: 1 }]];
  const base = { slots, neighbors: empty(2), signature, random: () => .5 };
  for (const budget of [0, 1]) assert.throws(() => solveWave({ ...base, observationBudget: budget }),
    error => error instanceof WaveError && error.reason === 'observation-budget');
  link(base.neighbors, 0, 1, 1, 3);
  assert.throws(() => solveWave({ ...base, slots: [[{ code: 3 }], [{ code: 4 }]] }),
    error => error instanceof WaveError && error.reason === 'no-solution');
});
