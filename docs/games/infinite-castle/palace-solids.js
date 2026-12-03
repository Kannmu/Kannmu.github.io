import { SIZE, TILE } from './legacy/grid.js';
import { transformFixtureFrame } from './shoji.js';

// Triangles use local metres, like the walker's box list. Both arrays stay in
// the worker packet, not in the GPU buffers. CSR entries are float offsets.
export function* packFlightFaces(mesh) {
  const flightFaces = Float32Array.from(mesh.flightFaces);
  const buckets = Array.from({ length: SIZE * SIZE }, () => []);
  const bin = x => Math.max(0, Math.min(SIZE - 1, Math.floor(x / TILE)));
  for (let i = 0; i < flightFaces.length; i += 9) {
    const f = flightFaces;
    const x0 = bin(Math.min(f[i], f[i + 3], f[i + 6])),
      x1 = bin(Math.max(f[i], f[i + 3], f[i + 6]));
    const z0 = bin(Math.min(f[i + 2], f[i + 5], f[i + 8])),
      z1 = bin(Math.max(f[i + 2], f[i + 5], f[i + 8]));
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) buckets[z * SIZE + x].push(i);
    if (i % (9 * 512) === 0) yield;
  }
  const flightBins = new Uint32Array(1 + buckets.length + buckets.reduce((n, b) => n + b.length, 0));
  let end = buckets.length + 1;
  for (const [i, bucket] of buckets.entries()) {
    flightBins[i] = end;
    flightBins.set(bucket, end);
    end += bucket.length;
  }
  flightBins[buckets.length] = end;
  const flightSkip = new Uint32Array(Math.ceil(mesh.boxes.length / 6 / 32));
  for (const i of mesh.walkOnly) flightSkip[i >>> 5] |= 1 << (i & 31);
  return { flightFaces, flightBins, flightSkip };
}

const normals = [
  [0, 0, -1],
  [1, 0, 0],
  [0, 0, 1],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
];
const bounds = (a, b) => [
  Math.min(a[0], b[0]),
  Math.min(a[1], b[1]),
  Math.min(a[2], b[2]),
  Math.max(a[0], b[0]),
  Math.max(a[1], b[1]),
  Math.max(a[2], b[2]),
];

