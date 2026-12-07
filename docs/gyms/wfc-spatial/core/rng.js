// Byte-stable 32-bit seed mixing; only unsigned integer math influences generation.
export function hash32(...parts) {
  let h = 0x811c9dc5;
  for (const part of parts) {
    const s = String(part);
    for (let i = 0; i < s.length; i++) {
      const c = s.charCodeAt(i);
      h = Math.imul(h ^ (c & 255), 0x01000193);
      h = Math.imul(h ^ (c >>> 8), 0x01000193);
    }
    h = Math.imul(h ^ 0xff, 0x01000193);
  }
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

export function createRng(...seed) {
  let state = hash32(...seed);
  const uint32 = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let x = Math.imul(state ^ (state >>> 15), state | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return (x ^ (x >>> 14)) >>> 0;
  };
  const next = () => uint32() / 0x100000000;
  const int = n => {
    if (!Number.isSafeInteger(n) || n < 1 || n > 0x100000000) throw new RangeError('Invalid RNG integer range');
    const cutoff = 0x100000000 - 0x100000000 % n;
    let x;
    do { x = uint32(); } while (x >= cutoff);
    return x % n;
  };
  const shuffle = values => {
    const result = Array.from(values);
    for (let i = result.length - 1; i > 0; i--) {
      const j = int(i + 1);
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  };
  return { next, uint32, int, shuffle, pick: values => values[int(values.length)] };
}
