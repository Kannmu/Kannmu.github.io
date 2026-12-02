import { DIRECTIONS, SIZE, TILE, LEVEL, WIDTH, ROCK_DEPTH, SLAB_DEPTH } from './grid.js';
import { MeshWriter, TOP, SIDE_FACES, BOTTOM, bounds, extrude, lathe, moulding, stairSolid } from './kit-mesh.js';
import { MIN_Y, fieldAt, seedHash } from './world-grid.js';
import { canFenestrate, doorway, excavation, faceFrame as frameFor, isRoom } from './kit-shell.js';
import { frameBox, wallBox, frameObstacle, belt, column, archWall, windowWall, barrel, dome, pavilion, pilaster } from './kit-architecture.js';
import { pocket } from './kit-terrain.js';
import { buildCore, buildDeck, buildCanopy, WALK_HALF } from './kit-stratum.js';

const HALF = TILE / 2;
const ARCADE_INSET = .82, ARCADE_RADIUS = .30;
const BASIN_LAMP_INSET = 1.19, BASIN_BED = -.70, BASIN_WATER = -.40, BASIN_PLINTH = .24;
const PAVILION_HALF = 1.32, PAVILION_DRUM = PAVILION_HALF - .11;
const SLAB_KINDS = new Set(['street', 'court', 'room', 'gallery', 'bridge', 'terrace', 'roof', 'tower', 'deck']);
const STAIR_HALF = 1.78, BRIDGE_HALF = 2.37;
const has = (mask, d) => Boolean(mask & (1 << d));
const opposite = d => (d + 2) & 3;
const key = (x, y, z) => (y * SIZE + z) * SIZE + x;
const lookup = (cells, x, y, z) => x >= 0 && x < SIZE && z >= 0 && z < SIZE ? cells.get(key(x, y, z)) : undefined;

