// copyTextureToBuffer requires rows aligned to 256 bytes. These helpers take
// validated dimensions for 8-bit, four-channel textures only.
export function rgbaRowPitch(width) {
  return Math.ceil(width * 4 / 256) * 256;
}

// Own the returned bytes so the caller may unmap the GPU buffer immediately.
export function packReadbackPixels(mapped, width, height, pitch) {
  const row = width * 4;
  const rgba = new Uint8ClampedArray(row * height);
  for (let y = 0; y < height; y++) {
    const offset = y * pitch;
    rgba.set(mapped.subarray(offset, offset + row), y * row);
  }
  return rgba;
}

// Only include the swizzle in bundles that actually read BGRA textures.
export function packBgraReadbackPixels(mapped, width, height, pitch) {
  const rgba = packReadbackPixels(mapped, width, height, pitch);
  for (let i = 0; i < rgba.length; i += 4) {
    const blue = rgba[i];
    rgba[i] = rgba[i + 2];
    rgba[i + 2] = blue;
  }
  return rgba;
}

export async function encodeRgbaPng(rgba, width, height, { preferOffscreen = false } = {}) {
  const offscreen = preferOffscreen && typeof OffscreenCanvas === 'function' &&
    typeof OffscreenCanvas.prototype.convertToBlob === 'function';
  const canvas = offscreen ? new OffscreenCanvas(width, height)
    : Object.assign(document.createElement('canvas'), { width, height });
  const context = canvas.getContext('2d');
  if (!context) throw Error('PNG encoding context unavailable');
  context.putImageData(new ImageData(rgba, width, height), 0, 0);
  if (offscreen) return canvas.convertToBlob({ type: 'image/png' });
  return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(Error('PNG encoding failed')), 'image/png'));
}
