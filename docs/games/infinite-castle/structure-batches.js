import { BAND_HEIGHT, WIDTH } from './legacy/grid.js';
import { POSITION_SCALE } from './legacy/kit-mesh.js';

const UNIT = [WIDTH, BAND_HEIGHT, WIDTH];
const VOXEL_LIMIT = 32767;
const BATCH_LIMIT = 8;
const keyOf = (chunk, center) => `${Number(Boolean(chunk.detail))}:${center.join('/')}`;
const originOf = ({ cx, cy, cz }) => [cx, cy ?? 0, cz].map(value => (Math.floor(value / 2) * 2 + 1));

export function mergeDistrictPackets(entries, center) {
  const vertices = entries.reduce((n, [, packet]) => n + packet.palette.length, 0);
  const faces = entries.reduce((n, [, packet]) => n + packet.index.length, 0);
  const position = new Int16Array(vertices * 3), normal = new Int8Array(vertices * 3);
  const palette = new Uint8Array(vertices), index = vertices > 65536 ? new Uint32Array(faces) : new Uint16Array(faces);
  const bounds = new Float32Array([Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]);
  let base = 0, first = 0;
  for (const [chunk, packet] of entries) {
    const offset = [chunk.cx, chunk.cy ?? 0, chunk.cz].map((value, k) => (value - center[k]) * UNIT[k]);
    const word = offset.map(n => Math.round(n * POSITION_SCALE));
    const lo = packet.bounds;
    for (let axis = 0; axis < 3; axis++) {
      const a = lo[axis] + offset[axis], b = lo[axis + 3] + offset[axis];
      if (a * POSITION_SCALE < -VOXEL_LIMIT - 1 || b * POSITION_SCALE > VOXEL_LIMIT) return null;
      bounds[axis] = Math.min(bounds[axis], a);
      bounds[axis + 3] = Math.max(bounds[axis + 3], b);
    }
    normal.set(packet.normal, base * 3);
    palette.set(packet.palette, base);
    for (let i = 0; i < packet.position.length; i += 3) {
      position[base * 3 + i] = packet.position[i] + word[0];
      position[base * 3 + i + 1] = packet.position[i + 1] + word[1];
      position[base * 3 + i + 2] = packet.position[i + 2] + word[2];
    }
    for (const value of packet.index) index[first++] = value + base;
    base += packet.palette.length;
  }
  return { position, normal, palette, index, bounds };
}

export class StructureBatches {
  constructor(build, destroy, toggle, place) {
    Object.assign(this, { build, destroy, toggle, place });
    this.regions = new Map();
    this.pending = new Set();
    this.active = new Set();
  }
  install(chunk, packet) {
    if (!packet.index.length) return;
    const center = originOf(chunk), key = keyOf(chunk, center);
    let region = this.regions.get(key);
    if (!region) this.regions.set(key, region = { key, center, detail:chunk.detail, chunks: new Map() });
    region.chunks.set(chunk, packet);
    this.invalidate(region);
  }
  drop(chunk) {
    const region = this.regions.get(keyOf(chunk, originOf(chunk)));
    if (!region?.chunks.has(chunk)) return;
    this.invalidate(region);
    region.chunks.delete(chunk);
    if (!region.chunks.size) {
      this.pending.delete(region);
      this.regions.delete(region.key);
    }
  }
  invalidate(region) {
    if (region.handle) {
      this.destroy(region.handle);
      this.active.delete(region);
      for (const chunk of region.chunks.keys()) this.toggle(chunk, false);
      region.handle = null;
    }
    this.pending.add(region);
  }
  advance(anchor) {
    const step = this.pending.values().next();
    if (step.done) return false;
    const region = step.value;
    this.pending.delete(region);
    const count = region.chunks.size;
    if (count < 2 || count > BATCH_LIMIT) return true;
    const packet = mergeDistrictPackets([...region.chunks], region.center);
    if (!packet) return true;
    region.handle = this.build(packet, region.detail);
    this.place(region.handle, region.center.map((v, k) => (v - anchor[k]) * UNIT[k]));
    this.active.add(region);
    for (const chunk of region.chunks.keys()) this.toggle(chunk, true);
    return true;
  }
  rebase(anchor) {
    for (const { handle, center } of this.active) this.place(handle, center.map((v, k) => (v - anchor[k]) * UNIT[k]));
  }
  dispose() {
    for (const { handle } of this.active) this.destroy(handle);
    this.active.clear();
    this.pending.clear();
    this.regions.clear();
  }
}
