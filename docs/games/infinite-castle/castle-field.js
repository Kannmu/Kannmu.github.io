import { hashAt, seedHash } from '../foldlight/world-grid.js';
import { BAND_BOTTOM, BAND_HEIGHT, WIDTH, bandAt } from '../foldlight/grid.js';

const clamp = x => Math.max(0, Math.min(1, x));
const smooth = t => t * t * (3 - 2 * t);
const rootOf = seed => typeof seed === 'number' ? seed >>> 0 : seedHash(seed);
const words = new Map();
// Every 13-district parcel has a bounded vertical well. Keep two solid rim
// districts between neighboring wells so the four-way exterior stays connected.
export function wellAt(seed, x, y, z) {
  const root = rootOf(seed), cx = Math.floor(x / WIDTH), cz = Math.floor(z / WIDTH), cy = bandAt(y);
  const px = Math.floor(cx / 13), pz = Math.floor(cz / 13), word = hashAt(root, px, pz, 0x1098aada);
  const deep = (px !== 0 || pz !== 0) && ((word >>> 10) & 3) !== 0;
  const period = deep ? 52 : 20, py = Math.floor((cy + period / 2) / period);
  const vertical = hashAt(word, py, 0, 0xa2e4813f);
  const tx = px * 13 + 3 + word % 7, tz = pz * 13 + 3 + (word >>> 8) % 7;
  const low = py * period - (deep ? 22 : 7) + vertical % 3;
  const high = low + (deep ? 33 + (vertical >>> 8) % 7 : 9 + (vertical >>> 8) % 3);
  const radius = 1.65 + ((word >>> 16) % 44) / 100;
  const footprint = Math.hypot(cx - tx, cz - tz) < radius;
  const dx = x - (tx + .5) * WIDTH, dz = z - (tz + .5) * WIDTH;
  const bottom = low * BAND_HEIGHT + BAND_BOTTOM, top = high * BAND_HEIGHT + BAND_BOTTOM;
  const edge = Math.max(Math.hypot(dx, dz) - radius * WIDTH, bottom - y, y - top);
  return { inside: footprint && cy >= low && cy < high, footprint, strength: smooth(clamp(1 - (edge + 16) / 52)),
    cx: tx, cz: tz, low, high, bottom, top, radius: radius * WIDTH };
}
function phases(seed) {
  let p = words.get(seed);
  if (!p) {
    p = Array.from({ length: 10 }, (_, n) => hashAt(seed, n, 0, 0x97e157ad) * (2 * Math.PI / 4294967296));
    if (words.size >= 24) words.delete(words.keys().next().value);
    words.set(seed, p);
  }
  return p;
}

// Four intersecting world-space volumes. Their wavelengths deliberately exceed a
// district: a procession can follow one tilted plate or cross one chasm for blocks.
function volumes(p, x, y, z) {
  const u = x * Math.cos(p[0]) + z * Math.sin(p[0]);
  const v = -x * Math.sin(p[0]) + z * Math.cos(p[0]);
  const bend = 39 * Math.sin(u / 138 + p[1]) + 13 * Math.sin(y / 73 + p[2]);
  const spine = Math.exp(-((Math.sin((v - bend) / 122 + p[3]) * 5.4) ** 2));
  const chasm = Math.sin((u + 48 * Math.sin(v / 173 + p[4]) + .14 * y) / 153 + p[5]);
  const abyss = smooth(clamp(1 - Math.abs(chasm) * 3.3));
  const plate = y - .12 * u - 15 * Math.sin(v / 137 + p[6]);
  const terrace = Math.exp(-((3.5 * Math.sin(plate / 35 + p[7])) ** 2));
  const hall = smooth(clamp(.57 + .49 * Math.cos(u / 145 + p[8]) + .29 * Math.sin((v + y) / 106 + p[9])));
  return { spine, abyss, terrace, hall };
}
const gradients = [[1,1,0],[-1,1,0],[1,-1,0],[-1,-1,0],[1,0,1],[-1,0,1],
  [1,0,-1],[-1,0,-1],[0,1,1],[0,-1,1],[0,1,-1],[0,-1,-1]];
