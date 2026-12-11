import { canvasOf, checkPhoto, encodeCanvas, withPhoto } from '../shared/local-photo.mjs';
import { fitPhoto, letterboxRGB } from './area-rgb.mjs';
import { createPracticalPreprocessor, inspectPhoto } from './practical-preprocess.mjs';
import { loadScorer } from './model.mjs';

export const photoIssues = Object.freeze(['type', 'size', 'animated', 'decode']);
const THUMB_EDGE = 440;

function fileIssue(error) {
  const code = photoIssues.includes(error?.message) ? error.message : 'decode';
  return Object.assign(new Error('Cannot read this photo', { cause: error }), { code });
}

export function createPhotoOperations({ offscreen }) {
  const canvas = (w, h) => offscreen ? new OffscreenCanvas(w, h) : canvasOf(w, h);
  let preprocess;

  function draw(target, source, w, h) {
    const ctx = target.getContext('2d', { alpha: false, colorSpace: 'srgb' });
    if (!ctx) throw new Error('Photo canvas unavailable');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(source, 0, 0, w, h);
    return ctx;
  }

  // Browsers without createImageBitmap or a fast scaled JPEG decode keep the
  // original full-decode path at the same geometry and padding.
  async function legacyPixels(blob, model) {
    return withPhoto(blob, async (img) => {
      const [w, h] = fitPhoto(img.naturalWidth, img.naturalHeight, model.viewSide);
      const stage = canvas(w, h);
      try {
        const ctx = draw(stage, img, w, h);
        return letterboxRGB(ctx.getImageData(0, 0, w, h).data, w, h, model.viewSide);
      } finally { stage.width = stage.height = 1; }
    });
  }

  async function thumbnail(blob) {
    let signature;
    try { await checkPhoto(blob); signature = await inspectPhoto(blob); }
    catch (error) { throw fileIssue(error); }
    let bitmap;
    try {
      if (typeof createImageBitmap !== 'function') {
        return await withPhoto(blob, async img => encodeThumb(img, img.naturalWidth, img.naturalHeight));
      }
      const known = signature.width && signature.height
        ? (signature.orientation >= 5 ? [signature.height, signature.width] : [signature.width, signature.height])
        : null;
      if (known) {
        const scale = Math.min(1, THUMB_EDGE / Math.max(known[0], known[1]));
        bitmap = await createImageBitmap(blob, { imageOrientation: 'from-image', resizeQuality: 'high',
          resizeWidth: Math.max(1, Math.round(known[0] * scale)), resizeHeight: Math.max(1, Math.round(known[1] * scale)) });
      } else {
        bitmap = await createImageBitmap(blob, { imageOrientation: 'from-image' });
      }
      return await encodeThumb(bitmap, bitmap.width, bitmap.height);
    } catch (error) { throw fileIssue(error); }
    finally { bitmap?.close(); }
  }

  async function encodeThumb(source, width, height) {
    const scale = Math.min(1, THUMB_EDGE / Math.max(width, height));
    const thumb = canvas(Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale)));
    try {
      draw(thumb, source, thumb.width, thumb.height);
      const image = offscreen
        ? await thumb.convertToBlob({ type: 'image/jpeg', quality: .79 })
        : await encodeCanvas(thumb, 'image/jpeg', .79);
      return { image, width: thumb.width, height: thumb.height };
    } finally { thumb.width = thumb.height = 1; }
  }

  return {
    ready: () => typeof createImageBitmap === 'function',
    async load() { return (await loadScorer()).version; },
    async info() {
      const model = await loadScorer();
      return { viewSide: model.viewSide, padding: model.padding, preprocess: model.mode };
    },
    async score(blob) {
      // The published limits stay at 32 MiB / 50 MP / 16,384 px for every route.
      try { await checkPhoto(blob); }
      catch (error) { throw fileIssue(error); }
      const model = await loadScorer();
      if (typeof createImageBitmap === 'function') {
        preprocess ??= createPracticalPreprocessor({ side: model.viewSide, padding: model.padding,
          mode: model.mode, canvasQuality: 'high', makeCanvas: canvas });
        try {
          const rgb = await preprocess(blob);
          return await model.scoreView(rgb);
        } catch (error) {
          // A rejected size or animation limit must not be bypassed by the slower path.
          if (error?.message === 'size' || error?.message === 'animated') throw fileIssue(error);
          try { return await model.scoreView(await legacyPixels(blob, model)); }
          catch { throw fileIssue(error); }
        }
      }
      try { return await model.scoreView(await legacyPixels(blob, model)); }
      catch (error) { throw fileIssue(error); }
    },
    thumbnail,
  };
}
