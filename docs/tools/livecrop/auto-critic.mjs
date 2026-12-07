// Runtime for the automatic composition critic. The scorer sees only the
// rendered crop and its displayed aspect ratio. Larger logits rank higher.
import { appearanceFeatures, FEATURE_COUNT as FEATURES, VIEW_SIDE } from '../shared/composition-features.mjs';
export { VIEW_SIDE };
const HIDDEN = 64;
const FLOATS = FEATURES * (HIDDEN + 2) + 2 * HIDDEN + 1;
const BYTES = 10 + FLOATS * 4;
const W = FEATURES * 2;
const B = W + FEATURES * HIDDEN;
const END = B + HIDDEN;
const URL_META = new URL('./auto-model.json', import.meta.url);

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
  return Object.freeze({ weights, extract: appearanceFeatures() });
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
  const { weights, extract } = model;
  const feat = extract(rgb, ratio);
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
