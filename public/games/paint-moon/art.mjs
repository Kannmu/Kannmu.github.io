import { mixUint32 } from '../shared/world-hash.mjs';
import { SIDE } from './surface.mjs';

// Shadow, body and highlight pigments. The same ramps colour the swatches and terrain.
export const pigments = [
  ['#771537', '#ff5325', '#ffcf58'], ['#163e91', '#00bfb9', '#b4ffdc'],
  ['#8c340c', '#f7af0b', '#fffcb1'], ['#43107d', '#a354f8', '#ffbdd7'],
  ['#004534', '#47b849', '#ecff81'], ['#8d144d', '#fa448f', '#ffd6da'],
];
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
function dye(value, [shade, body, light]) {
  const t = Math.max(0, Math.min(1, (value - 42) / 219));
  const [a, b, fraction] = t < .64 ? [shade, body, t / .64] : [body, light, (t - .64) / .36];
  return a.map((v, i) => v + fraction * (b[i] - v));
}
function stencil(x, y, print) {
  if (print === 1) {
    const phase = y + 18 * Math.sin(x / 46 + y / 75) + 6 * Math.sin(x / 21);
    return phase % 68 < 21 ? 68 : -14;
  }
  if (print === 2) {
    const dx = (x + (Math.floor(y / 80) % 2) * 40) % 80 - 40, dy = y % 80 - 40;
    return Math.sqrt(Math.abs(dx)) + Math.sqrt(Math.abs(dy)) < 5 ? 86 : -15;
  }
  return 0;
}

function tint(image, terrain, color, print) {
  const palette = pigments[color].map(rgb);
  const ramp = Array.from({ length: 384 }, (_, i) => dye(i - 32, palette));
  const scale = SIDE / image.width;
  for (let i = 0; i < image.width ** 2; i++) {
    const x = (i % image.width) * scale, y = Math.floor(i / image.width) * scale;
    const bristle = Math.round(Math.sin(x * 1.3 + y * 2.8) * 5);
    const value = terrain[4 * i + 1] + stencil(x, y, print) + bristle;
    image.data.set(ramp[32 + value], i * 4);
    image.data[i * 4 + 3] = 255;
  }
}

export function miniature(canvas, image, color, print) {
  const ctx = canvas.getContext('2d');
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  const frame = ctx.getImageData(0, 0, canvas.width, canvas.height);
  tint(frame, frame.data, color, print);
  ctx.putImageData(frame, 0, 0);
}

// Rebuild the pigment table only for a new design. Patch changes are XORed in
// whole words so dragging a brush never reads pixels back from the screen.
export function paintLayer(canvas, image) {
  const ctx = canvas.getContext('2d');
  const frame = ctx.createImageData(SIDE, SIDE);
  const surface = new Uint32Array(frame.data.buffer);
  const colorData = ctx.createImageData(SIDE, SIDE);
  const colors = new Uint32Array(colorData.data.buffer);
  let terrain, previous, design;
  return ({ bits, color, print }) => {
    if (!terrain) {
      ctx.drawImage(image, 0, 0, SIDE, SIDE);
      terrain = ctx.getImageData(0, 0, SIDE, SIDE).data;
    }
    if (design !== color * 10 + print) {
      tint(colorData, terrain, color, print);
      design = color * 10 + print;
      previous = null;
      surface.fill(0);
    }
    if (previous === bits) return;
    let first = surface.length, last = 0;
    for (let n = 0; n < bits.length; n++) {
      let changed = bits[n] ^ (previous?.[n] ?? 0);
      if (!changed) continue;
      first = Math.min(first, n * 32);
      last = n * 32 + 31;
      while (changed) {
        const bit = changed & -changed;
        const i = n * 32 + 31 - Math.clz32(bit);
        surface[i] = bits[n] & bit ? colors[i] : 0;
        changed ^= bit;
      }
    }
    if (!previous) ctx.putImageData(frame, 0, 0);
    else if (first <= last) {
      const y = Math.floor(first / SIDE);
      ctx.putImageData(frame, 0, 0, 0, y, SIDE, Math.floor(last / SIDE) - y + 1);
    }
    previous = bits;
  };
}

export function sky(canvas) {
  const ctx = canvas.getContext('2d');
  const { width, height } = canvas;
  const random = i => mixUint32(i) / 2 ** 32;
  ctx.fillStyle = '#fff';
  for (let i = 1; i < 1450; i++) {
    const x = random(5 * i) * width, y = random(5 * i + 1) * height;
    const size = .4 + random(5 * i + 2) ** 6 * 2.2;
    ctx.globalAlpha = .25 + .75 * random(5 * i + 3);
    ctx.beginPath();
    ctx.arc(x, y, size, 0, Math.PI * 2);
    ctx.fill();
    if (i % 43 === 0) {
      ctx.beginPath();
      for (let j = 0; j < 8; j++) {
        const r = j % 2 ? 1.6 : 6 + size * 2;
        ctx.lineTo(x + r * Math.cos(j * Math.PI / 4), y + r * Math.sin(j * Math.PI / 4));
      }
      ctx.fill();
    }
  }
}
