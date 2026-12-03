import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { KIT_MODULES } from '../../docs/games/strata-courts/kit-catalog.js';
import { combineKitAtlases, decodeKitAtlas } from '../../docs/games/strata-courts/kit-assets.js';

const archive = readFileSync(new URL('../../docs/games/strata-courts/assets/architecture.fkm', import.meta.url));
const split = 20 + archive.readUInt32LE(8);
const decode = (data) => decodeKitAtlas(Uint8Array.from(gunzipSync(data)).buffer);
const atlas = combineKitAtlases(decode(archive.subarray(20, split)), decode(archive.subarray(split,split+archive.readUInt32LE(12))));
const Q = 65535;
// Canonical archive face order. Work on the integer lattice so exact boundary
// planes, collinearity and the area of a full 4 m square have no epsilon.
const faces = [
  [2, 0],
  [0, Q],
  [2, Q],
  [0, 0],
  [1, 0],
  [1, Q],
];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const sub = (a, b) => a.map((x, i) => x - b[i]);
const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
const unit = (p) => p.map((v) => v / Math.hypot(...p));

function vertex(i) {
  const xy = atlas.vertices[2 * i],
    za = atlas.vertices[2 * i + 1];
  const x = ((za << 8) >> 24) / 127,
    y = (za >> 24) / 127;
  const z = 1 - Math.abs(x) - Math.abs(y);
  assert.ok(Math.abs(x) <= 1 && Math.abs(y) <= 1, 'valid signed octahedral coordinate');
  const fold = (a, b) => Math.sign(a || 1) * (1 - Math.abs(b));
  return { p: [xy & Q, xy >>> 16, za & Q], n: unit(z >= 0 ? [x, y, z] : [fold(x, y), fold(y, x), z]) };
}

function gcd(a, b) {
  return b ? gcd(b, a % b) : a;
}
// Collinear directed edges are represented by endpoint increments on their
// supporting line. This also cancels an edge against two shorter neighbours.
function edge(events, a, b) {
  const dx = b[0] - a[0],
    dy = b[1] - a[1];
  const divisor = gcd(Math.abs(dx), Math.abs(dy)) * (dx < 0 || (dx === 0 && dy < 0) ? -1 : 1);
  assert.notEqual(divisor, 0);
  const u = dx / divisor,
    v = dy / divisor,
    line = `${u},${v},${u * a[1] - v * a[0]}/`;
  for (const [p, delta] of [
    [a, 1],
    [b, -1],
  ]) {
    const key = line + (u * p[0] + v * p[1]),
      sum = (events.get(key) ?? 0) + delta;
    if (sum) events.set(key, sum);
    else events.delete(key);
  }
}

