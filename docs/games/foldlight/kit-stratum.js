import { DIRECTIONS, LEVEL, SLAB_DEPTH, TILE } from './grid.js';
import { BOTTOM, SIDE_FACES, TOP, bounds, extrude, moulding, stairSolid } from './kit-mesh.js';
import { canFenestrate, doorway, faceFrame, port } from './kit-shell.js';
import { frameBox, frameObstacle, windowWall, column } from './kit-architecture.js';

const HALF = TILE / 2;
const WALL = .43;
const FRONT = 2.46, BACK = 6.03;
const LEFT = 3.75, RIGHT = 4.25;
const RISE = LEVEL / 2;
const opposite = dir => (dir + 2) & 3;

function slab(mesh, frame, u0, v0, u1, v1, y) {
  const [x0, , z0, x1, , z1] = bounds(frame(u0, y, v0), frame(u1, y, v1));
  mesh.box(x0, y - SLAB_DEPTH, z0, x1, y, z1, SIDE_FACES | TOP | BOTTOM);
  mesh.obstruction(x0, y - SLAB_DEPTH, z0, x1, y, z1);
  mesh.floor(x0, z0, x1, z1, y);
}

function stairFlight(mesh, frame, left, right, start, end, y, dir) {
  const length = Math.abs(end - start), sign = Math.sign(end - start);
  const point = (u, h, s) => frame(u, h, start + sign * s);
  stairSolid(mesh, point, left, right, length, y, RISE, dir, .32, .30);
}

// Through cores rise to the next tile's landing; a terminal core keeps only
// its incoming landing and the open stairwell over the flight below.
export function buildCore(mesh, cell, { x, y, z }, context) {
  const dir = cell.dir;
  const landingFrame = faceFrame(x, z, dir);
  const cap = y + LEVEL;
  const soffit = cap - SLAB_DEPTH;
  const wallTop = cell.cap ? soffit : cap;
  slab(mesh, landingFrame, WALL, 0, TILE - WALL, FRONT, y);
  if (cell.cap) {
    mesh.box(x, soffit, z, x + TILE, cap, z + TILE);
    mesh.obstruction(x, soffit, z, x + TILE, cap, z + TILE);
    // Leave the right-hand approach free: the preceding flight reaches this
    // landing at FRONT. The L-shaped guard closes the unused left-hand drop.
    const guardBack = FRONT + .14, guardTop = y + 1.08;
    frameBox(mesh, landingFrame, WALL, y, FRONT, RIGHT, guardTop, guardBack, SIDE_FACES | TOP | BOTTOM);
    frameBox(mesh, landingFrame, LEFT, y, guardBack, RIGHT, guardTop, BACK, (SIDE_FACES & ~1) | TOP | BOTTOM);
    frameObstacle(mesh, landingFrame, WALL, y, FRONT, RIGHT, guardTop, guardBack);
    frameObstacle(mesh, landingFrame, LEFT, y, guardBack, RIGHT, guardTop, BACK);
  } else {
    slab(mesh, landingFrame, WALL, BACK, TILE - WALL, TILE - WALL, y + RISE);
    stairFlight(mesh, landingFrame, WALL, LEFT, FRONT, BACK, y, opposite(dir));
    stairFlight(mesh, landingFrame, RIGHT, TILE - WALL, BACK, FRONT, y + RISE, dir);
    frameBox(mesh, landingFrame, LEFT, y, FRONT, RIGHT, cap, BACK);
    frameObstacle(mesh, landingFrame, LEFT, y, FRONT, RIGHT, cap, BACK);
  }

  for (let d = 0; d < 4; d++) {
    const frame = faceFrame(x, z, d), inset = (d & 1) === (dir & 1) ? 0 : WALL;
    const topCap = !cell.cap, bottomCap = context.below?.kind !== 'core' && !context.buried;
    // The full-length walls own the corners; the returning walls butt into them.
    const ends = inset ? 0 : 10;
    if (port(cell, d)) {
      doorway(mesh, cell, d, frame, wallTop, y, 0, WALL, { trim: true, frontOnly: true, topCap, bottomCap, ends });
    } else if (!context.buried && d === dir && canFenestrate(context, d)) {
      // Only this face has level footing behind its sill. The other walls
      // retain the rising switchback and its landings.
      windowWall(mesh, frame, inset, TILE - inset, y, wallTop, 0, WALL, context.style, { topCap, bottomCap, ends });
    } else {
      frameBox(mesh, frame, inset, y, 0, TILE - inset, wallTop, WALL,
        5 | ends | (topCap ? TOP : 0) | (bottomCap ? BOTTOM : 0));
      frameObstacle(mesh, frame, inset, y, 0, TILE - inset, wallTop, WALL);
    }
  }
  if (context.buried || mesh.detail) {
    const u = HALF - .62, h = y + 2.08;
    frameBox(mesh, landingFrame, u - .145, h - .18, WALL + .015, u + .145, h + .19, WALL + .32);
    frameBox(mesh, landingFrame, u - .20, h + .17, WALL + .004, u + .20, h + .245, WALL + .38);
    if (context.buried && mesh.detail) mesh.lamps.push(...landingFrame(u, h, WALL + .27));
  }
}

function rail(mesh, frame, length, y, stone) {
  const v = .13;
  frameBox(mesh, frame, .04, y + .91, v - .070, length - .04, y + 1.03, v + .070);
  const n = Math.max(2, Math.ceil(length / (mesh.detail ? 1.08 : 2.65)));
  for (let i = 0; i < n; i++) {
    const u = .18 + (length - .36) * i / (n - 1);
    const r = stone ? .087 : .042;
    frameBox(mesh, frame, u - r, y, v - r, u + r, y + .91, v + r, SIDE_FACES);
  }
  frameObstacle(mesh, frame, 0, y, v - .08, length, y + 1.03, v + .08);
}

