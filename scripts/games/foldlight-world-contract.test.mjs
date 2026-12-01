import test from 'node:test';
import assert from 'node:assert/strict';
import { BAND_LEVELS } from '../../docs/games/foldlight/grid.js';
import { generateDistrict, stratumSockets } from '../../docs/games/foldlight/world.js';
import { K, MIN_Y, MAX_Y, SIZE, VOLUME, bit, index, coordinates, oppositeFace, seedHash } from '../../docs/games/foldlight/world-grid.js';
import { ARCH, LOGGIA } from '../../docs/games/foldlight/world-grammar.js';
import { compatible, diagnoseCirculation, diagnoseVolume, solveVolume } from '../../docs/games/foldlight/world-wfc.js';

const air = { kind: K.air, dir: 0, ports: 0, weight: 1 };
const room = { ...air, kind: K.room };
const domains = () => Array.from({ length: VOLUME }, () => [air]);

test('cached six-face contracts retain weighted variants beyond a thousand options', () => {
  const slots = domains();
  const positions = [2, 4, 6].map(z => [index(SIZE - 2, 0, z), index(SIZE - 1, 0, z)]);
  const boundaryCells = new Set(positions.map(([, b]) => b));
  const make = (ports, typed, profile) => Array.from({ length: 1025 }, (_, n) => ({
    ...room, form: `variant ${n}`, ports, typed, frontage: n === 1024 ? ARCH : profile,
  }));
  const a = make(2, 2, LOGGIA), b = make(10, 10, LOGGIA);
  for (const [left, right] of positions) {
    slots[left] = a;
    slots[right] = b;
  }
  const boundary = (i, face) => boundaryCells.has(i) && face === 1 ? { kind: K.room, profile: ARCH } : undefined;
  const solved = solveVolume(slots, () => .9, undefined, boundary);
  assert.equal(solved.stats.maxDomain, 1025);
  assert.equal(solved.stats.observations, 0);
  assert.ok(solved.stats.reusedPairs > solved.stats.compiledPairs);
  for (const [left, right] of positions) {
    assert.equal(solved.modules[left], a[1024]);
    assert.equal(solved.modules[right], b[1024]);
  }
  assert.equal(diagnoseVolume(solved.modules, boundary), null);
});

test('backtrack a locally valid orphan and reject an unverified fallback', () => {
  const slots = domains(), root = index(3, 0, 3), orphan = index(4, 0, 3), yOffset = -8;
  slots[root] = [room];
  slots[orphan] = [{ ...room, weight: 10 }, air];
  const witness = slots.map(domain => domain[0]);
  witness[orphan] = air;
  const validate = modules => diagnoseCirculation(modules, root, yOffset);
  const solved = solveVolume(slots, () => 0, undefined, undefined, yOffset, { witness, validate });
  assert.equal(solved.stats.backtracks, 1);
  assert.equal(solved.stats.firstConflict.type, 'disconnected-circulation');
  assert.equal(solved.stats.firstConflict.cell.y, -8);
  assert.equal(solved.modules[orphan], air);
  const recovered = solveVolume(slots, () => 0, 0, undefined, yOffset, { witness, validate });
  assert.equal(recovered.stats.fallback, 'observation-budget');
  assert.deepEqual(recovered.modules, solved.modules);
  assert.throws(() => solveVolume(slots, () => 0, 0, undefined, yOffset, { validate }), /disconnected-circulation/);
  const foreign = witness.slice();
  foreign[orphan] = { ...air };
  assert.throws(() => solveVolume(slots, () => 0, 0, undefined, yOffset, { witness: foreign, validate }), /witness-outside-domain/);
  const oneSided = witness.slice();
  oneSided[root] = { ...room, ports: bit(1) };
  oneSided[orphan] = room;
  assert.deepEqual(diagnoseCirculation(oneSided, root).cell, coordinates[orphan]);
  const stair = { ...air, kind: K.stair, dir: 1, ports: bit(1) };
  assert.equal(compatible(stair, { ...room, ports: bit(3) }, 1, 0), false);
});

test('canonical XYZ sockets agree across solved and recovered districts; corner decoration does not spend observations', t => {
  const seed = 'signed facade assembly';
  const faces = [[0, -1, 0], [1, 0, 0], [0, 1, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]];
  const masks = new Set();
  let compared = 0;
  for (const [cx, cz, cy] of [[0, 0, 0], [0, 0, -1], [-(2 ** 39), -(2 ** 40), -67], [7, -81, -2]]) {
    const solved = generateDistrict(seed, cx, cz, cy);
    const witness = generateDistrict(seed, cx, cz, cy, { observationBudget: 0 });
    assert.equal(witness.recovered, true);
    assert.deepEqual(witness.landmarkCell, solved.landmarkCell);
    assert.equal(witness.skeleton, solved.skeleton);
    assert.deepEqual(witness.gates, solved.gates);
    const key = c => `${c.x},${c.y},${c.z}:${c.kind}`;
    const known = new Map(witness.cells.filter(c => c.corners !== undefined).map(c => [key(c), c.corners]));
    for (const cell of solved.cells) if (known.has(key(cell))) {
      assert.equal(cell.corners, known.get(key(cell)));
      masks.add(cell.corners);
      compared++;
    }
    for (const [face, [dx, dz, dy]] of faces.entries()) {
      const here = stratumSockets(seedHash(seed), cx, cz, cy, face);
      const there = stratumSockets(seedHash(seed), cx + dx, cz + dz, cy + dy, oppositeFace[face]);
      assert.deepEqual(here, there);
      if (face < 4 || !here.length) continue;
      const adjacent = generateDistrict(seed, cx, cz, cy + dy, { observationBudget: 0 });
      const a = solved.cells.find(c => c.x === 0 && c.z === 0 && c.y === (dy > 0 ? MAX_Y : MIN_Y));
      const b = adjacent.cells.find(c => c.x === 0 && c.z === 0 && c.y === (dy > 0 ? MIN_Y : MAX_Y));
      assert.equal(a.kind, 'core');
      assert.equal(b.kind, 'core');
      assert.equal(a.y + cy * BAND_LEVELS + dy, b.y + (cy + dy) * BAND_LEVELS);
      assert.equal(a.dir, b.dir);
    }
    assert.deepEqual(generateDistrict(seed, cx, cz, cy), solved);
  }
  assert.deepEqual([...masks].sort((a, b) => a - b), Array.from({ length: 16 }, (_, n) => n));
  t.diagnostic(`${compared} matching ornamented cells across full solves and forced witnesses; all 16 masks`);
});
