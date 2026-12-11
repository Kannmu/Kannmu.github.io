import { canvasOf, encodeCanvas, withPhoto } from '../../../shared/local-photo.mjs';
import { prepareSVG } from '../../../shared/svg-render.mjs';
import { checkDimensions, clamp, FORMATS, fullRect, MAX_INPUT_BYTES, outputDimensions, validateImageState } from './image-state.mjs';

function bmpBounds(v) {
  if (v.byteLength < 26) throw new Error('Invalid BMP');
  const dib = v.getUint32(14, true);
  if (dib === 12) return checkDimensions(v.getUint16(18, true), v.getUint16(20, true));
  if (dib < 40 || v.byteLength < 30) throw new Error('Unsupported BMP');
  checkDimensions(v.getInt32(18, true), Math.abs(v.getInt32(22, true)));
}

async function firstGIFFrame(blob, header) {
  const width = header.getUint16(6, true), height = header.getUint16(8, true);
  checkDimensions(width, height);
  // Keep the logical screen, palette, and any transparency extension. Strip
  // later frames so a large animation cannot fill the decoder's frame cache.
  const data = new Uint8Array(await blob.arrayBuffer());
  const view = new DataView(data.buffer);
  const palette = flags => flags & 128 ? 3 * 2 ** ((flags & 7) + 1) : 0;
  let i = 13 + palette(data[10]);
  function blocks() {
    while (i < data.length) {
      const size = data[i++];
      if (!size) return;
      i += size;
    }
    throw new Error('Incomplete GIF data');
  }
  while (i < data.length) {
    const tag = data[i++];
    if (tag === 0x21) { i++; blocks(); continue; }
    if (tag !== 0x2c || i + 10 > data.length) break;
    const x = view.getUint16(i, true), y = view.getUint16(i + 2, true);
    const w = view.getUint16(i + 4, true), h = view.getUint16(i + 6, true);
    if (!w || !h || x + w > width || y + h > height) throw new Error('Invalid GIF frame size');
    i += 10 + palette(data[i + 8]); // image descriptor, local palette, LZW code size
    blocks();
    return new Blob([blob.slice(0, i), Uint8Array.of(0x3b)], { type: 'image/gif' });
  }
  throw new Error('GIF has no complete image frame');
}

async function withImageSource(blob, callback, options) {
  if (!(blob instanceof Blob) || !blob.size || blob.size > MAX_INPUT_BYTES) throw new Error('Image must be nonempty and at most 32 MiB');
  const bytes = new Uint8Array(await blob.slice(0, 512).arrayBuffer());
  const v = new DataView(bytes.buffer);
  const head = new TextDecoder().decode(bytes).trimStart();
  const matches = (offset, string) => [...string].every((char, i) => bytes[offset + i] === char.charCodeAt(0));
  let imageBlob;
  let type;
  if (bytes[0] === 0x89 && matches(1, 'PNG\r\n\x1a\n')) type = 'image/png';
  else if (bytes[0] === 0xff && bytes[1] === 0xd8) type = 'image/jpeg';
  else if (matches(0, 'RIFF') && matches(8, 'WEBP')) type = 'image/webp';
  else if (matches(0, 'GIF87a') || matches(0, 'GIF89a')) {
    if (bytes.length < 13) throw new Error('Invalid GIF');
    imageBlob = await firstGIFFrame(blob, v);
  } else if (matches(0, 'BM')) {
    bmpBounds(v);
    imageBlob = blob.slice(0, blob.size, 'image/bmp');
  } else if (blob.type === 'image/svg+xml' || /^\s*</.test(head)) {
    if (blob.size > 2 * 1024 * 1024) throw new Error('SVG exceeds the 2 MiB limit');
    imageBlob = prepareSVG(await blob.text(), { ...options, imageViewport: true }).blob();
  } else throw new Error('Unsupported image type (PNG, JPEG, WebP, GIF, SVG or BMP expected)');

  // Shared helper validates signatures/raw dimensions, measures after EXIF
  // orientation, and owns the object URL. It intentionally rejects animated
  // WebP, so bound that type separately and rasterize its first frame like GIF.
  if (type === 'image/webp' && matches(12, 'VP8X') && (bytes[20] & 2)) {
    if (bytes.length < 30) throw new Error('Invalid animated WebP');
    const size = i => 1 + v.getUint16(i, true) + 65536 * bytes[i + 2];
    checkDimensions(size(24), size(27));
    imageBlob = blob.slice(0, blob.size, type);
  }
  const measure = img => {
    checkDimensions(img.naturalWidth, img.naturalHeight);
    return callback(img);
  };
  if (!imageBlob) {
    if (type === 'image/png' && bytes.length >= 24) checkDimensions(v.getUint32(16), v.getUint32(20));
    return withPhoto(blob.slice(0, blob.size, type), measure);
  }
  // Canvas draws the animation's default image (first frame if none is
  // designated), so no animation timer or decoded frame sequence is needed.
  const img = new Image(), url = URL.createObjectURL(imageBlob);
  try {
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    return await measure(img);
  } finally {
    img.removeAttribute('src');
    URL.revokeObjectURL(url);
  }
}

