// QR Code Model 2, ISO/IEC 18004: versions 1–40 at error correction level L.
// Byte mode uses UTF-8 (ECI assignment 26 when the payload is not ASCII).
const ECC_WORDS = [
  0, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28,
  28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30,
];
const BLOCKS = [
  0, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8,
  8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25,
];
const QUIET_ZONE = 4;

function alignmentCenters(version, size) {
  if (version === 1) return [];
  const count = Math.floor(version / 7) + 2;
  const step = version === 32 ? 26 : 2 * Math.ceil((size - 13) / (2 * count - 2));
  return [6, ...Array.from({ length: count - 1 }, (_, i) => size - 7 - (count - 2 - i) * step)];
}

function dataCapacity(version) {
  // Symbol area minus finder, timing, format, alignment and version modules.
  let modules = (16 * version + 128) * version + 64;
  if (version >= 2) {
    const count = Math.floor(version / 7) + 2;
    modules -= (25 * count - 10) * count - 55;
    if (version >= 7) modules -= 36;
  }
  return Math.floor(modules / 8) - ECC_WORDS[version] * BLOCKS[version];
}

function dataWords(bytes, eci, countBits, capacity) {
  const data = new Uint8Array(capacity);
  let offset = 0;
  function append(value, width) {
    for (let shift = width - 1; shift >= 0; shift--, offset++) {
      data[offset >>> 3] |= ((value >>> shift) & 1) << (7 - (offset & 7));
    }
  }
  if (eci) {
    append(0b0111, 4);
    append(26, 8);
  }
  append(0b0100, 4);
  append(bytes.length, countBits);
  for (const byte of bytes) append(byte, 8);
  // Terminator and byte alignment are both zero; the rest alternates pad words.
  let pad = 0xec;
  for (let i = Math.ceil((offset + Math.min(4, capacity * 8 - offset)) / 8); i < capacity; i++) {
    data[i] = pad;
    pad = pad === 0xec ? 0x11 : 0xec;
  }
  return data;
}

function gfMultiply(a, b) {
  let product = 0;
  while (b) {
    if (b & 1) product ^= a;
    a = (a << 1) ^ (a & 0x80 ? 0x11d : 0);
    b >>>= 1;
  }
  return product;
}

function interleave(data, version) {
  const count = BLOCKS[version];
  const degree = ECC_WORDS[version];
  const shortSize = Math.floor(data.length / count);
  const longBlocks = data.length % count;
  // Reed–Solomon generator: product of (x + 2^i) in GF(256).
  let generator = [1];
  for (let i = 0, root = 1; i < degree; i++, root = gfMultiply(root, 2)) {
    const next = [...generator, 0];
    for (let j = 0; j < generator.length; j++) next[j + 1] ^= gfMultiply(generator[j], root);
    generator = next;
  }
  const blocks = [];
  const remainders = [];
  for (let i = 0, offset = 0; i < count; i++) {
    const length = shortSize + (i >= count - longBlocks ? 1 : 0);
    const block = data.subarray(offset, offset + length);
    offset += length;
    blocks.push(block);
    // Synthetic division of x^degree times the block by the generator.
    const dividend = new Uint8Array(length + degree);
    dividend.set(block);
    for (let j = 0; j < length; j++) {
      const factor = dividend[j];
      if (factor) for (let k = 1; k <= degree; k++) dividend[j + k] ^= gfMultiply(generator[k], factor);
    }
    remainders.push(dividend.subarray(length));
  }
  const words = new Uint8Array(data.length + count * degree);
  let offset = 0;
  for (let i = 0; i <= shortSize; i++) {
    for (const block of blocks) if (i < block.length) words[offset++] = block[i];
  }
  for (let i = 0; i < degree; i++) {
    for (const remainder of remainders) words[offset++] = remainder[i];
  }
  return words;
}

const bitAt = (value, shift) => (value >>> shift) & 1;

