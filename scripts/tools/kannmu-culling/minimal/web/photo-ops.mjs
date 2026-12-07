import { canvasOf, checkPhoto, encodeCanvas } from '../shared/local-photo.mjs';
import { createNativePreprocessor } from './native-resize.mjs';
import { loadScorer } from './model.mjs';

export const photoIssues = Object.freeze(['type', 'size', 'animated', 'decode']);
const THUMB_EDGE = 440;

function fileIssue(error) {
  const code = photoIssues.includes(error?.message) ? error.message : 'decode';
  return Object.assign(new Error('Cannot read this photo', { cause: error }), { code });
}

export function createPhotoOperations({ offscreen }) {
  const makeCanvas = (w, h) => offscreen ? new OffscreenCanvas(w, h) : canvasOf(w, h);
  let preprocess;

  // Preserve the full-resolution decoder guard; avoid an additional Blob read for known JPEGs.
  async function prepare(blob, model) {
    const validatedFormat = await checkPhoto(blob).catch(error => { throw fileIssue(error); });
    preprocess ??= createNativePreprocessor({ canvasQuality: model.details.canvasQuality, makeCanvas });
    return preprocess(blob, { validatedFormat }).catch(error => { throw fileIssue(error); });
  }

  return {
    ready: () => true,
    async load() { return (await loadScorer()).version; },
    async info() { return (await loadScorer()).details; },
    async score(blob) {
      const model = await loadScorer();
      return { score: await model.scoreView(await prepare(blob, model)) };
    },
    async prepare(blob) { return prepare(blob, await loadScorer()); },
    async timedInference(rgb) {
      const model = await loadScorer();
      const t = performance.now();
      const score = await model.scoreView(rgb);
      return { score, milliseconds: performance.now() - t };
    },
    async thumbnail(blob) {
      let bitmap, canvas;
      try {
        await checkPhoto(blob);
        bitmap = await createImageBitmap(blob, { imageOrientation: 'from-image', colorSpaceConversion: 'default' });
        const scale = Math.min(1, THUMB_EDGE / Math.max(bitmap.width, bitmap.height));
        canvas = makeCanvas(Math.max(1, Math.round(bitmap.width * scale)), Math.max(1, Math.round(bitmap.height * scale)));
        const ctx = canvas.getContext('2d', { alpha: false, colorSpace: 'srgb' });
        if (!ctx) throw new Error('Photo canvas unavailable');
        ctx.imageSmoothingQuality = 'high';
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        // Encoding does not need the decoded source bitmap.
        bitmap.close(); bitmap = undefined;
        const image = offscreen
          ? await canvas.convertToBlob({ type: 'image/jpeg', quality: .79 })
          : await encodeCanvas(canvas, 'image/jpeg', .79);
        return { image, width: canvas.width, height: canvas.height };
      } catch (error) { throw fileIssue(error); }
      finally {
        bitmap?.close();
        if (canvas) canvas.width = canvas.height = 1;
      }
    },
  };
}
