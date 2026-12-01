import { TILE, LEVEL } from './grid.js';
import { ARCH, LOGGIA, PORTALS } from './world-grammar.js';
import { STONE, COPPER, GLOW, WOOD, SOIL, shade, archWall, lintelWall, frameBox, frameObstacle, belt } from './kit-architecture.js';

const HALF = TILE * .5;
const SUBFLOOR = .28;
export const isRoom = cell => cell?.kind === 'room' || cell?.kind === 'tower' || cell?.kind === 'gallery';
export const port = (cell, dir) => Boolean(cell?.ports & (1 << dir));

// u follows the clockwise boundary; v points into the tile.
export function faceFrame(x, z, dir) {
  if (dir === 0) return (u, y, v) => [x + u, y, z + v];
  if (dir === 1) return (u, y, v) => [x + TILE - v, y, z + u];
  if (dir === 2) return (u, y, v) => [x + TILE - u, y, z + TILE - v];
  return (u, y, v) => [x + v, y, z + TILE - u];
}

export function doorway(mesh, cell, dir, frame, top, y, v0, v1, colors, { trim, frontOnly, pointed = 0, wide = false } = {}) {
  const profile = cell.typed & (1 << dir) ? PORTALS[cell.frontage] : PORTALS[wide ? LOGGIA : ARCH];
  const options = { ...profile, a: 0, b: TILE, center: HALF, base: y, top, v0, v1, colors, trim, frontOnly, pointed };
  if (options.rise) options.rise = Math.min(options.rise, top - y - options.spring - .10);
  (profile.rise ? archWall : lintelWall)(mesh, frame, options);
}

function sconce(mesh, frame, u, y, v, colors) {
  frameBox(mesh, frame, u - .18, y - .26, v - .11, u + .18, y + .24, v + .04, WOOD, colors[WOOD]);
  frameBox(mesh, frame, u - .15, y - .18, v + .05, u + .15, y + .16, v + .29, GLOW, colors[GLOW]);
  frameBox(mesh, frame, u - .19, y + .16, v + .015, u + .19, y + .24, v + .33, COPPER, colors[COPPER]);
  frameBox(mesh, frame, u - .17, y - .22, v + .016, u + .17, y - .17, v + .3, COPPER, colors[COPPER]);
  frameObstacle(mesh, frame, u - .18, y - .25, v, u + .18, y + .24, v + .31);
  if (mesh.detail) mesh.lamps.push(...frame(u, y, v + .19));
}

// Carve the playable volume, not the surrounding mass. Empty neighbors below
// grade are earth. Only exposed rock/masonry faces need geometry and collision.
export function excavation(mesh, cell, { x, y, z, colors, variation }, context) {
  const { above, neighbors, slabAbove, upperNeighbors } = context;
  const canal = above?.kind === 'canal';
  const lid = y + LEVEL - (canal ? .85 : 0);
  const shaft = cell.kind === 'stair' && above?.kind === 'landing';
  const open = shaft || (cell.openSky && !above);
  const stone = shade(colors[STONE], .87);
  if (!open && !slabAbove && above?.kind !== 'solid') {
    mesh.box(x, lid - SUBFLOOR, z, x + TILE, lid, z + TILE, SOIL, shade(colors[STONE], .81));
    mesh.obstruction(x, lid - SUBFLOOR, z, x + TILE, lid, z + TILE);
  }
  let lamp = false;
  for (let k = 0; k < 4; k++) {
    const d = (k + (cell.variant ?? 0)) & 3;
    const neighbor = neighbors[d];
    const passage = port(cell, d);
    const shared = neighbor && neighbor.kind !== 'solid' && neighbor.kind !== 'canal';
    if (shared && (d === 0 || d === 3)) continue;
    const frame = faceFrame(x, z, d);
    // Both districts terminate their half at the same lattice plane. The
    // edge socket has an invariant shape even when the district styles differ.
    const stairTop = cell.kind === 'stair' && cell.dir === d;
    const otherStairTop = neighbor?.kind === 'stair' && neighbor.dir === ((d + 2) & 3);
    const v0 = shared ? (otherStairTop ? -.10 : -.22) : 0;
    const v1 = stairTop ? .10 : shared ? .22 : .48;
    const top = shared && canal && upperNeighbors[d]?.kind !== 'canal' ? y + LEVEL : lid;
    if (passage) {
      if ((!isRoom(cell) && !isRoom(neighbor)) || cell.openSky && !isRoom(neighbor)) continue;
      doorway(mesh, cell, d, frame, top, y, v0, v1, colors, { trim: shared, frontOnly: !shared });
      continue;
    }
    frameBox(mesh, frame, 0, y, v0, TILE, top, v1, STONE, stone);
    frameObstacle(mesh, frame, 0, y, v0, TILE, top, v1);
    if (mesh.detail && !shared) {
      belt(mesh, frame, .04, TILE - .04, y + .12, v1 - v0, v0 + .03, shade(stone, .89));
      if (cell.openSky) belt(mesh, frame, .05, TILE - .05, top - .18, v1, v0, shade(stone, 1.08));
    }
    if (!lamp && cell.feature !== 'vault' && cell.kind !== 'stair' && (!cell.openSky || variation > .66)) {
      const { x: nx, z: nz } = cell;
      // Shared partitions can be seen from both sides; keep the lamp on the owning side.
      sconce(mesh, frame, (nx + nz) % 2 ? 1.39 : TILE - 1.39, y + 1.94, v1, colors);
      lamp = true;
    }
  }
}
