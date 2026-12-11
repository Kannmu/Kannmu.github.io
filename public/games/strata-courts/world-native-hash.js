import { hashSeedCodePoints, mixUint32 as mix } from '../shared/world-hash.mjs';

// Include the high word of every signed lattice coordinate; using x|0 alone
// aliases districts separated by 2^32. No mutable RNG stream is shared.
export function seedWord(seed) {
  return mix(hashSeedCodePoints(String(seed ?? 0)));
}
const fold = (h,x) => mix(mix(h ^ x) ^ Math.floor(x / 4294967296));
export const at = (seed,x,y,z,salt=0) => fold(fold(fold(mix(seed ^ salt), x), y), z);
export const unit = word => word / 4294967296;
export const mod = (x,n) => x - n * Math.floor(x/n);
