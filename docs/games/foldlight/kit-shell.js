import { TILE, LEVEL, SLAB_DEPTH } from './grid.js';
import { ARCH, LOGGIA, PORTALS } from './world-grammar.js';
import { archWall, lintelWall, frameBox, wallBox, frameObstacle, belt } from './kit-architecture.js';

const HALF = TILE * .5;
export const isRoom = cell => cell?.kind === 'room' || cell?.kind === 'tower' || cell?.kind === 'gallery';
export const port = (cell, dir) => Boolean(cell?.ports & (1 << dir));
const OPEN_EXTERIOR = new Set(['street', 'court', 'canal', 'terrace', 'bridge', 'deck']);

// A district cannot promise an unobstructed view into an unseen neighbor.
export function canFenestrate({ edge, neighbors }, dir) {
  const adjacent = neighbors[dir];
  return !edge[dir] && (!adjacent || OPEN_EXTERIOR.has(adjacent.kind));
}

// u follows the clockwise boundary; v points into the tile.
export function faceFrame(x, z, dir) {
  if (dir === 0) return (u, y, v) => [x + u, y, z + v];
  if (dir === 1) return (u, y, v) => [x + TILE - v, y, z + u];
  if (dir === 2) return (u, y, v) => [x + TILE - u, y, z + TILE - v];
  return (u, y, v) => [x + v, y, z + TILE - u];
}

export function doorway(mesh, cell, dir, frame, top, y, v0, v1, { trim, frontOnly, pointed = 0, wide = false, topCap = true, bottomCap = false, ends } = {}) {
  const profile = cell.typed & (1 << dir) ? PORTALS[cell.frontage] : PORTALS[wide ? LOGGIA : ARCH];
  const options = { ...profile, a: 0, b: TILE, center: HALF, base: y, top, v0, v1, trim, frontOnly, pointed, topCap, bottomCap, ends };
  if (options.rise) options.rise = Math.min(options.rise, top - y - options.spring - .10);
  (profile.rise ? archWall : lintelWall)(mesh, frame, options);
}

function sconce(mesh, frame, u, y, v) {
  frameBox(mesh, frame, u - .18, y - .26, v - .11, u + .18, y + .24, v + .04);
  frameBox(mesh, frame, u - .15, y - .18, v + .05, u + .15, y + .16, v + .29);
  frameBox(mesh, frame, u - .19, y + .16, v + .015, u + .19, y + .24, v + .33);
  frameBox(mesh, frame, u - .17, y - .22, v + .016, u + .17, y - .17, v + .3);
  frameObstacle(mesh, frame, u - .18, y - .25, v, u + .18, y + .24, v + .31);
  if (mesh.detail) mesh.lamps.push(...frame(u, y, v + .19));
}

// Carve the playable volume, not the surrounding mass. Empty neighbors below
// grade are earth. Only exposed rock/masonry faces need geometry and collision.
export function excavation(mesh, cell, { x, y, z, variation }, context) {
  const { above, neighbors, aboveSlab, upperNeighbors, upperSlabs } = context;
  const canal = above?.kind === 'canal';
  const lid = y + LEVEL - (canal ? .85 : 0);
  const shaft = cell.kind === 'stair' && above?.kind === 'landing';
  const open = shaft || (cell.openSky && !above);
  const ownLid = !open && !aboveSlab && above?.kind !== 'solid';
  if (ownLid) {
    mesh.box(x, lid - SLAB_DEPTH, z, x + TILE, lid, z + TILE);
    mesh.obstruction(x, lid - SLAB_DEPTH, z, x + TILE, lid, z + TILE);
  }
  let lamp = false;
  for (let k = 0; k < 4; k++) {
    const d = (k + (cell.variant ?? 0)) & 3;
    const neighbor = neighbors[d];
    const passage = port(cell, d);
    if (passage && neighbor?.kind === 'core') continue;
    const shared = neighbor && neighbor.kind !== 'solid' && neighbor.kind !== 'canal';
    if (shared && (d === 0 || d === 3)) continue;
    const frame = faceFrame(x, z, d);
    // Both districts terminate their half at the same lattice plane. The
    // edge socket has an invariant shape even when the district styles differ.
    const stairTop = cell.kind === 'stair' && cell.dir === d;
    const otherStairTop = neighbor?.kind === 'stair' && neighbor.dir === ((d + 2) & 3);
    const v0 = shared ? (otherStairTop ? -.10 : -.22) : 0;
    const v1 = stairTop ? .10 : shared ? .22 : .48;
    const capY = shared && canal && upperNeighbors[d]?.kind !== 'canal' ? y + LEVEL : lid;
    const cover = capY === lid ? (aboveSlab?.full ? aboveSlab.depth : ownLid ? SLAB_DEPTH : 0) : 0;
    // At a shared partition each cell may have a different overhead slab. Its
    // underside sets the local face height; the thinner side owns any step.
    const otherCover = !shared ? cover : upperSlabs[d]?.full ? upperSlabs[d].depth :
      !neighbor.openSky && !upperNeighbors[d] ? SLAB_DEPTH : 0;
    const top = capY - Math.min(cover, otherCover);
    if (passage) {
      if ((!isRoom(cell) && !isRoom(neighbor)) || cell.openSky && !isRoom(neighbor)) continue;
      doorway(mesh, cell, d, frame, top, y, v0, v1, { trim: shared, frontOnly: !shared, topCap: !cover, ends: shared ? 0 : 10 });
      continue;
    }
    wallBox(mesh, frame, 0, y, v0, TILE, top, v1, { top: !cover, ends: shared ? 0 : 10 });
    frameObstacle(mesh, frame, 0, y, v0, TILE, capY, v1);
    if (mesh.detail && !shared) {
      belt(mesh, frame, .04, TILE - .04, y + .12, v1 - v0, v0 + .03);
      if (cell.openSky) belt(mesh, frame, .05, TILE - .05, top - .18, v1, v0);
    }
    if (!lamp && cell.feature !== 'vault' && cell.kind !== 'stair' && (!cell.openSky || variation > .66)) {
      const { x: nx, z: nz } = cell;
      // Shared partitions can be seen from both sides; keep the lamp on the owning side.
      sconce(mesh, frame, (nx + nz) % 2 ? 1.39 : TILE - 1.39, y + 1.94, v1);
      lamp = true;
    }
  }
}