// Keep the shared decoder's lease open while working, without an extra full-size
// pixel copy. close() is also valid before asynchronous decoding has finished.
export function openImage(blob, options) {
  let release;
  const hold = new Promise(resolve => { release = resolve; });
  const ready = new Promise((resolve, reject) => {
    void withImageSource(blob, img => {
      resolve(img);
      return hold;
    }, options).catch(reject);
  });
  return { ready, close: release };
}

function context(canvas, options) {
  const ctx = canvas.getContext('2d', options);
  if (!ctx) throw new Error('Canvas 2D is unavailable');
  return ctx;
}

const releaseCanvas = canvas => { canvas.width = canvas.height = 1; };

export function imageThumbnail(image, state = null) {
  const width = image.naturalWidth, height = image.naturalHeight;
  const current = validateImageState(state, width, height);
  const area = current.crop ?? fullRect(width, height);
  const size = outputDimensions(area, current.resize);
  const scale = Math.min(1, 480 / Math.max(size.width, size.height));
  const thumbnail = canvasOf(Math.max(1, Math.round(size.width * scale)), Math.max(1, Math.round(size.height * scale)));
  try {
    compose(thumbnail, image, area, current.layers, { white: current.format === 'image/jpeg' });
    const data = thumbnail.toDataURL('image/webp', .82);
    if (!data.startsWith('data:image/')) throw new Error('Could not encode image thumbnail');
    return { width, height, thumbnail: data, thumbnailCurrent: true };
  } finally { releaseCanvas(thumbnail); }
}

export async function prepareImage(blob, state = null, options) {
  return withImageSource(blob, image => imageThumbnail(image, state), options);
}

export const PRIVACY = Object.freeze(['mosaic', 'blur']);
export const fontSize = layer => layer.fontSize ?? [16, 28, 44][layer.weight - 1];
export const textFont = layer => `600 ${fontSize(layer)}px system-ui, sans-serif`;

export function measureTextLayer(ctx, layer) {
  const lines = layer.text.split('\n');
  const lineHeight = Math.ceil(fontSize(layer) * 1.24);
  ctx.save();
  ctx.font = textFont(layer);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  const width = Math.max(1, ...lines.map(line => {
    const metrics = ctx.measureText(line);
    return Math.ceil(Math.max(metrics.width, metrics.actualBoundingBoxRight || 0));
  }));
  ctx.restore();
  return { lines, lineHeight, width, height: lineHeight * lines.length };
}

export function layerBox(ctx, layer) {
  const { x, y } = layer;
  if (layer.type === 'arrow') return { x: Math.min(x, layer.x2), y: Math.min(y, layer.y2), width: Math.abs(x - layer.x2) + 1, height: Math.abs(y - layer.y2) + 1 };
  if (layer.type === 'text') {
    const { width, height } = measureTextLayer(ctx, layer);
    return { x, y, width, height };
  }
  return { x, y, width: layer.width, height: layer.height };
}

// Convolve a small patch in premultiplied RGBA to avoid dark halos near alpha.
// Edges repeat pixels from *inside* the selected rectangle only.
function gaussian(data, width, height, sigmaX, sigmaY) {
  const row = new Float32Array(data.length);
  function kernel(sigma) {
    sigma = Math.max(.35, sigma);
    const radius = Math.ceil(sigma * 2.5);
    const weights = Array.from({ length: radius * 2 + 1 }, (_, i) => Math.exp(-.5 * ((i - radius) / sigma) ** 2));
    const sum = weights.reduce((a, b) => a + b, 0);
    return weights.map(weight => weight / sum);
  }
  const wx = kernel(sigmaX), wy = kernel(sigmaY);
  const rx = wx.length >> 1, ry = wy.length >> 1;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = 4 * (y * width + x);
    for (let k = -rx; k <= rx; k++) {
      const j = 4 * (y * width + clamp(x + k, 0, width - 1));
      const weight = wx[k + rx], alpha = data[j + 3] / 255;
      row[i] += weight * data[j] * alpha;
      row[i + 1] += weight * data[j + 1] * alpha;
      row[i + 2] += weight * data[j + 2] * alpha;
      row[i + 3] += weight * alpha;
    }
  }
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = 4 * (y * width + x);
    let red = 0, green = 0, blue = 0, alpha = 0;
    for (let k = -ry; k <= ry; k++) {
      const j = 4 * (clamp(y + k, 0, height - 1) * width + x), weight = wy[k + ry];
      red += row[j] * weight;
      green += row[j + 1] * weight;
      blue += row[j + 2] * weight;
      alpha += row[j + 3] * weight;
    }
    data[i] = alpha ? red / alpha : 0;
    data[i + 1] = alpha ? green / alpha : 0;
    data[i + 2] = alpha ? blue / alpha : 0;
    data[i + 3] = alpha * 255;
  }
}

