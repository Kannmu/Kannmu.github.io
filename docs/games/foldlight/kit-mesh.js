const TAU = Math.PI * 2;
const ALL_FACES = 63;
export const SIDE_FACES = 15;
export const TOP = 16;
export const BOTTOM = 32;
// Tiles, levels and band offsets all fall on the same 4 mm lattice.
export const POSITION_SCALE = 250;
const POSITION_MIN = -32768, POSITION_MAX = 32767;
export const SURFACE = Object.freeze({ STONE: 0, WATER: 1, COPPER: 2, FOLIAGE: 3, EMISSIVE: 4, IRON: 5, WOOD: 6, SOIL: 7 });

// Mesh attributes stay scalar bytes; the shader decodes the two nibbles
// before interpolation. Instance transforms retain meters and radians.
export const INSTANCE_TRANSFORM_STRIDE = 8;
export const INSTANCE_APPEARANCE_STRIDE = 3;

function grow(array, length) {
  if (length <= array.length) return array;
  const result = new array.constructor(Math.max(length, Math.ceil(array.length * 1.5)));
  result.set(array);
  return result;
}

// Indexed per face for sharp edges; every chunk owns transferable buffers.
export class MeshWriter {
  constructor(detail, collision, cellCount, packed = false, lighting) {
    const capacity = Math.max(128, cellCount * (detail ? 640 : 250));
    this.packed = packed;
    this.positions = packed ? new Int16Array(capacity * 3) : new Float32Array(capacity * 3);
    this.normals = new Int8Array(capacity * 3);
    this.ambient = new Uint8Array(capacity);
    this.light = lighting ? new Uint8Array(capacity) : null;
    this.materials = lighting ? new Uint8Array(capacity) : null;
    this.material = SURFACE.STONE;
    this.rock = 0;
    this.ambientBase = 255;
    this.lighting = lighting;
    this.instanceBatches = new Map();
    this.indices = new (capacity <= 65536 ? Uint16Array : Uint32Array)(capacity * 2);
    this.vertices = 0;
    this.elements = 0;
    this.detail = detail;
    this.collision = collision;
    this.boxes = [];
    this.floors = [];
    this.lamps = [];
  }

  setCell(cell) {
    this.rock = this.lighting?.materialAt(cell.x, cell.z) ?? 0;
  }

  emitLamp(x, y, z) {
    this.lamps.push(x, y, z);
  }

  instance(id, x, y, z, yaw, sx, sy, sz, tint = 1, material, fade = 0) {
    // One static batch per reusable shape and fade policy. A collision-bearing
    // object stays full-sized and may cast; ornamental instances never cast.
    if (this.skyline && fade) return;
    const key = `${id}/${Number(Boolean(fade))}`;
    let batch = this.instanceBatches.get(key);
    if (!batch) this.instanceBatches.set(key, batch = { id, fade: Boolean(fade), transform: [], appearance: [] });
    const rock = this.rock;
    batch.transform.push(x, y, z, yaw, sx, sy, sz, tint);
    const sample = this.lighting?.sample(x, y + sy * .5, z) ?? 0xff0f;
    const instanceMaterial = material == null ? rock : 128 + (rock << 4) + material;
    batch.appearance.push(sample & 255, instanceMaterial, sample >>> 8);
  }

