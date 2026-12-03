import * as grid from './grid.js';
import { WalkingLand, Explorer, RADIUS, GEOMETRY_EPSILON, RADIUS_SQUARED, SWEEP_EPSILON, distanceSquared, diskHit } from '../walking.js';
import { bridgeFloors } from '../bridge-support.js';
export { EYE } from '../walking.js';
export { Explorer };
const { BAND_HEIGHT, BAND_LEVELS, LEVEL, LOWEST_LEVEL, ROCK_DEPTH, SIZE, TILE, WIDTH, bandAt, coord } = grid;
const LEGACY_FLOOR = LOWEST_LEVEL * LEVEL - ROCK_DEPTH + .10;
const BAND_HALO = 1.65; // Low edges of slabs, roofs and skyway girders cross the band datum.
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const bin = value => clamp(Math.floor(value / TILE), 0, SIZE - 1);
// CSR buckets: absolute offsets into the same buffer, then geometry indices.
// Shapes are expanded for the body, so most queries only need the center tile.
function* binsFor(data, stride, zLow, xHigh, zHigh) {
  const cursor = new Uint32Array(SIZE * SIZE);
  // Cache the tile rectangle between passes; each index in the 9x9 grid fits
  // in four bits. This scratch buffer is not retained by the chunk.
  const spans = new Uint16Array(data.length / stride);
  for (let i = 0, n = 0; i < data.length; i += stride, n++) {
    const x0 = bin(data[i] - RADIUS), x1 = bin(data[i + xHigh] + RADIUS);
    const z0 = bin(data[i + zLow] - RADIUS), z1 = bin(data[i + zHigh] + RADIUS);
    spans[n] = x0 | x1 << 4 | z0 << 8 | z1 << 12;
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) cursor[z * SIZE + x]++;
    if ((n & 127) === 127) yield;
  }
  let end = cursor.length + 1;
  for (let j = 0; j < cursor.length; j++) {
    const count = cursor[j];
    cursor[j] = end;
    end += count;
  }
  const packed = new Uint32Array(end);
  packed.set(cursor);
  packed[cursor.length] = end;
  for (let i = 0, n = 0; n < spans.length; i += stride, n++) {
    const span = spans[n], x0 = span & 15, x1 = (span >>> 4) & 15;
    const z0 = (span >>> 8) & 15, z1 = span >>> 12;
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
      packed[cursor[z * SIZE + x]++] = i;
    }
    if ((n & 127) === 127) yield;
  }
  return packed;
}

// A wide query can encounter the same shape in several tiles. Only test it in
// the first tile its expanded bounds share with the query; no per-query Set.
function repeated(x, z, k, j, ax, az) {
  return (k !== ax && x - RADIUS < k * TILE) || (j !== az && z - RADIUS < j * TILE);
}

export function* prepareChunkSteps(data) {
  const { cx, cz, cy = 0, detail, cells, spawn, geometry } = data;
  const offset = cy * BAND_LEVELS;
  const map = new Map();
  for (let i = 0; i < cells.length; i++) {
    const cell = cells[i], level = cell.y + offset;
    if (!map.has(level)) map.set(level, new Array(SIZE * SIZE));
    map.get(level)[cell.z * SIZE + cell.x] = cell;
    if ((i & 127) === 127) yield;
  }
  const chunk = { cx, cz, cy, detail, map, spawn, ...(data.cy === undefined ? { legacy: true } : {}) };
  if (detail) {
    chunk.floors = geometry.floors;
    chunk.boxes = geometry.boxes;
    chunk.bridgeFloors = geometry.bridgeFloors;
    chunk.floorBins = yield* binsFor(chunk.floors, 7, 1, 2, 3);
    chunk.boxBins = yield* binsFor(chunk.boxes, 6, 2, 3, 5);
  }
  return chunk;
}

function detailed(stack, cy) {
  if (stack?.get(cy)?.detail) return true;
  const grade = cy < 0 && stack?.get(0);
  return Boolean(grade?.legacy && grade.detail);
}