function withBch(value, degree, generator) {
  const shifted = value << degree;
  let remainder = shifted;
  for (let i = 31 - Math.clz32(shifted); i >= degree; i--) {
    if (bitAt(remainder, i)) remainder ^= generator << (i - degree);
  }
  return shifted | remainder;
}

function writeFormat(matrix, mask) {
  const n = matrix.length;
  const format = withBch(0b01000 | mask, 10, 0x537) ^ 0x5412; // level L = 01
  for (let i = 0; i < 6; i++) matrix[i][8] = bitAt(format, i);
  matrix[7][8] = bitAt(format, 6);
  matrix[8][8] = bitAt(format, 7);
  matrix[8][7] = bitAt(format, 8);
  for (let i = 9; i < 15; i++) matrix[8][14 - i] = bitAt(format, i);
  for (let i = 0; i < 8; i++) matrix[8][n - 1 - i] = bitAt(format, i);
  for (let i = 8; i < 15; i++) matrix[n - 15 + i][8] = bitAt(format, i);
  matrix[n - 8][8] = 1;
}

function functionModules(version) {
  const n = 4 * version + 17;
  const matrix = Array.from({ length: n }, () => Array(n).fill(null));
  for (let i = 0; i < n; i++) matrix[6][i] = matrix[i][6] = 1 - (i % 2);
  function square(cx, cy, radius, dark) {
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        const x = cx + dx, y = cy + dy;
        if (x >= 0 && y >= 0 && x < n && y < n) matrix[y][x] = Number(dark(Math.max(Math.abs(dx), Math.abs(dy))));
      }
    }
  }
  for (const [x, y] of [[3, 3], [n - 4, 3], [3, n - 4]]) square(x, y, 4, d => d !== 2 && d !== 4);
  const centers = alignmentCenters(version, n);
  const last = centers.at(-1);
  for (const y of centers) {
    for (const x of centers) {
      if ((y === 6 && (x === 6 || x === last)) || (y === last && x === 6)) continue;
      square(x, y, 2, d => d !== 1);
    }
  }
  writeFormat(matrix, 0); // Reserve both copies before placing data.
  if (version >= 7) {
    const info = withBch(version, 12, 0x1f25);
    for (let i = 0; i < 18; i++) {
      const a = n - 11 + (i % 3), b = Math.floor(i / 3);
      matrix[b][a] = matrix[a][b] = bitAt(info, i);
    }
  }
  return matrix;
}

const MASKS = [
  (x, y) => (x + y) % 2 === 0,
  (_x, y) => y % 2 === 0,
  x => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(y / 2) + Math.floor(x / 3)) % 2 === 0,
  (x, y) => (x * y) % 2 + (x * y) % 3 === 0,
  (x, y) => ((x * y) % 2 + (x * y) % 3) % 2 === 0,
  (x, y) => ((x + y) % 2 + (x * y) % 3) % 2 === 0,
];

function fillData(matrix, words, mask) {
  const n = matrix.length;
  let offset = 0;
  for (let right = n - 1, up = true; right > 0; right -= 2, up = !up) {
    if (right === 6) right--; // Skip the vertical timing column.
    for (let i = 0; i < n; i++) {
      const y = up ? n - 1 - i : i;
      for (let x = right; x >= right - 1; x--) {
        if (matrix[y][x] !== null) continue;
        const bit = bitAt(words[offset >>> 3] ?? 0, 7 - (offset & 7)); // Remainder modules start at zero.
        matrix[y][x] = bit ^ MASKS[mask](x, y);
        offset++;
      }
    }
  }
}

