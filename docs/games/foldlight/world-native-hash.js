// Include the high word of every signed lattice coordinate; using x|0 alone
// aliases districts separated by 2^32. No mutable RNG stream is shared.
function mix(x) {
  x = Math.imul(x ^ x >>> 16, 0x7feb352d);
  x = Math.imul(x ^ x >>> 15, 0x846ca68b);
  return (x ^ x >>> 16) >>> 0;
}
export function seedWord(seed) {
  let value = 2166136261;
  for (const c of String(seed ?? 0)) value = Math.imul(value ^ c.codePointAt(0), 16777619);
  return mix(value);
}
const fold = (h,x) => mix(mix(h ^ x) ^ Math.floor(x / 4294967296));
export const at = (seed,x,y,z,salt=0) => fold(fold(fold(mix(seed ^ salt), x), y), z);
export const unit = word => word / 4294967296;
export const mod = (x,n) => x - n * Math.floor(x/n);