  face(points, outward, strip = false, ambient = this.ambientBase, triangles, shading) {
    const a = points[triangles?.[0] ?? 0], b = points[triangles?.[1] ?? 1], c = points[triangles?.[2] ?? 2];
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const length = Math.hypot(nx, ny, nz);
    if (length < 1e-9) return;
    const reverse = outward && nx * outward[0] + ny * outward[1] + nz * outward[2] < 0;
    const scale = (reverse ? -127 : 127) / length;
    const normalX = Math.round(nx * scale), normalY = Math.round(ny * scale), normalZ = Math.round(nz * scale);
    const start = this.vertices, end = start + points.length;
    const count = triangles?.length ?? (points.length - 2) * 3;
    this.positions = grow(this.positions, end * 3);
    this.normals = grow(this.normals, end * 3);
    this.ambient = grow(this.ambient, end);
    const materials = this.materials;
    if (this.lighting) {
      this.light = grow(this.light, end);
      this.materials = grow(materials, end);
      if (this.material === SURFACE.WATER) this.hasWater = true;
    }
    const material = (this.rock << 4) | this.material;
    if (end > 65536 && this.indices instanceof Uint16Array) {
      const wide = new Uint32Array(Math.max(this.indices.length, this.elements + count));
      wide.set(this.indices.subarray(0, this.elements));
      this.indices = wide;
    }
    this.indices = grow(this.indices, this.elements + count);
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
      const shade = shading?.[i];
      this.normals[j] = shade?.[0] ?? normalX;
      this.normals[j + 1] = shade?.[1] ?? normalY;
      this.normals[j + 2] = shade?.[2] ?? normalZ;
      const ao = typeof ambient === 'number' ? ambient : ambient[i];
      if (this.lighting) {
        const baked = this.lighting.sample(points[i][0], points[i][1], points[i][2], normalX / 127, normalY / 127, normalZ / 127);
        this.ambient[start + i] = Math.round(ao * (baked >>> 8) / 255);
        this.light[start + i] = baked & 255;
        this.materials[start + i] = material;
      } else this.ambient[start + i] = ao;
    }
    for (let i = 0; i < count; i += 3) {
      const face = i / 3;
      const a = triangles ? triangles[i] : strip ? face : 0;
      const b = triangles ? triangles[i + 1] : strip && face % 2 ? face + 2 : face + 1;
      const c = triangles ? triangles[i + 2] : strip && face % 2 ? face + 1 : face + 2;
      this.indices[this.elements++] = start + a;
      this.indices[this.elements++] = start + (reverse ? c : b);
      this.indices[this.elements++] = start + (reverse ? b : c);
    }
    this.vertices = end;
  }

  box(x0, y0, z0, x1, y1, z1, mask = ALL_FACES) {
    if (x1 - x0 < 1e-7 || y1 - y0 < 1e-7 || z1 - z0 < 1e-7) return;
    const a = [x0, y0, z0], b = [x1, y0, z0], c = [x1, y0, z1], d = [x0, y0, z1];
    const e = [x0, y1, z0], f = [x1, y1, z0], g = [x1, y1, z1], h = [x0, y1, z1];
    if (mask & 1) this.face([b, a, e, f]);
    if (mask & 2) this.face([c, b, f, g]);
    if (mask & 4) this.face([d, c, g, h]);
    if (mask & 8) this.face([a, d, h, e]);
    if (mask & TOP) this.face([h, g, f, e]);
    if (mask & BOTTOM) this.face([a, b, c, d]);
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
      ambient: new Uint8Array(this.vertices),
      index: this.vertices <= 65536 ? new Uint16Array(this.elements) : new Uint32Array(this.elements),
      boxes: new Float32Array(this.boxes),
      floors: new Float32Array(this.floors),
      lamps: new Float32Array(this.lamps),
      bounds,
    };
    const waterBounds = this.hasWater ? new Float32Array(bounds) : null;
    if (this.lighting) {
      result.light = new Uint8Array(this.vertices);
      result.material = new Uint8Array(this.vertices);
      if (waterBounds) result.waterBounds = waterBounds;
    }
    if (this.instanceBatches.size) result.instances = Array.from(this.instanceBatches.values(), batch => ({
      id: batch.id, fade: batch.fade,
      transform: new Float32Array(batch.transform), appearance: new Uint8Array(batch.appearance),
    }));
    const batch = 8192;
    for (let i = 0; i < this.vertices; i += batch) {
      const end = Math.min(this.vertices, i + batch);
      result.position.set(this.positions.subarray(i * 3, end * 3), i * 3);
      result.normal.set(this.normals.subarray(i * 3, end * 3), i * 3);
      result.ambient.set(this.ambient.subarray(i, end), i);
      if (result.light) {
        result.light.set(this.light.subarray(i, end), i);
        result.material.set(this.materials.subarray(i, end), i);
      }
      for (let n = i * 3; n < end * 3; n += 3) for (let j = 0; j < 3; j++) {
        const v = result.position[n + j];
        if (v < bounds[j]) bounds[j] = v;
        if (v > bounds[j + 3]) bounds[j + 3] = v;
        if (waterBounds && (result.material[n / 3] & 15) === SURFACE.WATER) {
          if (v < waterBounds[j]) waterBounds[j] = v;
          if (v > waterBounds[j + 3]) waterBounds[j + 3] = v;
        }
      }
      if (end < this.vertices) yield;
    }
    for (let i = 0; i < this.elements; i += batch * 3) {
      result.index.set(this.indices.subarray(i, Math.min(this.elements, i + batch * 3)), i);
      if (i + batch * 3 < this.elements) yield;
    }
    if (!this.vertices) bounds.fill(0);
    else if (this.packed) for (let i = 0; i < bounds.length; i++) {
      bounds[i] /= POSITION_SCALE;
      if (waterBounds) waterBounds[i] /= POSITION_SCALE;
    }
    return result;
  }
}