function hash(x, y, z, seed) {
  let h = Math.imul(x + 1, 0x1f123bb5) ^ Math.imul(y + 19, 0x6d2b79f5) ^ Math.imul(z + 1, 0x119de1f3) ^ seed;
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const variationAt = ({ x, y, z, variant }, seed) => (hash(x, y, z, seed) + (variant || 0) * .219) % 1;
const postlessPavilion = (cell, below, variation) => cell.kind === 'roof' &&
  !['cupola', 'hip', 'copper-hip', 'gable', 'monitor', 'crenellation'].includes(cell.form) &&
  below?.kind !== 'tower' && cell.feature !== 'belfry' && below?.feature !== 'belfry' && variation < .39;
const isPlantedLintel = (cell, below, cy) => cy === 0 && cell.y === 1 && cell.kind === 'solid' && cell.lintel &&
  (below?.kind === 'street' || below?.kind === 'court');

function slabFor(cell, below) {
  if (!SLAB_KINDS.has(cell?.kind)) return null;
  if (isRoom(cell)) return { full: true, depth: cell.y === 0 && !below ? .54 : .26 };
  if (cell.kind === 'roof') return { full: true, depth: SLAB_DEPTH };
  if (cell.kind === 'deck') return { full: false, depth: SLAB_DEPTH, arms: cell.ports };
  if (cell.kind === 'bridge') {
    const axis = cell.dir & 1;
    return { full: Boolean(cell.ports & (axis === 0 ? 10 : 5)) || isRoom(below), depth: .39, axis };
  }
  return { full: true, depth: below ? .26 : cell.y === 0 ? .7 : .39 };
}

function slabSides(mesh, x, z, y, context) {
  let mask = SIDE_FACES | BOTTOM;
  if (context.slab.full) for (let d = 0; d < 4; d++) {
    const neighbor = context.neighborSlabs[d];
    const width = neighbor?.full ? HALF : has(neighbor?.arms, opposite(d)) ? WALK_HALF : 0;
    if (!width) continue;
    mask &= ~(1 << d);
    const frame = frameFor(x, z, d), bottom = y - context.slab.depth;
    if (width < HALF) {
      frameBox(mesh, frame, 0, bottom, 0, HALF - width, y, .004, 1);
      frameBox(mesh, frame, HALF + width, bottom, 0, TILE, y, .004, 1);
    }
    if (neighbor.depth < context.slab.depth) {
      frameBox(mesh, frame, HALF - width, bottom, 0, HALF + width, y - neighbor.depth, .004, 1);
    }
  }
  return mask;
}

function flatSlab(mesh, x0, z0, x1, z1, y, depth, walkable = true, mask = SIDE_FACES | BOTTOM) {
  mesh.box(x0, y - depth, z0, x1, y, z1, mask | TOP);
  mesh.obstruction(x0, y - depth, z0, x1, y, z1);
  if (walkable) mesh.floor(x0, z0, x1, z1, y);
}

function placeRoom(mesh, cell, origin, context) {
  const { x, y, z, variation } = origin;
  const { neighbors, above, style, buried, slab, aboveSlab, upperSlabs } = context;
  const gallery = cell.kind === 'gallery';
  const tower = cell.kind === 'tower';
  flatSlab(mesh, x, z, x + TILE, z + TILE, y, slab.depth,
    true, slabSides(mesh, x, z, y, context));
  const ownCeiling = !aboveSlab && above?.kind !== 'solid';
  if (!buried && ownCeiling) {
    let mask = SIDE_FACES | BOTTOM;
    for (let d = 0; d < 4; d++) if (isRoom(neighbors[d]) &&
      (upperSlabs[d]?.depth === SLAB_DEPTH || !context.upperNeighbors[d])) mask &= ~(1 << d);
    flatSlab(mesh, x, z, x + TILE, z + TILE, y + LEVEL, SLAB_DEPTH, false, mask);
  }
  const underside = y + LEVEL - (aboveSlab?.depth ?? (ownCeiling ? SLAB_DEPTH : 0));
  for (let d = 0; !buried && d < 4; d++) {
    const adjacent = neighbors[d];
    const shared = isRoom(adjacent);
    if (shared && !(d === 1 || d === 2)) continue;
    const frame = frameFor(x, z, d);
    const passage = has(cell.ports, d);
    if (passage && adjacent?.kind === 'core') continue;
    const top = shared ? Math.max(underside, y + LEVEL - (upperSlabs[d]?.depth ??
      (context.upperNeighbors[d]?.kind === 'solid' ? 0 : SLAB_DEPTH))) : underside;
    // At district edges leave the socket profile invariant and keep trim inboard.
    const v0 = shared ? -.26 : 0;
    const v1 = shared ? .26 : .55;
    const exterior = !shared && adjacent?.kind !== 'solid' && adjacent?.kind !== 'core';
    const trim = !context.edge[d] && (exterior || cell.feature === 'vault');
    if (passage) {
      const wide = gallery && !shared && !context.edge[d] && adjacent?.kind !== 'stair' && adjacent?.kind !== 'landing';
      doorway(mesh, cell, d, frame, top, y, v0, v1, { wide, trim, frontOnly: exterior,
        pointed: style === 1 && !context.edge[d] ? .44 : 0, topCap: false, ends: 0 });
      if (gallery && exterior && mesh.detail && !context.edge[d] && variation > .3) {
        for (const u of [1.16, TILE - 1.16]) {
          const [px, , pz] = frame(u, y, v0 - .005);
          column(mesh, px, pz, y, top - y - .19, .215, true, (style + (cell.variant ?? 0)) & 3);
        }
      }
    } else if (canFenestrate(context, d)) {
      const family = tower ? (style + 1) & 3 : style;
      // Perpendicular walls provide the return at the facade corner, not each window bay.
      windowWall(mesh, frame, 0, TILE, y, top, v0, v1, family, { ends: 0 });
      if (mesh.detail && (tower || variation < .36)) {
        for (const u of [.55, TILE - .55]) pilaster(mesh, frame, u, y + .02, top - .19, v0, .13);
      }
    } else {
      wallBox(mesh, frame, 0, y, v0, TILE, top, v1, { ends: 0 });
      frameObstacle(mesh, frame, 0, y, v0, TILE, top, v1);
    }
    if (exterior && !context.edge[d] && !mesh.skyline) {
      belt(mesh, frame, .015, TILE - .015, top - .16, v1 - v0, v0);
      if (mesh.detail) belt(mesh, frame, .055, TILE - .055, top - .34, v1 - v0, v0 + .035);
    }
  }
  if (!buried && !mesh.skyline && cell.corners) for (const [i, dx, dz, a, b] of [[0, 1, 1, 3, 0], [1, -1, 1, 0, 1], [2, -1, -1, 1, 2], [3, 1, -1, 2, 3]]) {
    if (!(cell.corners & (1 << i)) || isRoom(neighbors[a]) || isRoom(neighbors[b])) continue;
    // High inboard corbels mark selected exterior turns without narrowing the floor or port.
    const u = x + (dx < 0 ? TILE : 0) + dx * .47, v = z + (dz < 0 ? TILE : 0) + dz * .47;
    const ceiling = underside - .045;
    const profile = mesh.detail && ((style + (cell.variant ?? 0)) & 1) ?
      [[-.11, ceiling - .48], [-.055, ceiling - .32], [.13, ceiling - .15], [.13, ceiling]] :
      [[-.11, ceiling - .48], [.13, ceiling - .15], [.13, ceiling]];
    moulding(mesh, u, v, .25, .25, profile, 3);
  }
  if (gallery && (cell.feature === 'vault' || (!buried && !mesh.skyline && variation > .73))) {
    const frame = frameFor(x, z, cell.dir & 1);
    barrel(mesh, frame, HALF, y + 2.53, HALF - .59, 1.28, .49, TILE - .49);
    if (cell.feature === 'vault') {
      for (const [dx, dz] of [[1.03, 1.03], [TILE - 1.03, TILE - 1.03]]) {
        lanternPost(mesh, x + dx, z + dz, y, 1.22, buried);
      }
    }
  }
  if (buried && cell.form === 'ribbed' && (cell.ports === 5 || cell.ports === 10)) {
    const frame = frameFor(x, z, cell.ports === 10 ? 1 : 0);
    barrel(mesh, frame, HALF, y + 2.64, HALF - .50, 1.23, .48, TILE - .48);
  } else if (buried && (cell.form === 'chamber' || cell.form === 'ribbed')) {
    const cx = x + HALF, cz = z + HALF, top = y + LEVEL - SLAB_DEPTH;
    moulding(mesh, cx, cz, 2.68, 2.68, [[-.30,top], [-.18,top - .19], [.17,top - .15], [.22,top]]);
    if (cell.form === 'chamber') {
      moulding(mesh, cx, cz, .43, .43, [[-.11,top - .28], [.12,top - .14], [.04,top]], 1);
      mesh.box(cx - .28, top - .38, cz - .28, cx + .28, top - .23, cz + .28, SIDE_FACES | BOTTOM);
      if (mesh.detail) mesh.lamps.push(cx, top - .34, cz);
    }
  }
  if (tower && !above) {
    const cx = x + HALF, cz = z + HALF;
    if (cell.feature === 'belfry') {
      moulding(mesh, cx, cz, HALF - .52, HALF - .52, [[0,y + LEVEL],[.07,y + LEVEL + .13],[-.12,y + LEVEL + .26]],
        2);
      pavilion(mesh, cx, y + LEVEL + .22, cz, 2.31, 3.45);
    } else {
      dome(mesh, cx, y + LEVEL - .02, cz, 2.7, 1.84);
    }
  }
}

function beam(mesh, frame, a, b, y0, y1, v, half, thick, bevel = .025) {
  const p = (u, y, k) => frame(u, y, v + k);
  const shape = mesh.detail ? [[-.78,-thick], [-1,-thick + bevel], [-1,-bevel], [-.77,0], [.77,0],
    [1,-bevel], [1,-thick + bevel], [.78,-thick]] : [[-1,-thick], [-1,0], [1,0], [1,-thick]];
  const get = (i, u, y) => p(u, y + shape[i][1], half * shape[i][0]);
  const across = p(a, y0, 1), origin = p(a, y0, 0);
  const vx = across[0] - origin[0], vz = across[2] - origin[2];
  for (let i = 0; i < shape.length; i++) {
    const j = (i + 1) % shape.length;
    const dir = mesh.detail ? (i < 3 ? [-vx, i === 0 ? -.3 : .1, -vz] : i === 3 ? [0,1,0] :
      i < 7 ? [vx, i === 6 ? -.3 : .1, vz] : [0,-1,0]) :
      [[-vx,0,-vz], [0,1,0], [vx,0,vz], [0,-1,0]][i];
    mesh.face([get(i, a, y0),get(i, b, y1),get(j, b, y1),get(j, a, y0)], dir);
  }
  const end = p(b, y1, 0), dx = end[0] - origin[0], dz = end[2] - origin[2];
  mesh.face(shape.map((_, i) => get(i, a, y0)), [-dx, 0, -dz]);
  mesh.face(shape.map((_, i) => get(i, b, y1)), [dx, 0, dz]);
}

const RAIL_OFFSET = .20, CORNER_POST_HALF = .146;

function guardrail(mesh, frame, a, b, y0, y1, v, style = 0, clippedEnds = false, corners = 0) {
  const iron = style === 2;
  const delta = y1 - y0;
  const collisionA = a, collisionB = b;
  const cornerInset = RAIL_OFFSET + CORNER_POST_HALF;
  if (corners & 1) a = cornerInset;
  if (corners & 2) b = TILE - cornerInset;
  const h = .99, length = b - a;
  const base = u => y0 + delta * ((u - a) / length);
  // Flat posts own the ends of the top rail, so their upper faces cannot overlap.
  const aRail = !delta && !clippedEnds && !(corners & 1) ? a + .29 : a;
  const bRail = !delta && !clippedEnds && !(corners & 2) ? b - .29 : b;
  if (mesh.detail) {
    beam(mesh, frame, aRail, bRail, y0 + h, y1 + h, v, .127, .135);
    beam(mesh, frame, a, b, y0 + .13, y1 + .13, v, .15, .115);
  } else if (!delta) {
    frameBox(mesh, frame, aRail, y0 + h - .15, v - .12, bRail, y0 + h, v + .12);
  } else {
    beam(mesh, frame, a, b, y0 + h, y1 + h, v, .12, .14);
  }
  const n = Math.max(2, Math.ceil(length / (mesh.detail ? (iron ? .74 : style === 1 ? 1.16 : .96) : 3.2)));
  for (let i = 1; i < n; i++) {
    const u = a + length * i / n;
    const [px, py, pz] = frame(u, base(u), v);
    if (mesh.detail && !iron) {
      lathe(mesh, px, pz, [[.104,py + .11],[.059,py + .27],[.105,py + .47],
        [.061,py + .70],[.089,py + .87]], 4, { caps: 0 });
    } else {
      const r = iron ? .031 : .07;
      mesh.box(px - r, py + .015, pz - r, px + r, py + h - .075, pz + r);
    }
  }
  const endPosts = [];
  if (!clippedEnds && !(corners & 1)) endPosts.push(a + .15);
  if (!clippedEnds && !(corners & 2)) endPosts.push(b - .15);
  for (const u of endPosts) {
    frameBox(mesh, frame, u - .14, base(u), v - .146, u + .14, base(u) + h, v + .146);
    if (mesh.detail) frameBox(mesh, frame, u - .171, base(u) + h, v - .173, u + .171, base(u) + h + .079,
      v + .173);
  }
  if (!mesh.collision) return;
  const intervals = delta ? Math.ceil(length / 1.05) : 1;
  for (let i = 0; i < intervals; i++) {
    const l = collisionA + (collisionB - collisionA) * i / intervals;
    const r = collisionA + (collisionB - collisionA) * (i + 1) / intervals;
    frameObstacle(mesh, frame, l, Math.min(base(l), base(r)) - .08, v - .115,
      r, Math.max(base(l), base(r)) + h, v + .115);
  }
}

const STAIR_APRON = .46, CHEEK_TOP = 1.14;

function stairCheek(mesh, frame, edge, sign, y) {
  const across = (s, h, v) => frame(edge + v * sign, h, s);
  const inner = -.022, outer = .24;
  const stations = [[0, y], [STAIR_APRON, y], [TILE - STAIR_APRON, y + LEVEL], [TILE, y + LEVEL]];
  for (let i = 1; i < stations.length; i++) {
    const [a, lo] = stations[i - 1], [b, hi] = stations[i];
    const base = .17;
    // The parapet laps into the stair body, including over the flat aprons.
    // Only the two exposed ends need caps; adjacent prisms share their sides.
    const skip = (i > 1 ? 8 : 0) | (i < stations.length - 1 ? 2 : 0);
    extrude(mesh, across, [[a, lo - base], [b, hi - base], [b, hi + CHEEK_TOP], [a, lo + CHEEK_TOP]],
      inner, outer, 3, skip);
    if (!mesh.collision) continue;
    const count = Math.max(1, Math.ceil((hi - lo) / .12));
    for (let j = 0; j < count; j++) {
      const t0 = j / count, t1 = (j + 1) / count;
      frameObstacle(mesh, across, a + (b - a) * t0, lo + (hi - lo) * t0 - base, inner,
        a + (b - a) * t1, lo + (hi - lo) * t1 + CHEEK_TOP, outer);
    }
  }
}

function stairs(mesh, cell, origin, context) {
  const { x, y, z } = origin;
  const d = cell.dir & 3;
  const frame = frameFor(x, z, opposite(d));
  const l = HALF - STAIR_HALF, r = HALF + STAIR_HALF;
  const atGrade = context.grade && y === 0;
  const grounded = atGrade && !context.below;
  if (atGrade) for (const [a, b, side] of [[0, l, 1], [r, TILE, -1]]) {
    const [x0, , z0, x1, , z1] = bounds(frame(a, y, 0), frame(b, y, TILE));
    const towardFlight = (d + (side === 1 ? 3 : 1)) & 3;
    // Only the solid, rectangular foundation covers the whole filler cheek.
    const mask = (SIDE_FACES | BOTTOM) & ~(grounded ? 1 << towardFlight : 0);
    flatSlab(mesh, x0, z0, x1, z1, y - .022, .25, true, mask);
    const lateral = opposite(towardFlight);
    const next = context.neighbors[lateral];
    // Grade wings can continue onto paving but must not end in a light well.
    if (!context.neighborSlabs[lateral]?.full && next?.kind !== 'solid' && next?.kind !== 'core') {
      const edgeFrame = frameFor(x, z, lateral);
      frameBox(mesh, edgeFrame, 0, y - .022, .016, TILE, y + CHEEK_TOP, .23, SIDE_FACES | TOP);
      frameObstacle(mesh, edgeFrame, 0, y - .022, .016, TILE, y + CHEEK_TOP, .23);
    }
  }
  stairSolid(mesh, frame, l, r, TILE, y, LEVEL, d, STAIR_APRON, grounded ? .42 : .31, grounded);
  stairCheek(mesh, frame, l, -1, y);
  stairCheek(mesh, frame, r, 1, y);
}

// A port opens only onto the flight width. The approach slab owns the two
// transverse wings, so they rest on it and do not close the central socket.
function stairMouths(mesh, cell, { x, y, z }, { slab, neighbors }) {
  if (!slab) return;
  for (let d = 0; d < 4; d++) {
    const next = neighbors[d];
    if (!has(cell.ports, d) || !has(next?.ports, opposite(d)) ||
        (next.kind !== 'stair' && next.kind !== 'landing')) continue;
    const half = slab.full ? HALF : cell.kind === 'bridge' && ((d & 1) === slab.axis) ? BRIDGE_HALF : 0;
    if (!half) continue;
    const frame = frameFor(x, z, d);
    for (const [a, b] of [[HALF - half, HALF - STAIR_HALF], [HALF + STAIR_HALF, HALF + half]]) {
      if (b <= a) continue;
      // The slab owns the underside; the coping is inset from the walkable socket.
      frameBox(mesh, frame, a, y, .018, b, y + CHEEK_TOP, .25, SIDE_FACES | TOP);
      frameObstacle(mesh, frame, a, y, .018, b, y + CHEEK_TOP, .25);
    }
  }
}

function bridge(mesh, cell, origin, context) {
  const { x, y, z } = origin;
  const { axis, full, depth } = context.slab;
  const a = full ? 0 : HALF - BRIDGE_HALF, b = full ? TILE : HALF + BRIDGE_HALF;
  const x0 = axis === 0 ? x + a : x, x1 = axis === 0 ? x + b : x + TILE;
  const z0 = axis === 1 ? z + a : z, z1 = axis === 1 ? z + b : z + TILE;
  flatSlab(mesh, x0, z0, x1, z1, y, depth, true, slabSides(mesh, x, z, y, context));
  for (let d = 0; d < 4; d++) {
    const side = (d & 1) !== axis;
    const frame = frameFor(x, z, d);
    const v = side ? a : 0;
    if (has(cell.rails, d) && !has(cell.ports, d)) {
      guardrail(mesh, frame, side ? .045 : a + .06, side ? TILE - .045 : b - .06,
        y, y, v + .18, context.style, !side);
    }
    if (!side) continue;
    belt(mesh, frame, .025, TILE - .025, y - .29, .16, v);
    if (context.below?.kind === 'canal' || context.below?.kind === 'court') {
      archWall(mesh, frame, { a: .08, b: TILE - .08, center: HALF, base: y - LEVEL - (context.below.kind === 'canal' ? .71 : .02),
        top: y - .35, spring: 1.32, rise: 1.92, radius: 3.05, v0: v + .04, v1: v + .35,
        frontOnly: true });
    } else if (!context.below) {
      // Across a light well the girders span from abutment to abutment. No
      // fake pier may hang from the deck or intrude into the excavation.
      beam(mesh, frame, 0, TILE, y - .31, y - .31, v + .16, .15, .41);
      frameObstacle(mesh, frame, 0, y - .72, v + .01, TILE, y - .31, v + .31);
    }
  }
}

function lanternPost(mesh, x, z, y, height = 2.11, buried = y < -1) {
  mesh.box(x - .19, y, z - .19, x + .19, y + .15, z + .19);
  mesh.box(x - .046, y + .11, z - .046, x + .046, y + height - .18, z + .046);
  const h = y + height - .26;
  mesh.box(x - .14, h, z - .14, x + .14, h + .32, z + .14);
  if (mesh.detail && buried) mesh.lamps.push(x, h + .16, z);
  moulding(mesh, x, z, .18, .18, [[0,h + .29],[-.04,h + .36],[-.16,h + .48]], 3);
  mesh.obstruction(x - .16, y, z - .16, x + .16, y + height, z + .16);
}

function planter(mesh, x, y, z, leafy) {
  const n = mesh.detail ? 8 : 4;
  lathe(mesh, x, z, [[.45,y],[.49,y + .11],[.62,y + .46],[.70,y + .49],[.70,y + .57],
    [.57,y + .57],[.54,y + .47]], n);
  lathe(mesh, x, z, [[.548,y + .48],[0,y + .48]], n);
  if (leafy) {
    const canopy = mesh.detail ? [[0,0,.55,.96],[.32,.04,.37,.70],[-.27,.25,.39,.66]] : [[0,0,.69,1.02]];
    mesh.box(x - .08, y + .45, z - .08, x + .08, y + 1.09, z + .08);
    for (const [dx, dz, r, h] of canopy) {
      lathe(mesh, x + dx, z + dz, [[0,y + .84],[r * .87,y + .88 + h * .15],[r,y + .88 + h * .40],
        [r * .62,y + .88 + h * .78],[0,y + .88 + h]], n);
    }
  } else {
    lathe(mesh, x, z, [[.23,y + .52],[.55,y + .65],[.46,y + .83],[0,y + 1.08]], n);
  }
  mesh.obstruction(x - .58, y, z - .58, x + .58, y + .58, z + .58);
}

function bench(mesh, x, y, z) {
  for (const dx of [-.67,.67]) {
    mesh.box(x + dx - .11, y, z - .23, x + dx + .11, y + .45, z + .23);
  }
  mesh.box(x - .9, y + .42, z - .26, x + .9, y + .53, z + .26);
  mesh.obstruction(x - .9, y, z - .26, x + .9, y + .53, z + .26);
}

function fountain(mesh, x, y, z) {
  const n = mesh.detail ? 16 : 8;
  lathe(mesh, x, z, [[1.85,y],[1.85,y + .11],[1.74,y + .19],[1.65,y + .45],[1.72,y + .50],
    [1.72,y + .60],[1.49,y + .60],[1.46,y + .28]], n);
  lathe(mesh, x, z, [[1.474,y + .38],[0,y + .38]], n);
  lathe(mesh, x, z, [[.55,y + .32],[.53,y + .47],[.28,y + .60],[.24,y + 1.03],[.52,y + 1.08],
    [.61,y + 1.20],[.61,y + 1.27],[.49,y + 1.27],[.43,y + 1.13]], n);
  lathe(mesh, x, z, [[.50,y + 1.19],[0,y + 1.19]], n);
  lathe(mesh, x, z, [[.15,y + 1.17],[.105,y + 1.37],[.18,y + 1.42],[.09,y + 1.58],[0,y + 1.64]],
    mesh.detail ? 8 : 4);
  mesh.obstruction(x - 1.24, y, z - 1.24, x + 1.24, y + .61, z + 1.24);
  mesh.obstruction(x - 1.71, y, z - .65, x + 1.71, y + .61, z + .65);
  mesh.obstruction(x - .65, y, z - 1.71, x + .65, y + .61, z + 1.71);
}

function obelisk(mesh, x, y, z) {
  moulding(mesh, x, z, 1.07, 1.07, [[.16,y],[.16,y + .17],[-.07,y + .24],[-.07,y + .38],
    [-.27,y + .43],[-.33,y + .58]], 2);
  moulding(mesh, x, z, .57, .57, [[0,y + .54],[-.08,y + .74],[-.23,y + 3.35],[-.52,y + 3.83]], 2);
  lathe(mesh, x, z, [[.12,y + 3.81],[.135,y + 3.91],[.071,y + 4.09],[0,y + 4.16]], 6);
  mesh.obstruction(x - 1.16, y, z - 1.16, x + 1.16, y + .44, z + 1.16);
  mesh.obstruction(x - .56, y + .44, z - .56, x + .56, y + 3.82, z + .56);
}

function outdoors(mesh, cell, origin, context) {
  const { x, y, z, variation } = origin;
  const court = cell.kind === 'court', terrace = cell.kind === 'terrace';
  flatSlab(mesh, x, z, x + TILE, z + TILE, y, context.slab.depth, true, slabSides(mesh, x, z, y, context));
  const rail = d => has(cell.rails, d) && !has(cell.ports, d);
  for (let d = 0; d < 4; d++) {
    if (has(cell.ports, d)) continue;
    const outside = !context.neighbors[d];
    if (terrace && outside && y >= LEVEL * .5) {
      belt(mesh, frameFor(x, z, d), .02, TILE - .02, y - .22, .15, 0);
    }
    if (!rail(d)) continue;
    const frame = frameFor(x, z, d), cornerA = rail((d + 3) & 3), cornerB = rail((d + 1) & 3);
    guardrail(mesh, frame, .04, TILE - .04, y, y, RAIL_OFFSET, context.style, false,
      Number(cornerA) | (Number(cornerB) << 1));
    if (cornerA) {
      const a = RAIL_OFFSET - CORNER_POST_HALF, b = RAIL_OFFSET + CORNER_POST_HALF;
      wallBox(mesh, frame, a, y, a, b, y + .99, b, { top: true });
      if (mesh.detail) {
        const c = RAIL_OFFSET - .173, d = RAIL_OFFSET + .173;
        frameBox(mesh, frame, c, y + .99, c, d, y + 1.069, d);
      }
    }
  }
  if (cell.feature === 'fountain') {
    fountain(mesh, x + HALF, y, z + HALF);
    if (mesh.detail) {
      planter(mesh, x + 1.25, y, z + 1.25, true);
      planter(mesh, x + TILE - 1.25, y, z + TILE - 1.25, true);
    }
  } else if (cell.feature === 'obelisk') {
    obelisk(mesh, x + HALF, y, z + HALF);
  } else if (!context.buried && !context.above && (court || terrace)) {
    if (court && variation < .16) {
      pavilion(mesh, x + 1.77, y, z + 1.77, 1.25, 3.29);
      if (mesh.detail) bench(mesh, x + 1.77, y, z + 1.14);
    } else if (variation > .33 || context.green > .56) pocket(mesh, cell, origin, context.green);
  } else if (mesh.detail && context.style === 2 && variation > .79 && cell.kind === 'street') {
    lanternPost(mesh, x + .95, z + .93, y);
  }
}

function canal(mesh, cell, origin, context) {
  const { x, y, z } = origin;
  const connected = context.neighbors.map(next => next?.kind === 'canal');
  const bankWidth = .56;
  const [north, east, south, west] = connected.map(open => open ? 0 : bankWidth);
  const [cn, ce, cs, cw] = connected.map(open => open ? 0 : .47);
  const bx0 = x + west, bx1 = x + TILE - east, bz0 = z + north, bz1 = z + TILE - south;
  // The collision bed overlaps the bank; its visible top and bottom meet it exactly.
  mesh.box(bx0, y - .85, bz0, bx1, y + BASIN_BED, bz1, TOP | BOTTOM);
  mesh.obstruction(x + cw, y - .85, z + cn, x + TILE - ce, y + BASIN_BED, z + TILE - cs);
  mesh.floor(x + cw, z + cn, x + TILE - ce, z + TILE - cs, y + BASIN_BED);
  mesh.box(bx0, y - .43, bz0, bx1, y + BASIN_WATER, bz1, TOP);
  for (let d = 0; d < 4; d++) {
    if (connected[d]) continue;
    const f = frameFor(x, z, d);
    const prev = (d + 3) & 3, next = (d + 1) & 3;
    const cornerA = !connected[prev], cornerB = !connected[next];
    const p = (end, h, v) => f(end ? TILE - (cornerB ? v : 0) : cornerA ? v : 0, y + h, v);
    const skin = (h0, v0, h1, v1, outward) =>
      mesh.face([p(false, h0, v0), p(true, h0, v0), p(true, h1, v1), p(false, h1, v1)], outward);
    const [dx, dz] = DIRECTIONS[d];
    skin(-.85, 0, .11, 0, [dx, 0, dz]);
    skin(-.70, bankWidth, .11, bankWidth, [-dx, 0, -dz]);
    skin(-.85, 0, -.85, bankWidth, [0, -1, 0]);
    // The coping replaces the bank's top. Sharing the same miter closes the corner in both LODs.
    const mould = mesh.detail ? [[.101, -.065], [.167, -.095], [.242, -.04], [.242, .61], [.169, .655], [.105, .58]] :
      [[.101, -.065], [.225, -.04], [.225, .61], [.105, .58]];
    for (let i = 1; i < mould.length; i++) {
      const [h0, v0] = mould[i - 1], [h1, v1] = mould[i];
      skin(h0, v0, h1, v1, [v1 + v0 < bankWidth ? dx : -dx, 1, v1 + v0 < bankWidth ? dz : -dz]);
    }
    for (const [other, end, corner] of [[prev, false, cornerA], [next, true, cornerB]]) {
      if (corner || !context.canalContinuations[other][d]) continue;
      const [ux, uz] = DIRECTIONS[other];
      mesh.face([p(end,-.85,0), p(end,-.85,bankWidth), p(end,.11,bankWidth), p(end,.11,0)], [ux,0,uz]);
      mesh.face(mould.map(([h,v]) => p(end,h,v)), [ux,0,uz]);
    }
    frameObstacle(mesh, f, 0, y - .85, 0, TILE, y + .11, bankWidth);
  }
  if (cell.feature === 'basin') {
    const cx = x + HALF, cz = z + HALF;
    const n = mesh.detail ? 16 : 8;
    lathe(mesh, cx, cz, [[1.24,y - .68],[1.24,y - .37],[1.02,y - .23],[.75,y + .29],
      [.92,y + .40],[.99,y + .58],[.81,y + .58],[.71,y + .41]], n);
    lathe(mesh, cx, cz, [[.815,y + .50],[0,y + .50]], n);
    lathe(mesh, cx, cz, [[.20,y + .41],[.16,y + .71],[.29,y + .78],[.12,y + .95],[0,y + 1.03]],
      8);
    for (const [dx, dz] of [[BASIN_LAMP_INSET,BASIN_LAMP_INSET],[TILE - BASIN_LAMP_INSET,TILE - BASIN_LAMP_INSET]]) {
      const px = x + dx, pz = z + dz, r = BASIN_PLINTH;
      mesh.box(px - r, y + BASIN_BED, pz - r, px + r, y + BASIN_WATER + .025, pz + r, SIDE_FACES | TOP);
      mesh.obstruction(px - r, y + BASIN_BED, pz - r, px + r, y + BASIN_WATER + .025, pz + r);
      lanternPost(mesh, px, pz, y + BASIN_WATER, 1.1);
    }
    mesh.obstruction(cx - 1.02, y - .7, cz - 1.02, cx + 1.02, y + .58, cz + 1.02);
  }
}

function hipRoof(mesh, cx, y, cz, axis, patina) {
  const p = (u, h, v) => axis ? [cx + v,h,cz - u] : [cx + u,h,cz + v];
  const rise = patina ? 1.37 : 1.12;
  const base = [[-3.47,-3.47],[3.47,-3.47],[3.47,3.47],[-3.47,3.47]];
  const peak = [[-1.67,-.13],[1.67,-.13],[1.67,.13],[-1.67,.13]];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    mesh.face([p(base[i][0],y,base[i][1]),p(base[j][0],y,base[j][1]),
      p(peak[j][0],y+rise,peak[j][1]),p(peak[i][0],y+rise,peak[i][1])],
    [0,1,0]);
  }
  mesh.face(peak.map(([u,v]) => p(u,y+rise,v)),[0,1,0]);
}