function diagonal(mesh, frame, u0, y0, u1, y1, v, depth, width) {
  extrude(mesh, frame, [[u0, y0], [u1, y1], [u1, y1 + width], [u0, y0 + width]], v, v + depth);
}

export const WALK_HALF = 1.94;
const WALK = [0, HALF - WALK_HALF, HALF + WALK_HALF, TILE];
const ARMS = [[1, 0], [2, 1], [1, 2], [0, 1]];

export function buildDeck(mesh, cell, { x, y, z }, context) {
  const occupied = (u, v) => u === 1 && v === 1 || ARMS.some(([a, b], d) => a === u && b === v && port(cell, d));
  const truss = cell.form === 'truss', arcade = cell.form === 'arcade';
  const pattern = ((cell.variant ?? 0) + (context?.style ?? 0)) & 3;
  const depth = truss ? 1.09 : arcade ? .92 : .66;
  for (let v = 0; v < 3; v++) for (let u = 0; u < 3; u++) {
    if (!occupied(u, v)) continue;
    const x0 = x + WALK[u], x1 = x + WALK[u + 1], z0 = z + WALK[v], z1 = z + WALK[v + 1];
    let mask = BOTTOM | TOP;
    for (let d = 0; d < 4; d++) {
      const [dx,dz] = DIRECTIONS[d], a = u + dx, b = v + dz;
      const end = a < 0 || a > 2 || b < 0 || b > 2;
      if (!end && occupied(a, b)) continue;
      const length = d & 1 ? z1 - z0 : x1 - x0;
      const frame = d === 0 ? (r,h,w) => [x0 + r,h,z0 + w] : d === 1 ? (r,h,w) => [x1 - w,h,z0 + r] :
        d === 2 ? (r,h,w) => [x1 - r,h,z1 - w] : (r,h,w) => [x0 + w,h,z1 - r];
      if (end) {
        const neighbor = context?.neighbors[d], nextSlab = context?.neighborSlabs[d];
        const abuts = nextSlab?.full || port({ ports: nextSlab?.arms }, opposite(d)) || nextSlab?.axis === (d & 1);
        if (abuts) {
          if (nextSlab.depth < SLAB_DEPTH) frameBox(mesh, frame, 0, y - SLAB_DEPTH, 0, length, y - nextSlab.depth, .004, 1);
        } else mask |= 1 << d;
        if (context && !port(neighbor, opposite(d)) && !context.edge[d]) rail(mesh, frame, length, y, arcade);
        continue;
      }
      mask |= 1 << d;
      rail(mesh, frame, length, y, arcade);
      if (truss) {
        const n = Math.ceil(length / (pattern & 2 ? 1.62 : 1.93));
        frameBox(mesh, frame, .11, y - depth - .13, .23, length - .11, y - depth, .40);
        for (let i = 0; i < n; i++) {
          const a = .12 + i * (length - .24) / n, b = .12 + (i + 1) * (length - .24) / n;
          diagonal(mesh, frame, a, y - ((i + pattern) & 1 ? depth : SLAB_DEPTH + .09), b,
            y - ((i + pattern) & 1 ? SLAB_DEPTH + .09 : depth), .26, .12, .12);
        }
      } else if (arcade) {
        // A broad stone cornice reads differently from a bare slab or a truss.
        frameBox(mesh, frame, .035, y - .46, .10, length - .035, y - .22, .45, SIDE_FACES | BOTTOM);
        for (const p of [.36, length - .36]) frameBox(mesh, frame, p - .19, y - depth, .18, p + .19, y - .39, .60);
      } else {
        for (const p of [.36, length - .36]) frameBox(mesh, frame, p - .11, y - depth, .19,
          p + .11, y - SLAB_DEPTH, .68);
      }
    }
    mesh.box(x0, y - SLAB_DEPTH, z0, x1, y, z1, mask);
    mesh.obstruction(x0, y - SLAB_DEPTH, z0, x1, y, z1);
    mesh.floor(x0, z0, x1, z1, y);
  }
}

export function buildCanopy(mesh, cell, { x, y, z }) {
  const cx = x + HALF, cz = z + HALF;
  for (const a of [2.67, TILE - 2.67]) for (const b of [2.67, TILE - 2.67]) {
    column(mesh, x + a, z + b, y - LEVEL, LEVEL - .21, .22, true, cell.variant ?? 0);
  }
  moulding(mesh, cx, cz, 1.99, 1.99, [[-.14, y - .27], [.07, y - .14], [.12, y], [-.06, y + .10]], 3);
  mesh.obstruction(cx - 2.08, y - .27, cz - 2.08, cx + 2.08, y + .10, cz + 2.08);
  if (cell.form === 'parapet') {
    moulding(mesh, cx, cz, 1.9, 1.9, [[.09, y + .07], [.09, y + .44], [.03, y + .50],
      [-.16, y + .50], [-.16, y + .07], [.09, y + .07]]);
  } else {
    const eave = 2.01, base = .076;
    const frame = (v, h, u) => (cell.variant & 1) ? [cx + v, y + h, cz - u] : [cx + u, y + h, cz + v];
    const profile = cell.form === 'monitor' ? [[-eave, base], [eave, base], [eave, .22], [.62, .68],
      [-.62, .68], [-eave, .22]] : [[-eave, base], [eave, base], [0, 1.26]];
    // The thin overhang is visible from below; the roof, not the belt, owns it.
    extrude(mesh, frame, profile, -eave, eave);
  }
}