export function bounds(a, b) {
  return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.min(a[2], b[2]),
    Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.max(a[2], b[2])];
}

// Shared flight for open stairs and switchback cores. Its boundary stations
// include the apron breaks as well as both corners of every riser.
export function stairSolid(mesh, point, left, right, length, y, rise, dir, apron, depth, grounded = false) {
  const steps = Math.ceil(rise / .213), climb = rise / steps;
  const run = (length - 2 * apron) / steps;
  const ramp = s => y + rise * Math.max(0, Math.min(1, (s - apron) / (length - 2 * apron)));
  const toe = s => (grounded ? y : ramp(s)) - depth;
  const s0 = point(left, y, 0), s1 = point(left, y, length), oppositeSide = point(right, y, 0);
  const across = [oppositeSide[0] - s0[0], 0, oppositeSide[2] - s0[2]];
  const back = [s0[0] - s1[0], 0, s0[2] - s1[2]];
  const front = [-back[0], 0, -back[2]], leftOut = [-across[0], 0, -across[2]];
  const up = [0, 1, 0], down = [0, -1, 0], light = mesh.ambientBase;
  const riserLight = [light - 27, light - 27, light, light];
  const side = [[], []], indices = [];
  let previousBase = -1, previousTop = -1;
  const pair = (s, h) => [point(left, h, s), point(right, h, s)];
  const insert = (section) => {
    const i = side[0].length;
    side[0].push(section[0]);
    side[1].push(section[1]);
    return i;
  };
  const acrossFace = (a, b, outward, ambient) => mesh.face([a[0], a[1], b[1], b[0]], outward, false, ambient);
  for (let i = 0; i <= steps; i++) {
    const low = i === 0 ? 0 : apron + (i - .5) * run;
    const high = i === steps ? length : apron + (i + .5) * run;
    const h = y + i * climb;
    const stations = i === 0 ? [low, apron, high] : i === steps ? [low, length - apron, high] : [low, high];
    for (let j = 1; j < stations.length; j++) {
      const a = stations[j - 1], b = stations[j];
      const lo = pair(a, toe(a)), hi = pair(b, toe(b));
      const near = pair(a, h), far = pair(b, h);
      acrossFace(near, far, up);
      acrossFace(lo, hi, down, light - 16);
      const baseA = previousBase < 0 ? insert(lo) : previousBase;
      const baseB = insert(hi);
      const stepUp = i > 0 && j === 1;
      const topA = stepUp || previousTop < 0 ? insert(near) : previousTop;
      const topB = insert(far);
      // Keep the vertex at the bottom of the riser on both cheek walls.
      // A quad here would leave a T-junction where it meets the preceding tread.
      indices.push(baseB, topB, topA);
      if (stepUp) {
        acrossFace(pair(a, y + (i - 1) * climb), near, back, riserLight);
        indices.push(baseB, topA, previousTop, baseB, previousTop, baseA);
      } else indices.push(baseB, topA, baseA);
      if (previousTop < 0) acrossFace(lo, near, back);
      if (i === steps && j === stations.length - 1) acrossFace(hi, far, front);
      previousBase = baseB;
      previousTop = topB;
      if (mesh.collision) {
        // The smooth support drives feet. Keep the upper collision bound below
        // that support even when the leading edge of the capsule hits this box.
        const bottom = toe(a);
        const ceiling = Math.min(h, ramp(a - .26)) - .008;
        if (ceiling > bottom) mesh.obstruction(...bounds(point(left, bottom, a), point(right, ceiling, b)));
      }
    }
  }
  mesh.face(side[0], leftOut, false, light - 8, indices);
  mesh.face(side[1], across, false, light - 8, indices);
  for (const [a, b, h0, h1] of [[0, apron, y, y], [apron, length - apron, y, y + rise], [length - apron, length, y + rise, y + rise]]) {
    const area = bounds(point(left, y, a), point(right, y, b));
    mesh.floor(area[0], area[2], area[3], area[5], h0, h1, dir);
  }
}

