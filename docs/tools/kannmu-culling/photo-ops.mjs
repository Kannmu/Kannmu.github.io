import { canvasOf, checkPhoto, encodeCanvas, withPhoto } from '../shared/local-photo.mjs';
import { areaRGB } from './area-rgb.mjs';
import { loadScorer, VIEW_SIDE } from './model.mjs';

export const photoIssues = Object.freeze(['type', 'size', 'animated', 'decode']);
const THUMB_EDGE = 440;
const SCORING_EDGE = 768;

function fileIssue(error) {
  const code = photoIssues.includes(error?.message) ? error.message : 'decode';
  return Object.assign(new Error('Cannot read this photo', { cause: error }), { code });
}

export function createPhotoOperations({ offscreen }) {
  const canvas = (w, h) => offscreen ? new OffscreenCanvas(w, h) : canvasOf(w, h);
  let input;
  const resample = areaRGB(VIEW_SIDE);

  function draw(target, source) {
    const ctx = target.getContext('2d', { alpha: false, willReadFrequently: target === input });
    if (!ctx) throw new Error('Photo canvas unavailable');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, target.width, target.height);
    ctx.drawImage(source, 0, 0, target.width, target.height);
    return ctx;
  }

  async function withSource(blob, visit) {
    if (!offscreen) {
      let decoded = false;
      try {
        return await withPhoto(blob, img => {
          decoded = true;
          return visit(img, img.naturalWidth, img.naturalHeight);
        });
      } catch (error) {
        throw decoded ? error : fileIssue(error);
      }
    }
    let bitmap;
    try {
      await checkPhoto(blob);
      bitmap = await createImageBitmap(blob, { imageOrientation: 'from-image' });
      if (!bitmap.width || !bitmap.height) throw new Error('decode');
    } catch (error) {
      bitmap?.close();
      throw fileIssue(error);
    }
    try { return await visit(bitmap, bitmap.width, bitmap.height); }
    finally { bitmap.close(); }
  }

  return {
    ready: () => true,
    async load() { return (await loadScorer()).version; },
    async score(blob) {
      const model = await loadScorer();
      return withSource(blob, (source, width, height) => {
        const scale = Math.min(1, SCORING_EDGE / Math.max(width, height));
        const w = Math.max(1, Math.round(width * scale)), h = Math.max(1, Math.round(height * scale));
        input ??= canvas(w, h);
        if (input.width !== w) input.width = w;
        if (input.height !== h) input.height = h;
        const ctx = draw(input, source);
        const rgba = ctx.getImageData(0, 0, w, h).data;
        return model.scoreView(resample(rgba, w, h), width / height);
      });
    },
    async thumbnail(blob) {
      return withSource(blob, async (source, width, height) => {
        const scale = Math.min(1, THUMB_EDGE / Math.max(width, height));
        const thumb = canvas(Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale)));
        try {
          draw(thumb, source);
          const image = offscreen
            ? await thumb.convertToBlob({ type: 'image/jpeg', quality: .79 })
            : await encodeCanvas(thumb, 'image/jpeg', .79);
          return { image, width: thumb.width, height: thumb.height };
        } finally { thumb.width = thumb.height = 1; }
      });
    },
  };
}
