import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildGeometry } from '../../docs/games/foldlight/kit.js';
import { MeshWriter, POSITION_SCALE } from '../../docs/games/foldlight/kit-mesh.js';
import { BAND_LEVELS, LEVEL, TILE } from '../../docs/games/foldlight/grid.js';
import { bit, index, K, MIN_Y, VOLUME } from '../../docs/games/foldlight/world-grid.js';
import { diagnoseSupport, supportIssues } from '../../docs/games/foldlight/world-support.js';
import { auditInstances, auditMatrix, examineFootings, PackedSurface, scanWorld } from './foldlight-world-audit.mjs';

test('world audit rays reject backward faces and detect exposed sides', () => {
  const mesh = new MeshWriter(false, false, 1, true);
  mesh.box(1, 2, 1, 7, 3, 5, 63 & ~8); // Remove west face as a negative control.
  const skin = new PackedSurface(mesh.finish());
  assert.equal(skin.hit(1, 3, 4, 2.8, 3.2, 1), 3);
  assert.equal(skin.hit(1, 3, 4, 2.8, 3.2, -1), undefined);
  assert.equal(skin.hit(0, 2.4, 3.1, .9, 1.1, -1), undefined);
  assert.equal(skin.hit(0, 2.4, 3.1, 6.9, 7.1, 1), 7);
});

const eastWest = bit(1) | bit(3);
const volume = () => Array.from({ length: VOLUME }, () => ({ kind: K.air }));
const set = (modules, x, y, z, kind, extra) => { modules[index(x, y, z)] = { kind, ...extra }; };

test('only the grade band may terminate into the implicit earth substrate', () => {
  const modules = volume();
  set(modules, 4, MIN_Y, 4, K.gallery);
  assert.equal(diagnoseSupport(modules, undefined, 0), null);
  assert.equal(diagnoseSupport(modules, undefined, -BAND_LEVELS).type, 'unsupported-mass');
});
test('foundations distinguish earth, excavated paving, and a marked well void', () => {
  const modules = volume(), openSky = new Uint8Array(VOLUME), support = () => diagnoseSupport(modules, undefined, 0, { openSky });
  set(modules, 2, 0, 3, K.street);
  assert.equal(support(), null);
  openSky[index(2, -1, 3)] = 1;
  assert.deepEqual(support(), { type: 'unsupported-mass', cell: { x: 2, y: 0, z: 3 }, kind: 'street',
    below: { x: 2, y: -1, z: 3 }, belowKind: 'air' });
  set(modules, 2, -1, 3, K.gallery);
  assert.equal(support(), null);
  set(modules, 2, 1, 3, K.solid);
  assert.equal(support().type, 'unsupported-mass');
  set(modules, 2, 1, 3, K.solid, { lintel: true });
  assert.equal(support(), null);
  set(modules, 2, 0, 3, K.air);
  openSky[index(2, 0, 3)] = 1;
  assert.equal(support().type, 'unplanted-lintel');
});

test('bridges and decks require bounded, straight runs with rooted reciprocal abutments', () => {
  for (const [kind, name] of [[K.bridge, 'bridge'], [K.deck, 'deck']]) {
    const modules = volume(), support = () => diagnoseSupport(modules);
    for (const x of [1, 5]) {
      set(modules, x, 0, 2, K.gallery);
      set(modules, x, 1, 2, K.terrace, { ports: bit(x === 1 ? 1 : 3) });
    }
    for (const x of [2, 3, 4]) set(modules, x, 1, 2, kind, { ports: eastWest, dir: 1 });
    assert.equal(support(), null);
    set(modules, 3, 1, 2, kind, { ports: eastWest | bit(0), dir: 1 });
    assert.ok(supportIssues(modules).some(issue => issue.type === `${name}-shape`));
    set(modules, 3, 1, 2, kind, { ports: eastWest, dir: 1 });
    set(modules, 1, 1, 2, kind, { ports: eastWest, dir: 1 });
    assert.equal(support().type, `${name}-length`);
    const orphan = volume();
    set(orphan, 0, 1, 2, kind, { ports: eastWest, dir: 1 });
    const issue = diagnoseSupport(orphan, () => ({ kind, dir: 1 }));
    assert.deepEqual(issue.cell, { x: 0, y: 1, z: 2 });
    assert.equal(issue.type, `${name}-abutment`);
    assert.equal(issue.target, null);
  }
});

test('a canopy must sit on a supported deck, not an isolated deck or open air', () => {
  const modules = volume();
  set(modules, 4, 2, 5, K.canopy);
  assert.equal(diagnoseSupport(modules).type, 'unsupported-canopy');
  set(modules, 4, 1, 5, K.deck, { ports: eastWest });
  assert.ok(supportIssues(modules).some(issue => issue.type === 'unsupported-canopy'));
  for (const x of [3, 5]) {
    set(modules, x, 0, 5, K.gallery);
    set(modules, x, 1, 5, K.terrace, { ports: bit(x === 3 ? 1 : 3) });
  }
  assert.equal(diagnoseSupport(modules), null);
});

