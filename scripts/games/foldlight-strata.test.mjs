import test from 'node:test';
import assert from 'node:assert/strict';
import { BAND_HEIGHT, BAND_LEVELS, DIRECTIONS, LEVEL, TILE, WIDTH, bandBase, coord } from '../../docs/games/foldlight/grid.js';
import { coreAt, generateDistrict, stratumLevel, stratumSockets } from '../../docs/games/foldlight/world.js';
import { K, MIN_Y, MAX_Y, VOLUME, adjacent, bit, index, randomFrom, seedHash } from '../../docs/games/foldlight/world-grid.js';
import { planStratum, stratumBoundary } from '../../docs/games/foldlight/world-stratum.js';
import { solveVolume, validateVolume } from '../../docs/games/foldlight/world-wfc.js';
import { buildGeometry } from '../../docs/games/foldlight/kit.js';
import { generate } from '../../docs/games/foldlight/district-mesh.js';
import { districtJobs } from '../../docs/games/foldlight/district-stream.js';
import { EYE, Explorer, Land } from '../../docs/games/foldlight/spatial.js';

const seed = 'sun-court', word = seedHash(seed);
const near = (a, b) => Math.abs(a - b) < .001;

test('all six interfaces match in either order; strata extend below a closed sky envelope', () => {
  const forms = new Set(), layouts = new Set();
  for (const cy of [-1761, -1743, -211, -193, -14, -8, -2, -1, 0]) {
    for (const [cx, cz] of [[0, 0], [-4, 17], [2 ** 35, -(2 ** 40)]]) {
      const a = generateDistrict(seed, cx, cz, cy);
      assert.deepEqual(generateDistrict(seed, cx, cz, cy), a);
      assert.equal(a.cy, cy);
      assert.equal(a.cells.some(c => c.kind === 'core'), coreAt(word, cx, cz));
      for (let d = 0; d < 6; d++) {
        const [dx,dz] = DIRECTIONS[d] ?? [0,0], dy = d === 4 ? 1 : d === 5 ? -1 : 0;
        const back = d < 4 ? (d + 2) & 3 : 9 - d;
        const here = stratumSockets(word, cx, cz, cy, d);
        assert.deepEqual(here, stratumSockets(word, cx + dx, cz + dz, cy + dy, back));
        if (d < 4) {
          const gates = a.gates.filter(g => g.dir === d).map(g => [d & 1 ? g.z : g.x, g.y]).sort();
          assert.deepEqual(gates, here.map(g => [g.lane, g.y]).sort());
        }
      }
      if (cy) {
        const plan = planStratum(word, cx, cz, cy, randomFrom(cy * 107));
        const boundary = stratumBoundary(word, cx, cz, cy), offset = cy * BAND_LEVELS;
        const witness = solveVolume(plan.options, randomFrom(1), 0, boundary, offset);
        assert.ok(witness.recovered && validateVolume(witness.modules, boundary, offset));
        for (const c of a.cells) if (c.form) forms.add(`${c.kind}:${c.form}`);
        layouts.add(a.cells.map(c => `${c.x},${c.y},${c.z}:${c.kind}:${c.ports}`).join(';'));
      }
    }
  }
  assert.ok(forms.size >= 4);
  assert.equal(layouts.size, 24);
  const air = {kind: K.air, ports: 0, dir: 0, weight: 1}, defaults = Array.from({length: VOLUME}, () => air);
  const orphan = defaults.slice();
  orphan[index(0, MAX_Y, 0)] = {kind: K.stair, dir: 1, ports: 0, weight: 1};
  assert.equal(validateVolume(orphan, stratumBoundary(word, 1, 1, 0)), false);
  assert.throws(() => generateDistrict(seed, 0, 0, 1), /above the world envelope/);
  const grade = generateDistrict(seed, 0, 0);
  assert.deepEqual(grade.cells.filter(c => c.cap).map(c => [c.kind, c.y, c.ports]), [['core', MAX_Y, 0]]);
  assert.ok(!grade.cells.some(c => c.kind === 'deck' || c.kind === 'canopy'));
});

