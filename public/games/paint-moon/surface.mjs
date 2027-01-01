// One bit per patch of lunar terrain. Both the renderer and the ledger use this disc.
import { mixUint32 } from '../shared/world-hash.mjs';

export const SIDE = 640;
const radius = SIDE / 2;
const inside = (x, y) => (x + .5 - radius) ** 2 + (y + .5 - radius) ** 2 <= radius ** 2;
export const empty = () => Array(SIDE * SIDE / 32).fill(0);
const disc = empty();
const mark = (bits, i) => { bits[i >>> 5] = (bits[i >>> 5] | (1 << (i & 31))) >>> 0; };
export const painted = (bits, i) => Boolean(bits[i >>> 5] & (1 << (i & 31)));

// A wet edge runs down from the top left. Bucket sort once, independent of frame
// rate. The entire offline catch-up costs at most one pass over the disc.
function sweep() {
  const buckets = Array.from({ length: 1400 }, () => []);
  for (let x = 0; x < SIDE; x++) {
    const drip = 28 * Math.sin(x / 53) + 10 * Math.sin(x / 13) + 4 * Math.cos(x / 3)
      + 37 * Math.max(0, Math.sin(x / 21) * Math.cos(x / 8)) ** 6;
    for (let y = 0; y < SIDE; y++) {
      if (!inside(x, y)) continue;
      const i = x + y * SIDE;
      mark(disc, i);
      buckets[Math.floor(100 + y + .42 * x - drip + mixUint32(i) % 8)].push(i);
    }
  }
  return Uint32Array.from(buckets.flat());
}
const order = sweep();
export const AREA = order.length;

// Travel along the chord of the current wet edge. Average the front over a
// small band so individual bristles and drips don't jerk the equipment around.
export function crewPosition(cursor, elapsed) {
  const start = Math.max(0, cursor - 512), end = Math.min(AREA, cursor + 512);
  let height = 0;
  for (let n = start; n < end; n++) height += Math.floor(order[n] / SIDE) + .42 * (order[n] % SIDE);
  const offset = (height / (end - start) - 1.42 * radius) / (1 + .42 ** 2);
  const width = Math.sqrt(Math.max(0, radius ** 2 / (1 + .42 ** 2) - offset ** 2));
  const slide = .71 * width * Math.sin(elapsed / 4);
  return { x: radius + .42 * offset + slide, y: radius + offset - .42 * slide };
}

// Start at the nib and grow an angled, slightly ragged daub. Past the edge of
// the brush the crew applies the surplus to the next bare part of the sweep.
const nib = [];
for (let y = -36; y <= 36; y++) {
  for (let x = -56; x <= 56; x++) {
    const distance = (x - .45 * y) ** 2 + 11 * (y + .45 * x) ** 2;
    if (distance < 4200) nib.push({ x, y, d: distance * (1 + mixUint32(x + y * SIDE) % 25 / 100) });
  }
}
nib.sort((a, b) => a.d - b.d);

export function coatSurface({ bits, cursor }, count, point) {
  if (!count) return { bits, cursor };
  const next = bits.slice();
  if (point) {
    for (const offset of nib) {
      const x = point.x + offset.x, y = point.y + offset.y;
      const i = x + y * SIDE;
      if (inside(x, y) && !painted(next, i)) {
        mark(next, i);
        if (!--count) break;
      }
    }
  }
  while (cursor < AREA) {
    const i = order[cursor];
    if (!painted(next, i)) {
      if (!count) break;
      mark(next, i);
      count--;
    }
    cursor++;
  }
  return { bits: next, cursor };
}

export function validSurface({ bits, cursor }, count) {
  if (!Array.isArray(bits) || bits.length !== disc.length || !Number.isInteger(cursor) || cursor < 0 || cursor > count) return false;
  for (let i = 0; i < bits.length; i++) {
    const word = bits[i];
    if (word !== (word >>> 0) || (word & ~disc[i])) return false;
    for (let n = word; n; n &= n - 1) count--;
  }
  if (count !== 0 || (cursor < AREA && painted(bits, order[cursor]))) return false;
  for (let i = 0; i < cursor; i++) if (!painted(bits, order[i])) return false;
  return true;
}