function linePenalty(line, n) {
  const runs = [0]; // Alternating light/dark runs, starting with light.
  let color = 0;
  for (let i = 0; i < n; i++) {
    const next = line(i);
    if (next !== color) runs.push(0);
    runs[runs.length - 1]++;
    color = next;
  }
  let score = runs.reduce((sum, length) => sum + (length >= 5 ? length - 2 : 0), 0);
  // Include the light surroundings when checking runs resembling finder patterns.
  runs[0] += n;
  if (color) runs.push(n);
  else runs[runs.length - 1] += n;
  for (let i = 1; i + 5 < runs.length; i += 2) {
    const unit = runs[i];
    if (runs[i + 1] !== unit || runs[i + 2] !== 3 * unit || runs[i + 3] !== unit || runs[i + 4] !== unit) continue;
    if (runs[i - 1] >= 4 * unit && runs[i + 5] >= unit) score += 40;
    if (runs[i + 5] >= 4 * unit && runs[i - 1] >= unit) score += 40;
  }
  return score;
}

function penalty(matrix) {
  const n = matrix.length;
  let score = 0, dark = 0;
  for (let y = 0; y < n; y++) {
    score += linePenalty(x => matrix[y][x], n) + linePenalty(x => matrix[x][y], n);
    for (let x = 0; x < n; x++) {
      const bit = matrix[y][x];
      dark += bit;
      if (x && y && bit === matrix[y - 1][x] && bit === matrix[y][x - 1] && bit === matrix[y - 1][x - 1]) score += 3;
    }
  }
  const area = n * n;
  return score + 10 * Math.floor(Math.abs(20 * dark - 10 * area) / area);
}

/**
 * Return a fresh matrix of 0/1 modules without the quiet zone.
 * Supports up to 2953 ASCII bytes or 2952 UTF-8 bytes with ECI.
 * TextEncoder replaces unpaired UTF-16 surrogates with U+FFFD.
 * Throws RangeError if the payload does not fit any version.
 */
export function encodeQr(text) {
  if (typeof text !== 'string') throw new TypeError('QR text must be a string');
  const tooLong = () => new RangeError('QR text exceeds the byte capacity of QR Code Model 2');
  // UTF-8 never uses fewer bytes than the input has UTF-16 code units.
  if (text.length > dataCapacity(40) - 3) throw tooLong();
  const bytes = new TextEncoder().encode(text);
  const eci = bytes.some(byte => byte >= 0x80);
  let version = 1, capacity, countBits;
  for (; version <= 40; version++) {
    capacity = dataCapacity(version);
    countBits = version < 10 ? 8 : 16;
    if (4 + countBits + (eci ? 12 : 0) + bytes.length * 8 <= capacity * 8) break;
  }
  if (version > 40) throw tooLong();

  const words = interleave(dataWords(bytes, eci, countBits, capacity), version);
  const base = functionModules(version);
  let best, bestScore = Infinity;
  for (let mask = 0; mask < MASKS.length; mask++) {
    const matrix = base.map(row => row.slice());
    fillData(matrix, words, mask);
    writeFormat(matrix, mask);
    const score = penalty(matrix);
    if (score < bestScore) {
      best = matrix;
      bestScore = score;
    }
  }
  return best;
}

/** Resize and paint a 2D canvas at an integer pixel scale, with a four-module quiet zone. */
export function renderQr(canvas, text, { scale = 6 } = {}) {
  if (!Number.isSafeInteger(scale) || scale < 1) throw new RangeError('QR scale must be a positive integer');
  const matrix = encodeQr(text);
  const size = (matrix.length + 2 * QUIET_ZONE) * scale;
  if (size > 0xffffffff) throw new RangeError('QR canvas dimensions are too large');
  const context = canvas.getContext('2d');
  if (!context) throw new TypeError('QR rendering requires a 2D canvas context');
  canvas.width = canvas.height = size;
  context.fillStyle = '#fff';
  context.fillRect(0, 0, size, size);
  context.fillStyle = '#000';
  for (let y = 0; y < matrix.length; y++) {
    for (let x = 0; x < matrix.length; x++) {
      if (matrix[y][x]) context.fillRect((x + QUIET_ZONE) * scale, (y + QUIET_ZONE) * scale, scale, scale);
    }
  }
}
