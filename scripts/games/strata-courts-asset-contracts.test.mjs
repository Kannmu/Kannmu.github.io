import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { KIT_MODULES } from '../../docs/games/strata-courts/kit-catalog.js';
import { combineKitAtlases, decodeKitAtlas, decodeKitBVH } from '../../docs/games/strata-courts/kit-assets.js';

const dir = new URL('../../docs/games/strata-courts/assets/', import.meta.url);
const read = (name) => readFileSync(new URL(name, dir));
const bytes = (buffer) => Uint8Array.from(gunzipSync(buffer)).buffer;
const file = read('architecture.fkm'),
  cut = 20 + file.readUInt32LE(8);
const preview = decodeKitAtlas(bytes(file.subarray(20, cut)));
const atlas = combineKitAtlases(preview, decodeKitAtlas(bytes(file.subarray(cut,cut+file.readUInt32LE(12)))));
const maxQ = 65535,
  metre = 4 / maxQ;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (p) => p.map((x) => x / Math.hypot(...p));
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const empty = 0xffffffff;

function triangle(a, b, c, material) {
  const ab = sub(b, a),
    ac = sub(c, a),
    normal = cross(ab, ac);
  return { a, b, c, ab, ac, normal, material };
}
function renderTriangles(id, level = 0) {
  const rows = [],
    off = id * 12 + 4 * level,
    first = atlas.lods[off],
    count = atlas.lods[off + 1] + atlas.lods[off + 2];
  const point = (i) => {
    const xy = atlas.vertices[2 * i],
      za = atlas.vertices[2 * i + 1];
    return [(xy & maxQ) * metre, (xy >>> 16) * metre, (za & maxQ) * metre];
  };
  for (let page = first; page < first + count; page++) {
    const start = atlas.pages[page * 2],
      end = start + atlas.pages[page * 2 + 1],
      material = (atlas.pageMeta[page] >>> 8) & 255;
    for (let j = start; j < end; j += 3)
      rows.push(
        triangle(point(atlas.indices[j]), point(atlas.indices[j + 1]), point(atlas.indices[j + 2]), material),
      );
  }
  return rows;
}
function distance2(p, { a, b, c, ab, normal }, witness) {
  // Interior orthogonal projection, otherwise nearest projection on a closed edge.
  const ap = sub(p, a),
    bp = sub(p, b),
    cp = sub(p, c),
    bc = sub(c, b),
    ca = sub(a, c);
  if (dot(cross(ab, ap), normal) >= 0 && dot(cross(bc, bp), normal) >= 0 && dot(cross(ca, cp), normal) >= 0) {
    const h = dot(ap, normal) / dot(normal, normal);
    if (witness) for (let d = 0; d < 3; d++) witness[d] = p[d] - h * normal[d];
    return h * dot(ap, normal);
  }
  let best = Infinity;
  for (const [start, offset, e] of [
    [a, ap, ab],
    [b, bp, bc],
    [c, cp, ca],
  ]) {
    const t = clamp(dot(offset, e) / dot(e, e), 0, 1);
    const dist = (offset[0] - e[0] * t) ** 2 + (offset[1] - e[1] * t) ** 2 + (offset[2] - e[2] * t) ** 2;
    if (dist < best) {
      best = dist;
      if (witness) for (let d = 0; d < 3; d++) witness[d] = start[d] + t * e[d];
    }
  }
  return best;
}
function rayTriangle(origin, dir, { a, ab, ac }) {
  const p = cross(dir, ac),
    det = dot(ab, p);
  if (Math.abs(det) < 1e-15) return Infinity;
  const from = sub(origin, a),
    u = dot(from, p) / det;
  if (u < 0 || u > 1) return Infinity;
  const q = cross(from, ab),
    v = dot(dir, q) / det;
  if (v < 0 || u + v > 1) return Infinity;
  const t = dot(ac, q) / det;
  return t > 1e-9 ? t : Infinity;
}
function randomFor(id) {
  let state = (Math.imul(id + 1, 2654435761) ^ 123459) >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

test('packed water, plaster and lamp surfaces retain their physical material and height at every LOD', () => {
  const tolerance = metre / 2 + 1e-7;
  let sockets = 0,
    lamps = 0;
  for (const mod of KIT_MODULES.filter((m) => m.role === 'water' || (m.role === 'room' && m.style === 2))) {
    for (let level = 0; level < 3; level++) {
      const surface = renderTriangles(mod.id, level);
      function sample(x, z, dy) {
        let distance = Infinity,
          material;
        for (const face of surface) {
          const t = rayTriangle([x, 2, z], [0, dy, 0], face);
          if (t < distance) {
            distance = t;
            material = face.material;
          }
        }
        assert.ok(Number.isFinite(distance), `${mod.name} LOD${level} missing surface at ${x},${z}`);
        return { height: 2 + dy * distance, material };
      }
      if (mod.role === 'room') {
        const lamp = sample(2.173, 2.017, 1),
          floor = sample(2.173, 2.017, -1);
        assert.equal(lamp.material, 4);
        assert.ok(Math.abs(lamp.height - 3.68) <= tolerance);
        assert.equal(floor.material, 0);
        assert.ok(Math.abs(floor.height - 0.25) <= tolerance);
        lamps++;
      } else {
        const ports = [
          [2.017, 0.005],
          [3.995, 2.017],
          [2.017, 3.995],
          [0.005, 2.017],
        ];
        for (const [face, [x, z]] of ports.entries()) {
          const hit = sample(x, z, -1),
            water = Boolean(mod.water & (1 << face));
          assert.equal(hit.material, water ? 1 : 0);
          assert.ok(water ? Math.abs(hit.height - 0.29) <= tolerance : Math.abs(hit.height - 0.30) <= tolerance);
          sockets++;
        }
      }
    }
  }
  assert.ok(sockets > 0 && lamps > 0);
});

test('SDF uses signed normalized metres on the full 32³ endpoint lattice of each prototype', (t) => {
  const field = new Int8Array(bytes(read('architecture.fks')));
  assert.equal(field.length, 32 ** 3 * KIT_MODULES.length);
  const at = (id, x, y, z) => (field[id * 32 ** 3 + x + 32 * (y + 32 * z)] * 2) / 127;
  const cube = KIT_MODULES.find((m) => m.role === 'mass');
  assert.ok(cube);
  const air = KIT_MODULES.find((m) => m.role === 'air');
  assert.ok(air);
  const halfStep = 1 / 127 + 1e-6;
  for (let z = 0; z < 32; z++)
    for (let y = 0; y < 32; y++)
      for (let x = 0; x < 32; x++) {
        const inside = (-Math.min(x, y, z, 31 - x, 31 - y, 31 - z) * 4) / 31;
        assert.ok(Math.abs(at(cube.id, x, y, z) - inside) <= halfStep, `cube lattice ${x}/${y}/${z}`);
        assert.equal(at(air.id, x, y, z), 2);
      }
  let probes = 0,
    buried = 0,
    negative = 0,
    positive = 0,
    largest = 0;
  const direction = unit([0.831234, 0.410973, 0.347851]);
  function rayEvents(origin, render) {
    const events = [];
    for (const tri of render) {
      const distance = rayTriangle(origin, direction, tri);
      if (Number.isFinite(distance)) events.push({ distance, sign: Math.sign(dot(direction, tri.normal)) });
    }
    return events.sort((a, b) => a.distance - b.distance);
  }
  const winding = (events) => events.reduce((n, e) => n + e.sign, 0);
  for (const mod of KIT_MODULES.filter((m) => m.role !== 'air')) {
    const render = renderTriangles(mod.id),
      rand = randomFor(mod.id);
    let exact = 0;
    for (let i = 0; exact < 32 && i < 256; i++) {
      const xyz = Array.from({ length: 3 }, () => 1 + Math.floor(rand() * 30));
      const p = xyz.map((x) => (x * 4) / 31),
        events = rayEvents(p, render),
        depth = winding(events);
      assert.ok(depth >= 0, `${mod.name} negative winding at ${xyz}`);
      let best = Infinity,
        closest;
      for (const tri of render) {
        const d = distance2(p, tri);
        if (d < best) {
          best = d;
          closest = tri;
        }
      }
      best = Math.sqrt(best);
      const actual = at(mod.id, ...xyz);
      // The closest input surface is a lower bound for a union. Witness a
      // point in the exterior immediately beyond it to certify the exact value.
      if (depth) {
        const q = [];
        distance2(p, closest, q);
        const normal = best > 1e-7 ? unit(sub(q, p)) : unit(closest.normal);
        const outside = q.map((v, d) => v + normal[d] * 2e-7);
        if (winding(rayEvents(outside, render)) > 0) {
          // The nearest source face is buried in a second shell. The first
          // actual exit along this ray bounds the union distance from above.
          let cover = depth;
          const exit = events.find(({ sign }) => (cover -= sign) === 0);
          assert.ok(exit, `${mod.name} no exit from occupied solid at ${xyz}`);
          assert.ok(
            -actual >= Math.min(2, best) - halfStep && -actual <= Math.min(2, exit.distance) + halfStep,
            `${mod.name} buried face ${xyz}: ${actual} m outside union distance bounds`,
          );
          buried++;
          continue;
        }
      }
      const expected = (depth ? -1 : 1) * Math.min(2, best),
        err = Math.abs(actual - expected);
      assert.ok(err <= halfStep, `${mod.name} voxel ${xyz} stores ${actual} m, exact ${expected} m`);
      negative += expected < -0.03;
      positive += expected > 0.03;
      largest = Math.max(largest, err);
      exact++;
      probes++;
    }
    assert.equal(exact, 32, `${mod.name} must provide 32 independently certified distances`);
  }
  assert.ok(negative > 100 && positive > 100);
  t.diagnostic(
    `${probes} certified signed distances, ${buried} overlapping-solid bounds, 65,536 cube/air samples, largest error ${largest.toFixed(6)} m`,
  );
});

function hitsBox(origin, direction, lo, hi, far) {
  let near = 0;
  for (let d = 0; d < 3; d++) {
    if (direction[d] === 0) {
      if (origin[d] < lo[d] || origin[d] > hi[d]) return false;
      continue;
    }
    const a = (lo[d] - origin[d]) / direction[d],
      b = (hi[d] - origin[d]) / direction[d];
    near = Math.max(near, Math.min(a, b));
    far = Math.min(far, Math.max(a, b));
  }
  return near <= far + 1e-11;
}

test('BVH4 outward boxes, leaf coverage and closest hits match independent LOD0 geometry', (t) => {
  const { roots, nodes, triangles } = decodeKitBVH(bytes(file.subarray(cut + file.readUInt32LE(12))));
  assert.equal(roots.length, KIT_MODULES.length);
  assert.equal(nodes.length % 12, 0);
  assert.equal(triangles.length % 5, 0);
  const visitedNodes = new Uint8Array(nodes.length / 12),
    usedLeaves = new Uint8Array(triangles.length / 5);
  const indexFace = (t) =>
    [t.a, t.b, t.c].map((p) => p.map((x) => Math.round(x / metre)).join(',')).join('/') + `/${t.material}`;
  let hitCount = 0,
    missCount = 0,
    branch4 = 0;
  for (const mod of KIT_MODULES) {
    const root = roots[mod.id],
      render = renderTriangles(mod.id);
    if (mod.role === 'air') {
      assert.equal(root, empty);
      continue;
    }
    const faces = new Set(render.map(indexFace)),
      path = new Set();
    // Identical prototype subtrees may share storage. A back-edge on this
    // traversal path is a cycle. A duplicate leaf still fails the face set.
    function build(node, parentLo = [0, 0, 0], parentHi = [4, 4, 4]) {
      assert.ok(node < visitedNodes.length && !path.has(node), `${mod.name} invalid or cyclic BVH node ${node}`);
      const firstVisit = !visitedNodes[node];
      path.add(node);
      visitedNodes[node] = 1;
      const children = [];
      for (let j = 0; j < 4; j++) {
        const o = node * 12 + j * 3,
          a = nodes[o],
          b = nodes[o + 1],
          ref = nodes[o + 2];
        if (ref === empty) continue;
        const lo = [a & 255, (a >>> 8) & 255, (a >>> 16) & 255].map((v) => (v * 4) / 255),
          hi = [a >>> 24, b & 255, (b >>> 8) & 255].map((v) => (v * 4) / 255);
        for (let d = 0; d < 3; d++)
          assert.ok(
            lo[d] <= hi[d] && parentLo[d] <= lo[d] && hi[d] <= parentHi[d],
            `${mod.name} nested outward box`,
          );
        const child = { lo, hi };
        children.push(child);
        if (ref >>> 31) {
          const count = (ref >>> 24) & 127,
            first = ref & 0xffffff;
          assert.ok(count > 0 && first + count <= usedLeaves.length);
          child.tris = [];
          for (let k = first; k < first + count; k++) {
            usedLeaves[k] = 1;
            const value = (i) => (triangles[5 * k + (i >>> 1)] >>> (16 * (i % 2))) & maxQ;
            const vertex = (i) => [value(i), value(i + 1), value(i + 2)].map((x) => x * metre);
            const tri = triangle(vertex(0), vertex(3), vertex(6), value(9));
            assert.ok(faces.delete(indexFace(tri)), `${mod.name} wrong or duplicate triangle/material ${k}`);
            for (const p of [tri.a, tri.b, tri.c])
              for (let d = 0; d < 3; d++)
                assert.ok(
                  lo[d] - 1e-12 <= p[d] && p[d] <= hi[d] + 1e-12,
                  `${mod.name} child box clips triangle ${k}`,
                );
            child.tris.push(tri);
          }
        } else child.more = build(ref, lo, hi);
      }
      assert.ok(children.length);
      if (firstVisit && children.length === 4) branch4++;
      path.delete(node);
      return children;
    }
    const tree = build(root);
    assert.equal(faces.size, 0, `${mod.name} BVH omits render faces`);
    const rand = randomFor(mod.id);
    for (let i = 0; i < 40; i++) {
      const origin = Array.from({ length: 3 }, () => 4 * rand()),
        target = Array.from({ length: 3 }, () => 4 * rand());
      let dir = unit(sub(target, origin));
      if (i % 2 === 0) {
        const d = i % 3,
          sign = i % 4 === 0 ? 1 : -1;
        origin[d] = sign > 0 ? -0.1 : 4.1;
        dir = [0, 0, 0];
        dir[d] = sign;
      }
      const far = i % 5 === 0 ? 0.45 : 8;
      let expected = far,
        expectedMat = -1,
        best = far,
        bestMat = -1;
      for (const tri of render) {
        const d = rayTriangle(origin, dir, tri);
        if (d < expected) {
          expected = d;
          expectedMat = tri.material;
        }
      }
      function traverse(children) {
        for (const c of children) {
          if (!hitsBox(origin, dir, c.lo, c.hi, best)) continue;
          if (c.more) traverse(c.more);
          else
            for (const tri of c.tris) {
              const d = rayTriangle(origin, dir, tri);
              if (d < best) {
                best = d;
                bestMat = tri.material;
              }
            }
        }
      }
      traverse(tree);
      assert.ok(Math.abs(expected - best) <= 1e-8, `${mod.name} ray ${i} BVH ${best} vs mesh ${expected}`);
      assert.equal(bestMat, expectedMat, `${mod.name} ray ${i} material`);
      hitCount += best < far;
      missCount += best === far;
    }
  }
  assert.ok(visitedNodes.every(Boolean) && usedLeaves.every(Boolean));
  assert.ok(branch4 > 0 && hitCount > 500 && missCount > 500);
  t.diagnostic(
    `${usedLeaves.length} unique triangles, ${visitedNodes.length} reachable nodes, ${branch4} four-child nodes, ${hitCount} closest hits / ${missCount} misses`,
  );
});

test(
  'one HTTP body releases a drawable first packet before the detail bytes are available',
  { timeout: 8000 },
  async (t) => {
    assert.equal(file.readUInt32LE(0), 0x33474b46);
    assert.equal(file.readUInt32LE(4), 2);
    assert.equal(cut + file.readUInt32LE(12) + file.readUInt32LE(16), file.length);
    assert.ok(cut <= 128 * 1024 && cut < file.length / 4, `first packet ${cut} bytes of ${file.length}`);
    let source;
    const urls = [];
    t.mock.method(globalThis, 'fetch', async (url) => {
      urls.push(new URL(url));
      return new Response(
        new ReadableStream({
          start(controller) {
            source = controller;
          },
        }),
      );
    });
    const { loadKitAtlas, loadKitBVH } = await import(`../../docs/games/strata-courts/kit-assets.js?single-request-test`);
    const coarse = loadKitAtlas(true),
      second = loadKitAtlas(false), optics = loadKitBVH();
    let detailReady = false;
    second.then(
      () => {
        detailReady = true;
      },
      () => {},
    );
    // Fragment both the header and gzip member; intentionally withhold the next member.
    const fragments = [0, 1, 7, 13, 15, 16, 27, cut - 1, cut];
    for (let i = 1; i < fragments.length; i++) source.enqueue(file.subarray(fragments[i - 1], fragments[i]));
    const first = await coarse;
    assert.equal(detailReady, false);
    assert.equal(urls.length, 1);
    assert.ok(urls[0].pathname.endsWith('/assets/architecture.fkm'));
    assert.deepEqual(first.indices, preview.indices);
    assert.deepEqual(first.vertices, preview.vertices);
    for (const mod of KIT_MODULES) {
      for (let l = 0; l < 3; l++)
        assert.deepEqual(
          first.lods.subarray(12 * mod.id + 4 * l, 12 * mod.id + 4 * l + 4),
          atlas.lods.subarray(12 * mod.id + 8, 12 * mod.id + 12),
        );
      if (mod.role !== 'air') assert.ok(first.lods[12 * mod.id + 3] > 0);
    }
    for (let i = cut; i < file.length; i += 4091) source.enqueue(file.subarray(i, i + 4091));
    source.close();
    const full = await second;
    assert.equal((await optics).roots.length,KIT_MODULES.length);
    for (const key of ['indices', 'vertices', 'pageMeta', 'lods', 'moduleMasks'])
      assert.deepEqual(full[key], atlas[key]);
    assert.equal(await loadKitAtlas(true), first);
    assert.equal(await loadKitAtlas(false), full);
    assert.equal(urls.length, 1);
    t.diagnostic(
      `One geometry request, drawable packet ${cut.toLocaleString('en-US')} / ${file.length.toLocaleString('en-US')} bytes`,
    );
  },
);
