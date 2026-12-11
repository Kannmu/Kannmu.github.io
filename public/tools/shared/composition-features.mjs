// Spatial appearance descriptor shared with the LiveCrop automatic critic.
// Keep in sync with the training implementation: 5×5 cells of 20 features,
// followed by log aspect ratio. The whole rendered view is 40×40 RGB.
export const VIEW_SIDE = 40;
const GRID = 5;
const CELL = VIEW_SIDE / GRID;
const CHANNELS = 20;
const PIXELS = VIEW_SIDE * VIEW_SIDE;
export const FEATURE_COUNT = GRID * GRID * CHANNELS + 1;
const BIN_ANGLE = Math.fround(8 / Math.PI);
const CELL_AVG = 1 / (CELL * CELL);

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

// A scorer owns its scratch. The result is overwritten on the next call.
export function appearanceFeatures() {
  const lum = new Float32Array(PIXELS);
  const feat = new Float64Array(FEATURE_COUNT);
  return (rgb, ratio = 1) => {
    if (!(rgb instanceof Uint8Array || rgb instanceof Uint8ClampedArray) || rgb.length !== PIXELS * 3 ||
        !Number.isFinite(ratio) || ratio <= 0) throw new TypeError('Invalid rendered composition view');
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
    for (let i = 0; i < FEATURE_COUNT - 1; i++) feat[i] *= CELL_AVG;
    feat[FEATURE_COUNT - 1] = Math.log(Math.max(.25, Math.min(4, ratio)));
    return feat;
  };
}