function simplex(seed, x, y, z, scale) {
  x /= scale; y /= scale; z /= scale;
  const skew = (x + y + z) / 3, i = Math.floor(x + skew), j = Math.floor(y + skew), k = Math.floor(z + skew);
  const unskew = (i + j + k) / 6, a = x - i + unskew, b = y - j + unskew, c = z - k + unskew;
  const rx = Number(a >= b) + Number(a >= c), ry = Number(b > a) + Number(b >= c), rz = 3 - rx - ry;
  function corner(dx, dy, dz, lift) {
    const u = a - dx + lift, v = b - dy + lift, w = c - dz + lift, t = .6 - u*u - v*v - w*w;
    if (t <= 0) return 0;
    const g = gradients[hashAt(seed, i + dx, k + dz, j + dy) % 12];
    return t ** 4 * (g[0]*u + g[1]*v + g[2]*w);
  }
  return 32 * (corner(0,0,0,0) + corner(+(rx === 2), +(ry === 2), +(rz === 2), 1/6) +
    corner(+(rx >= 1), +(ry >= 1), +(rz >= 1), 1/3) + corner(1,1,1,.5));
}
function cellular(seed, x, y, z) {
  x /= 360; y /= 720; z /= 360;
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  let first = Infinity, second = Infinity, basin = 0;
  for (let j = iy - 1; j <= iy + 1; j++) for (let i = ix - 1; i <= ix + 1; i++) for (let k = iz - 1; k <= iz + 1; k++) {
    const word = hashAt(seed, i, k, j), h = n => .26 + .48 * ((word >>> n) & 1023) / 1023;
    const distance = (x - i - h(0)) ** 2 + (y - j - h(10)) ** 2 + (z - k - h(20)) ** 2;
    if (distance < first) { second = first; first = distance; basin = word; }
    else if (distance < second) second = distance;
  }
  return { basin, ridge: 1 - smooth(clamp(3.4 * (Math.sqrt(second) - Math.sqrt(first)))) };
}
function sample(root, x, y, z) {
  const p = phases(root), broad = simplex(root, x, y, z, 1890);
  const warp = simplex(root ^ 0x9fea11bc, x + 812, y, z, 640);
  const u = x + 75 * broad, v = y + 31 * warp, w = z - 83 * warp;
  const macro = volumes(p, u, v, w), { basin, ridge } = cellular(root, u, v, w);
  macro.spine = Math.max(macro.spine, .64 * ridge);
  macro.abyss = Math.max(macro.abyss, wellAt(root, x, y, z).strength);
  return { p, macro, broad: .5 + .5 * broad, detail: .5 + .5 * simplex(root, u, v, w, 208), basin };
}
export const macroAt = (seed, x, y, z) => sample(rootOf(seed), x, y, z).macro;
export function castleFieldAt(seed, x, y, z) {
  const { p, macro, broad, detail, basin } = sample(rootOf(seed), x, y, z);
  const azimuth = p[0] + 4.7 * Math.sin(x / 177 + y / 141 + p[4]) + 2.2 * (detail - .5);
  const tilt = 1.52 * Math.sin(z / 129 - y / 97 + p[9]);
  const axis = [Math.cos(tilt) * Math.cos(azimuth), Math.sin(tilt), Math.cos(tilt) * Math.sin(azimuth)];
  const direction = [ -axis[2], axis[0], axis[2], -axis[0], axis[1], -axis[1] ];
  const face = direction.indexOf(Math.max(...direction));
  const density = clamp(.15 + .32 * broad + .17 * detail + .38 * macro.spine + .29 * macro.terrace + .22 * macro.hall - .66 * macro.abyss);
  const mood = clamp(.13 + .48 * broad + .23 * detail + .26 * macro.hall - .15 * macro.abyss);
  const region = Object.keys(macro).reduce((a, b) => macro[a] >= macro[b] ? a : b);
  // The axis is the continuous orientation field. Only a tile assembler quantizes it.
  return { density, mood, axis, face, orientation: (face + .5) / 6, region, basin, ...macro };
}
export const fieldFace = value => Math.min(5, Math.max(0, Math.floor(value * 6)));
