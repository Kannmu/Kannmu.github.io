// A block is the intersection of its bounds with a circular shaft, or the
// difference of those bounds and one or two quadrics. Coordinates in metres.
export const BOX = 0,
  COLUMN = 1,
  ARCH_Z = 2,
  ARCH_X = 3,
  EYE = 4,
  DOME = 5,
  GROIN = 6,
  POOL = 7,
  SLOPE = 8;
// For a sloped coping, r and hole hold signed rise/run along x and z.
// The cutting plane goes through the high corner of the bounding box.
function top(b, x, z, radius) {
  if (b[3] !== SLOPE) return b[5];
  return (
    b[5] -
    Math.abs(b[7]) * Math.max(0, (b[7] > 0 ? b[4] - x : x - b[0]) - radius) -
    Math.abs(b[11]) * Math.max(0, (b[11] > 0 ? b[6] - z : z - b[2]) - radius)
  );
}
export const PITCH = 4.8,
  NX = 60,
  NY = 10,
  BASE = -2 * PITCH;
const count = NX * NX * NY;
const clamp = (x, n) => Math.max(0, Math.min(n - 1, x));
const cell = (x) => Math.floor(x / PITCH) + NX / 2;
const layer = (y) => Math.floor((y - BASE) / PITCH);
const index = (x, y, z) => x + NX * (z + NX * y);
const epsilon = 0.0001;

// One list per bin. Exact rays only need the inner prefix, the extended
// neighbourhood is for foot discs, solar cones and finite face exchange.
export function field(ox, oz) {
  const bins = Array.from({ length: count }, () => []),
    blocks = [],
    pools = [];
  function add(x, y, z, X, Y, Z, kind = BOX, r = 0, hole = 0, bevel = 0) {
    x -= ox;
    X -= ox;
    z -= oz;
    Z -= oz;
    const a = cell(x - 1.22),
      b = cell(X + 1.22),
      c = cell(z - 1.22),
      d = cell(Z + 1.22);
    if (a >= NX || c >= NX || b < 0 || d < 0) return;
    if (!(X > x && Y > y && Z > z)) throw Error(`Inverted solid: ${[x, y, z, X, Y, Z, kind]}`);
    const id = blocks.length;
    // A groin can join barrels of different spans. The two radii belong
    // to the XY and YZ cuts respectively. Both spring from lo.y.
    if (kind === GROIN && !hole) hole = r;
    const block = [x, y, z, kind, X, Y, Z, r, (X + x) / 2, y, (Z + z) / 2, hole, bevel, 0, 0, 0];
    blocks.push(block);
    if (kind === POOL) pools.push(block);
    const x0 = cell(x - epsilon), x1 = cell(X + epsilon),
      z0 = cell(z - epsilon), z1 = cell(Z + epsilon),
      y0 = layer(y - epsilon), y1 = layer(Y + epsilon);
    for (let j = clamp(layer(y - 1.22), NY); j <= clamp(layer(Y + 1.22), NY); j++)
      for (let k = clamp(c, NX); k <= clamp(d, NX); k++)
        for (let i = clamp(a, NX); i <= clamp(b, NX); i++) {
          const near = i >= x0 && i <= x1 && k >= z0 && k <= z1 && j >= y0 && j <= y1;
          bins[index(i, j, k)].push(near ? id : ~id);
        }
  }
  function finish() {
    let offset = count * 2 + 1;
    const refs = new Uint32Array(offset + bins.reduce((sum, b) => sum + b.length, 0));
    bins.forEach((bin, i) => {
      refs[i] = offset;
      let outer = offset + bin.length;
      for (const id of bin) {
        if (id < 0) refs[--outer] = ~id;
        else refs[offset++] = id;
      }
      refs[count + 1 + i] = offset;
      offset = refs[i] + bin.length;
    });
    refs[count] = offset;
    const packed = new Float32Array(blocks.length * 16);
    blocks.forEach((b, i) => packed.set(b, i * 16));
    return { ox, oz, blocks, refs, pools, packed };
  }
  return { add, finish };
}

