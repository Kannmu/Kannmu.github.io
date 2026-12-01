const TAU = Math.PI * 2;
const ALL_FACES = 63;
export const SIDE_FACES = 15;
export const TOP = 16;
export const BOTTOM = 32;
// Tiles, levels and band offsets all fall on the same 4 mm lattice.
export const POSITION_SCALE = 250;
const POSITION_MIN = -32768, POSITION_MAX = 32767;

function grow(array, length) {
  if (length <= array.length) return array;
  const result = new array.constructor(Math.max(length, Math.ceil(array.length * 1.5)));
  result.set(array);
  return result;
}

// Indexed per face for sharp edges; every chunk owns transferable buffers.
export class MeshWriter {
  constructor(detail, collision, cellCount, packed = false) {
    const capacity = Math.max(128, cellCount * (detail ? 460 : 120));
    this.packed = packed;
    this.positions = packed ? new Int16Array(capacity * 3) : new Float32Array(capacity * 3);
    this.normals = new Int8Array(capacity * 3);
    this.tints = new Uint8Array(capacity * 3);
    this.surfaces = new Uint8Array(capacity);
    this.indices = new Uint32Array(capacity * 2);
    this.vertices = 0;
    this.elements = 0;
    this.detail = detail;
    this.collision = collision;
    this.boxes = [];
    this.floors = [];
    this.lamps = [];
  }

  face(points, surface, color, outward, strip = false) {
    const [a, b, c] = points;
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const length = Math.hypot(nx, ny, nz);
    if (length < 1e-9) return;
    const reverse = outward && nx * outward[0] + ny * outward[1] + nz * outward[2] < 0;
    const scale = (reverse ? -127 : 127) / length;
    const normalX = Math.round(nx * scale), normalY = Math.round(ny * scale), normalZ = Math.round(nz * scale);
    const start = this.vertices, end = start + points.length;
    this.positions = grow(this.positions, end * 3);
    this.normals = grow(this.normals, end * 3);
    this.tints = grow(this.tints, end * 3);
    this.surfaces = grow(this.surfaces, end);
    this.indices = grow(this.indices, this.elements + (points.length - 2) * 3);
    for (let i = 0; i < points.length; i++) {
      const j = (start + i) * 3;
      let [x, y, z] = points[i];
      if (this.packed) {
        x = Math.round(x * POSITION_SCALE);
        y = Math.round(y * POSITION_SCALE);
        z = Math.round(z * POSITION_SCALE);
        if (!(x >= POSITION_MIN && x <= POSITION_MAX && y >= POSITION_MIN && y <= POSITION_MAX &&
            z >= POSITION_MIN && z <= POSITION_MAX)) throw new RangeError('Strata mesh: position outside packed range');
      }
      this.positions[j] = x;
      this.positions[j + 1] = y;
      this.positions[j + 2] = z;
      this.normals[j] = normalX;
      this.normals[j + 1] = normalY;
      this.normals[j + 2] = normalZ;
      this.tints[j] = color[0];
      this.tints[j + 1] = color[1];
      this.tints[j + 2] = color[2];
      this.surfaces[start + i] = surface;
    }
    for (let i = 0; i < points.length - 2; i++) {
      const a = strip ? i : 0, b = strip ? i + (i % 2 ? 2 : 1) : i + 1, c = strip ? i + (i % 2 ? 1 : 2) : i + 2;
      this.indices[this.elements++] = start + a;
      this.indices[this.elements++] = start + (reverse ? c : b);
      this.indices[this.elements++] = start + (reverse ? b : c);
    }
    this.vertices = end;
  }

  box(x0, y0, z0, x1, y1, z1, surface, color, mask = ALL_FACES, top = null) {
    if (x1 - x0 < 1e-7 || y1 - y0 < 1e-7 || z1 - z0 < 1e-7) return;
    const a = [x0, y0, z0], b = [x1, y0, z0], c = [x1, y0, z1], d = [x0, y0, z1];
    const e = [x0, y1, z0], f = [x1, y1, z0], g = [x1, y1, z1], h = [x0, y1, z1];
    if (mask & 1) this.face([b, a, e, f], surface, color);
    if (mask & 2) this.face([c, b, f, g], surface, color);
    if (mask & 4) this.face([d, c, g, h], surface, color);
    if (mask & 8) this.face([a, d, h, e], surface, color);
    if (mask & TOP) this.face([h, g, f, e], top?.[0] ?? surface, top?.[1] ?? color);
    if (mask & BOTTOM) this.face([a, b, c, d], surface, color);
  }

  obstruction(x0, y0, z0, x1, y1, z1) {
    if (this.collision) this.boxes.push(x0, y0, z0, x1, y1, z1);
  }

  floor(x0, z0, x1, z1, y0, y1 = y0, dir = 0) {
    if (this.collision) this.floors.push(x0, z0, x1, z1, y0, y1, dir);
  }

  finish() {
    const steps = this.finishSteps();
    for (let step = steps.next(); ; step = steps.next()) if (step.done) return step.value;
  }