// These are rigid signed axis permutations. Positions, winding, analytic
// lathe normals, colliders and lamps must all follow the same local frame.
export function rigidWriter(mesh, center, rotate, reflected = false, mounted = false) {
  const point = p => rotate([p[0] - center[0], p[1] - center[1], p[2] - center[2]]).map((v, i) => v + center[i]);
  const bits = normals.map(n => {
    const d = rotate(n);
    return 1 << normals.findIndex(a => a.every((v, i) => v === d[i]));
  });
  return {
    detail: mesh.detail,
    ornate: mesh.ornate,
    inverted: reflected !== Boolean(mesh.inverted),
    get vertices() {
      return mesh.vertices;
    },
    get ambientBase() {
      return mesh.ambientBase;
    },
    vertexTones(start, material, tones) {
      mesh.vertexTones(start, material, reflected ? [...tones].reverse() : tones);
    },
    tag(...args) {
      mesh.tag(...args);
    },
    block(x, y, z, X, Y, Z, m, s, mask = 63) {
      let transformed = 0;
      for (let d = 0; d < 6; d++) if (mask & (1 << d)) transformed |= bits[d];
      mesh.block(...bounds(point([x, y, z]), point([X, Y, Z])), m, s, transformed);
    },
    face(ps, out, strip = false, ambient, triangles, shading) {
      let verts = ps.map(point),
        ns = shading?.map(n => n && rotate(n));
      if (reflected) {
        if (triangles) {
          triangles = Array.from(triangles);
          for (let i = 0; i < triangles.length; i += 3)
            [triangles[i + 1], triangles[i + 2]] = [triangles[i + 2], triangles[i + 1]];
        } else {
          verts.reverse();
          ns?.reverse();
        }
      }
      mesh.face(verts, out && rotate(out), strip, ambient, triangles, ns);
    },
    quad(ps, m, s, n, indices) {
      const i = mesh.vertices;
      this.face(ps, n, false, mesh.ambientBase, indices);
      mesh.tag(i, m, s);
    },
    bridgeFloor() {},
    orientedBox(center, axes, material, shade, contact) {
      const basis = axes.map(rotate);
      if (reflected) basis[2] = basis[2].map(v => -v);
      mesh.orientedBox(point(center), basis, material, shade, contact);
    },
    macroBox(x,y,z,X,Y,Z) { mesh.macroBox(...bounds(point([x,y,z]),point([X,Y,Z]))); },
    macroSkin(ps) { mesh.macroSkin(ps.map(point)); },
    claimPost(p) { return mesh.claimPost(point(p)); },
    skin(ps) {
      const p=ps.map(point); mesh.skin(p);
      // The world-up walker can alight on horizontal faces of a wall mount;
      // its original local walk plane is now vertical and must not survive.
      if(mounted && p.every(v=>Math.abs(v[1]-p[0][1])<.001)) mesh.roofFooting([[p,[0,1,0]]]);
    },
    roofFooting(surfaces) {
      mesh.roofFooting(surfaces.map(([ps, n]) => [ps.map(point), rotate(n)]));
    },
    obstruction(x, y, z, X, Y, Z, walkOnly = false) {
      const b=bounds(point([x,y,z]),point([X,Y,Z]));
      mesh.obstruction(...b,walkOnly);
      if(mounted&&!walkOnly) mesh.floor(b[0],b[2],b[3],b[5],b[4]);
    },
    // The local deck of a mirror is a ceiling; never register a walkable floor there.
    floor() {},
    lamps: {
      push(x, y, z, size) {
        mesh.lamps.push(...point([x, y, z]), size);
      },
    },
    fixtures: {
      push(x, y, z, kind, dir) {
        mesh.fixtures.push(...point([x, y, z]), kind, transformFixtureFrame(dir,rotate));
      },
    },
  };
}

export const mountRotation = [
  ([x, y, z]) => [x, z, -y],
  ([x, y, z]) => [y, -x, z],
  ([x, y, z]) => [x, -z, y],
  ([x, y, z]) => [-y, x, z],
  p => p,
  ([x, y, z]) => [x, -y, -z],
];
export const reflectedMesh = (mesh, y) => rigidWriter(mesh, [0, y, 0], ([x, h, z]) => [x, -h, z], true);

// Walking's existing floor format supports one ramp axis per rectangle. Sample
// the actual roof triangles and fit the dominant slope on each short strip;
// flying instead queries the original triangles, including curled corners.
export function roofFooting(mesh, surfaces) {
  if (!mesh.detail || !surfaces.length) return;
  const tris = [],
    points = [];
  for (const [poly, out] of surfaces) {
    if (out[1] < 0.1) continue;
    for (let i = 1; i < poly.length - 1; i++) {
      const a = poly[0],
        b = poly[i],
        c = poly[i + 1];
      const ux = b[0] - a[0],
        uz = b[2] - a[2],
        vx = c[0] - a[0],
        vz = c[2] - a[2],
        det = ux * vz - uz * vx;
      if (Math.abs(det) < 0.00001) continue;
      const dyu = b[1] - a[1],
        dyv = c[1] - a[1];
      tris.push({ a, ux, uz, vx, vz, det, gx: (dyu * vz - dyv * uz) / det, gz: (ux * dyv - vx * dyu) / det });
      points.push(a, b, c);
    }
  }
  if (!tris.length) return;
  const xs = points.map(p => p[0]),
    zs = points.map(p => p[2]);
  const x0 = Math.min(...xs),
    z0 = Math.min(...zs),
    x1 = Math.max(...xs),
    z1 = Math.max(...zs);
  const nx = Math.ceil((x1 - x0) / 0.68),
    nz = Math.ceil((z1 - z0) / 0.68),
    w = (x1 - x0) / nx,
    d = (z1 - z0) / nz;
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < nz; j++) {
      const x = x0 + (i + 0.5) * w,
        z = z0 + (j + 0.5) * d;
      for (const { a, ux, uz, vx, vz, det, gx, gz } of tris) {
        const dx = x - a[0],
          dz = z - a[2],
          u = (dx * vz - dz * vx) / det,
          v = (ux * dz - uz * dx) / det;
        if (u < -0.00001 || v < -0.00001 || u + v > 1.00001) continue;
        const h = a[1] + gx * dx + gz * dz,
          alongX = Math.abs(gx) > Math.abs(gz),
          dh = alongX ? gx * w * 0.5 : gz * d * 0.5;
        mesh.floor(x - w * 0.5, z - d * 0.5, x + w * 0.5, z + d * 0.5, h - dh, h + dh, alongX ? 1 : 2);
        break;
      }
    }
}