function gableRoof(mesh, cx, y, cz, axis) {
  const p = (u, h, v) => axis ? [cx + v, h, cz - u] : [cx + u, h, cz + v];
  const w = 3.41, h = y + 1.72;
  for (const sign of [-1, 1]) {
    mesh.face([p(-w, y, sign*w), p(w, y, sign*w), p(w, h, 0), p(-w, h, 0)], [0,1,0]);
    const direction = axis ? [0,0,-sign] : [sign,0,0];
    mesh.face([p(sign*w, y, -w), p(sign*w, y, w), p(sign*w, h, 0)], direction);
  }
}

function monitorRoof(mesh, cx, y, cz, axis) {
  hipRoof(mesh, cx, y, cz, axis, false);
  const [a, b] = axis ? [.73, 1.72] : [1.72, .73];
  mesh.box(cx - a, y + .95, cz - b, cx + a, y + 1.33, cz + b);
  mesh.box(cx - a + .04, y + 1.33, cz - b + .04, cx + a - .04, y + 1.68, cz + b - .04);
  moulding(mesh, cx, cz, a, b, [[.10,y + 1.64],[.13,y + 1.74],[-.12,y + 1.89]], 2);
}

function roof(mesh, cell, origin, context) {
  const { x, y, z, variation } = origin;
  const cx = x + HALF, cz = z + HALF;
  flatSlab(mesh, x, z, x + TILE, z + TILE, y, context.slab.depth, false, slabSides(mesh, x, z, y, context));
  const hero = context.below?.kind === 'tower';
  const form = cell.form ?? 'parapet';
  const axis = cell.variant & 1;
  moulding(mesh, cx, cz, HALF - .21, HALF - .21, [[-.20,y - .035],[.08,y + .06],
    [.15,y + .18],[.15,y + .285],[-.015,y + .37],[-.32,y + .47]], 3);
  if (cell.feature === 'belfry' || context.below?.feature === 'belfry') {
    pavilion(mesh, cx, y + .43, cz, 2.47, 3.5);
  } else if (hero || form === 'cupola') {
    dome(mesh, cx, y + .46, cz, hero ? 3.47 : 2.74, hero ? 2.24 : 1.54, hero);
  } else if (form === 'hip' || form === 'copper-hip') {
    hipRoof(mesh, cx, y + .445, cz, axis, form === 'copper-hip');
  } else if (form === 'gable') {
    gableRoof(mesh, cx, y + .445, cz, axis);
  } else if (form === 'monitor') {
    monitorRoof(mesh, cx, y + .445, cz, axis);
  } else {
    moulding(mesh, cx, cz, HALF - .43, HALF - .43, [[.13,y + .45],[.13,y + .64],[.18,y + .70],
      [.14,y + .77],[-.13,y + .77],[-.18,y + .70],[-.13,y + .64],[-.13,y + .45]]);
    if (form === 'crenellation') {
      for (let d = 0; d < 4; d++) for (const u of [1.07, 3.0, 5.0]) {
        frameBox(mesh, frameFor(x, z, d), u - .32, y + .72, .34, u + .32, y + 1.18, .72);
      }
    } else if (postlessPavilion(cell, context.below, variation)) {
      const px = cx + .86, pz = cz - .86, r = PAVILION_DRUM;
      // The drum meets the roof deck and overlaps the eave's inner section.
      mesh.box(px - r, y, pz - r, px + r, y + .56, pz + r, SIDE_FACES);
      pavilion(mesh, px, y + .46, pz, PAVILION_HALF, 1.47, false, false);
    }
  }
  mesh.obstruction(x + .24, y, z + .24, x + TILE - .24, y + 1.6, z + TILE - .24);
}

