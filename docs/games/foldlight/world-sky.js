import { SIZE, hashAt, seedHash } from './world-grid.js';

export const TOP_BAND = 1;

export function coreAt(word, cx, cz) {
  const mx = Math.floor(cx / 2), mz = Math.floor(cz / 2);
  const choice = hashAt(word, mx, mz, 0x7ffc9709) & 3;
  return cx === 2 * mx + (choice & 1) && cz === 2 * mz + (choice >>> 1);
}

export function coreSite(word, cx, cz) {
  if (!coreAt(word, cx, cz)) return null;
  const orientation = hashAt(word, cx, cz, 0x816df224) & 7;
  const [x, z] = corePoint(orientation, 1, 1);
  return { x, z, dir: coreDirection(orientation, 1), orientation };
}

export const coreDirection = (orientation, dir) => ((orientation & 3) + (orientation & 4 ? 3 - dir : dir)) & 3;
export const corePoint = (orientation, x, z) => {
  if (orientation & 4) [x, z] = [z, x];
  const last = SIZE - 1;
  switch (orientation & 3) {
    case 1: return [last - z, x];
    case 2: return [last - x, last - z];
    case 3: return [z, last - x];
    default: return [x, z];
  }
};

export const skyAt = (word, cx, cz) => coreAt(word, cx, cz) && !(hashAt(word, cx, cz, 0x67d3a9d1) & 1);
export const inSkyFootprint = (site, x, z) => Boolean(site && Math.abs(x - site.x) <= 5 && Math.abs(z - site.z) <= 5);
export const skyBandPresent = (seed, cx, cz) => skyAt(seedHash(seed), cx, cz);