function verifySeal(triangles, f, label) {
  const [d, plane] = faces[f],
    project = (p) => [p[(d + 1) % 3], p[(d + 2) % 3]];
  const events = new Map(),
    cornerTriangles = new Set();
  for (const [a, b, c] of triangles) {
    const p = [a, b, c].map(project);
    const area = (p[1][0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[1][1] - p[0][1]) * (p[2][0] - p[0][0]);
    assert.ok(plane ? area > 0 : area < 0, `${label} inward face ${f}`);
    if (p.every((v) => v.every((x) => x === 0 || x === Q))) {
      // A pair of full half-squares remains a proof even where the face of
      // another closed architectural component overlaps the slab's surface.
      const mask = p.reduce((m, [x, y]) => m | (1 << ((x === Q ? 1 : 0) + (y === Q ? 2 : 0))), 0);
      cornerTriangles.add(mask);
    }
    for (let k = 0; k < 3; k++) edge(events, p[k], p[(k + 1) % 3]);
  }
  if ((cornerTriangles.has(7) && cornerTriangles.has(14)) || (cornerTriangles.has(11) && cornerTriangles.has(13)))
    return;
  // Subtract the oriented perimeter of the full face. Any hole, overlap,
  // inward triangle or missing strip leaves uncancelled endpoint increments.
  const square = [
    [0, 0],
    [Q, 0],
    [Q, Q],
    [0, Q],
  ];
  if (plane === Q) square.reverse();
  for (let k = 0; k < 4; k++) edge(events, square[k], square[(k + 1) % 4]);
  assert.equal(events.size, 0, `${label} advertises a face with incomplete opaque coverage`);
}

test('published triangles carry valid winding, oct normals, homogeneous materials and conservative culling metadata', (t) => {
  assert.equal(atlas.vertices.length % 2, 0);
  const vertices = Array.from({ length: atlas.vertices.length / 2 }, (_, i) => vertex(i));
  const used = new Uint8Array(vertices.length),
    pageUsed = new Uint8Array(atlas.pages.length / 2);
  const totals = [0, 0, 0],
    bucketUse = new Set(),
    materials = new Set();
  let seals = 0,
    maxNormalError = 0,
    wholePages = 0;
  for (const mod of KIT_MODULES)
    for (let lod = 0; lod < 3; lod++) {
      const label = `${mod.name} LOD${lod}`,
        off = (mod.id * 3 + lod) * 4;
      const [first, big, small, wanted] = atlas.lods.subarray(off, off + 4);
      const sealed = atlas.moduleMasks[mod.id],
        polygons = faces.map(() => []);
      const unique = new Set(),
        smoothGroups = new Map(),
        halfEdges = new Map();
      let count = 0,
        volume6 = 0;
      const slabRole = ['hall', 'room', 'gallery', 'arcade', 'terrace', 'court', 'vault-bay'].includes(mod.role);
      let underside = 0,
        floorTop = 0,
        floorArea = 0;
      const deckQ = Math.round((Q * 0.25) / 4);
      for (let page = first; page < first + big + small; page++) {
        pageUsed[page] = 1;
        const start = atlas.pages[page * 2],
          size = atlas.pages[page * 2 + 1];
        assert.ok(
          size > 0 && size % 3 === 0 && size <= 192 && start + size <= atlas.indices.length,
          `${label} page ${page}`,
        );
        const meta = atlas.pageMeta[page],
          capacity = (meta >>> 16) & 255,
          material = (meta >>> 8) & 255;
        assert.equal(capacity, size <= 48 ? 16 : size <= 96 ? 32 : 64, `${label} bucket ${page}`);
        assert.ok([0, 1, 4].includes(material));
        bucketUse.add(capacity);
        materials.add(material);
        const cone = atlas.normalCones.subarray(page * 4, page * 4 + 4),
          lo = atlas.pageBounds.subarray(8 * page, 8 * page + 3),
          hi = atlas.pageBounds.subarray(8 * page + 4, 8 * page + 7);
        let pageMask = 63;
        for (let j = start; j < start + size; j += 3) {
          const points = [],
            normals = [];
          for (let k = j; k < j + 3; k++) {
            const i = atlas.indices[k];
            assert.ok(i < vertices.length, `${label} index ${i}`);
            used[i] = 1;
            const { p, n } = vertices[i];
            points.push(p);
            normals.push(n);
            for (let d = 0; d < 3; d++)
              assert.ok(
                lo[d] - 3e-7 <= (p[d] * 4) / Q && (p[d] * 4) / Q <= hi[d] + 3e-7,
                `${label} bounds page ${page}`,
              );
          }
          const [a, b, c] = points,
            normal = cross(sub(b, a), sub(c, a));
          assert.ok(normal.some(Boolean), `${label} triangle ${j / 3} collapsed on quantization`);
          const keys = points.map((p) => p.join(','));
          const key = [...keys].sort().join('/');
          assert.ok(!unique.has(key), `${label} duplicate triangle ${j / 3}`);
          unique.add(key);
          volume6 += dot(a, normal);
          for (let k = 0; k < 3; k++) {
            const x = keys[k],
              y = keys[(k + 1) % 3],
              edge = x < y ? `${x}/${y}` : `${y}/${x}`;
            const state = halfEdges.get(edge) ?? [0, 0];
            state[+(x > y)]++;
            halfEdges.set(edge, state);
          }
          const fp = points.map((p) => p.map((q) => Math.fround((q * 4) / Q)));
          const area = cross(sub(fp[1], fp[0]), sub(fp[2], fp[0])),
            geometric = unit(area);
          for (let k = 0; k < 3; k++) {
            const weld = `${material}/${points[k]}`;
            if (!smoothGroups.has(weld)) smoothGroups.set(weld, []);
            smoothGroups.get(weld).push({ area, geometric, stored: normals[k] });
          }
          assert.ok(dot(geometric, cone) >= cone[3] - 2e-6, `${label} false cone rejection page ${page}`);
          const face = faces.findIndex(([axis, pos]) => points.every((p) => p[axis] === pos));
          pageMask &= face < 0 ? 0 : 1 << face;
          if (face === 4) underside++;
          if (normal[1] > 0 && points.every((p) => p[1] === deckQ)) {
            floorTop++;
            floorArea += normal[1];
          }
          if (face >= 0 && material === 0 && sealed & (1 << face)) polygons[face].push(points);
          count++;
        }
        assert.equal(meta & 63, pageMask, `${label} entire-page face mask ${page}`);
        wholePages += Number(pageMask !== 0);
      }
      for (const neighbours of smoothGroups.values())
        for (const { geometric, stored } of neighbours) {
          const sum = [0, 0, 0];
          for (const other of neighbours)
            if (dot(other.geometric, geometric) > Math.cos((38 * Math.PI) / 180)) {
              for (let d = 0; d < 3; d++) sum[d] += other.area[d];
            }
          const cos = dot(unit(sum), stored);
          maxNormalError = Math.max(maxNormalError, 1 - cos);
          assert.ok(cos > 0.99965, `${label} incorrect crease/material or oct normal: cos=${cos}`);
        }
      assert.equal(count, wanted, `${label} LOD cost`);
      totals[lod] += count;
      if (count) assert.ok(volume6 > 0, `${label} inverted volume`);
      for (const [key, counts] of halfEdges)
        assert.deepEqual(counts, [1, 1], `${label} open or non-manifold edge ${key}`);
      if (slabRole) {
        assert.ok(sealed & 16, `${label} missing opaque slab underside`);
        assert.equal(underside, 2, `${label} the uninterrupted 4 m slab underside needs one diagonal`);
        assert.equal(floorTop, 2, `${label} the uninterrupted 4 m deck top needs one diagonal`);
        assert.equal(floorArea, 2 * Q * Q, `${label} deck spans the full 16 m²`);
      }
      if (mod.role === 'mass') {
        assert.equal(sealed, 63);
        assert.equal(count, 12, `${label} full planar cube has two triangles per face`);
      }
      for (let f = 0; f < 6; f++)
        if (sealed & (1 << f)) {
          verifySeal(polygons[f], f, label);
          seals++;
        }
      assert.equal(count === 0, mod.role === 'air');
    }
  assert.ok(used.every(Boolean) && pageUsed.every(Boolean), 'no orphan atlas vertex or meshlet');
  assert.deepEqual([...materials].sort(), [0, 1, 4]);
  assert.deepEqual([...bucketUse].sort(), [16, 32, 64]);
  assert.ok(wholePages > 0 && seals >= 18);
  assert.ok(totals[0] > totals[1] && totals[1] > totals[2]);
  t.diagnostic(
    `Triangles by LOD ${totals.join('/')}, ${wholePages} single-face pages, ${seals} proved seals, worst oct error ${maxNormalError}`,
  );
});