function solid(mesh, cell, origin, context) {
  const { x, y, z } = origin;
  if (isPlantedLintel(cell, context.below, context.grade ? 0 : -1)) {
    for (const a of [ARCADE_INSET, TILE - ARCADE_INSET]) for (const b of [ARCADE_INSET, TILE - ARCADE_INSET]) {
      column(mesh, x + a, z + b, y - LEVEL, LEVEL + .024, ARCADE_RADIUS, true, context.style);
    }
  }
  const renderingTop = y + LEVEL - (context.aboveSlab?.full ? context.aboveSlab.depth : 0);
  let mask = (context.below?.kind !== 'solid' ? BOTTOM : 0) | (context.above ? 0 : TOP);
  for (let d = 0; d < 4; d++) {
    const adjacent = context.neighbors[d];
    if (adjacent?.kind === 'solid') continue;
    mask |= 1 << d;
    if (context.buried || context.edge[d] || !canFenestrate(context, d) || mesh.skyline) continue;
    // A continuous belt identifies load-bearing masonry without a fake aperture.
    belt(mesh, frameFor(x, z, d), .12, TILE - .12, renderingTop - .23, .08, 0);
  }
  mesh.box(x, y, z, x + TILE, renderingTop, z + TILE, mask);
  mesh.obstruction(x, y, z, x + TILE, renderingTop, z + TILE);
}

