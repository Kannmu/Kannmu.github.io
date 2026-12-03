import { BAND_LEVELS, LEVEL, LOWEST_LEVEL, SIZE, TILE } from './legacy/grid.js';
import { DECKS, KEEPS } from './palace-catalog.js';
import { CELL_BOTTOM, EAVE_HEIGHT, PLANK_DEPTH } from './palace-geometry.js';

import { signedBox } from './distance-field.js';

export const SDF_RESOLUTION = 16;
export const SDF_CELL_COUNT = SIZE * BAND_LEVELS * SIZE;
const profiles = [null, ...DECKS, ...KEEPS.filter(form => form.name !== 'air')];
const ids = new Map(profiles.slice(1).map((form, i) => [form.name, i + 1]));
const centerY = LEVEL / 2 + CELL_BOTTOM;
const radius = [TILE / 2, LEVEL / 2, TILE / 2];
const baySide = [[2, -1], [0, 1], [2, 1], [0, -1]];
export const SDF_DISTRICTS = 6;
export const SDF_HALF = SDF_DISTRICTS / 2;
export const SDF_DIMENSIONS = [SIZE, BAND_LEVELS, SIZE].map(n => n * SDF_DISTRICTS);
const EMPTY = new Uint16Array(SDF_CELL_COUNT);
const modulo = x => ((x % SDF_DISTRICTS) + SDF_DISTRICTS) % SDF_DISTRICTS;

// Slots are keyed by absolute district modulo the texture extent. Rebasing
// updates the lookup origin and writes only the pages that entered or left.
export class ModuleSdfIndex {
  entries = new Map();
  slots = new Map();
  dirty = true;

  install(chunk, packet) {
    if (!packet?.some(Boolean)) return;
    this.entries.set(chunk, packet);
    this.dirty = true;
  }

  drop(chunk) {
    if (this.entries.delete(chunk)) this.dirty = true;
  }

  update(anchor, write, move) {
    if (!this.dirty && this.anchor?.every((v, k) => v === anchor[k])) return;
    this.dirty = false;
    this.anchor = anchor;
    move(anchor.map(modulo));
    const next = new Map(), n = SDF_DISTRICTS;
    for (const [chunk, packet] of this.entries) {
      const world = [chunk.cx, chunk.cy ?? 0, chunk.cz];
      if (world.some((v, k) => v < anchor[k] - SDF_HALF || v >= anchor[k] + SDF_HALF)) continue;
      const [x, y, z] = world.map(modulo);
      next.set(x + n * (y + n * z), packet);
    }
    function updatePage(key, packet) {
      write([key % n * SIZE, Math.floor(key / n) % n * BAND_LEVELS, Math.floor(key / n ** 2) * SIZE], packet);
    }
    for (const key of this.slots.keys()) if (!next.has(key)) updatePage(key, EMPTY);
    for (const [key, packet] of next) if (this.slots.get(key) !== packet) updatePage(key, packet);
    this.slots = next;
  }
}
const palette = {
  0: [.069, .034, .022], 1: [.130, .066, .037], 2: [.153, .035, .025],
  3: [.039, .035, .043], 4: [.116, .073, .043], 8: [.105, .080, .066],
};

// Closed proxies keep sub-voxel paper, decks, and roof shells in the atlas.
// Collision continues to use the exact structures around doors and walk surfaces.
function shapes(form) {
  const pieces = [];
  const box = (x, y, z, hx, hy, hz, material, side = 0) => pieces.push({ x, y, z, hx, hy, hz, material, side });
  const keep = 'hx' in form;
  const hx = form.hx ?? form.half ?? 2.3;
  const hz = form.hz ?? form.half ?? 2.3;
  const h = Math.min(3.2, form.height ?? EAVE_HEIGHT);
  box(0, -PLANK_DEPTH / 2, 0, hx, PLANK_DEPTH / 2 + .075, hz, form.frame === 'stone' ? 8 : 1);
  const walled = keep && !form.open || form.frame === 'shoji' || form.frame === 'gate';
  const roofed = keep || form.roof && form.roof !== 'none';
  if (roofed) {
    for (const x of [-hx + .2, hx - .2]) for (const z of [-hz + .2, hz - .2]) box(x, h / 2, z, .20, h / 2, .20, 2);
    // Three nested courses approximate the solid cap without filling the room.
    box(0, h + .02, 0, Math.min(4, hx + .45), .15, Math.min(4, hz + .45), 3);
    box(0, h + .27, 0, hx * .77, .14, hz * .78, 3);
    box(0, h + .51, 0, hx * .44, .12, hz * .56, 3);
  }
  if (walled) for (const [d, [axis, sign]] of baySide.entries()) {
    const side = 1 << d;
    if (axis === 0) box(sign * (hx - .12), h / 2, 0, .19, h / 2, hz - .14, 4, side);
    else box(0, h / 2, sign * (hz - .12), hx - .14, h / 2, .19, 4, side);
  }
  return pieces;
}

