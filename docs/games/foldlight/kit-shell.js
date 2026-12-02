import { DIRECTIONS, TILE, LEVEL, SLAB_DEPTH } from './grid.js';
import { ARCH, LOGGIA, PORTALS } from './world-grammar.js';
import { archWall, lintelWall, frameBox, wallBox, frameObstacle, belt, kitInstance } from './kit-architecture.js';

const HALF = TILE * .5;
export const WALL_HALF = .26;
export const isRoom = cell => cell?.kind === 'room' || cell?.kind === 'tower' || cell?.kind === 'gallery';
export const isInterior = cell => isRoom(cell) || cell?.kind === 'core';
export const port = (cell, dir) => Boolean(cell?.ports & (1 << dir));
const OPEN_EXTERIOR = new Set(['air', 'street', 'court', 'canal', 'terrace', 'bridge', 'deck']);
const isExcavated = cell => cell && !['air', 'solid', 'roof', 'canal', 'canopy', 'deck'].includes(cell.kind);
export const isPartitionNeighbor = (cell, buried) => buried ? isExcavated(cell) : isInterior(cell);

export function canFenestrate({ neighbors, cell }, dir) {
  const adjacent = neighbors[dir];
  return (cell?.window === undefined || Boolean(cell.window & (1 << dir))) &&
    (!adjacent || OPEN_EXTERIOR.has(adjacent.kind));
}

// u follows the clockwise boundary; v points into the tile.
export function faceFrame(x, z, dir) {
  if (dir === 0) return (u, y, v) => [x + u, y, z + v];
  if (dir === 1) return (u, y, v) => [x + TILE - v, y, z + u];
  if (dir === 2) return (u, y, v) => [x + TILE - u, y, z + TILE - v];
  return (u, y, v) => [x + v, y, z + TILE - u];
}

export function doorway(mesh, cell, dir, frame, top, y, v0, v1, { trim, frontOnly, pointed = 0, wide = false, topCap = true, bottomCap = false, ends, collide = true } = {}) {
  const profile = (cell.typed & (1 << dir) ? PORTALS[cell.frontage] : null) ?? PORTALS[wide ? LOGGIA : ARCH];
  const options = { ...profile, a: 0, b: TILE, center: HALF, base: y, top, v0, v1, trim, frontOnly, pointed, topCap, bottomCap, ends, collide };
  if (options.rise) options.rise = Math.max(0, Math.min(options.rise, top - y - options.spring - .10));
  (options.rise ? archWall : lintelWall)(mesh, frame, options);
}

// East/south owns the complete visual partition. Both chunks clip its collision
// to their half at a chunk edge so neither side relies on a neighboring tile bin.
export function sharedPartition(mesh, cell, { x, y, z }, context, d) {
  const other = context.neighbors[d], backward = (d + 2) & 3;
  const owner = d === 1 || d === 2;
  const split = context.edge[d];
  if (!owner && (!split || !mesh.collision)) return;
  if (cell.form === 'atrium' && other.form === 'atrium' && cell.sockets?.[d] === 'atrium-link') return;
  const closed = !port(cell, d) || !port(other, backward);
  if (!closed && !isInterior(cell) && !isInterior(other)) return;
  const [dx, dz] = DIRECTIONS[d];
  const dir = owner ? d : backward;
  const frame = owner ? faceFrame(x, z, d) : faceFrame(x + dx * TILE, z + dz * TILE, dir);
  const ownerCell = owner ? cell : other, otherCell = owner ? other : cell;
  // Consistent fallback even for standalone fixtures with a one-sided typed flag.
  const portal = ownerCell.typed & (1 << dir) ? ownerCell : otherCell.typed & (1 << ((dir + 2) & 3)) ?
    { ...otherCell, typed: 1 << dir } : ownerCell;
  const localTop = context.wallHeight(cell, context.above, context.aboveSlab);
  const remoteTop = context.wallHeight(other, context.upperNeighbors[d], context.upperSlabs[d]);
  const top = y + Math.max(localTop, remoteTop);
  const topCap = top >= y + LEVEL - 1e-6;
  if (owner) {
    if (closed) wallBox(mesh, frame, 0, y, -WALL_HALF, TILE, top, WALL_HALF, { top: topCap, ends: 0 });
    else doorway(mesh, portal, dir, frame, top, y, -WALL_HALF, WALL_HALF, { topCap, ends: 0, collide: false });
  }
  if (mesh.collision) {
    const near = owner && split ? 0 : -WALL_HALF;
    const far = !owner && split ? 0 : WALL_HALF;
    if (closed) frameObstacle(mesh, frame, 0, y, near, TILE, top, far);
    else doorway({ collision: true, face() {}, obstruction: mesh.obstruction.bind(mesh) }, portal, dir,
      frame, top, y, near, far, { topCap: false, ends: 0 });
  }
}

export function sconce(mesh, frame, u, y, v) {
  const [x, , z] = frame(u, y, v + .14), [a, , b] = frame(u + 1, y, v + .14);
  kitInstance(mesh, 'sconce', x, y - .25, z, Math.atan2(z - b, a - x), .37, .49, .30);
  frameObstacle(mesh, frame, u - .183, y - .25, v, u + .183, y + .24, v + .29);
}

// Empty neighbors below grade are earth. Only exposed rock/masonry faces
// need geometry; walls between excavations use the ordinary shared partition.
export function excavation(mesh, cell, origin, context, sconceDir = -1) {
  const { x, y, z } = origin;
  const { above, neighbors, aboveSlab, upperNeighbors, upperSlabs } = context;
  const lid = y + LEVEL - (above?.kind === 'canal' ? .85 : 0);
  const shaft = cell.kind === 'stair' && above?.kind === 'landing';
  const open = shaft || cell.form === 'atrium' || (cell.openSky && !above);
  const ownLid = !open && !aboveSlab && above?.kind !== 'solid';
  if (ownLid) {
    let mask = 48;
    for (let d = 0; d < 4; d++) {
      const cap = upperSlabs[d]?.full || (isExcavated(neighbors[d]) && !neighbors[d].openSky &&
        neighbors[d].form !== 'atrium' && !upperNeighbors[d]);
      if (!cap || lid !== y + LEVEL) mask |= 1 << d;
    }
    mesh.box(x, lid - SLAB_DEPTH, z, x + TILE, lid, z + TILE, mask);
    mesh.obstruction(x, lid - SLAB_DEPTH, z, x + TILE, lid, z + TILE);
  }
  for (let d = 0; d < 4; d++) {
    const neighbor = neighbors[d];
    if (isPartitionNeighbor(neighbor, true)) {
      sharedPartition(mesh, cell, origin, context, d);
      continue;
    }
    const frame = faceFrame(x, z, d);
    const cover = aboveSlab?.full || ownLid;
    const top = lid - (cover ? SLAB_DEPTH : 0);
    const thickness = cell.kind === 'stair' && cell.dir === d ? .10 : .52;
    if (port(cell, d)) {
      if (!isRoom(cell) && !isRoom(neighbor)) continue;
      doorway(mesh, cell, d, frame, top, y, 0, thickness, { frontOnly: true, topCap: !cover });
    } else {
      wallBox(mesh, frame, 0, y, 0, TILE, top, thickness, { top: !cover });
      frameObstacle(mesh, frame, 0, y, 0, TILE, top, thickness);
      belt(mesh, frame, .04, TILE - .04, y + .12, thickness, .03);
      if (sconceDir === d) sconce(mesh, frame, HALF - .62, y + 1.94, thickness);
    }
  }
}
