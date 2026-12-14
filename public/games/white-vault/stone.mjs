// All construction is expressed in local metres. The same operations produce
// visible surfaces, walkable solids and the boundary of the transport volume.
const { abs, min, max, sin, cos, PI } = Math;
const down = [0, -1, 0],
  up = [0, 1, 0];
const length = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const mix = (a, b, t) => a + (b - a) * t;

export function masonry(grid) {
  const solids = [],
    surfaces = [],
    caps = [];
  // Shared section vertices keep their order on either bank.
  let passage;
  function mark(cut) {
    passage = cut;
  }
  function frame(swap) {
    const point = swap ? ([x, y, z]) => [z, y, x] : (p) => p;
    function face(a, b, c, d, n, m = n, opposite) {
      if (grid?.solve)
        surfaces.push([point(a), point(b), point(c), point(d), point(n), point(m), passage, opposite?.map(point)]);
      else if (grid?.occluder) grid.occluder(point(a), point(b), point(c), point(d));
    }
    function fill(x, X, y, Y, z, Z, value = 0) {
      if (swap) grid?.fill(z, Z, y, Y, x, X, value);
      else grid?.fill(x, X, y, Y, z, Z, value);
    }
    function solid(x, X, y, Y, z, Z, r = 0) {
      solids.push(swap ? [z, Z, y, Y, x, X, r] : [x, X, y, Y, z, Z, r]);
    }
    function box(x, X, y, Y, z, Z, faces = 'lrbtfn') {
      if (x > X) [X, x] = [x, X];
      if (z > Z) [Z, z] = [z, Z];
      if (X - x < 0.0001 || Z - z < 0.0001 || Y - y < 0.0001) return;
      solid(x, X, y, Y, z, Z);
      fill(x, X, y, Y, z, Z);
      if (faces.includes('t')) face([x, Y, z], [X, Y, z], [X, Y, Z], [x, Y, Z], up);
      if (faces.includes('b')) {
        face([x, y, z], [X, y, z], [X, y, Z], [x, y, Z], down);
        if (!faces.includes('t')) cap(x, X, Y, z, Z);
      }
      if (faces.includes('l')) face([x, y, z], [x, y, Z], [x, Y, Z], [x, Y, z], [-1, 0, 0]);
      if (faces.includes('r')) face([X, y, z], [X, y, Z], [X, Y, Z], [X, Y, z], [1, 0, 0]);
      if (faces.includes('f')) face([x, y, z], [X, y, z], [X, Y, z], [x, Y, z], [0, 0, -1]);
      if (faces.includes('n')) face([x, y, Z], [X, y, Z], [X, Y, Z], [x, Y, Z], [0, 0, 1]);
    }
    function column(x, z, r, y, Y, round = true) {
      if (!round) return box(x - r, x + r, y, Y, z - r, z + r, 'lrfn');
      solid(x - r, x + r, y, Y, z - r, z + r, r);
      const slices = Math.ceil(6 * r);
      for (let i = -slices; i < slices; i++) {
        const w = r * Math.sqrt(1 - ((i + 0.5) / slices) ** 2);
        fill(x - w, x + w, y, Y, z + (i * r) / slices, z + ((i + 1) * r) / slices);
      }
      const count = 32;
      for (let i = 0; i < count; i++) {
        const a = (2 * PI * i) / count,
          b = (2 * PI * (i + 1)) / count;
        const p = (t, h) => [x + r * cos(t), h, z + r * sin(t)];
        face(p(a, y), p(b, y), p(b, Y), p(a, Y), [cos(a), 0, sin(a)], [cos(b), 0, sin(b)]);
      }
    }
    // A voussoir band between an intrados and a horizontal slab. Its two
    // spandrels can be omitted for a continuous barrel vault.
    function arch(x, r, spring, top, z, Z, ends = true, rise = r) {
      if (z > Z) [z, Z] = [Z, z];
      const count = 28;
      const normal = (t) => {
        const v = -cos(t) / r,
          w = -sin(t) / rise,
          q = Math.hypot(v, w);
        return [v / q, w / q, 0];
      };
      for (let i = 0; i < count; i++) {
        const a = PI * (1 - i / count),
          b = PI * (1 - (i + 1) / count);
        const u = x + r * cos(a),
          v = x + r * cos(b),
          h = spring + rise * sin(a),
          k = spring + rise * sin(b);
        face([u, h, z], [v, k, z], [v, k, Z], [u, h, Z], normal(a), normal(b));
        if (ends) {
          face([u, h, z], [v, k, z], [v, top, z], [u, top, z], [0, 0, -1]);
          face([u, h, Z], [v, k, Z], [v, top, Z], [u, top, Z], [0, 0, 1]);
        }
        fill(u, v, (h + k) / 2, top, z, Z);
        if (i % 2) solid(x + r * cos(a + PI / count), v, min(spring + rise * sin(a + PI / count), k), top, z, Z);
      }
    }
    // Circular drum, then a hemispherical shell truncated by a deep oculus.
    function dome(y, r, eye) {
      const rings = 14,
        sides = 72,
        limit = Math.acos(eye / r);
      for (let i = 0; i < sides; i++) {
        const a = (2 * PI * i) / sides,
          b = (2 * PI * (i + 1)) / sides;
        const p = (t, rad, h) => [rad * cos(t), h, rad * sin(t)];
        const corner = (t) => p(t, r / max(abs(cos(t)), abs(sin(t))), y);
        face(p(a, r, y), p(b, r, y), corner(b), corner(a), down);
        for (let j = 0; j < rings; j++) {
          const t = (j * limit) / rings,
            s = ((j + 1) * limit) / rings;
          const v = (q, t) => p(q, r * cos(t), y + r * sin(t));
          const n = (q, t) => p(q, -cos(t), -sin(t));
          face(v(a, t), v(a, s), v(b, s), v(b, t), n(a, t), n(a, s), [n(b, t), n(b, s)]);
        }
        const h = y + r * sin(limit);
        face(p(a, eye, h), p(b, eye, h), p(b, eye, h + 0.9), p(a, eye, h + 0.9), p(a, -1, 0), p(b, -1, 0));
      }
      for (let x = -r; x < r; x += 0.5)
        for (let z = -r; z < r; z += 0.5) {
          const d = (x + 0.25) ** 2 + (z + 0.25) ** 2;
          if (d > eye * eye) fill(x, x + 0.5, y + Math.sqrt(max(0, r * r - d)), 34, z, z + 0.5);
        }
    }
    // Closed backs of the vaults are visible to the sun but never the eye.
    function cap(x, X, y, z, Z) {
      const points = [point([x, y, z]), point([X, y, z]), point([X, y, Z]), point([x, y, Z])];
      if (grid?.occluder) grid.occluder(...points);
      else caps.push(points);
    }
    function parapet(x, X, z, Z, y, Y, base, endBase = base) {
      const dx = X - x,
        dy = Y - y,
        len = Math.hypot(dx, dy);
      const normal = [(-dy * Math.sign(dx)) / len, Math.abs(dx) / len, 0];
      face([x, y, z], [X, Y, z], [X, Y, Z], [x, y, Z], normal);
      const sign = Math.sign(Z - z);
      for (const edge of [z, Z]) {
        face([x, y, edge], [X, Y, edge], [X, endBase, edge], [x, base, edge], [0, 0, edge === z ? -sign : sign]);
      }
      face([x, base, z], [x, base, Z], [x, y, Z], [x, y, z], [-Math.sign(dx), 0, 0]);
      face([X, endBase, z], [X, endBase, Z], [X, Y, Z], [X, Y, z], [Math.sign(dx), 0, 0]);
      stair(x, X, z, Z, y, Y, base, '', endBase);
    }
    function stair(x, X, z, Z, y, Y, base, faces = 'tlrfn', endBase = base) {
      const steps = Math.ceil(abs(Y - y) / 0.18);
      for (let i = 0; i < steps; i++) {
        const h = mix(y, Y, (i + 1) / steps);
        box(mix(x, X, i / steps), mix(x, X, (i + 1) / steps), mix(base, endBase, i / steps), h, z, Z, faces);
      }
    }
    return { face, solid, fill, box, arch, dome, column, stair, parapet, cap };
  }
  function mesh() {
    const sample = grid.solve();
    let total = 0,
      triangles = 0;
    for (const s of surfaces) {
      const [a, b, c, d] = s;
      const m = Math.max(1, Math.ceil(max(length(a, b), length(d, c)) / 0.56 - 1e-8));
      const n = Math.max(1, Math.ceil(max(length(a, d), length(b, c)) / 0.56 - 1e-8));
      total += (m + 1) * (n + 1);
      triangles += m * n * 2;
      s.push(m, n);
    }
    const verts = new Float32Array(7 * (total + 4 * caps.length)),
      idx = new Uint32Array(3 * triangles + 6 * caps.length);
    let v = 0,
      k = 0;
    for (const [a, b, c, d, n1, n2, cut, opposite, m, n] of surfaces) {
      for (let i = 0; i <= m; i++) {
        const t = i / m,
          nx = mix(n1[0], n2[0], t),
          ny = mix(n1[1], n2[1], t),
          nz = mix(n1[2], n2[2], t);
        const x = mix(a[0], b[0], t),
          y = mix(a[1], b[1], t),
          z = mix(a[2], b[2], t);
        const X = mix(d[0], c[0], t),
          Y = mix(d[1], c[1], t),
          Z = mix(d[2], c[2], t);
        for (let j = 0; j <= n; j++) {
          const f = j / n,
            px = mix(x, X, f),
            py = mix(y, Y, f),
            pz = mix(z, Z, f);
          if (i && j) {
            const q = v / 7;
            idx[k++] = q;
            idx[k++] = q - 1;
            idx[k++] = q - n - 2;
            idx[k++] = q;
            idx[k++] = q - n - 2;
            idx[k++] = q - n - 1;
          }
          verts[v++] = px;
          verts[v++] = py;
          verts[v++] = pz;
          // On the dome both longitude and latitude vary across a quad.
          // Share the analytic normal, not a sector average, across meridians.
          const normal = (k, value) => (opposite ? mix(value, mix(opposite[0][k], opposite[1][k], t), f) : value);
          const xN = normal(0, nx),
            yN = normal(1, ny),
            zN = normal(2, nz);
          verts[v++] = xN;
          verts[v++] = yN;
          verts[v++] = zN;
          if (cut && cut.dx * px + cut.dz * pz === 32) (cut.seam ??= []).push(v);
          verts[v++] = sample(px, py, pz, xN, yN, zN);
        }
      }
    }
    for (const corners of caps) {
      const q = v / 7;
      idx.set([q, q + 1, q + 2, q, q + 2, q + 3], k);
      k += 6;
      for (const p of corners) {
        verts.set(p, v);
        v += 7;
      }
    }
    return { verts, idx, visible: triangles * 3 };
  }
  function boundaries() {
    // Lighting tessellation doesn't change the planes of the stone. Use the
    // original quads for acoustics, including curved intrados and dome rings.
    const triangles = [];
    for (const [a, b, c, d] of surfaces) triangles.push(...a, ...b, ...c, ...a, ...c, ...d);
    return triangles;
  }
  return { solids, mesh, mark, boundaries, caps, along: frame(false), across: frame(true) };
}
