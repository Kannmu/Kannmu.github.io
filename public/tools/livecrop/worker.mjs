import {suggestAuto} from './auto-search.mjs';

self.onmessage = async ({data:{pixels, width, height}}) => {
  try { self.postMessage({result:await suggestAuto(pixels, width, height)}); }
  catch { self.postMessage({error:'model'}); }
};