const bandOfFoot = y => bandAt(y + GEOMETRY_EPSILON);
const bandOfHead = y => bandAt(y - GEOMETRY_EPSILON);

function detailedSpan(stack, first, last) {
  for (let cy = first; cy <= last; cy++) if (!detailed(stack, cy)) return false;
  return true;
}

export class Land extends WalkingLand {
  bridgeChunks = new Set();
  install(chunk) {
    this.bridgeChunks.delete(this.chunks.get(coord(chunk.cx,chunk.cz,chunk.cy)));
    if (chunk.bridgeFloors?.length) {
      chunk.bridgeOrigin = [chunk.cx*WIDTH, (chunk.cy??0)*BAND_HEIGHT, chunk.cz*WIDTH];
      this.bridgeChunks.add(chunk);
    }
    return super.install(chunk);
  }
  drop(key) {
    this.bridgeChunks.delete(this.chunks.get(key));
    super.drop(key);
  }
  detailed(stack, cy) { return detailed(stack, cy); }
  fallLimit(x, z, checkpoint) { return this.at(x, z)?.legacy ? LEGACY_FLOOR : super.fallLimit(x, z, checkpoint); }
  put(data) {
    const steps = prepareChunkSteps(data);
    let step;
    do step = steps.next(); while (!step.done);
    return this.install(step.value);
  }

  floor(x, z, limit = Infinity, radius = 0, bottom = -Infinity) {
    const reach = radius || GEOMETRY_EPSILON, reachSquared = reach * reach;
    const spread = Math.max(0, reach - RADIUS);
    const topBand = bandAt(limit + BAND_HALO), bottomBand = bandAt(bottom - BAND_HALO);
    const maxX = Math.floor((x + reach) / WIDTH), maxZ = Math.floor((z + reach) / WIDTH);
    const minY = bottom - GEOMETRY_EPSILON, maxY = limit + GEOMETRY_EPSILON;
    let highest = -Infinity;
    for (let iz = Math.floor((z - reach) / WIDTH); iz <= maxZ; iz++) {
      for (let ix = Math.floor((x - reach) / WIDTH); ix <= maxX; ix++) {
        const stack = this.columns.get(coord(ix, iz));
        if (!stack) continue;
        const u = x - ix * WIDTH, v = z - iz * WIDTH;
        const ax = bin(u - spread), bx = bin(u + spread), az = bin(v - spread), bz = bin(v + spread);
        const wide = ax !== bx || az !== bz;
        for (const chunk of stack.values()) {
          const { cy, detail, floors: f, floorBins: bins } = chunk;
          if (cy < bottomBand || cy > topBand || !detail) continue;
          const origin = cy * BAND_HEIGHT;
          for (let j = az; j <= bz; j++) for (let k = ax; k <= bx; k++) {
            const id = j * SIZE + k;
            for (let slot = bins[id], end = bins[id + 1]; slot < end; slot++) {
              const i = bins[slot];
              if (wide && repeated(f[i], f[i + 1], k, j, ax, az)) continue;
              let h = f[i + 4];
              const endHeight = f[i + 5];
              if (h === endHeight) {
                h += origin;
                if (h > highest && h <= maxY && h >= minY &&
                    distanceSquared(u, v, f[i], f[i + 1], f[i + 2], f[i + 3]) <= reachSquared) highest = h;
                continue;
              }
              const px = clamp(u, f[i], f[i + 2]), pz = clamp(v, f[i + 1], f[i + 3]);
              const du = px - u, dv = pz - v;
              if (du * du + dv * dv > reachSquared) continue;
              const dir = f[i + 6], axis = dir & 1 ? 0 : 1;
              const fraction = ((axis ? pz : px) - f[i + axis]) / (f[i + axis + 2] - f[i + axis]);
              h += (dir === 0 || dir === 3 ? 1 - fraction : fraction) * (endHeight - h);
              h += origin;
              if (h <= maxY && h >= minY && h > highest) highest = h;
            }
          }
        }
      }
    }
    for (const [height] of bridgeFloors(this, x, z, reach))
      if (height >= minY && height <= maxY) highest = Math.max(highest, height);
    return highest === -Infinity ? undefined : highest;
  }

