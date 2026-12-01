import test from 'node:test';
import assert from 'node:assert/strict';
import { K, SIZE, VOLUME, index } from '../../docs/games/foldlight/world-grid.js';
import { ARCH, LOGGIA } from '../../docs/games/foldlight/world-grammar.js';
import { diagnoseVolume, solveVolume, validateVolume } from '../../docs/games/foldlight/world-wfc.js';

const air = { kind: K.air, dir: 0, ports: 0, weight: 1 };
const domains = () => Array.from({ length: VOLUME }, () => [air]);

for (const count of [32, 33, 65, 129]) test(`socket masks keep option ${count - 1} across 32-bit words`, () => {
  const slots = domains();
  const a = index(SIZE - 2, 0, 4), b = index(SIZE - 1, 0, 4);
  const room = { ...air, kind: K.room };
  slots[a] = Array.from({ length: count }, (_, n) => ({
    ...room, form: `a${n}`, ports: 2, typed: 2, frontage: n === count - 1 ? ARCH : LOGGIA,
  }));
  slots[b] = Array.from({ length: count }, (_, n) => ({
    ...room, form: `b${n}`, ports: n === count - 1 ? 10 : 8, typed: 8, frontage: ARCH,
  }));
  const boundary = (i, face) => i === b && face === 1 ? { kind: K.room } : undefined;
  const result = solveVolume(slots, () => .91, undefined, boundary);
  assert.equal(result.modules[a], slots[a].at(-1));
  assert.equal(result.modules[b], slots[b].at(-1));
  assert.equal(result.stats.maxDomain, count);
  assert.equal(result.stats.observations, 0);
  assert.equal(result.recovered, false);
  assert.ok(validateVolume(result.modules, boundary));
});

test('backtracking an odd-cycle contradiction preserves other alternatives', () => {
  const slots = domains();
  for (const [x, z, edges, invert] of [[3, 3, 6, 4], [4, 3, 12, 0], [4, 4, 9, 0], [3, 4, 3, 0]]) {
    const room = { ...air, kind: K.room };
    slots[index(x, 0, z)] = [
      { ...room, ports: edges, typed: edges, frontage: ARCH, weight: .01 },
      { ...room, ports: invert, weight: 10 },
      { ...room, ports: edges ^ invert, weight: 10 },
    ];
  }
  const result = solveVolume(slots, () => .91);
  assert.ok(result.stats.backtracks > 0);
  assert.equal(result.recovered, false);
  assert.ok(validateVolume(result.modules));
  assert.equal(result.modules[index(3, 0, 3)].frontage, ARCH);
  const limited = solveVolume(slots, () => .91, 1);
  assert.equal(limited.stats.fallback, 'observation-budget');
  assert.deepEqual(limited.modules, result.modules);
});

test('diagnostics identify the global cell and strict exterior socket', () => {
  const slots = domains().map(options => options[0]);
  const i = index(0, 0, 4);
  const boundary = (j, d) => j === i && d === 3 ? { kind: K.deck } : undefined;
  assert.deepEqual(diagnoseVolume(slots, boundary, 72), {
    type: 'boundary', cell: { x: 0, y: 72, z: 4 }, face: 3, module: air, expected: { kind: K.deck },
  });
});
