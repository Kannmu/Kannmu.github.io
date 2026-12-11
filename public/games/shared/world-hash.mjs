// Deterministic 32-bit world-generation/checksum primitives, not cryptographic hashes.
export const FNV32_OFFSET = 0x811c9dc5;
export const fnv32Step = (word, value) => Math.imul(word ^ value, 0x01000193);

// The game seed contract folds one Unicode code point per step, not UTF-8 bytes
// or UTF-16 code units. The caller owns default values and normalization.
export function hashSeedCodePoints(text) {
  let word = FNV32_OFFSET;
  for (const char of text) word = fnv32Step(word, char.codePointAt(0));
  return word >>> 0;
}

export function mixUint32(word) {
  word = Math.imul(word ^ (word >>> 16), 0x7feb352d);
  word = Math.imul(word ^ (word >>> 15), 0x846ca68b);
  return (word ^ (word >>> 16)) >>> 0;
}