  *finishSteps() {
    const bounds = new Float32Array([Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]);
    const result = {
      position: new this.positions.constructor(this.vertices * 3),
      normal: new Int8Array(this.vertices * 3),
      tint: new Uint8Array(this.vertices * 3),
      surface: new Uint8Array(this.vertices),
      index: this.vertices <= 65536 ? new Uint16Array(this.elements) : new Uint32Array(this.elements),
      boxes: new Float32Array(this.boxes),
      floors: new Float32Array(this.floors),
      lamps: new Float32Array(this.lamps),
      bounds,
    };
    const batch = 8192;
    for (let i = 0; i < this.vertices; i += batch) {
      const end = Math.min(this.vertices, i + batch);
      result.position.set(this.positions.subarray(i * 3, end * 3), i * 3);
      result.normal.set(this.normals.subarray(i * 3, end * 3), i * 3);
      result.tint.set(this.tints.subarray(i * 3, end * 3), i * 3);
      result.surface.set(this.surfaces.subarray(i, end), i);
      for (let n = i * 3; n < end * 3; n += 3) for (let j = 0; j < 3; j++) {
        const v = result.position[n + j];
        if (v < bounds[j]) bounds[j] = v;
        if (v > bounds[j + 3]) bounds[j + 3] = v;
      }
      if (end < this.vertices) yield;
    }
    for (let i = 0; i < this.elements; i += batch * 3) {
      result.index.set(this.indices.subarray(i, Math.min(this.elements, i + batch * 3)), i);
      if (i + batch * 3 < this.elements) yield;
    }
    if (!this.vertices) bounds.fill(0);
    else if (this.packed) for (let i = 0; i < bounds.length; i++) bounds[i] /= POSITION_SCALE;
    return result;
  }
}

export function bounds(a, b) {
  return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.min(a[2], b[2]),
    Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.max(a[2], b[2])];
}

// CCW profile in (u, height), extruded along the frame's local depth.
export function extrude(mesh, frame, profile, v0, v1, surface, color, caps = 3, skipEdges = 0) {
  const front = profile.map(([u, y]) => frame(u, y, v0));
  const back = profile.map(([u, y]) => frame(u, y, v1));
  const p = frame(0, 0, -1), q = frame(0, 0, 0);
  const outward = [p[0] - q[0], 0, p[2] - q[2]];
  if (caps & 1) mesh.face(front, surface, color, outward);
  if (caps & 2) mesh.face(back, surface, color, [-outward[0], 0, -outward[2]]);
  for (let i = 0; i < front.length; i++) {
    if (skipEdges & (1 << i)) continue;
    const j = (i + 1) % front.length;
    mesh.face([front[i], front[j], back[j], back[i]], surface, color);
  }
}

const circles = new Map();
function circle(sides) {
  if (!circles.has(sides)) circles.set(sides, Array.from({ length: sides }, (_, i) => {
    const a = (i + .5) * TAU / sides;
    return [Math.cos(a), Math.sin(a)];
  }));
  return circles.get(sides);
}

// Profile entries are radius and absolute height; repeated heights make crisp moulding breaks.
export function lathe(mesh, x, z, profile, sides, surface, color, { caps = 0, sideColor } = {}) {
  const ring = circle(sides);
  const levels = profile.map(([radius, y]) => radius === 0 ? null : ring.map(([u, v]) => [x + radius * u, y, z + radius * v]));
  for (let j = 0; j < levels.length - 1; j++) {
    const lower = levels[j], upper = levels[j + 1];
    if (!lower && !upper) continue;
    for (let i = 0; i < sides; i++) {
      const k = (i + 1) % sides;
      const tint = sideColor ? sideColor(i, j) : color;
      if (!lower) mesh.face([[x, profile[j][1], z], upper[i], upper[k]], surface, tint);
      else if (!upper) mesh.face([lower[i], [x, profile[j + 1][1], z], lower[k]], surface, tint);
      else mesh.face([lower[i], upper[i], upper[k], lower[k]], surface, tint);
    }
  }
  if ((caps & 1) && levels[0]) mesh.face(levels[0], surface, color, [0, -1, 0]);
  if ((caps & 2) && levels.at(-1)) mesh.face(levels.at(-1), surface, color, [0, 1, 0]);
}

// Inset rectangular tiers encode friezes, chamfers and weather-drip edges without stacked coplanar boxes.
export function moulding(mesh, x, z, baseHalfX, baseHalfZ, profile, surface, color, caps = 0) {
  const rings = profile.map(([inset, y]) => {
    const a = baseHalfX + inset, b = baseHalfZ + inset;
    return [[x - a, y, z - b], [x + a, y, z - b], [x + a, y, z + b], [x - a, y, z + b]];
  });
  for (let j = 0; j < rings.length - 1; j++) {
    for (let i = 0; i < 4; i++) {
      const k = (i + 1) % 4;
      mesh.face([rings[j][i], rings[j + 1][i], rings[j + 1][k], rings[j][k]], surface, color);
    }
  }
  if (caps & 1) mesh.face(rings[0], surface, color, [0, -1, 0]);
  if (caps & 2) mesh.face(rings.at(-1), surface, color, [0, 1, 0]);
}