// Vertical section of the exact same CSG. With radius > 0 take the union of
// sections swept by a foot disc. In particular the stair treads aren't ramps.
function section(b, x, z, radius) {
  const dx = Math.max(0, b[0] - x, x - b[4]),
    dz = Math.max(0, b[2] - z, z - b[6]);
  if (dx * dx + dz * dz > radius * radius) return Infinity;
  const u = Math.abs(x - b[8]),
    v = Math.abs(z - b[10]),
    r = b[7];
  const radial = Math.hypot(u, v);
  switch (b[3]) {
    case COLUMN:
      return radial <= r + radius ? b[1] : Infinity;
    case ARCH_Z:
      return b[1] + Math.sqrt(Math.max(0, r * r - (u + radius) ** 2));
    case ARCH_X:
      return b[1] + Math.sqrt(Math.max(0, r * r - (v + radius) ** 2));
    case GROIN:
      return b[1] + Math.sqrt(Math.max(0, r * r - (u + radius) ** 2, b[11] ** 2 - (v + radius) ** 2));
    case EYE:
      return radial + radius <= r ? Infinity : b[1];
    case DOME:
      return radial + radius <= b[11] ? Infinity : b[1] + Math.sqrt(Math.max(0, r * r - (radial + radius) ** 2));
    default:
      return b[1];
  }
}

export function support(f, x, y, z, radius = 0.22) {
  x -= f.ox;
  z -= f.oz;
  let floor = -Infinity,
    ceiling = Infinity;
  const ix = cell(x),
    iz = cell(z),
    iy = layer(y);
  if (ix < 0 || iz < 0 || ix >= NX || iz >= NX) return null;
  for (let l = Math.max(0, iy - 1); l <= Math.min(NY - 1, iy + 1); l++) {
    const j = index(ix, l, iz);
    for (let k = f.refs[j]; k < f.refs[j + 1]; k++) {
      const b = f.blocks[f.refs[k]];
      if (b[3] === POOL || b[5] <= floor) continue;
      const bottom = section(b, x, z, radius);
      const high = top(b, x, z, radius);
      if (bottom >= high) continue;
      if (high <= y + 0.205) floor = high;
      else ceiling = Math.min(ceiling, bottom);
    }
  }
  return floor >= y - 0.38 && floor + 1.78 < ceiling ? floor : null;
}

// Test a proposed sound source itself. An entry-only ray fired from inside
// a pillar would otherwise see the pool even though the source is buried.
export function inStone(f, [x, y, z]) {
  x -= f.ox;
  z -= f.oz;
  const i = cell(x),
    j = layer(y),
    k = cell(z);
  if (i < 0 || i >= NX || j < 0 || j >= NY || k < 0 || k >= NX) return false;
  const bin = index(i, j, k);
  for (let n = f.refs[bin]; n < f.refs[bin + 1]; n++) {
    const b = f.blocks[f.refs[n]];
    if (b[3] !== POOL && y <= top(b, x, z, 0) && y >= section(b, x, z, 0)) return true;
  }
  return false;
}

export function depth(f, x, y, z) {
  x -= f.ox;
  z -= f.oz;
  for (const p of f.pools) {
    if (x >= p[0] && x <= p[4] && z >= p[2] && z <= p[6] && y < p[5] && y >= p[1] - 0.01) return p[5] - y;
  }
  return 0;
}

