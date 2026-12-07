// Match the export's ImageNet mean bytes (round(255 * [0.485, 0.456, 0.406])).
const pad = [124, 116, 104];

// Keep the full oriented frame; like Pillow thumbnail, do not upscale.
export function fitPhoto(width, height, side) {
  if (width <= side && height <= side) return [width, height];
  const aspect = width / height;
  if (width <= height) {
    const w = side * aspect, floor = Math.floor(w), ceil = Math.ceil(w);
    const best = Math.abs(aspect - floor / side) <= Math.abs(aspect - ceil / side) ? floor : ceil;
    return [Math.max(1, best), side];
  }
  const h = side / aspect, floor = Math.floor(h), ceil = Math.ceil(h);
  const best = floor === 0 || Math.abs(aspect - side / floor) <= Math.abs(aspect - side / ceil) ? floor : ceil;
  return [side, Math.max(1, best)];
}

// The resized sRGB canvas already composited transparency on white. Pack its
// RGB channels into an independent NHWC tensor, floor-centred on odd margins.
export function letterboxRGB(rgba, width, height, side) {
  const rgb = new Uint8Array(side * side * 3);
  const stride = side * 3;
  const x = Math.floor((side - width) / 2), y = Math.floor((side - height) / 2);
  const padding = new Uint8Array(stride);
  for (let col = 0; col < stride; col += 3) padding.set(pad, col);
  const left = padding.subarray(0, x * 3);
  const right = padding.subarray((x + width) * 3);
  for (let row = 0, src = 0; row < side; ++row) {
    const base = row * stride;
    if (row < y || row >= y + height) {
      rgb.set(padding, base);
      continue;
    }
    rgb.set(left, base);
    let dest = base + x * 3;
    for (let col = 0; col < width; ++col, src += 4) {
      rgb[dest++] = rgba[src];
      rgb[dest++] = rgba[src + 1];
      rgb[dest++] = rgba[src + 2];
    }
    rgb.set(right, dest);
  }
  return rgb;
}
