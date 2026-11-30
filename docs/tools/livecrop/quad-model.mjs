import {SIDE, infer as inferRects} from './engine.mjs';
import {edgeLengths, quadHomography, validQuad} from './quad.mjs';

export const QUAD_MODEL_FILE = 'quad-model-v1-65c16ff9.bin';
export const QUAD_MODEL_SHA256 = '65c16ff90de528fbc11e89a8c611edab1d2adb479ba1f944682f3989faf4c556';
export const CONTOUR_GATE = 0.906525194644928;
const COEFFICIENTS = 48821;
const BASE = [.12, .12, .88, .12, .88, .88, .12, .88];
const UNIT = [0, 0, 1, 0, 1, 1, 0, 1];
const clamp = v => Math.max(0, Math.min(1, v));

export function unpackQuadModel(buffer) {
  const v = new DataView(buffer);
  if (v.byteLength !== 8 + 2 * COEFFICIENTS || v.getUint32(0) !== 0x4c435131 ||
      v.getUint32(4, true) !== COEFFICIENTS) throw Error('quad model format');
  const fp = new Float32Array(COEFFICIENTS);
  for (let i = 0; i < fp.length; i++) {
    const n = v.getUint16(8 + i * 2, true), e = (n >>> 10) & 31, m = n & 1023;
    if (e === 31) throw Error('non-finite quad model coefficient');
    fp[i] = (n & 0x8000 ? -1 : 1) * (e ? 2 ** (e - 15) * (1 + m / 1024) : m * 2 ** -24);
  }
  let cursor = 0;
  const next = n => fp.subarray(cursor, cursor += n);
  return [[3 * 3 * 3, 12], [3 * 3 * 12, 20], [3 * 3 * 20, 24], [864, 48], [48, 9]]
    .map(([input, output]) => ({weights: next(input * output), bias: next(output)}));
}

let loading;
export function loadQuadModel() {
  return loading ??= (async () => {
    const res = await fetch(new URL(QUAD_MODEL_FILE, import.meta.url));
    if (!res.ok) throw Error('quad model download');
    const buf = await res.arrayBuffer();
    if (globalThis.crypto?.subtle) {
      const hash = new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', buf));
      if (Array.from(hash, n => n.toString(16).padStart(2, '0')).join('') !== QUAD_MODEL_SHA256) {
        throw Error('quad model checksum');
      }
    }
    return unpackQuadModel(buf);
  })().catch(error => { loading = undefined; throw error; });
}

function pixelInput(pixels) {
  if (!(pixels instanceof Uint8Array || pixels instanceof Uint8ClampedArray) || pixels.length !== SIDE * SIDE * 4) {
    throw new TypeError('expected 96 x 96 RGBA bytes');
  }
}

function downsample(pixels) {
  const out = new Float32Array(48 * 48 * 3);
  for (let y = 0, n = 0; y < SIDE; y += 2) {
    for (let x = 0; x < SIDE; x += 2) {
      const i = 4 * (y * SIDE + x), j = i + 4 * SIDE;
      for (let c = 0; c < 3; c++) {
        out[n++] = (pixels[i+c] + pixels[i+4+c] + pixels[j+c] + pixels[j+4+c]) / 510 - 1;
      }
    }
  }
  return out;
}

// 3x3 stride 2, zero padding, packed NHWC input and OHWI kernels.
function conv(input, size, channels, {weights, bias}) {
  const count = bias.length, side = size / 2;
  const out = new Float32Array(side * side * count);
  const kernel = new Float32Array(9 * channels);
  for (let y = 0, at = 0; y < size; y += 2) {
    for (let x = 0; x < size; x += 2) {
      for (let j = 0, k = 0; j < 3; j++) {
        const row = y+j-1;
        for (let i = 0; i < 3; i++) {
          const col = x+i-1;
          if (col < 0 || row < 0) {
            kernel.fill(0, k, k + channels);
            k += channels;
          } else {
            const start = (row*size+col)*channels;
            for (let c = 0; c < channels; c++) kernel[k++] = input[start+c];
          }
        }
      }
      for (let j = 0, p = 0; j < count; j++) {
        let sum = bias[j];
        for (let i = 0; i < kernel.length; i++) sum += kernel[i] * weights[p++];
        out[at++] = Math.max(0, sum);
      }
    }
  }
  return out;
}

function dense(input, {weights, bias}, relu) {
  const out = new Float32Array(bias.length);
  for (let j = 0, cursor = 0; j < out.length; j++) {
    let sum = bias[j];
    for (let i = 0; i < input.length; i++) sum += input[i] * weights[cursor++];
    out[j] = relu ? Math.max(0, sum) : sum;
  }
  return out;
}