test('strata have multiple traversable heights, alternative loops and weighted folds', t => {
  {
    let loops = 0, folds = 0, extraGates = 0, deadEnds = 0;
    const forms = new Set(), count = 384;
    for (let i = 0; i < count; i++) {
      const cy = -(i % 19 + 1), cx = i % 13 - 6, cz = i % 17 - 8;
      const district = generateDistrict(`folds:${i}`, cx, cz, cy);
      assert.equal(district.recovered, false);
      const route = district.cells.filter(c => !['core', 'canopy'].includes(c.kind));
      const stairs = route.filter(c => c.kind === 'stair');
      const tiles = new Set(route.map(({ x, y, z }) => index(x, y, z)));
      let edges = stairs.length;
      for (const c of route) {
        const i = index(c.x, c.y, c.z);
        for (const d of [1, 2]) if ((c.ports & bit(d)) && tiles.has(adjacent(i, d))) edges++;
        if (c.form) forms.add(c.form);
        if (!['stair', 'landing'].includes(c.kind) && !(c.ports & (c.ports - 1))) deadEnds++;
      }
      assert.equal(new Set(route.map(c => c.y)).size, 2);
      assert.ok(stairs.length > 0 && route.length < 60);
      loops += edges - route.length + 1;
      folds += Number(stairs.length > 2);
      extraGates += district.gates.length - 4;
    }
    assert.ok(loops / count > 2.5 && deadEnds / count < 3.2);
    assert.ok(folds > count / 2 && folds < count * .9, 'the second fold can disappear or resolve in full');
    assert.ok(extraGates > count * .75);
    assert.ok(['ashlar','ribbed','chamber'].every(form => forms.has(form)));
    t.diagnostic(`${count} buried districts, ${(loops / count).toFixed(2)} loops/district, ${folds} with a second fold`);
  }
});

function put(land, cx, cz, cy) {
  const result = generate({seed, cx, cz, cy, detail: true});
  return land.install(result.chunk);
}

function walkTo(body, x, z) {
  const sx = body.x, sz = body.z;
  const steps = Math.ceil(Math.hypot(sx - x, sz - z) / .064);
  for (let i = 0; i < steps; i++) {
    assert.ok(body.walk((x - sx) / steps, (z - sz) / steps),
      `blocked at (${body.x.toFixed(3)}, ${body.footY.toFixed(3)}, ${body.z.toFixed(3)}) toward (${x}, ${z})`);
    assert.ok(body.grounded, 'continuous physical support');
  }
}

test('real switchback stairs cross negative and distant Y seams in both directions', () => {
  for (const cy of [-10423, -10037, -17, -3, -2, -1]) {
    const land = new Land(), seam = bandBase(cy + 1);
    put(land, 0, 0, cy + 1); // Intentionally install top before bottom.
    put(land, 0, 0, cy);
    const body = new Explorer(land, { x: 6.35, y: seam - LEVEL + EYE, z: 2.12 });
    assert.ok(body.grounded);
    for (const [x,z] of [[1.14, 2.12], [1.14, 5.86], [6.35, 5.86]]) walkTo(body, x, z);
    assert.ok(near(body.footY, seam));
    assert.equal(land.at(body.x, body.z, body.footY).cy, cy + 1);
    for (const [x,z] of [[1.14, 5.86], [1.14, 2.12], [6.35, 2.12]]) walkTo(body, x, z);
    assert.ok(near(body.footY, seam - LEVEL));
  }
});

test('local folded stairs are walkable in both directions and all rotations', t => {
  const directions = [new Set(), new Set()];
  let crossings = 0;
  for (const [sign, cy] of [[0, -3], [1, -12]]) for (let i = 0; i < 16; i++) {
    const seed = `fold-collision:${i}`;
    const district = generateDistrict(seed, 0, 0, cy);
    const land = new Land();
    land.install(generate({seed, cx: 0, cz: 0, cy, detail: true}).chunk);
    for (const stair of district.cells.filter(cell => cell.kind === 'stair')) {
      const y = (stair.y + cy * BAND_LEVELS) * LEVEL;
      const x = (stair.x + .5) * TILE, z = (stair.z + .5) * TILE, [dx, dz] = DIRECTIONS[stair.dir];
      const run = TILE * .5 + 1.4, yaw = -stair.dir * Math.PI / 2;
      const body = new Explorer(land, { x: x - dx * run, z: z - dz * run, y: y + EYE, yaw });
      const across = () => (body.x - x) * dx + (body.z - z) * dz;
      for (const sign of [1, -1]) {
        const height = sign > 0 ? y + LEVEL : y;
        body.yaw = yaw + (sign < 0 ? Math.PI : 0);
        body.stop();
        for (let frame = 0; frame < 440 && sign * across() < run; frame++) {
          body.update(1 / 120, {side: 0, forward: 1, turn: 0, tilt: 0, vertical: 0});
        }
        assert.ok(sign * across() >= run && body.grounded && near(body.footY, height),
          `${seed} at ${stair.x},${stair.y},${stair.z} blocked at ${across()} on floor ${body.footY}`);
      }
      directions[sign].add(stair.dir);
      crossings += 2;
    }
  }
  assert.ok(directions.every(d => d.size === 4));
  t.diagnostic(`${crossings} continuous physical runs`);
});

