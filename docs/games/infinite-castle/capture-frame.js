import { inspectionNames, INSPECTION } from './sdf-inspection.js';

export const MAX_CAPTURE_PIXELS = 1920 * 1080;
export const CAPTURE_BOUNCES = 16;
const poseKeys = ['x', 'y', 'z', 'yaw', 'pitch'];

export function capturePose(pose) {
  const values = poseKeys.map(key => pose?.[key]);
  if (!values.every(Number.isFinite) || values.slice(0, 3).some(value => Math.abs(value) > 1e6) || Math.abs(values[4]) > Math.PI / 2) {
    throw new RangeError('Camera needs finite x, y, z (within +/- 1,000,000 m), yaw and pitch (+/- pi/2 radians)');
  }
  return Object.fromEntries(poseKeys.map((key, index) => [key, values[index]]));
}

export function captureSettings(options, fallbackPose, availableSize, maxDimension) {
  const { modes = inspectionNames, pose = fallbackPose, width, height } = options;
  if (!Array.isArray(modes) || !modes.length || modes.length > inspectionNames.length ||
      new Set(modes).size !== modes.length || ![...modes].every(mode => typeof mode === 'string' && Object.hasOwn(INSPECTION, mode))) {
    throw new RangeError('Choose a nonempty list of unique render view IDs');
  }
  const requested = width !== undefined || height !== undefined;
  const size = requested ? [width, height] : availableSize;
  const [w, h] = size;
  if (!size.every(value => Number.isSafeInteger(value) && value > 0) ||
      (requested && (w > maxDimension || h > maxDimension || w * h > MAX_CAPTURE_PIXELS))) {
    throw new RangeError(`Capture size must be positive, no larger than ${maxDimension} per side and ${MAX_CAPTURE_PIXELS} pixels`);
  }
  const scale = Math.min(1, maxDimension / Math.max(w, h), Math.sqrt(MAX_CAPTURE_PIXELS / (w * h)));
  return { pose: capturePose(pose), modes: [...modes], viewport: size.map(value => Math.max(1, Math.floor(value * scale))) };
}

export function packedPixels(mapped, width, height, bytesPerRow, bgra) {
  const pixels = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) pixels.set(mapped.subarray(y * bytesPerRow, y * bytesPerRow + width * 4), y * width * 4);
  if (bgra) for (let i = 0; i < pixels.length; i += 4) {
    const blue = pixels[i];
    pixels[i] = pixels[i + 2];
    pixels[i + 2] = blue;
  }
  return pixels;
}

export async function encodeCapturePng(pixels, width, height) {
  const canvas = typeof OffscreenCanvas === 'function' && typeof OffscreenCanvas.prototype.convertToBlob === 'function'
    ? new OffscreenCanvas(width, height)
    : Object.assign(document.createElement('canvas'), { width, height });
  const context = canvas.getContext('2d');
  if (!context) throw Error('PNG encoding context unavailable');
  context.putImageData(new ImageData(pixels, width, height), 0, 0);
  if (typeof canvas.convertToBlob === 'function') return canvas.convertToBlob({ type: 'image/png' });
  return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(Error('PNG encoding failed')), 'image/png'));
}

export function withCaptureAbort(promise, signal) {
  return new Promise((resolve, reject) => {
    const abort = () => reject(signal.reason);
    if (signal.aborted) abort();
    else signal.addEventListener('abort', abort, { once: true });
    promise.then(resolve, reject).finally(() => signal.removeEventListener('abort', abort));
  });
}