// Stable sampling sites for the offline audit. The probes inspect packed
// triangles separately in both LODs; the kit does not return inspection results.
export function* geometryFootingSites(district) {
  const cells = new Map(district.cells.filter(cell => cell && cell.kind !== 'air').map(cell => [key(cell.x, cell.y, cell.z), cell]));
  const seed = district.word ?? seedHash(district.seed);
  for (const cell of cells.values()) {
    const { x, y, z } = cell;
    const below = lookup(cells, x, y - 1, z), X = x * TILE, Y = y * LEVEL, Z = z * TILE;
    if (isPlantedLintel(cell, below, district.cy ?? 0)) {
      for (const a of [ARCADE_INSET, TILE - ARCADE_INSET]) for (const b of [ARCADE_INSET, TILE - ARCADE_INSET]) {
        yield { type: 'unplanted-arcade-pier', cell, x: X + a, z: Z + b, base: Y - LEVEL,
          probes: [[Y - LEVEL + .012, .40, .45], [Y - LEVEL / 2, .15, .31], [Y - .012, .40, .45]] };
      }
    } else if (cell.kind === 'canal' && cell.feature === 'basin') {
      for (const a of [BASIN_LAMP_INSET, TILE - BASIN_LAMP_INSET]) {
        yield { type: 'unplanted-basin-lamp', cell, x: X + a, z: Z + a, base: Y + BASIN_BED,
          probes: [[Y + BASIN_BED + .012, .22, .26], [Y + BASIN_WATER - .026, .22, .26], [Y + BASIN_WATER + .065, .17, .21]] };
      }
    } else if (postlessPavilion(cell, below, variationAt(cell, seed))) {
      yield { type: 'unplanted-roof-pavilion', cell, x: X + HALF + .86, z: Z + HALF - .86, base: Y,
        probes: [[Y + .012, 1.18, 1.24], [Y + .47, 1.18, 1.24], [Y + .54, 1.18, 1.37]] };
    }
  }
}