test('the highest core has a guarded turnaround and no route or streaming job into the sky', () => {
  const land = new Land(), y = MAX_Y * LEVEL;
  put(land, 0, 0, 0);
  const body = new Explorer(land, { x: 6.35, y: y - LEVEL + EYE, z: 2.12 });
  for (const [x, z] of [[1.14, 2.12], [1.14, 5.86], [6.35, 5.86], [6.35, 2.12]]) walkTo(body, x, z);
  assert.ok(near(body.footY, y));
  assert.ok(land.trace(body.x, body.z, 0, 0, y + 1.8, y + LEVEL, 1) < y + LEVEL, 'terminal roof blocks vertical collision');
  assert.ok(districtJobs(body.x, body.z, true, { y, vy: 15 }).every(j => j.cy <= 0));
  for (const [x, z] of [[6.35, 5.86], [1.14, 5.86], [1.14, 2.12], [6.35, 2.12]]) walkTo(body, x, z);
  assert.ok(near(body.footY, y - LEVEL));
});

test('tower doors and all four external seams are walkable below grade', () => {
  for (const cy of [-5, -3, -2, -1, 0]) {
    const land = new Land();
    put(land, 0, 0, cy);
    const floor = cy * BAND_HEIGHT + LEVEL * stratumLevel(word, cy);
    const body = new Explorer(land, { x: 9.24, y: floor + EYE, z: TILE / 2 });
    walkTo(body, 6.79, TILE / 2);
    walkTo(body, 9.24, TILE / 2);
    if (!cy) continue;
    for (const [dir, [dx, dz]] of DIRECTIONS.entries()) {
      put(land, dx, dz, cy);
      const gate = generateDistrict(seed, 0, 0, cy).gates.find(g => g.dir === dir);
      const x = (gate.x + .5) * TILE, z = (gate.z + .5) * TILE;
      const walker = new Explorer(land, { x: x + dx * 3, z: z + dz * 3, y: floor + EYE });
      walkTo(walker, x + dx * 5, z + dz * 5);
      assert.ok(near(walker.footY, floor));
    }
  }
});

test('vertical prefetch protects imminent landings without growing the chunk budget', () => {
  for (const coarse of [false, true]) for (const cy of [-134, -4, -1]) {
    const jobs = districtJobs(38, 40, coarse, { y: bandBase(cy + 1) - 7, vy: 12 });
    assert.ok(jobs.length <= (coarse ? 39 : 51));
    assert.equal(jobs[0].key, coord(0, 0, cy));
    assert.ok(jobs.some(j => j.key === coord(0, 0, cy + 1) && j.detail && j.urgent));
    assert.ok(jobs.filter(j => j.detail).length <= (coarse ? 5 : 7));
  }
});

test('near/far stratum meshes share bounds and do not emit a band-wide plate', () => {
  for (const cy of [-2, -1]) {
    const district = generateDistrict(seed, 0, 0, cy);
    const nearMesh = buildGeometry(district), farMesh = buildGeometry(district, {detail: false});
    assert.ok(nearMesh.floors.length && farMesh.floors.length === 0);
    assert.ok(nearMesh.bounds[1] > MIN_Y * LEVEL - .55);
    assert.ok(farMesh.bounds[0] >= -.2 && farMesh.bounds[3] <= WIDTH + .2);
    assert.ok(Math.abs(nearMesh.bounds[4] - farMesh.bounds[4]) < .02);
  }
});