  // Horizontal sweep at body height, or a vertical sweep for the first top/bottom
  // actually crossed. In particular a wall above the old foot is never support.
  trace(x, z, dx, dz, low, high, vertical = 0) {
    const xa = Math.min(x, x + dx), xb = Math.max(x, x + dx);
    const za = Math.min(z, z + dz), zb = Math.max(z, z + dz);
    const upward = vertical > 0;
    let hit = upward ? Infinity : vertical < 0 ? -Infinity : 1;
    const first = bandAt(low - BAND_HALO), last = bandAt(high + BAND_HALO);
    const walkingBand = bandOfFoot(low);
    const headBand = Math.max(walkingBand, bandOfHead(high));
    const maxX = Math.floor((xb + RADIUS) / WIDTH), maxZ = Math.floor((zb + RADIUS) / WIDTH);
    for (let iz = Math.floor((za - RADIUS) / WIDTH); iz <= maxZ; iz++) {
      for (let ix = Math.floor((xa - RADIUS) / WIDTH); ix <= maxX; ix++) {
        const stack = this.columns.get(coord(ix, iz));
        const ox = ix * WIDTH, oz = iz * WIDTH, u = x - ox, v = z - oz;
        // Height straddles two bands when the body crosses a horizontal join.
        // Loaded footing alone does not certify the other side's headroom.
        if (!vertical && !detailedSpan(stack, walkingBand, headBand)) {
          hit = diskHit(u, v, dx, dz, 0, 0, WIDTH, WIDTH, hit);
          if (hit === 0) return 0;
        }
        if (!stack) continue;
        const bx = bin(xb - ox), bz = bin(zb - oz), ax = bin(xa - ox), az = bin(za - oz);
        const wide = ax !== bx || az !== bz;
        const minX = xa - ox - RADIUS, maxX = xb - ox + RADIUS;
        const minZ = za - oz - RADIUS, maxZ = zb - oz + RADIUS;
        for (const chunk of stack.values()) {
          const { cy, detail, boxes: b, boxBins: bins } = chunk;
          if (cy < first || cy > last || !detail) continue;
          const origin = cy * BAND_HEIGHT;
          const lower = low - origin, upper = high - origin;
          for (let j = az; j <= bz; j++) for (let k = ax; k <= bx; k++) {
            const id = j * SIZE + k;
            for (let slot = bins[id], end = bins[id + 1]; slot < end; slot++) {
              const i = bins[slot];
              if (wide && repeated(b[i], b[i + 2], k, j, ax, az)) continue;
              if (vertical) {
                const edge = b[i + (upward ? 1 : 4)] + origin;
                if (edge < low - GEOMETRY_EPSILON || edge > high + GEOMETRY_EPSILON ||
                    (upward ? edge >= hit : edge <= hit) ||
                    distanceSquared(u, v, b[i], b[i + 2], b[i + 3], b[i + 5]) >= RADIUS_SQUARED - SWEEP_EPSILON) continue;
                hit = edge;
              } else if (b[i + 4] > lower + GEOMETRY_EPSILON && b[i + 1] < upper - GEOMETRY_EPSILON &&
                  b[i] < maxX && b[i + 3] > minX && b[i + 2] < maxZ && b[i + 5] > minZ) {
                hit = diskHit(u, v, dx, dz, b[i], b[i + 2], b[i + 3], b[i + 5], hit);
                if (hit === 0) return 0;
              }
            }
          }
        }
      }
    }
    if (vertical) for (const [height,depth] of bridgeFloors(this,x,z,RADIUS)) {
      const edge = upward ? height-depth : height;
      if (edge >= low-GEOMETRY_EPSILON && edge <= high+GEOMETRY_EPSILON)
        hit = upward ? Math.min(hit,edge) : Math.max(hit,edge);
    }
    return hit;
  }
}
