// Locked Kannmu Culling RGB geometry. This is a raw-pixel transform, not scoring.
export const SIDE = 252;
export const PADDING = Object.freeze([123, 117, 104]);

export function fitGeometry(width, height) {
  const longest = Math.max(width, height);
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) ||
      Math.min(width, height) < 1 || longest > Math.floor(Number.MAX_SAFE_INTEGER / (SIDE + 1))) {
    throw new RangeError('Invalid photo dimensions');
  }
  const fit = dim => Math.max(1, Math.floor((dim * SIDE + Math.floor(longest / 2)) / longest));
  const fittedWidth = fit(width), fittedHeight = fit(height);
  return {
    x: Math.floor((SIDE - fittedWidth) / 2),
    y: Math.floor((SIDE - fittedHeight) / 2),
    fittedWidth,
    fittedHeight,
  };
}

function defaultCanvas(width, height) {
  if (typeof OffscreenCanvas === 'function') return new OffscreenCanvas(width, height);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

async function isJpeg(blob) {
  const header = new Uint8Array(await blob.slice(0, 3).arrayBuffer());
  return header[0] === 255 && header[1] === 216 && header[2] === 255;
}

function srgbContext(canvas, willReadFrequently) {
  const ctx = canvas.getContext('2d', { alpha: false, colorSpace: 'srgb', willReadFrequently });
  if (!ctx) throw new Error('Photo canvas unavailable');
  return ctx;
}

/** Canvas and ImageBitmap stay private to the calling worker or document fallback. */
export function createNativePreprocessor({ canvasQuality, makeCanvas = defaultCanvas }) {
  if (canvasQuality !== 'medium' && canvasQuality !== 'high') throw new TypeError('Invalid Canvas resize quality');
  let output;
  return async function preprocess(blob, { includeGeometry = false, validatedFormat } = {}) {
    // The full-resolution decoder is the same; reuse the read-only header guard's JPEG classification when available.
    const jpeg = validatedFormat === undefined ? await isJpeg(blob) : validatedFormat === 'jpeg';
    // No resize hints: decode the complete oriented frame and manage ICC natively.
    const bitmap = await createImageBitmap(blob, { imageOrientation: 'from-image', colorSpaceConversion: 'default' });
    let opaque;
    try {
      const { width, height } = bitmap;
      const fit = fitGeometry(width, height);
      if (!jpeg) {
        // Composite at native size before filtering. The opaque JPEG path needs no full-size canvas.
        opaque = makeCanvas(width, height);
        const source = srgbContext(opaque, false);
        source.fillStyle = '#fff';
        source.fillRect(0, 0, width, height);
        source.drawImage(bitmap, 0, 0);
      }
      output ??= srgbContext(makeCanvas(SIDE, SIDE), true);
      output.fillStyle = `rgb(${PADDING.join(' ')})`;
      output.fillRect(0, 0, SIDE, SIDE);
      output.imageSmoothingEnabled = true;
      output.imageSmoothingQuality = canvasQuality;
      output.drawImage(opaque ?? bitmap, fit.x, fit.y, fit.fittedWidth, fit.fittedHeight);
      const rgba = output.getImageData(0, 0, SIDE, SIDE).data;
      const rgb = new Uint8Array(SIDE * SIDE * 3);
      for (let src = 0, dst = 0; src < rgba.length; src += 4) {
        rgb[dst++] = rgba[src];
        rgb[dst++] = rgba[src + 1];
        rgb[dst++] = rgba[src + 2];
      }
      return includeGeometry ? { rgb, width, height, ...fit } : rgb;
    } finally {
      bitmap.close();
      if (opaque) opaque.width = opaque.height = 1;
    }
  };
}