function mask(ctx, area, layer, sx, sy, scratch, fast) {
  const canvas = ctx.canvas;
  const x = clamp(Math.round((layer.x - area.x) * sx), 0, canvas.width);
  const y = clamp(Math.round((layer.y - area.y) * sy), 0, canvas.height);
  const w = clamp(Math.round((layer.x + layer.width - area.x) * sx), 0, canvas.width) - x;
  const h = clamp(Math.round((layer.y + layer.height - area.y) * sy), 0, canvas.height) - y;
  if (!w || !h) return;
  const blur = layer.type === 'blur';
  const strength = [10, 20, 36][layer.weight - 1];
  let sw, sh;
  if (blur && fast) {
    sw = Math.max(1, Math.min(w, 132, Math.round(w / (strength * sx))));
    sh = Math.max(1, Math.min(h, 132, Math.round(h / (strength * sy))));
  } else if (blur) {
    const scale = Math.min(1, 192 / Math.max(w, h));
    sw = Math.max(1, Math.round(w * Math.min(scale, 9 / (strength * sx))));
    sh = Math.max(1, Math.round(h * Math.min(scale, 9 / (strength * sy))));
  } else {
    sw = Math.max(1, Math.min(w, 512, Math.ceil(w / (strength * sx))));
    sh = Math.max(1, Math.min(h, 512, Math.ceil(h / (strength * sy))));
  }
  if (scratch.width !== sw) scratch.width = sw;
  if (scratch.height !== sh) scratch.height = sh;
  const sample = context(scratch, { willReadFrequently: !fast });
  sample.clearRect(0, 0, sw, sh);
  sample.imageSmoothingQuality = 'high';
  if (blur || fast) sample.drawImage(canvas, x, y, w, h, 0, 0, sw, sh);
  else {
    // drawImage's aggressive reduction is implementation-dependent and can
    // sample a single source pixel (aliasing). Explicit box averages ensure
    // every source pixel contributes to exactly one mosaic tile.
    const bins = sample.createImageData(sw, sh), out = bins.data;
    const sums = new Float64Array(4 * sw);
    const rowLimit = Math.max(1, Math.floor(262144 / w));
    for (let tile = 0; tile < sh; tile++) {
      const top = Math.floor(tile * h / sh), bottom = Math.floor((tile + 1) * h / sh);
      sums.fill(0);
      // Read at most 1 MiB at a time, even for very large tiles.
      for (let start = top; start < bottom; start += rowLimit) {
        const count = Math.min(rowLimit, bottom - start);
        const stripe = ctx.getImageData(x, y + start, w, count).data;
        for (let col = 0; col < sw; col++) {
          const left = Math.floor(col * w / sw), right = Math.floor((col + 1) * w / sw);
          let red = 0, green = 0, blue = 0, alpha = 0;
          for (let row = 0; row < count; row++) for (let px = left; px < right; px++) {
            const j = 4 * (row * w + px), a = stripe[j + 3];
            red += stripe[j] * a;
            green += stripe[j + 1] * a;
            blue += stripe[j + 2] * a;
            alpha += a;
          }
          const i = 4 * col;
          sums[i] += red;
          sums[i + 1] += green;
          sums[i + 2] += blue;
          sums[i + 3] += alpha;
        }
      }
      for (let col = 0; col < sw; col++) {
        const left = Math.floor(col * w / sw), right = Math.floor((col + 1) * w / sw);
        const s = 4 * col, i = 4 * (tile * sw + col), alpha = sums[s + 3];
        out[i] = alpha ? sums[s] / alpha : 0;
        out[i + 1] = alpha ? sums[s + 1] / alpha : 0;
        out[i + 2] = alpha ? sums[s + 2] / alpha : 0;
        out[i + 3] = alpha / ((bottom - top) * (right - left));
      }
    }
    sample.putImageData(bins, 0, 0);
  }
  if (blur && !fast) {
    const patch = sample.getImageData(0, 0, sw, sh);
    gaussian(patch.data, sw, sh, Math.min(9, strength * sx * sw / w), Math.min(9, strength * sy * sh / h));
    sample.putImageData(patch, 0, 0);
  }
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(x, y, w, h);
  ctx.imageSmoothingEnabled = blur;
  ctx.imageSmoothingQuality = fast ? 'low' : 'high';
  ctx.drawImage(scratch, 0, 0, sw, sh, x, y, w, h);
  ctx.restore();
}

