import { canvasOf, checkPhoto, encodeCanvas, withPhoto } from '../shared/local-photo.mjs';
import { createPracticalPreprocessor } from './practical-preprocess.mjs';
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
  async function prepare(blob, model, details = false) {
    // The preprocessing module already checks format and bounded source dimensions in one header read.
    preprocess ??= createPracticalPreprocessor({ side: model.viewSide, padding: model.padding, mode: model.mode,
      canvasQuality: model.details.canvasQuality, makeCanvas });
    return preprocess(blob, { details }).catch(error => { throw fileIssue(error); });
  }
  async function thumbnailFor(source, width, height) {
    const scale = Math.min(1, THUMB_EDGE / Math.max(width, height));
    const canvas = makeCanvas(Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale)));
    try {
      const ctx = canvas.getContext('2d', { alpha: false, colorSpace: 'srgb' });
      if (!ctx) throw new Error('Photo canvas unavailable');
      ctx.imageSmoothingQuality = 'high';
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
      const image = offscreen ? await canvas.convertToBlob({ type: 'image/jpeg', quality: .79 })
        : await encodeCanvas(canvas, 'image/jpeg', .79);
      return { image, width: canvas.width, height: canvas.height };
    } finally { canvas.width = canvas.height = 1; }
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
    async codecInfo(blob) { return prepare(blob, await loadScorer(), true); },
    async timedInference(rgb) {
      const model = await loadScorer();
      const t = performance.now();
      const score = await model.scoreView(rgb);
      return { score, milliseconds: performance.now() - t };
    },
    async thumbnail(blob) {
      let bitmap;
      try {
        if (typeof createImageBitmap !== 'function') {
          return await withPhoto(blob, img => thumbnailFor(img, img.naturalWidth, img.naturalHeight));
        }
        await checkPhoto(blob);
        bitmap = await createImageBitmap(blob, { imageOrientation:'from-image', colorSpaceConversion:'default' });
        return await thumbnailFor(bitmap, bitmap.width, bitmap.height);
      } catch (error) { throw fileIssue(error); }
      finally { bitmap?.close(); }
    },
  };
}
