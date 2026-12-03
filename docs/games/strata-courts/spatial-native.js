import * as grid from './world-native-grid.js';
import { KIT_MODULES, KIT_WATER, waterHalfFor, KIT_WATER_BED } from './kit-catalog.js';
import { kitNavigation, turnPoint } from './kit-navigation.js';
import { WalkingLand, Explorer, diskHit, distanceSquared, RADIUS, RADIUS_SQUARED, SWEEP_EPSILON, GEOMETRY_EPSILON as EPS } from './walking.js';
export { EYE } from './walking.js';
export { Explorer as NativeExplorer };
const { SIZE, TILE, cellIndex, tileId, tileTurn, coord } = grid;
const cell = metres => Math.floor(metres / TILE);
const chunkOf = tile => Math.floor(tile / SIZE);
const local = tile => tile - chunkOf(tile) * SIZE;

function shape(word) { return kitNavigation(tileId(word), tileTurn(word)); }

// Narrow the z interval to the portion of the sweep intersecting each x slab.
// A long diagonal therefore visits O(length) tile columns, not its bounding rectangle.
function sweptColumns(x, z, dx, dz, visit) {
  const end = cell(Math.max(x, x + dx) + RADIUS);
  for (let gx = cell(Math.min(x, x + dx) - RADIUS); gx <= end; gx++) {
    const a = (gx * TILE - RADIUS - x) / dx, b = ((gx + 1) * TILE + RADIUS - x) / dx;
    const z0 = dx ? z + dz * Math.max(0, Math.min(a, b)) : z;
    const z1 = dx ? z + dz * Math.min(1, Math.max(a, b)) : z + dz;
    const last = cell(Math.max(z0, z1) + RADIUS);
    for (let gz = cell(Math.min(z0, z1) - RADIUS); gz <= last; gz++) if (visit(gx, gz) === false) return;
  }
}

export class NativeLand extends WalkingLand {
  install(chunk) {
    if (!(chunk.tiles instanceof Uint16Array) || chunk.tiles.length !== SIZE ** 3) throw new RangeError('Expected 512 native tile words');
    return super.install(chunk.cy === undefined ? { ...chunk, cy: 0 } : chunk);
  }

  waterSurface(x, footY, z) {
    const gx=cell(x), gy=cell(footY+EPS), gz=cell(z);
    const chunk=this.chunks.get(coord(chunkOf(gx),chunkOf(gz),chunkOf(gy)));
    const word=chunk?.tiles[cellIndex(local(gx),local(gy),local(gz))];
    if (!word) return;
    const asset=KIT_MODULES[tileId(word)], water=asset.water, surface=gy*TILE+KIT_WATER;
    if (!water || footY>=surface || footY<gy*TILE+KIT_WATER_BED-EPS) return;
    const [u,v]=turnPoint(x-gx*TILE,z-gz*TILE,-tileTurn(word));
    const half=waterHalfFor(asset), ix=Math.abs(u-2)<half, iz=Math.abs(v-2)<half;
    if ((ix && (iz || water & (v<2?1:4))) || (iz && (water & (u<2?8:2)))) return surface;
  }

  floor(x, z, limit = Infinity, radius = 0, bottom = -Infinity) {
    const reach = radius || EPS, high = limit + EPS, low = bottom - EPS;
    let highest = -Infinity;
    for (let gx = cell(x - reach); gx <= cell(x + reach); gx++) for (let gz = cell(z - reach); gz <= cell(z + reach); gz++) {
      const stack = this.columns.get(coord(chunkOf(gx), chunkOf(gz)));
      if (!stack) continue;
      const u = x - gx * TILE, v = z - gz * TILE, i = cellIndex(local(gx), 0, local(gz));
      // An unbounded landing search still only visits resident bands in this column.
      for (const chunk of stack.values()) {
        if (!chunk.detail) continue;
        const base = chunk.cy * SIZE, first = Math.max(0, cell(low) - base), last = Math.min(SIZE - 1, cell(high) - base);
        for (let y = last; y >= first; y--) {
          const origin = (base + y) * TILE;
          if (origin + TILE < highest) break;
          const word = chunk.tiles[i + y * SIZE * SIZE];
          if (!word) continue;
          const f = shape(word).floors;
          for (let n = 0; n < f.length; n += 7) {
            const h = origin + f[n + 4]; // Each native tread is its own horizontal slab.
            if (h >= low && h <= high && h > highest && distanceSquared(u, v, f[n], f[n + 1], f[n + 2], f[n + 3]) <= reach * reach) highest = h;
          }
        }
      }
    }
    return highest === -Infinity ? undefined : highest;
  }