// Interval intersection used for sound paths. The eye and light kernels use
// the same slab interval, then advance its entry past each negative quadric.
function intersect(b, o, d, limit, water) {
  let t = -Infinity,
    far = limit,
    axis = 0;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-9) {
      if (o[i] < b[i] || o[i] > b[i + 4]) return null;
      continue;
    }
    const a = (b[i] - o[i]) / d[i],
      c = (b[i + 4] - o[i]) / d[i];
    if (Math.min(a, c) > t) {
      t = Math.min(a, c);
      axis = i;
    }
    far = Math.min(far, Math.max(a, c));
    if (far < Math.max(t, epsilon)) return null;
  }
  const kind = b[3];
  let curve = -1;
  if (kind === POOL && (!water || axis !== 1 || d[1] >= 0)) return null;
  if (kind === SLOPE) {
    const n = [-b[7], 1, -b[11]];
    const h = o[1] - b[5] + n[0] * (o[0] - (b[7] > 0 ? b[4] : b[0])) + n[2] * (o[2] - (b[11] > 0 ? b[6] : b[2]));
    const v = d[1] + n[0] * d[0] + n[2] * d[2];
    if (h + t * v > 0) {
      if (v >= 0) return null;
      t = -h / v;
      if (t < epsilon || t > far || t >= limit) return null;
      const r = Math.hypot(...n);
      return { t, n: n.map((x) => x / r), kind };
    }
  } else if (kind !== BOX && kind !== POOL) {
    const column = kind === COLUMN;
    if (!column) t = Math.max(0, t);
    // Two overlapping holes can cover one another's entry point.
    const cuts =
      kind === DOME ? [3, 1, 3] : kind === GROIN ? [2, 0, 2] : [kind === ARCH_Z ? 2 : kind === ARCH_X ? 0 : 1];
    for (const skip of cuts) {
      const second = (kind === DOME && skip === 1) || (kind === GROIN && skip === 0);
      let a = 0,
        h = 0,
        k = -((second ? b[11] : b[7]) ** 2);
      for (let i = 0; i < 3; i++)
        if (i !== skip) {
          const p = o[i] - b[8 + i];
          a += d[i] * d[i];
          h += p * d[i];
          k += p * p;
        }
      const disc = h * h - a * k;
      if (a < 1e-12 || disc < 0) {
        if (column ? k > 0 : a < 1e-12 && k < 0) return null;
        continue;
      }
      const near = (-h - Math.sqrt(disc)) / a,
        end = (-h + Math.sqrt(disc)) / a;
      if (column) {
        if (near > t) {
          t = near;
          curve = skip;
        }
        far = Math.min(far, end);
      } else if (near <= t + 1e-6 && t < end) {
        t = end;
        curve = skip;
      }
      if (t > far) return null;
    }
  }
  if (t < epsilon || t >= limit) return null;
  const n = [0, 0, 0];
  if (curve === -1) n[axis] = -Math.sign(d[axis]);
  else {
    for (let i = 0; i < 3; i++) if (i !== curve) n[i] = o[i] + d[i] * t - b[8 + i];
    const s = (kind === COLUMN ? 1 : -1) / Math.hypot(...n);
    for (let i = 0; i < 3; i++) n[i] *= s;
  }
  return { t, n, kind };
}

export function trace(f, origin, d, limit = 80, water = true) {
  const o = [origin[0] - f.ox, origin[1], origin[2] - f.oz];
  const i = [cell(o[0]), layer(o[1]), cell(o[2])];
  const edge = [(i[0] - NX / 2) * PITCH, i[1] * PITCH + BASE, (i[2] - NX / 2) * PITCH];
  const next = d.map((v, j) => (v ? (edge[j] + (v > 0 ? PITCH : 0) - o[j]) / v : Infinity));
  let best = null;
  while (i[0] >= 0 && i[0] < NX && i[1] >= 0 && i[1] < NY && i[2] >= 0 && i[2] < NX) {
    const bin = index(...i);
    for (let k = f.refs[bin]; k < f.refs[count + 1 + bin]; k++) {
      const hit = intersect(f.blocks[f.refs[k]], o, d, limit, water);
      if (hit) {
        best = hit;
        limit = hit.t;
      }
    }
    const j = next.indexOf(Math.min(...next));
    if (next[j] >= limit) break;
    i[j] += Math.sign(d[j]);
    next[j] += PITCH / Math.abs(d[j]);
  }
  return best;
}