test('a buried stair can span above excavation only with both approaches and its ramp head', () => {
  const modules = volume(), openSky = new Uint8Array(VOLUME), support = () => diagnoseSupport(modules, undefined, -BAND_LEVELS, { openSky });
  openSky[index(3, -1, 2)] = 1;
  set(modules, 2, 0, 2, K.gallery, { ports: bit(1) });
  set(modules, 3, 0, 2, K.stair, { dir: 1, ports: bit(3) });
  set(modules, 3, 1, 2, K.landing, { dir: 1, ports: bit(1) });
  set(modules, 4, 1, 2, K.gallery, { ports: bit(3) });
  assert.equal(support(), null);
  set(modules, 4, 1, 2, K.gallery);
  assert.deepEqual(support(), { type: 'stair-link', cell: { x: 3, y: -BAND_LEVELS, z: 2 }, kind: 'stair',
    end: 'summit', target: { x: 4, y: 1 - BAND_LEVELS, z: 2 } });
  set(modules, 3, 0, 2, K.air);
  assert.equal(support().type, 'landing-link');
});

test('a core takes its load through the matching bottom boundary only', () => {
  const modules = volume(), lower = index(0, MIN_Y, 0);
  set(modules, 0, MIN_Y, 0, K.core, { dir: 1 });
  set(modules, 0, MIN_Y + 1, 0, K.core, { dir: 1 });
  assert.equal(diagnoseSupport(modules).type, 'unsupported-core');
  assert.equal(diagnoseSupport(modules, () => ({ kind: K.core, dir: 2 })).type, 'unsupported-core');
  assert.equal(diagnoseSupport(modules, (i, face) => i === lower && face === 5 ? { kind: K.core, dir: 1 } : undefined), null);
});

test('actual near and far artwork has arcade piers, a pavilion drum, and basin lamp plinths', () => {
  const block = { cx: -1, cy: 0, cz: -1, seed: 'sun-court', word: 503435553, cells: [
    { x: 1, y: 0, z: 1, kind: 'street' }, { x: 1, y: 1, z: 1, kind: 'solid', lintel: true },
    { x: 3, y: 0, z: 1, kind: 'canal', feature: 'basin' },
    { x: 7, y: 3, z: 6, kind: 'roof', variant: 0, form: 'parapet' },
  ] };
  function scan(skins) {
    const counts = { footings: 0 }, issues = [];
    examineFootings(block, skins, { counts,
      issue: (type, block, point, extra) => issues.push({ type, ...extra }) });
    return { checked: counts.footings, issues };
  }
  // Leave the archetypes and floor skin intact; remove selected vertical legs
  // from real packed packets to reproduce the original floating geometry.
  const cut = (mesh, regions) => {
    const { position, index } = mesh, kept = [];
    for (let i = 0; i < index.length; i += 3) {
      const vertices = [index[i], index[i + 1], index[i + 2]];
      if (regions.some(([x, y, z, r, h]) => vertices.every(v =>
        Math.abs(position[v * 3] / POSITION_SCALE - x) <= r &&
        Math.abs(position[v * 3 + 2] / POSITION_SCALE - z) <= r &&
        position[v * 3 + 1] / POSITION_SCALE >= y - .005 && position[v * 3 + 1] / POSITION_SCALE <= y + h))) continue;
      kept.push(...vertices);
    }
    return { ...mesh, index: Uint32Array.from(kept) };
  };
  const near = auditInstances(buildGeometry(block, { packed: true, detail: true }));
  const far = auditInstances(buildGeometry(block, { packed: true, detail: false }));
  assert.deepEqual(scan([[true, new PackedSurface(near)], [false, new PackedSurface(far)]]), { checked: 14, issues: [] });
  for (const [detail, raw] of [[true, near], [false, far]]) {
    const damaged = cut(raw, [[TILE + .82, 0, TILE + .82, .46, LEVEL + .03],
      [TILE * 3 + 1.19, -.70, TILE + 1.19, .26, .34],
      [TILE * 7 + 4.86, 3 * LEVEL, TILE * 6 + 3.14, 1.23, .57]]);
    const { issues } = scan([[detail, new PackedSurface(damaged)]]);
    assert.deepEqual(issues.map(({ type, cell, detail }) => [type, cell, detail]), [
      ['unplanted-arcade-pier', [1, 1, 1], detail],
      ['unplanted-basin-lamp', [3, 0, 1], detail],
      ['unplanted-roof-pavilion', [7, 3, 6], detail],
    ]);
  }
});

for (const [seed, blocks] of auditMatrix()) test(`walkable skin and fall protection: ${seed}`, t => {
  const { counts, totals, issues } = scanWorld(seed, blocks);
  t.diagnostic(JSON.stringify({ counts, totals }));
  assert.equal(counts.blocks, blocks.length);
  assert.ok(counts.floors > 100 * blocks.length);
  assert.ok(counts.walls >= 75 * blocks.length);
  assert.ok(counts.edges > 100 * blocks.length);
  assert.ok(counts.triangles > 20_000 * blocks.length);
  assert.deepEqual(issues, [], 'each issue carries a seed, XYZ block, and local position for replay');
});
