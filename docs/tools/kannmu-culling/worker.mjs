import { createPhotoOperations, photoIssues } from './photo-ops.mjs';

const methods = createPhotoOperations({ offscreen: true });
self.onmessage = async ({ data: { method, blob } }) => {
  try {
    if (method === 'ready' && (typeof OffscreenCanvas !== 'function' || typeof createImageBitmap !== 'function')) {
      throw new Error('Worker image support unavailable');
    }
    if (!Object.hasOwn(methods, method)) throw new Error('Unknown photo request');
    self.postMessage({ result: await methods[method](blob) });
  } catch (error) {
    self.postMessage({ error: photoIssues.includes(error?.code) ? error.code : 'processor' });
  }
};