let atlas;
export function moduleSdfAtlas() {
  if (atlas) return atlas;
  const n = SDF_RESOLUTION;
  const width = 8 * n, height = Math.ceil(profiles.length / 8) * n, depth = n;
  const data = new Uint8Array(width * height * depth * 4);
  // x, y, z normal lobes in positive/negative order, plus emissive fraction.
  const lobes = new Float32Array(profiles.length * 6 * 4);
  for (let id = 1; id < profiles.length; id++) {
    const pieces = shapes(profiles[id]);
    const weights = new Float32Array(6);
    for (const p of pieces) for (let face = 0; face < 6; face++) {
      const axes = [p.hx, p.hy, p.hz], axis = face >> 1;
      const area = 4 * axes[(axis + 1) % 3] * axes[(axis + 2) % 3];
      const offset = (id * 6 + face) * 4;
      const rgb = palette[p.material];
      for (let k = 0; k < 3; k++) lobes[offset + k] += rgb[k] * area;
      if (p.side) lobes[offset + 3] += area;
      weights[face] += area;
    }
    for (let face = 0; face < 6; face++) for (let k = 0; k < 4; k++) lobes[(id * 6 + face) * 4 + k] /= weights[face];
    for (let iz = 0; iz < n; iz++) for (let iy = 0; iy < n; iy++) for (let ix = 0; ix < n; ix++) {
      const x = ((ix + .5) / n * 2 - 1) * radius[0];
      const y = ((iy + .5) / n * 2 - 1) * radius[1] + centerY;
      const z = ((iz + .5) / n * 2 - 1) * radius[2];
      let distance = 4, solid = 4, material = 0, side = 0;
      for (const p of pieces) {
        const d = signedBox(x - p.x, y - p.y, z - p.z, p.hx, p.hy, p.hz);
        if (!p.side) solid = Math.min(solid, d);
        if (d < distance) { distance = d; material = p.material; side = p.side; }
      }
      const i = 4 * (ix + (id & 7) * n + width * (iy + (id >> 3) * n + height * iz));
      data[i] = Math.max(0, Math.min(255, Math.round(128 + distance * 30)));
      data[i + 1] = Math.max(0, Math.min(255, Math.round(128 + solid * 30)));
      data[i + 2] = material;
      data[i + 3] = side;
    }
  }
  return atlas = { width, height, depth, data, lobes, modules: profiles.length - 1 };
}

// A distant paper facade uses the same directional response as a resolved
// shoji bay. Embed six small vectors in each backend's shader, not a texture fetch.
export function facadeLobes(language) {
  const { lobes } = moduleSdfAtlas();
  const first = ids.get('shoji-gallery') * 24;
  const type = language === 'wgsl' ? 'vec4f' : 'vec4';
  return Array.from({ length: 6 }, (_, i) => `${type}(${Array.from(lobes.subarray(first + 4*i, first + 4*i + 4), n => n.toFixed(5)).join(',')})`).join(',');
}

export function encodeModuleCells(cells) {
  const index = new Uint16Array(SDF_CELL_COUNT);
  for (const cell of cells) {
    if (cell.macroMember) continue;
    const id = ids.get(cell.form);
    const y = cell.y - LOWEST_LEVEL;
    if (!id || y < 0 || y >= BAND_LEVELS || cell.x < 0 || cell.x >= SIZE || cell.z < 0 || cell.z >= SIZE) continue;
    const face = cell.mountFace ?? cell.orientation ?? 4;
    const ports = (cell.ports ?? 0) & 15;
    const warm = cell.lighting?.paper === 'dim' ? 0 : 1;
    index[cell.x + SIZE * (y + BAND_LEVELS * cell.z)] = id | (face << 6) | (ports << 9) | (warm << 13);
  }
  return index;
}