export function predictQuad(model, pixels) {
  pixelInput(pixels);
  let x = downsample(pixels);
  x = conv(x, 48, 3, model[0]);
  x = conv(x, 24, 12, model[1]);
  x = conv(x, 12, 20, model[2]);
  const out = dense(dense(x, model[3], true), model[4], false);
  return {quad: BASE.map((initial, i) => initial + .25 * out[i]), confidence: 1 / (1 + Math.exp(-out[8]))};
}

function runtimeValid(q) {
  if (q.length !== 8 || q.some(v => !Number.isFinite(v) || v < -.05 || v > 1.05)) return false;
  for (let i = 0; i < 8; i += 2) {
    const j = (i + 2) % 8, k = (i + 4) % 8;
    if ((q[j]-q[i])*(q[k+1]-q[j+1]) - (q[j+1]-q[i+1])*(q[k]-q[j]) <= 1e-5) return false;
  }
  return true;
}

function boxQuad([left, top, right, bottom]) {
  return [left, top, right, top, right, bottom, left, bottom];
}

// Crop a centered rectangle in the corrected plane, then project that
// rectangle back to the source. Interpolating source x/y would change its warp.
export function planeCrop(quad, width, height, ratio) {
  if (!validQuad(quad)) return null;
  if (ratio === 0) return Array.from(quad);
  const [top, right, bottom, left] = edgeLengths(quad, width, height);
  const allowed = Math.max(top, bottom) / Math.max(right, left);
  const fitX = Math.min(1, ratio / allowed), fitY = Math.min(1, allowed / ratio);
  const matrix = quadHomography(quad), out = [];
  for (let i = 0; i < UNIT.length; i += 2) {
    const u = .5 + (UNIT[i] - .5) * fitX, v = .5 + (UNIT[i + 1] - .5) * fitY;
    const z = matrix[6]*u + matrix[7]*v + 1;
    out.push(clamp((matrix[0]*u + matrix[1]*v + matrix[2])/z),
      clamp((matrix[3]*u + matrix[4]*v + matrix[5])/z));
  }
  return validQuad(out) ? out : null;
}

export function correctionChoice(prediction, width, height, ratio) {
  if (!(prediction?.confidence >= CONTOUR_GATE) || !runtimeValid(prediction.quad)) return null;
  const bounded = prediction.quad.map(clamp);
  if (!runtimeValid(bounded)) return null;
  const quad = planeCrop(bounded, width, height, ratio);
  return quad ? {quad, score:prediction.confidence, kind:'correction'} : null;
}

function centerCrop(width, height, ratio) {
  const q = planeCrop(UNIT, width, height, ratio);
  return q ? {quad:q, kind:'crop'} : null;
}

// The score fields are model-specific, not comparable across kinds. Prefer a
// correction only if the learned contour gate actually fires; otherwise keep
// the original ranker ordering. The app retains its manual full-frame control.
export async function suggestQuads(pixels, width, height, ratio = 0) {
  pixelInput(pixels);
  if (![width, height].every(n => Number.isSafeInteger(n) && n > 0) || !Number.isFinite(ratio) || ratio < 0) {
    throw new RangeError('invalid dimensions or ratio');
  }
  const [quadModel, ranker] = await Promise.allSettled([
    loadQuadModel(), inferRects(pixels, width, height, ratio),
  ]);
  const correction = quadModel.status === 'fulfilled'
    ? correctionChoice(predictQuad(quadModel.value, pixels), width, height, ratio) : null;
  const rects = ranker.status === 'fulfilled' ? ranker.value.choices
    .map(({box, score}) => ({quad:boxQuad(box.map(clamp)), score, kind:'crop'}))
    .filter(p => validQuad(p.quad) && !(correction && p.quad.every((v, i) => Math.abs(v - correction.quad[i]) < .025))) : [];
  if (rects.length === 0) {
    const center = centerCrop(width, height, ratio);
    if (center && !(correction && center.quad.every((v, i) => Math.abs(v - correction.quad[i]) < .025))) rects.push(center);
  }
  const candidates = (ranker.status === 'fulfilled' ? ranker.value.candidates : rects.length) + Number(!!correction);
  return {choices:(correction ? [correction, ...rects] : rects).slice(0, 3), candidates,
    quadModelAvailable:quadModel.status === 'fulfilled', rectangleModelAvailable:ranker.status === 'fulfilled'};
}
