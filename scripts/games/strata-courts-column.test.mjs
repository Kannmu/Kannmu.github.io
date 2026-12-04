import test from 'node:test';
import assert from 'node:assert/strict';
import { auditColumn, nearbyColumns, scanColumns } from '../../docs/games/strata-courts/column-audit.js';
import { createWorldDiagnostics } from '../../docs/games/strata-courts/world-diagnostics.js';
import { KIT_MODULES } from '../../docs/games/strata-courts/kit-catalog.js';
import { distance } from '../../docs/games/strata-courts/sdf-kit.js';
import { generateDistrict } from '../../docs/games/strata-courts/world-native.js';
import { cellIndex, coord, packTile, SIZE, TILE } from '../../docs/games/strata-courts/world-native-grid.js';

const asset = (role, style = 0, ports) => KIT_MODULES.find(a => a.role === role && a.style === style && (ports === undefined || a.ports === ports));
const packed = (role, style, ports, turn = 0, mask = 0) => packTile(asset(role, style, ports).id, turn, mask);
const court = packed('court');
const key = (cx, cy, cz) => coord(cx, cz, cy);

function fixture([vx, gy, vz], words) {
  const land = { chunks: new Map() };
  words.forEach((word, i) => {
    if (word === null) return;
    const cell = [vx - 1 + (i & 1), gy, vz - 1 + (i >> 1)];
    const [cx, cy, cz] = cell.map(n => Math.floor(n / SIZE));
    const id = key(cx, cy, cz);
    if (!land.chunks.has(id)) land.chunks.set(id, { cx, cy, cz, detail: true, tiles: new Uint16Array(SIZE ** 3) });
    const local = cell.map((n, d) => n - SIZE * [cx, cy, cz][d]);
    land.chunks.get(id).tiles[cellIndex(...local)] = word;
  });
  return land;
}

test('rotated recipe bits belong to the same physical vertex across four negative/positive pages', () => {
  const vertex = [0, -7, 0], turns = [1, 3, 2, 2], bits = [1, 0, 2, 3];
  const words = turns.map((turn, q) => packed('court', 0, 15, turn, (1 << bits[q]) | 0x30));
  const land = fixture(vertex, words);
  const diagonal = land.chunks.get(key(-1, -1, -1));
  diagonal.detail = false;
  const column = auditColumn(land, vertex);
  assert.equal(column.status, 'complete');
  assert.equal(column.coverage, 'verified');
  assert.deepEqual(column.world, [0, -28, 0]);
  assert.deepEqual(column.quarters.map(q => q.key), ['nw', 'ne', 'sw', 'se']);
  assert.deepEqual(column.quarters.map(q => q.chunk), [[-1,-1,-1], [0,-1,-1], [-1,-1,0], [0,-1,0]]);
  assert.deepEqual(column.quarters.map(q => q.packedWord), words);
  assert.equal(column.quarters[0].residency, 'outline');
  column.quarters.forEach(({ profile }, q) => {
    const bit = bits[q];
    assert.deepEqual(profile.recipeCorner, [TILE * (bit & 1), TILE * (bit >> 1)]);
    assert.equal(profile.microBit, 1);
    assert.ok(Math.abs(profile.radius - .217) < 1e-6);
    // At 20.7 cm from the axis, only the wide microstate contains this point.
    const x = q & 1 ? .207 : TILE - .207, z = q & 2 ? .01 : TILE - .01;
    assert.ok(distance(words[q], x, 1.5, z) < 0);
    assert.ok(distance(packed('court', 0, 15, turns[q]), x, 1.5, z) > 0);
  });

  land.chunks.delete(key(-1, -1, -1));
  const unknown = auditColumn(land, vertex);
  assert.equal(unknown.status, 'unverified');
  assert.equal(unknown.coverage, 'unknown');
  assert.equal(unknown.quarters[0].packedWord, null);
  land.chunks.set(key(-1, -1, -1), { ...diagonal, tiles: new Uint16Array(SIZE ** 3) });
  const open = auditColumn(land, vertex);
  assert.equal(open.status, 'open-three-quarter');
  assert.equal(open.quarters[0].status, 'air');
  assert.equal(open.quarters[0].packedWord, 0);
});

