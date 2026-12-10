// Coordinates are image edges in [0, 1], in the decoded/oriented source.
// Point zero maps to output TL. Cyclic shifts rotate without changing winding.
export const FULL_QUAD = Object.freeze([0, 0, 1, 0, 1, 1, 0, 1]);
const MIN_TURN = 1e-10;

export function validQuad(q) {
  if (q?.length !== 8) return false;
  for (let i = 0; i < 8; i++) {
    if (!Number.isFinite(q[i]) || q[i] < 0 || q[i] > 1) return false;
  }
  for (let i = 0; i < 8; i += 2) {
    const j = (i + 2) % 8, k = (i + 4) % 8;
    const cross = (q[j] - q[i]) * (q[k + 1] - q[j + 1]) - (q[j + 1] - q[i + 1]) * (q[k] - q[j]);
    if (cross <= MIN_TURN) return false;
  }
  return true;
}

// Row-major 3x3, destination (u,v) -> source (x,y): multiply [u,v,1]
// as a column vector, then divide the first two components by the third.
export function quadHomography(q) {
  if (!validQuad(q)) throw new RangeError('quad');
  const [x0, y0, x1, y1, x2, y2, x3, y3] = Array.from(q);
  const a = x1 - x2, b = x3 - x2, c = x0 - x1 + x2 - x3;
  const d = y1 - y2, e = y3 - y2, f = y0 - y1 + y2 - y3;
  const det = a * e - b * d, g = (c * e - b * f) / det, h = (a * f - c * d) / det;
  return [x1 - x0 + g * x1, x3 - x0 + h * x3, x0,
    y1 - y0 + g * y1, y3 - y0 + h * y3, y0, g, h, 1];
}

// Mobile WebKit canvas limits can be smaller than the shared decoded-photo guard.
export function canvasLimits() {
  const nav = globalThis.navigator;
  const ios = /iPhone|iPad|iPod/.test(nav?.userAgent ?? '') || (nav?.platform === 'MacIntel' && nav.maxTouchPoints > 1);
  return ios ? {side: 4096, pixels: 4096 ** 2} : {side: 16384, pixels: 50_000_000};
}

export function edgeLengths(q, width, height) {
  return Array.from({length: 4}, (_, i) => {
    const j = (i + 1) % 4;
    return Math.hypot((q[2 * i] - q[2 * j]) * width, (q[2 * i + 1] - q[2 * j + 1]) * height);
  });
}

// Natural bounds are the longer opposed source edges. A locked ratio fits
// within them, never enlarging a natural axis (apart from the 1px minimum).
export function outputSize(q, sourceWidth, sourceHeight, ratio = 0) {
  if (!validQuad(q)) throw new RangeError('quad');
  if (![sourceWidth, sourceHeight].every(n => Number.isSafeInteger(n) && n > 0)) throw new RangeError('size');
  if (!Number.isFinite(ratio) || ratio < 0) throw new RangeError('ratio');
  const [top, right, bottom, left] = edgeLengths(q, sourceWidth, sourceHeight);
  const naturalW = Math.max(top, bottom), naturalH = Math.max(right, left);
  const {side, pixels} = canvasLimits();
  let w = Math.min(naturalW, side), h = Math.min(naturalH, side);
  ratio ||= naturalW / naturalH;
  if (w / h > ratio) w = h * ratio;
  else h = w / ratio;
  const scale = Math.min(1, Math.sqrt(pixels / (w * h)));
  w *= scale;
  h *= scale;
  const floor = n => Math.max(1, Math.floor(n + n * Number.EPSILON * 8));
  if (w >= h) {
    const width = floor(w);
    return {width, height: Math.min(floor(Math.min(naturalH, side, pixels / width)), Math.max(1, Math.round(width / ratio)))};
  }
  const height = floor(h);
  return {width: Math.min(floor(Math.min(naturalW, side, pixels / height)), Math.max(1, Math.round(height * ratio))), height};
}
