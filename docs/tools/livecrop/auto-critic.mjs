// Runtime for the automatic composition critic. The scorer sees only the
// rendered crop and its displayed aspect ratio. Larger logits rank higher.
export const VIEW_SIDE = 40;
const GRID = 5;
const CELL = VIEW_SIDE / GRID;
const CHANNELS = 20;
const PIXELS = VIEW_SIDE * VIEW_SIDE;
const FEATURES = GRID * GRID * CHANNELS + 1;
const HIDDEN = 64;
const FLOATS = FEATURES * (HIDDEN + 2) + 2 * HIDDEN + 1;
const BYTES = 10 + FLOATS * 4;
const W = FEATURES * 2;
const B = W + FEATURES * HIDDEN;
const END = B + HIDDEN;
const BIN_ANGLE = Math.fround(8 / Math.PI);
const CELL_AVG = 1 / (CELL * CELL);
const URL_META = new URL('./auto-model.json', import.meta.url);

// Screen coordinates are reused for every crop, including the clamped
// stencils at the outermost sample and the per-cell feature destinations.
const low = new Uint8Array(VIEW_SIDE);
const high = new Uint8Array(VIEW_SIDE);
const low2 = new Uint8Array(VIEW_SIDE);
const high2 = new Uint8Array(VIEW_SIDE);
const tile = new Uint16Array(VIEW_SIDE);
for (let i = 0; i < VIEW_SIDE; i++) {
  low[i] = Math.max(0, i - 1);
  high[i] = Math.min(VIEW_SIDE - 1, i + 1);
  low2[i] = Math.max(0, i - 2);
  high2[i] = Math.min(VIEW_SIDE - 1, i + 2);
  tile[i] = Math.floor(i / CELL) * CHANNELS;
}

async function fetchCritic() {
  const manifest = await fetch(URL_META, { cache: 'no-cache' });
  if (!manifest.ok) throw new Error(`Composition manifest unavailable (${manifest.status})`);
  const meta = await manifest.json();
  if (!meta || meta.schema !== 1 || meta.bytes !== BYTES || meta.viewSide !== VIEW_SIDE ||
      meta.features !== FEATURES || meta.hidden !== HIDDEN || typeof meta.sha256 !== 'string' ||
      !/^[a-f0-9]{64}$/.test(meta.sha256) || meta.artifact !== `auto-critic-${meta.sha256.slice(0, 12)}.bin`) {
    throw new Error('Invalid composition model manifest');
  }
  const response = await fetch(new URL(meta.artifact, URL_META), { cache: 'force-cache' });
  if (!response.ok) throw new Error(`Composition weights unavailable (${response.status})`);
  const raw = await response.arrayBuffer();
  if (raw.byteLength !== BYTES) throw new Error('Invalid composition model length');
  const dv = new DataView(raw);
  if (dv.getUint32(0) !== 0x4c434131 || dv.getUint16(4, true) !== VIEW_SIDE ||
      dv.getUint16(6, true) !== FEATURES || dv.getUint16(8, true) !== HIDDEN) {
    throw new Error('Invalid composition model header');
  }
  const digest = new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', raw));
  const hex = Array.from(digest, x => x.toString(16).padStart(2, '0')).join('');
  if (hex !== meta.sha256) throw new Error('Composition model fingerprint mismatch');
  const weights = new Float32Array(FLOATS);
  for (let i = 0; i < FLOATS; i++) {
    const value = dv.getFloat32(10 + i * 4, true);
    if (!Number.isFinite(value) || (i >= FEATURES && i < W && value <= 0)) {
      throw new Error('Invalid composition model values');
    }
    weights[i] = value;
  }
  return Object.freeze({ weights, lum: new Float32Array(PIXELS), feat: new Float64Array(FEATURES) });
}

let loaded;
export async function loadCritic() {
  loaded ??= fetchCritic().catch(error => {
    loaded = undefined;
    throw error;
  });
  return loaded;
}

// OpenCV features and dense weights are kept in training order. Float64
// accumulation mirrors NumPy bincount and keeps cross-platform error small.
export function scoreView(model, rgb, ratio = 1) {
  if (!(rgb instanceof Uint8Array || rgb instanceof Uint8ClampedArray) || rgb.length !== PIXELS * 3 ||
      !Number.isFinite(ratio) || ratio <= 0) throw new TypeError('Invalid rendered composition view');
  const { weights, lum, feat } = model;
  feat.fill(0);
  let avg = 0;
  for (let i = 0, j = 0; i < PIXELS; i++, j += 3) {
    const r = rgb[j] / 255;
    const g = rgb[j + 1] / 255;
    const b = rgb[j + 2] / 255;
    lum[i] = r * .299 + g * .587 + b * .114;
    avg += lum[i];
  }
  avg /= PIXELS;
  for (let y = 0; y < VIEW_SIDE; y++) {
    const row = y * VIEW_SIDE;
    const yp = high[y] * VIEW_SIDE;
    const yn = low[y] * VIEW_SIDE;
    const yp2 = high2[y] * VIEW_SIDE;
    const yn2 = low2[y] * VIEW_SIDE;
    const dest = tile[y] * GRID;
    for (let x = 0; x < VIEW_SIDE; x++) {
      const i = row + x;
      const k = dest + tile[x];
      const j = i * 3;
      const r = rgb[j];
      const g = rgb[j + 1];
      const b = rgb[j + 2];
      const l = lum[i];
      const right = lum[row + high[x]];
      const down = lum[yp + x];
      const dx = (right - lum[row + low[x]]) * .5;
      const dy = (down - lum[yn + x]) * .5;
      const e = dx * dx + dy * dy;
      feat[k] += l;
      feat[k + 1] += l * l;
      feat[k + 2] += (Math.max(r, g, b) - Math.min(r, g, b)) / 255;
      feat[k + 3] += (r - g) / 255;
      feat[k + 4] += (b - g) / 255;
      feat[k + 5] += Math.abs(dx);
      feat[k + 6] += Math.abs(dy);
      feat[k + 7] += Math.abs(lum[row + high2[x]] - lum[row + low2[x]]) * .5;
      feat[k + 8] += Math.abs(lum[yp2 + x] - lum[yn2 + x]) * .5;
      feat[k + 9] += e;
      feat[k + 10] += Math.abs(l - right - down + lum[yp + high[x]]);
      feat[k + 11] += Math.abs(l - avg);
      if (e > 0) {
        const az = Math.atan2(dy, dx) * BIN_ANGLE;
        const bin = Math.floor(az);
        const mix = az - bin;
        const m = Math.sqrt(e);
        feat[k + 12 + (bin & 7)] += (1 - mix) * m;
        feat[k + 12 + ((bin + 1) & 7)] += mix * m;
      }
    }
  }
  for (let i = 0; i < FEATURES - 1; i++) feat[i] *= CELL_AVG;
  feat[FEATURES - 1] = Math.log(Math.max(.25, Math.min(4, ratio)));
  for (let i = 0; i < FEATURES; i++) feat[i] = (feat[i] - weights[i]) * weights[i + FEATURES];

  let score = weights[END + HIDDEN];
  let ix = W;
  for (let h = 0; h < HIDDEN; h++) {
    let sum = weights[B + h];
    for (let i = 0; i < FEATURES; i++) sum += feat[i] * weights[ix++];
    if (sum > 0) score += sum * weights[END + h];
  }
  return score;
}