// Mesh positions and collision are in local meters. No dependency on Three.js or browser APIs.
// Normals are signed-normalized bytes; ambient stores local contact visibility.
export function* buildGeometrySteps(district, { detail = true, collision = detail, packed = false, skyline = false } = {}) {
  const supplied = district.cells;
  const cells = new Map();
  for (const cell of supplied) {
    if (!cell || cell.kind === 'air') continue;
    cells.set(key(cell.x, cell.y, cell.z), cell);
  }
  const mesh = new MeshWriter(detail, collision, cells.size, packed);
  mesh.skyline = skyline && !detail;
  const cy = district.cy ?? 0;
  // Standalone kit fixtures have no neighboring bands. Streamed bands stay open at the core.
  if (district.cy == null) {
    const bedrock = Math.min(MIN_Y, ...supplied.map(cell => cell?.y ?? 0)) * LEVEL - ROCK_DEPTH;
    mesh.box(0, bedrock - .14, 0, WIDTH, bedrock, WIDTH, TOP);
    mesh.obstruction(0, bedrock - .14, 0, WIDTH, bedrock, WIDTH);
  }
  const style = district.style ?? 0;
  const regionSeed = seedHash(district.seed);
  const seed = district.word ?? regionSeed;
  let count = 0;
  for (const cell of cells.values()) {
    const { x, y, z } = cell;
    const variation = variationAt(cell, seed);
    const origin = { x: x * TILE, y: y * LEVEL, z: z * TILE, variation };
    const above = lookup(cells, x, y + 1, z), below = lookup(cells, x, y - 1, z);
    const neighbors = DIRECTIONS.map(([dx, dz]) => lookup(cells, x + dx, y, z + dz));
    const upperNeighbors = DIRECTIONS.map(([dx, dz]) => lookup(cells, x + dx, y + 1, z + dz));
    const context = {
      above, below, neighbors, upperNeighbors, style,
      grade: cy === 0,
      edge: [z === 0, x === SIZE - 1, z === SIZE - 1, x === 0],
      buried: cy < 0 || (cy === 0 && y < 0),
      slab: slabFor(cell, below), aboveSlab: slabFor(above, cell),
      neighborSlabs: neighbors.map((neighbor, d) => {
        const [dx, dz] = DIRECTIONS[d];
        return slabFor(neighbor, lookup(cells, x + dx, y - 1, z + dz));
      }),
      upperSlabs: upperNeighbors.map((neighbor, d) => slabFor(neighbor, neighbors[d])),
      canalContinuations: cell.kind === 'canal' ? DIRECTIONS.map(([dx, dz]) => DIRECTIONS.map(([u, v]) =>
        lookup(cells, x + dx + u, y, z + dz + v)?.kind === 'canal')) : null,
    };
    if (context.buried && !['solid', 'roof', 'canal', 'core', 'deck', 'canopy'].includes(cell.kind)) {
      excavation(mesh, cell, origin, context);
    } else if (cell.kind === 'court' || cell.kind === 'terrace') {
      context.green = fieldAt(regionSeed, (district.cx ?? 0) * SIZE + x, (district.cz ?? 0) * SIZE + z, 7, 0x85e74acf);
    }
    if (context.slab && cell.kind !== 'roof' && cell.kind !== 'deck') stairMouths(mesh, cell, origin, context);
    switch (cell.kind) {
      case 'room': case 'gallery': case 'tower': placeRoom(mesh, cell, origin, context); break;
      case 'street': case 'court': case 'terrace': outdoors(mesh, cell, origin, context); break;
      case 'bridge': bridge(mesh, cell, origin, context); break;
      case 'stair': stairs(mesh, cell, origin, context); break;
      case 'landing': break; // the connected ramp reaches the edge without a horizontal obstructing slab
      case 'canal': canal(mesh, cell, origin, context); break;
      case 'roof': roof(mesh, cell, origin, context); break;
      case 'solid': solid(mesh, cell, origin, context); break;
      case 'core': buildCore(mesh, cell, origin, context); break;
      case 'deck': buildDeck(mesh, cell, origin, context); break;
      case 'canopy': buildCanopy(mesh, cell, origin); break;
    }
    if (++count % 2 === 0) yield;
  }
  return yield* mesh.finishSteps();
}

export function buildGeometry(district, options) {
  const steps = buildGeometrySteps(district, options);
  let step;
  do step = steps.next(); while (!step.done);
  return step.value;
}

export { WIDTH };