function annotate(ctx, layer) {
  const { x, y, width, height, type, weight, color } = layer;
  const line = [2, 5, 9][weight - 1];
  ctx.save();
  ctx.strokeStyle = ctx.fillStyle = color;
  ctx.lineWidth = line;
  ctx.lineJoin = ctx.lineCap = 'round';
  switch (type) {
    case 'rect': ctx.strokeRect(x, y, width, height); break;
    case 'ellipse':
      ctx.beginPath();
      ctx.ellipse(x + width / 2, y + height / 2, width / 2, height / 2, 0, 0, Math.PI * 2);
      ctx.stroke();
      break;
    case 'highlight':
      ctx.globalAlpha = .35;
      ctx.lineJoin = 'round';
      ctx.lineWidth = line * 2;
      ctx.beginPath();
      ctx.rect(x, y, width, height);
      ctx.stroke();
      // Fill the center separately, avoiding a double-alpha stripe at the edge.
      if (width > 2 * line && height > 2 * line) ctx.fillRect(x + line, y + line, width - 2 * line, height - 2 * line);
      break;
    case 'arrow': {
      const dx = layer.x2 - x, dy = layer.y2 - y;
      const length = Math.hypot(dx, dy);
      const a = Math.atan2(dy, dx), head = Math.min(length * .45, 8 + line * 3);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(layer.x2, layer.y2);
      ctx.moveTo(layer.x2 - head * Math.cos(a - Math.PI / 6), layer.y2 - head * Math.sin(a - Math.PI / 6));
      ctx.lineTo(layer.x2, layer.y2);
      ctx.lineTo(layer.x2 - head * Math.cos(a + Math.PI / 6), layer.y2 - head * Math.sin(a + Math.PI / 6));
      ctx.stroke();
      break;
    }
    case 'text': {
      const { lines, lineHeight } = measureTextLayer(ctx, layer);
      ctx.font = textFont(layer);
      ctx.textBaseline = 'top';
      ctx.textAlign = 'left';
      lines.forEach((line, i) => ctx.fillText(line, x, y + i * lineHeight));
      break;
    }
  }
  ctx.restore();
}

/** The same layer order/coordinates are used for viewport and final pixels.
 * Drag passes downsample in Canvas and can reuse a stable prefix and scratch.
 */
export function compose(canvas, source, area, layers, { white = false, fast = false, base, workspace } = {}) {
  const ctx = context(canvas, { willReadFrequently: !fast && layers.some(layer => layer.type === 'mosaic') });
  const sx = canvas.width / area.width, sy = canvas.height / area.height;
  let scratch = workspace?.scratch;
  ctx.save();
  try {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingQuality = fast ? 'low' : 'high';
    if (base) ctx.drawImage(base, 0, 0);
    else ctx.drawImage(source, area.x, area.y, area.width, area.height, 0, 0, canvas.width, canvas.height);
    ctx.setTransform(sx, 0, 0, sy, -area.x * sx, -area.y * sy);
    for (const layer of layers) {
      if (PRIVACY.includes(layer.type)) mask(ctx, area, layer, sx, sy, scratch ??= canvasOf(1, 1), fast);
      else annotate(ctx, layer);
    }
    if (white) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'destination-over';
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
  } finally {
    if (workspace) workspace.scratch = scratch;
    else if (scratch) releaseCanvas(scratch);
    ctx.restore();
  }
}

export async function encodeImage(source, state, { format = state.format, quality = state.quality } = {}) {
  if (!FORMATS.includes(format) || !Number.isFinite(quality) || quality < 0 || quality > 1) throw new Error('Invalid image encoding options');
  const area = state.crop ?? fullRect(source.naturalWidth, source.naturalHeight);
  const dimensions = outputDimensions(area, state.resize);
  const canvas = canvasOf(dimensions.width, dimensions.height);
  try {
    compose(canvas, source, area, state.layers, { white: format === 'image/jpeg' });
    // toBlob snapshots the bitmap on invocation; the canvas can be reclaimed
    // while the browser encodes the snapshot asynchronously.
    const pending = encodeCanvas(canvas, format, quality);
    releaseCanvas(canvas);
    const blob = await pending;
    if (blob.type !== format) throw new Error(`This browser cannot encode ${format}`);
    return blob;
  } finally { releaseCanvas(canvas); }
}

export async function renderImageBlob(blob, state, options) {
  return withImageSource(blob, img => encodeImage(img, validateImageState(state, img.naturalWidth, img.naturalHeight), options), options);
}
