import { DIRECTIONS, LEVEL, SLAB_DEPTH, TILE } from './grid.js';
import { BOTTOM, SIDE_FACES, TOP, bounds, moulding, stairSolid } from './kit-mesh.js';
import { doorway, faceFrame, port } from './kit-shell.js';
import { frameBox, frameObstacle, windowWall, column } from './kit-architecture.js';

const HALF = TILE / 2;
const WALL = .43;
const FRONT = 2.46, BACK = 6.03;
const LEFT = 3.75, RIGHT = 4.25;
const RISE = LEVEL / 2;
const opposite = dir => (dir + 2) & 3;

function slab(mesh, frame, u0, v0, u1, v1, y) {
  const [x0, , z0, x1, , z1] = bounds(frame(u0, y, v0), frame(u1, y, v1));
  mesh.box(x0, y - SLAB_DEPTH, z0, x1, y, z1, SIDE_FACES | BOTTOM);
  mesh.box(x0, y - SLAB_DEPTH, z0, x1, y, z1, TOP);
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
export function buildCore(mesh, cell, { x, y, z, variation }, context) {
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
    frameBox(mesh, landingFrame, WALL, y, FRONT, RIGHT, guardTop, guardBack, SIDE_FACES | TOP);
    frameBox(mesh, landingFrame, LEFT, y, guardBack, RIGHT, guardTop, BACK, (SIDE_FACES & ~1) | TOP);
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
    if (port(cell, d)) {
      doorway(mesh, cell, d, frame, soffit, y, 0, WALL, { trim: true, frontOnly: true, topCap: !cell.cap });
      if (!cell.cap) {
        const [x0, y0, z0, x1, y1, z1] = bounds(frame(0, soffit, 0), frame(TILE, cap, WALL));
        mesh.box(x0, y0, z0, x1, y1, z1, SIDE_FACES);
        mesh.obstruction(x0, y0, z0, x1, y1, z1);
      }
    } else if (!context.buried && d !== opposite(dir)) {
      windowWall(mesh, frame, inset, TILE - inset, y, wallTop, 0, WALL, context.style, variation);
    } else {
      const area = bounds(frame(inset, y, 0), frame(TILE - inset, wallTop, WALL));
      mesh.box(...area, SIDE_FACES);
      mesh.obstruction(...area);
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
  frameBox(mesh, frame, .04, y + .91, v - .070, length - .04, y + 1.03, v + .070, SIDE_FACES | TOP);
  const n = Math.max(2, Math.ceil(length / (mesh.detail ? 1.08 : 2.65)));
  for (let i = 0; i < n; i++) {
    const u = .18 + (length - .36) * i / (n - 1);
    const r = stone ? .087 : .042;
    frameBox(mesh, frame, u - r, y, v - r, u + r, y + .91, v + r, SIDE_FACES);
  }
  frameObstacle(mesh, frame, 0, y, v - .08, length, y + 1.03, v + .08);
}

function diagonal(mesh, frame, u0, y0, u1, y1, v, depth, width) {
  const p = (u, y, w) => frame(u, y, w);
  mesh.face([p(u0, y0, v), p(u1, y1, v), p(u1, y1 + width, v), p(u0, y0 + width, v)]);
  mesh.face([p(u1, y1, v + depth), p(u0, y0, v + depth), p(u0, y0 + width, v + depth), p(u1, y1 + width, v + depth)]);
  mesh.face([p(u0, y0 + width, v), p(u1, y1 + width, v), p(u1, y1 + width, v + depth), p(u0, y0 + width, v + depth)]);
  mesh.face([p(u1, y1, v), p(u0, y0, v), p(u0, y0, v + depth), p(u1, y1, v + depth)]);
}

const WALK_HALF = 1.94;
const WALK = [0, HALF - WALK_HALF, HALF + WALK_HALF, TILE];
const ARMS = [[1, 0], [2, 1], [1, 2], [0, 1]];

export function buildDeck(mesh, cell, { x, y, z }) {
  const occupied = (u, v) => u === 1 && v === 1 || ARMS.some(([a, b], d) => a === u && b === v && port(cell, d));
  const truss = cell.form === 'truss', arcade = cell.form === 'arcade';
  const depth = truss ? 1.09 : arcade ? .92 : .66;
  for (let v = 0; v < 3; v++) for (let u = 0; u < 3; u++) {
    if (!occupied(u, v)) continue;
    const x0 = x + WALK[u], x1 = x + WALK[u + 1], z0 = z + WALK[v], z1 = z + WALK[v + 1];
    let mask = BOTTOM | TOP;
    for (let d = 0; d < 4; d++) {
      const [dx,dz] = DIRECTIONS[d], a = u + dx, b = v + dz;
      if (a < 0 || a > 2 || b < 0 || b > 2 || occupied(a, b)) continue;
      mask |= 1 << d;
      const length = d & 1 ? z1 - z0 : x1 - x0;
      const frame = d === 0 ? (r,h,w) => [x0 + r,h,z0 + w] : d === 1 ? (r,h,w) => [x1 - w,h,z0 + r] :
        d === 2 ? (r,h,w) => [x1 - r,h,z1 - w] : (r,h,w) => [x0 + w,h,z1 - r];
      rail(mesh, frame, length, y, arcade);
      if (truss) {
        const n = Math.ceil(length / 1.93);
        frameBox(mesh, frame, .11, y - depth - .13, .23, length - .11, y - depth, .40);
        for (let i = 0; i < n; i++) {
          const a = .12 + i * (length - .24) / n, b = .12 + (i + 1) * (length - .24) / n;
          diagonal(mesh, frame, a, y - (i & 1 ? depth : SLAB_DEPTH + .09), b,
            y - (i & 1 ? SLAB_DEPTH + .09 : depth), .26, .12, .12);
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
    column(mesh, x + a, z + b, y - LEVEL, LEVEL - .21, .22, true);
  }
  moulding(mesh, cx, cz, 1.99, 1.99, [[-.14, y - .27], [.07, y - .14], [.12, y], [-.06, y + .10]], 3);
  mesh.obstruction(cx - 2.08, y - .27, cz - 2.08, cx + 2.08, y + .10, cz + 2.08);
  if (cell.form === 'parapet') {
    moulding(mesh, cx, cz, 1.9, 1.9, [[.09, y + .07], [.09, y + .44], [.03, y + .50], [-.16, y + .50], [-.16, y + .11]]);
  } else {
    const h = cell.form === 'monitor' ? .64 : 1.26;
    const node = (u, v, ht) => (cell.variant & 1) ? [cx + v, y + ht, cz - u] : [cx + u, y + ht, cz + v];
    const eave = 2.01;
    for (const s of [-1, 1]) {
      mesh.face([node(-eave, s * eave, .09), node(eave, s * eave, .09), node(eave, 0, h), node(-eave, 0, h)], [0, 1, 0]);
      const normal = (cell.variant & 1) ? [0, 0, -s] : [s, 0, 0];
      mesh.face([node(s * eave, -eave, .09), node(s * eave, eave, .09), node(s * eave, 0, h)], normal);
    }
  }
}