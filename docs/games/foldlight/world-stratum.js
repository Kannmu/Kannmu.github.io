import { SIZE, MIN_Y, MAX_Y, K, bit, hashAt, index } from './world-grid.js';
import { ARCH } from './world-grammar.js';
import { coreSite, skyAt } from './world-sky.js';
import { solveHorizontalStrip } from './world-strip.js';

export { coreAt, coreSite, skyAt, skyBandPresent } from './world-sky.js';
const LAST = SIZE - 1;
export const stratumLevel = (seed, cy) => cy === 1 ? MIN_Y + 1 : cy === 0 ? 0 : (hashAt(seed, cy, 0, 0x77290cab) % 3) - 1;

// A strip is indexed by (distance along the surface, height), not clockwise.
// Both districts use the literal same gate sockets and independently derive
// the two exact shells, including their corners and vertical contacts.
export const horizontalStrip = (word, cx, cz, cy, face) =>
  solveHorizontalStrip(word, cx, cz, cy, face, stratumLevel(word, cy));

export function stratumSockets(word, cx, cz, cy, d) {
  if (d < 4) return horizontalStrip(word, cx, cz, cy, d).filter(socket => socket.walk);
  const plane = cy + Number(d === 4);
  const site = plane <= 0 || plane === 1 && skyAt(word, cx, cz) ? coreSite(word, cx, cz) : null;
  return site ? [{ x: site.x, z: site.z, kind: K.core, dir: site.dir }] : [];
}

export const stripIndex = (lane, y, d) => index(d === 1 ? LAST : d === 3 ? 0 : lane, y,
  d === 0 ? 0 : d === 2 ? LAST : lane);

export function coreState(site, sky, level, cy, y) {
  if (!site || cy === 1 && (!sky || y > MIN_Y + 2)) return null;
  const out = y === level ? bit(site.dir) : 0;
  return { kind: K.core, ports: out, dir: site.dir, typed: out, frontage: ARCH,
    cap: (cy === 0 && !sky && y === MAX_Y) || (cy === 1 && y === MIN_Y + 2) };
}