export function structuralTimber(mesh, from, to, width, material, shade) {
  // Moments and gravity are resolved in the planner: these are the two
  // actual bearing points, including a diagonal brace or hanging tie.
  const axis = to.map((v, i) => v - from[i]);
  const length = Math.hypot(...axis);
  if (length < 0.01) return;
  const [x, y, z] = axis.map(v => v / length),
    h = Math.hypot(x, z);
  const a = h > 1e-5 ? [-z / h, 0, x / h] : [1, 0, 0];
  const b = [y * a[2] - z * a[1], z * a[0] - x * a[2], x * a[1] - y * a[0]];
  const rim = p =>
    [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(([u, v]) => p.map((w, i) => w + width * (a[i] * u + b[i] * v)));
  const start = rim(from),
    end = rim(to);
  const face = (ps, n) => {
    mesh.quad(ps, material, shade, n);
    mesh.skin(ps);
  };
  face(
    start,
    axis.map(v => -v),
  );
  face(end, axis);
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) & 3;
    face([start[i], start[j], end[j], end[i]]);
  }
  // The walker uses short boxes along the timber, never the bounding prism of
  // the whole diagonal. Flying uses its six actual faces instead.
  const pieces = Math.max(1, Math.ceil(Math.hypot(axis[0], axis[2]) / 0.4));
  for (let j = 0; j < pieces; j++) {
    const lo = from.map((v, i) => v + (axis[i] * j) / pieces),
      hi = from.map((v, i) => v + (axis[i] * (j + 1)) / pieces);
    const box = bounds(lo, hi);
    mesh.obstruction(...box.map((v, i) => v + (i < 3 ? -1 : 1) * width *
      (Math.abs(a[i % 3]) + Math.abs(b[i % 3]))), true);
  }
}

// Vertical end cuts and constant height (not a square prism tilted around
// its centre): both ends seat exactly against the newel at the tread datum.
export function trimmedHandrail(mesh, from, to, left, right, radius, depth, material, shade) {
  const dx=to[0]-from[0], dz=to[2]-from[2], run=Math.hypot(dx,dz);
  if(run<=left+right+.001) return;
  const nx=-dz/run, nz=dx/run;
  const corners=s=>{
    const t=s/run, x=from[0]+t*dx,y=from[1]+t*(to[1]-from[1]),z=from[2]+t*dz;
    return [[-radius,-depth],[radius,-depth],[radius,0],[-radius,0]].map(([u,h])=>[x+nx*u,y+h,z+nz*u]);
  };
  const a=corners(left), b=corners(run-right);
  const face=(ps,n)=>{mesh.quad(ps,material,shade,n);mesh.skin(ps);};
  face(a,[-dx,0,-dz]); face(b,[dx,0,dz]);
  const normals=[[0,-1,0],[nx,0,nz],[0,1,0],[-nx,0,-nz]];
  for(let i=0;i<4;i++){const j=(i+1)&3;face([a[i],a[j],b[j],b[i]],normals[i]);}
}
