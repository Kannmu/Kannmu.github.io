import { appearanceFeatures, FEATURE_COUNT, VIEW_SIDE } from '../shared/composition-features.mjs';

export { VIEW_SIDE };
const MANIFEST = new URL('./model.json', import.meta.url);
const HEADER_BYTES = 10;
const maxHidden = 64;

function floatCount(hidden) {
  return 2 * FEATURE_COUNT + (hidden ? hidden * (FEATURE_COUNT + 2) : FEATURE_COUNT) + 1;
}

function validateManifest(meta) {
  if (!meta || meta.schema !== 1 || typeof meta.version !== 'string' ||
      !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/.test(meta.version) ||
      meta.viewSide !== VIEW_SIDE || meta.features !== FEATURE_COUNT ||
      !Number.isInteger(meta.hidden) || meta.hidden < 0 || meta.hidden > maxHidden ||
      meta.bytes !== HEADER_BYTES + 4 * floatCount(meta.hidden) ||
      typeof meta.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(meta.sha256) ||
      meta.artifact !== `culling-${meta.sha256.slice(0, 12)}.bin` ||
      !Number.isFinite(meta.calibration?.slope) || meta.calibration.slope <= 0 ||
      !Number.isFinite(meta.calibration?.intercept)) throw new Error('Invalid culling model manifest');
}

async function getModel() {
  const request = (url, cache) => fetch(url, {
    cache, mode: 'same-origin', credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(20_000),
  });
  const description = await request(MANIFEST, 'no-cache');
  if (!description.ok) throw new Error('Culling model manifest unavailable');
  const meta = await description.json();
  validateManifest(meta);
  const binary = await request(new URL(meta.artifact, MANIFEST), 'force-cache');
  if (!binary.ok) throw new Error('Culling model weights unavailable');
  const raw = await binary.arrayBuffer();
  if (raw.byteLength !== meta.bytes) throw new Error('Invalid culling model length');
  const view = new DataView(raw);
  if (view.getUint32(0) !== 0x4b435531 || view.getUint16(4, true) !== VIEW_SIDE ||
      view.getUint16(6, true) !== FEATURE_COUNT || view.getUint16(8, true) !== meta.hidden) {
    throw new Error('Invalid culling model header');
  }
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', raw));
  if (Array.from(hash, byte => byte.toString(16).padStart(2, '0')).join('') !== meta.sha256) {
    throw new Error('Culling model fingerprint mismatch');
  }
  const weights = new Float32Array(floatCount(meta.hidden));
  for (let i = 0; i < weights.length; ++i) {
    const v = view.getFloat32(HEADER_BYTES + 4 * i, true);
    if (!Number.isFinite(v) || (i >= FEATURE_COUNT && i < FEATURE_COUNT * 2 && v <= 0)) {
      throw new Error('Invalid culling model weights');
    }
    weights[i] = v;
  }
  return makeScorer(meta, weights);
}

function makeScorer({ version, hidden, calibration: { slope, intercept } }, weights) {
  const extract = appearanceFeatures();
  const start = FEATURE_COUNT * 2;
  const bias = start + FEATURE_COUNT * hidden;
  const head = bias + hidden;
  return Object.freeze({ version, scoreView(rgb, aspect) {
    const features = extract(rgb, aspect);
    for (let i = 0; i < FEATURE_COUNT; ++i) features[i] = (features[i] - weights[i]) * weights[i + FEATURE_COUNT];
    let logit = weights[weights.length - 1];
    if (hidden) {
      let ix = start;
      for (let unit = 0; unit < hidden; ++unit) {
        let activation = weights[bias + unit];
        for (let i = 0; i < FEATURE_COUNT; ++i) activation += features[i] * weights[ix++];
        if (activation > 0) logit += activation * weights[head + unit];
      }
    } else {
      for (let i = 0; i < FEATURE_COUNT; ++i) logit += features[i] * weights[start + i];
    }
    // Use the unrounded logit for ranking even at the tails of the sigmoid.
    return { logit, score: 100 / (1 + Math.exp(-(slope * logit + intercept))) };
  } });
}

let loaded;
export function loadScorer() {
  loaded ??= getModel().catch(error => { loaded = undefined; throw error; });
  return loaded;
}
