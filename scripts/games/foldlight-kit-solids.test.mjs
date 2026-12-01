import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LEVEL, SLAB_DEPTH } from '../../docs/games/foldlight/grid.js';
import { archWall, belt, lintelWall } from '../../docs/games/foldlight/kit-architecture.js';
import { MeshWriter, POSITION_SCALE, extrude, lathe } from '../../docs/games/foldlight/kit-mesh.js';
import { faceFrame } from '../../docs/games/foldlight/kit-shell.js';
import { buildGeometry } from '../../docs/games/foldlight/kit.js';

const sub = (a, b) => a.map((v, i) => v - b[i]);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a.reduce((acc, v, i) => acc + v * b[i], 0);
const at = (mesh, i) => Array.from(mesh.position.subarray(i * 3, i * 3 + 3), v => v / POSITION_SCALE);

function checkSolid(mesh) {
  const edges = new Map();
  let volume6 = 0;
  for (let i = 0; i < mesh.index.length; i += 3) {
    const [a, b, c] = Array.from(mesh.index.subarray(i, i + 3), j => at(mesh, j));
    const normal = mesh.normal.subarray(3 * mesh.index[i], 3 * mesh.index[i] + 3);
    assert.ok(dot(cross(sub(b, a), sub(c, a)), normal) > 0, 'nondegenerate outward triangle');
    volume6 += dot(a, cross(b, c));
    for (const [from, to] of [[a, b], [b, c], [c, a]]) {
      const vertices = [from.join(','), to.join(',')];
      const sign = vertices[0] < vertices[1] ? 1 : -1;
      const key = vertices.sort().join(';');
      const edge = edges.get(key) ?? [0, 0];
      edge[sign === 1 ? 0 : 1]++;
      edges.set(key, edge);
    }
  }
  assert.ok(volume6 > 0);
  for (const [key, counts] of edges) assert.deepEqual(counts, [1, 1], key);
}

function hit(mesh, origin, ray, reach) {
  for (let i = 0; i < mesh.index.length; i += 3) {
    const a = at(mesh, mesh.index[i]), b = at(mesh, mesh.index[i + 1]), c = at(mesh, mesh.index[i + 2]);
    const ab = sub(b, a), ac = sub(c, a), p = cross(ray, ac), det = dot(ab, p);
    if (det <= 1e-8) continue; // front faces only; a back face must not hide an open side
    const delta = sub(origin, a), u = dot(delta, p) / det, q = cross(delta, ab), v = dot(ray, q) / det;
    if (u < -1e-8 || v < -1e-8 || u + v > 1 + 1e-8) continue;
    const dist = dot(ac, q) / det;
    if (dist > 0 && dist < reach) return true;
  }
  return false;
}

const cell = (kind, x, y, z, ports = 0, dir = 1, form) => ({ kind, x, y, z, ports, dir, form, variant: 1 });
const build = (cells, detail, style = 1) => buildGeometry({ cells, cy: 0, style }, { packed: true, detail, collision: true });

for (const detail of [true, false]) {
  test(`${detail ? 'near' : 'far'} reflected jambs, extrusions, belt and lathe weld with positive volume`, () => {
    const portal = { a: 0, b: 8, center: 4, base: 0, top: 4.2, spring: 1.99, rise: 1.41, radius: 1.48,
      v0: 0, v1: .43, trim: false, bottomCap: true };
    for (let dir = 0; dir < 4; dir++) for (const reflect of [false, true]) {
      const base = faceFrame(8, 8, dir), frame = (u, h, v) => base(reflect ? 8 - u : u, h, v);
      for (const emit of [
        m => extrude(m, frame, [[.3, .1], [1.73, 1], [1.72, 1.16], [.3, .26]], .17, .30),
        m => archWall(m, frame, portal),
        m => lintelWall(m, frame, portal),
        m => belt(m, frame, .14, 1.68, .15, .41, .15),
        m => lathe(m, 10, 10, [[.23, .6], [.42, .94], [.37, 1.29]], detail ? 8 : 4),
      ]) {
        const writer = new MeshWriter(detail, false, 1, true);
        emit(writer);
        checkSolid(writer.finish());
      }
    }
  });

  test(`${detail ? 'near' : 'far'} visible core thickness, deck abutments and canopy undersides`, () => {
    const core = build([cell('core', 1, 1, 1, 2)], detail);
    assert.ok(hit(core, [12, 8.6, 8.17], [0, -1, 0], .4), 'through-core window jamb has a top');
    assert.ok(hit(core, [15.8, 8.6, 8.44], [0, -1, 0], .4), 'portal crown is capped');
    const terminal = build([{ ...cell('core', 1, 1, 1, 2), cap: true }], detail);
    assert.ok(hit(terminal, [13.47, LEVEL - .12, 9.18], [0, 1, 0], .15), 'terminal landing guard has an underside');
    const deck = build([cell('deck', 1, 1, 1, 2, 1, 'truss'), cell('terrace', 2, 1, 1, 8)], detail);
    assert.ok(hit(deck, [15.4, LEVEL - SLAB_DEPTH / 2, 9], [1, 0, 0], 1), 'full slab shoulder still has fascia');
    assert.equal(hit(deck, [15.4, LEVEL + .62, 12], [1, 0, 0], 1), false, 'connected arm stays open');
    const loose = build([cell('deck', 1, 1, 1, 2, 1, 'arcade')], detail);
    assert.ok(hit(loose, [16.4, LEVEL - SLAB_DEPTH / 2, 12], [-1, 0, 0], 1), 'unmatched arm has a cap');
    assert.ok(hit(loose, [16.4, LEVEL + 1, 12], [-1, 0, 0], 1), 'unmatched arm has a guard');
    for (const form of ['gable', 'monitor']) {
      const canopy = build([cell('canopy', 1, 1, 1, 0, 1, form)], detail);
      assert.ok(hit(canopy, [14.008, LEVEL + .068, 12], [0, 1, 0], .02), `${form} overhang is capped`);
    }
  });
}

test('turned profiles smooth lighting without changing the solid or its index count', () => {
  const profile = [[.4, 0], [.4, .45], [.38, 1], [.62, 1.12], [0, 1.52]];
  const make = smooth => {
    const writer = new MeshWriter(true, false, 1, true);
    lathe(writer, 4, 4, profile, 8, { smooth });
    return writer.finish();
  };
  const smooth = make(true), faceted = make(false);
  assert.deepEqual(smooth.position, faceted.position);
  assert.deepEqual(smooth.index, faceted.index);
  assert.notDeepEqual(smooth.normal, faceted.normal);
  checkSolid(smooth);
});

test('straight approaches have solid shoulders, not a gate across the actual stair route', () => {
  const flight = build([cell('stair', 1, 1, 1, 8), cell('landing', 1, 2, 1, 2),
    cell('terrace', 0, 1, 1, 2), cell('terrace', 2, 2, 1, 8)], true);
  for (const [start, dir, y] of [[7.5, 1, LEVEL], [16.5, -1, 2 * LEVEL]]) {
    for (const z of [8.72, 15.28]) assert.ok(hit(flight, [start, y + .60, z], [dir, 0, 0], 1));
    assert.equal(hit(flight, [start, y + .60, 12], [dir, 0, 0], 1), false);
  }
});