  trace(x, z, dx, dz, low, high, vertical = 0) {
    let hit = vertical > 0 ? Infinity : vertical < 0 ? -Infinity : 1;
    const first = cell(low - EPS), last = cell(high + EPS);
    const walkingBand = grid.bandAt(low + EPS), headBand = Math.max(walkingBand, grid.bandAt(high - EPS));
    sweptColumns(x, z, dx, dz, (gx, gz) => {
      const stack = this.columns.get(coord(chunkOf(gx), chunkOf(gz)));
      const u = x - gx * TILE, v = z - gz * TILE, i = cellIndex(local(gx), 0, local(gz));
      if (!vertical) for (let cy = walkingBand; cy <= headBand; cy++) {
        if (stack?.get(cy)?.detail) continue;
        hit = diskHit(u, v, dx, dz, 0, 0, TILE, TILE, hit);
        if (!hit) return false;
        break;
      }
      if (!stack) return;
      for (let gy = first; gy <= last; gy++) {
        const chunk = stack.get(chunkOf(gy));
        if (!chunk?.detail) continue;
        const word = chunk.tiles[i + local(gy) * SIZE * SIZE];
        if (!word) continue;
        const b = shape(word).boxes, origin = gy * TILE;
        for (let n = 0; n < b.length; n += 6) {
          if (vertical) {
            const edge = origin + b[n + (vertical > 0 ? 1 : 4)];
            if (edge < low - EPS || edge > high + EPS || (vertical > 0 ? edge >= hit : edge <= hit)) continue;
            if (distanceSquared(u, v, b[n], b[n + 2], b[n + 3], b[n + 5]) < RADIUS_SQUARED - SWEEP_EPSILON) hit = edge;
          } else if (origin + b[n + 4] > low + EPS && origin + b[n + 1] < high - EPS) {
            hit = diskHit(u, v, dx, dz, b[n], b[n + 2], b[n + 3], b[n + 5], hit);
            if (!hit) return false;
          }
        }
      }
    });
    return hit;
  }

  // Finite metre ray. Traverse grid faces in parametric order, testing local
  // boxes only inside the current tile. An outline/missing tile ends visibility.
  raycast(x, y, z, dx, dy, dz, range, stopAtMissing = false) {
    const length = Math.hypot(dx, dy, dz);
    if (!(length > 0 && Number.isFinite(length) && Number.isFinite(range) && range >= 0)) return;
    dx /= length; dy /= length; dz /= length;
    // At a face the ray starts in the cell it enters. In particular a leftward
    // ray from x=0 can hit loaded negative coordinates when chunk zero is absent.
    const startCell = (value, direction) => direction < 0 ? Math.ceil(value / TILE) - 1 : cell(value);
    let gx = startCell(x, dx), gy = startCell(y, dy), gz = startCell(z, dz), entry = 0;
    const step = d => d ? TILE / Math.abs(d) : Infinity;
    const face = (o, g, d) => d ? ((g + Number(d > 0)) * TILE - o) / d : Infinity;
    const sx = step(dx), sy = step(dy), sz = step(dz);
    let tx = face(x, gx, dx), ty = face(y, gy, dy), tz = face(z, gz, dz);
    while (entry <= range) {
      const chunk = this.chunks.get(coord(chunkOf(gx), chunkOf(gz), chunkOf(gy)));
      if (!chunk) return stopAtMissing ? { distance: entry, unknown: true } : undefined;
      if (!chunk.detail && !stopAtMissing) return;
      const word = chunk.tiles[cellIndex(local(gx), local(gy), local(gz))], exit = Math.min(tx, ty, tz, range);
      if (word) {
        const boxes = shape(word).boxes, origin = [x - gx*TILE, y - gy*TILE, z - gz*TILE], direction = [dx,dy,dz];
        let nearest = Infinity;
        for (let i = 0; i < boxes.length; i += 6) {
          let a = entry, b = exit;
          for (let k = 0; k < 3 && a <= b; k++) {
            const lo = boxes[i+k] - origin[k], hi = boxes[i+k+3] - origin[k], d = direction[k];
            if (!d) { if (lo > 0 || hi < 0) a = Infinity; }
            else { a = Math.max(a, (d > 0 ? lo : hi) / d); b = Math.min(b, (d > 0 ? hi : lo) / d); }
          }
          if (a <= b) nearest = Math.min(nearest, a);
        }
        if (Number.isFinite(nearest)) return { distance: nearest, gx, gy, gz, word };
      }
      if (exit === range) return;
      if (tx === exit) { gx += Math.sign(dx); tx += sx; }
      if (ty === exit) { gy += Math.sign(dy); ty += sy; }
      if (tz === exit) { gz += Math.sign(dz); tz += sz; }
      entry = exit;
    }
  }
}