test('distinguishes a gallery wall from a non-participant, a deck, and profile mismatches', () => {
  const vertex = [3, 1, 3];
  const check = word => auditColumn(fixture(vertex, [court, court, court, word]), vertex);
  const gallery = check(packed('gallery', 0, 3));
  assert.equal(gallery.status, 'wall-substitution');
  assert.equal(gallery.quarters[3].asset.role, 'gallery');
  assert.equal(gallery.quarters[3].substitution.reason, 'gallery-wall');
  assert.equal(gallery.quarters[3].profile, null);
  for (const role of ['bridge', 'roof']) {
    const report = check(packed(role));
    assert.equal(report.status, 'open-three-quarter');
    assert.equal(report.quarters[3].asset.role, role);
    assert.equal(report.quarters[3].status, 'non-participating');
    assert.equal(report.quarters[3].substitution, null);
  }
  const radius = check(packed('court', 0, 15, 0, 1));
  assert.equal(radius.status, 'profile-mismatch');
  assert.deepEqual(radius.profileMismatch, { radius: true, vertical: false });
  assert.ok(Math.abs(radius.profileRange.radius.max - radius.profileRange.radius.min - .02) < 1e-6);
  const vertical = check(packed('flight-mid'));
  assert.equal(vertical.status, 'profile-mismatch');
  assert.deepEqual(vertical.profileMismatch, { radius: false, vertical: true });
  assert.ok(vertical.profileRange.top.min < 2.02 && vertical.profileRange.top.max > 3.70);
  assert.equal(check(1).quarters[3].status, 'invalid');
  assert.equal(check(1).status, 'unverified');
});

test('explicit empty and unknown vertices survive even with no lattice peers nearby', () => {
  const cell = [4, 0, 4], vertex = [3, 0, 3], land = fixture(vertex, [0, 0, 0, 0]);
  const known = nearbyColumns(land, cell, { vertex });
  assert.deepEqual(known.nearby, []);
  assert.equal(known.selected.status, 'no-column');
  assert.equal(known.selected.coverage, 'verified');
  const missing = nearbyColumns(land, cell, { vertex: [8, 0, 3] });
  assert.equal(missing.selected.status, 'unverified');
  assert.equal(missing.selected.counts.lattice, 0);
});

test('Sun Court has a fully compatible open three-quarter assembly selectable from the fourth module', () => {
  const chunk = { ...generateDistrict('sun-court', 0, 0), detail: true };
  const land = { chunks: new Map([[coord(0, 0), chunk]]) };
  const originalTiles = chunk.tiles.slice();
  const diagnostics = createWorldDiagnostics();
  const { columns, world } = diagnostics.sample(land, { x: 11, footY: 1, z: 19 }, null,
    { cell: [2,0,4], position: [11.89,2,19.92], focusDistrict: true });
  const column = columns.selected;
  assert.equal(column.status, 'open-three-quarter');
  assert.deepEqual(column.vertex, [3,0,5]);
  assert.deepEqual(column.quarters.map(q => q.asset.id), [51,61,34,66]);
  assert.equal(column.quarters[0].status, 'non-participating');
  assert.ok(column.faces.every(face => face.status === 'compatible'));
  assert.equal(world.district.quality.localSocketMismatches, 0);
  assert.ok(columns.district.byStatus['open-three-quarter'] > 0);
  assert.equal(Object.values(columns.district.byStatus).reduce((a, b) => a + b, 0), columns.district.total);
  assert.deepEqual(columns.district, scanColumns(land, [0,0,0]));
  assert.ok(columns.district.examples.length <= 8 && columns.nearby.length <= 8);
  assert.deepEqual(chunk.tiles, originalTiles);
});
