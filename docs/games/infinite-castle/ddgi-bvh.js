// Ten bits per axis, interleaved into the 30-bit Morton centroid key.
function spread10(v) {
  v = (v | v << 16) & 0x030000ff;
  v = (v | v << 8) & 0x0300f00f;
  v = (v | v << 4) & 0x030c30c3;
  return (v | v << 2) & 0x09249249;
}

// Low 24 bits address a triangle. Do not retain the old collision-hull demo's
// 524288 triangle cap: a single full-detail, render-identical district exceeds it.
export const MAX_TRIANGLES = 0x1000000;
export const BRANCH = 0xffffffff;

// Input: ABC + linear outgoing radiance, four xyz triples per triangle.
// Output: depth-first, threaded radix tree. A miss jumps over the subtree;
// a leaf holds up to four contiguous triangles in Morton order. No GPU stack.
export function* buildMortonLBVH(input, materials) {
  const n = input.length / 12;
  if (!Number.isInteger(n) || !n || n > MAX_TRIANGLES) throw new RangeError('DDGI triangle count');
  const lo = [Infinity, Infinity, Infinity], hi = lo.map(x => -x);
  const centroids = new Float32Array(n * 3);
  const keys = new Uint32Array(n), order = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    order[i] = i;
    for (let k = 0; k < 3; k++) {
      const j = i * 12 + k;
      const c = (input[j] + input[j + 3] + input[j + 6]) / 3;
      if (!Number.isFinite(c) || !Number.isFinite(input[j + 9])) throw new RangeError('DDGI nonfinite triangle');
      centroids[i * 3 + k] = c;
      lo[k] = Math.min(lo[k], c); hi[k] = Math.max(hi[k], c);
    }
    if ((i & 1023) === 1023) yield;
  }
  const scale = lo.map((v, k) => 1023 / (hi[k] - v || 1));
  for (let i = 0; i < n; i++) {
    let code = 0;
    for (let k = 0; k < 3; k++) {
      const q = Math.max(0, Math.min(1023, Math.round((centroids[i * 3 + k] - lo[k]) * scale[k])));
      code |= spread10(q) << k;
    }
    keys[i] = code;
    if ((i & 2047) === 2047) yield;
  }
  // Stable 3-pass radix sort (bounded work per yield even for coincident faces).
  let sorted = order, scratch = new Uint32Array(n);
  for (let shift = 0; shift < 30; shift += 10) {
    const bins = new Uint32Array(1024);
    for (let j = 0; j < n; j++) {
      bins[(keys[sorted[j]] >>> shift) & 1023]++;
      if ((j & 8191) === 8191) yield;
    }
    let sum = 0;
    for (let k = 0; k < 1024; k++) { const count = bins[k]; bins[k] = sum; sum += count; }
    for (let j = 0; j < n; j++) {
      const id = sorted[j];
      scratch[bins[(keys[id] >>> shift) & 1023]++] = id;
      if ((j & 8191) === 8191) yield;
    }
    [sorted, scratch] = [scratch, sorted];
  }

  if (materials && (!(materials instanceof Uint8Array) || materials.length !== n)) throw new RangeError('DDGI material count');
  const triangles = new Float32Array(input.length);
  const packed = new Uint32Array(triangles.buffer);
  // Four-triangle leaves normally need fewer than n nodes. Grow only for a
  // particularly skewed radix distribution; publish only the used prefix.
  let words = new Float32Array(Math.min(n, 2*n-1) * 8), uint = new Uint32Array(words.buffer);
  let used = 0;
  function* emit(begin, end) {
    const id = used++, base = id * 8;
    if(base===words.length) {
      const enlarged=new Float32Array(Math.min(2*n-1,2*id)*8);
      enlarged.set(words); words=enlarged; uint=new Uint32Array(words.buffer);
    }
    if ((id & 511) === 511) yield;
    if (end - begin <= 4) {
      // Low 24 bits: first triangle; high 8: length minus one.
      uint[base + 7] = begin | (end - begin - 1) << 24;
      for (let k = 0; k < 3; k++) {
        let min = Infinity, max = -Infinity;
        for (let j = begin; j < end; j++) {
          const v = sorted[j] * 12 + k, a = input[v], b = input[v + 3], c = input[v + 6];
          min = Math.min(min, a, b, c); max = Math.max(max, a, b, c);
          triangles[j * 12 + k] = a;
          triangles[j * 12 + 4 + k] = b - a;
          triangles[j * 12 + 8 + k] = c - a;
          if (materials) {
            // Exactly one byte of the first padding word; no float conversion on GPU.
            if (k === 0) packed[j * 12 + 3] = materials[sorted[j]];
          } else triangles[j * 12 + k * 4 + 3] = Math.max(0, input[v + 9]);
        }
        words[base + k] = min - .0001;
        words[base + k + 4] = max + .0001;
      }
    } else {
      const first = keys[sorted[begin]], last = keys[sorted[end - 1]];
      let split = (begin + end) >>> 1;
      if (first !== last) {
        // Split at the highest differing Morton bit; identical keys split at median.
        const bit = 1 << (31 - Math.clz32(first ^ last));
        let left = begin + 1, right = end - 1;
        while (left < right) {
          const mid = (left + right) >>> 1;
          if (keys[sorted[mid]] & bit) right = mid; else left = mid + 1;
        }
        split = left;
      }
      const a = yield* emit(begin, split), b = yield* emit(split, end);
      uint[base + 7] = BRANCH;
      for (let k = 0; k < 3; k++) {
        words[base + k] = Math.min(words[a * 8 + k], words[b * 8 + k]);
        words[base + 4 + k] = Math.max(words[a * 8 + 4 + k], words[b * 8 + 4 + k]);
      }
    }
    uint[base + 3] = used;
    return id;
  }
  yield* emit(0, n);
  return { nodes: words.subarray(0, used * 8), triangles };
}