// Convex profile in (u, height); explicit local normals work through reflections.
export function extrude(mesh, frame, profile, v0, v1, caps = 3, skipEdges = 0) {
  const front = profile.map(([u, y]) => frame(u, y, v0));
  const back = profile.map(([u, y]) => frame(u, y, v1));
  const q = frame(0, 0, 0), v = frame(0, 0, -1);
  const outward = [v[0] - q[0], 0, v[2] - q[2]];
  if (caps & 1) mesh.face(front, outward);
  if (caps & 2) mesh.face(back, [-outward[0], 0, -outward[2]]);
  const allEdges = (1 << front.length) - 1;
  if ((skipEdges & allEdges) === allEdges) return;
  let area = 0;
  for (let i = 0; i < front.length; i++) {
    const [a, b] = profile[i], [c, d] = profile[(i + 1) % front.length];
    area += a * d - b * c;
  }
  const u = frame(1, 0, 0), sign = Math.sign(area), ux = u[0] - q[0], uz = u[2] - q[2];
  for (let i = 0; i < front.length; i++) {
    if (skipEdges & (1 << i)) continue;
    const j = (i + 1) % front.length;
    const dx = (profile[j][0] - profile[i][0]) * sign;
    const dy = (profile[j][1] - profile[i][1]) * sign;
    mesh.face([front[i], front[j], back[j], back[i]], [dy * ux, -dx, dy * uz]);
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

// Profile entries are radius and absolute height. Open ends must be owned by an adjoining piece.
export function lathe(mesh, x, z, profile, sides, { caps = 3, smooth = false } = {}) {
  const ring = circle(sides);
  const levels = profile.map(([radius, y]) => radius === 0 ? null : ring.map(([u, v]) => [x + radius * u, y, z + radius * v]));
  // Analytic normals keep the original silhouette. Blend small angles along
  // the profile, but leave the ledges and capitals as distinct hard edges.
  const directions = smooth ? profile.slice(1).map(([r, y], i) => {
    const dr = profile[i][0] - r, dy = y - profile[i][1], l = Math.hypot(dr, dy) || 1;
    return [dy / l, dr / l];
  }) : null;
  function shade(j, neighbor) {
    let [a, b] = directions[j];
    const next = directions[neighbor];
    if (next && a * next[0] + b * next[1] > .91) { a += next[0]; b += next[1]; }
    const scale = 127 / (Math.hypot(a, b) || 1), ny = Math.round(b * scale);
    return ring.map(([u, v]) => [Math.round(a * scale * u), ny, Math.round(a * scale * v)]);
  }
  for (let j = 0; j < levels.length - 1; j++) {
    const lower = levels[j], upper = levels[j + 1];
    if (!lower && !upper) continue;
    const lo = smooth && lower ? shade(j, j - 1) : null;
    const hi = smooth && upper ? shade(j, j + 1) : null;
    for (let i = 0; i < sides; i++) {
      const k = (i + 1) % sides;
      if (!lower) mesh.face([[x, profile[j][1], z], upper[i], upper[k]], undefined, false, undefined, undefined,
        hi ? [undefined, hi[i], hi[k]] : undefined);
      else if (!upper) mesh.face([lower[i], [x, profile[j + 1][1], z], lower[k]], undefined, false, undefined, undefined,
        lo ? [lo[i], directions[j][1] > .5 ? [0,127,0] : undefined, lo[k]] : undefined);
      else mesh.face([lower[i], upper[i], upper[k], lower[k]], undefined, false, undefined, undefined,
        lo ? [lo[i], hi[i], hi[k], lo[k]] : undefined);
    }
  }
  if ((caps & 1) && levels[0]) mesh.face(levels[0], [0, -1, 0]);
  if ((caps & 2) && levels.at(-1)) mesh.face(levels.at(-1), [0, 1, 0]);
}

// Inset rectangular tiers encode friezes, chamfers and weather-drip edges without stacked coplanar boxes.
export function moulding(mesh, x, z, baseHalfX, baseHalfZ, profile, caps = 0) {
  const rings = profile.map(([inset, y]) => {
    const a = baseHalfX + inset, b = baseHalfZ + inset;
    return [[x - a, y, z - b], [x + a, y, z - b], [x + a, y, z + b], [x - a, y, z + b]];
  });
  for (let j = 0; j < rings.length - 1; j++) {
    for (let i = 0; i < 4; i++) {
      const k = (i + 1) % 4;
      mesh.face([rings[j][i], rings[j + 1][i], rings[j + 1][k], rings[j][k]]);
    }
  }
  if (caps & 1) mesh.face(rings[0], [0, -1, 0]);
  if (caps & 2) mesh.face(rings.at(-1), [0, 1, 0]);
}
