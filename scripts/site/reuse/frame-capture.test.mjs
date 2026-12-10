import assert from 'node:assert/strict';
import { test } from 'node:test';
import { encodeRgbaPng, packBgraReadbackPixels, packReadbackPixels, rgbaRowPitch } from '../../../public/games/shared/frame-capture.mjs';

for (const [width, stride] of [[63, 256], [64, 256], [65, 512]]) {
  test(`packs ${width} pixels per row (${stride} byte pitch) in both channel orders`, () => {
    const height = 3;
    assert.equal(rgbaRowPitch(width), stride);
    // Use an offset view and omit the unused last-row padding.
    const buffer = new ArrayBuffer(16 + stride * (height - 1) + width * 4);
    const mapped = new Uint8Array(buffer, 16).fill(222);
    const expected = [], swapped = [];
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const color = [x, 200 - y * 30, y * 40 + x, y + 230];
      mapped.set(color, y * stride + x * 4);
      expected.push(...color);
      swapped.push(color[2], color[1], color[0], color[3]);
    }
    const before = mapped.slice();
    const rgba = packReadbackPixels(mapped, width, height, stride);
    const fromBgra = packBgraReadbackPixels(mapped, width, height, stride);
    assert.deepEqual(mapped, before, 'swizzle must not mutate the mapped source');
    structuredClone(buffer, { transfer: [buffer] });
    assert.equal(mapped.byteLength, 0, 'simulate unmapping and detaching the readback view');
    assert.deepEqual(rgba, new Uint8ClampedArray(expected));
    assert.deepEqual(fromBgra, new Uint8ClampedArray(swapped));
  });
}

function stubCanvas(t, { offscreen = true, context = true, blob = new Blob([], { type: 'image/png' }), failure } = {}) {
  const calls = [];
  const ctx = context ? { putImageData: (...args) => calls.push(['draw', ...args]) } : null;
  const makeContext = type => { calls.push(['context', type]); return ctx; };
  class ImageDataStub {
    constructor(data, width, height) { Object.assign(this, { data, width, height }); }
  }
  class OffscreenStub {
    constructor(width, height) { calls.push(['offscreen', width, height]); }
    getContext(type) { return makeContext(type); }
    async convertToBlob(options) { calls.push(['convert', options]); if (failure) throw failure; return blob; }
  }
  const document = { createElement(tag) {
    calls.push(['create', tag]);
    return {
      getContext: makeContext,
      toBlob(done, type) { calls.push(['toBlob', type, this.width, this.height]); done(blob); },
    };
  } };
  for (const [key, value] of Object.entries({ document, OffscreenCanvas: offscreen ? OffscreenStub : undefined, ImageData: ImageDataStub })) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => original ? Object.defineProperty(globalThis, key, original) : delete globalThis[key]);
  }
  return { calls, blob, ImageDataStub };
}

const bytes = new Uint8ClampedArray([10, 70, 200, 255, 31, 220, 111, 130]);

test('offscreen is opt-in; the DOM encoder remains the default even when offscreen is available', async t => {
  const { calls, blob, ImageDataStub } = stubCanvas(t);
  assert.equal(await encodeRgbaPng(bytes, 2, 1, { preferOffscreen: true }), blob);
  assert.equal(await encodeRgbaPng(bytes, 2, 1), blob);
  const draw = ['draw', new ImageDataStub(bytes, 2, 1), 0, 0];
  assert.deepEqual(calls, [
    ['offscreen', 2, 1], ['context', '2d'], draw, ['convert', { type: 'image/png' }],
    ['create', 'canvas'], ['context', '2d'], draw, ['toBlob', 'image/png', 2, 1],
  ]);
});

test('offscreen preference falls back only when unavailable; null DOM Blob rejects', async t => {
  const { calls } = stubCanvas(t, { offscreen: false, blob: null });
  await assert.rejects(encodeRgbaPng(bytes, 2, 1, { preferOffscreen: true }), /PNG encoding failed/);
  assert.deepEqual(calls[0], ['create', 'canvas']);
  assert.deepEqual(calls.at(-1), ['toBlob', 'image/png', 2, 1]);
});

test('does not silently retry an offscreen encoder rejection on the DOM backend', async t => {
  const error = Error('encoder stopped');
  const { calls } = stubCanvas(t, { failure: error });
  await assert.rejects(encodeRgbaPng(bytes, 2, 1, { preferOffscreen: true }), actual => actual === error);
  assert.equal(calls.some(([type]) => type === 'create'), false);
});

test('missing 2D context reports an explicit error before encoding', async t => {
  const { calls } = stubCanvas(t, { context: false });
  await assert.rejects(encodeRgbaPng(bytes, 2, 1), /PNG encoding context unavailable/);
  assert.deepEqual(calls, [['create', 'canvas'], ['context', '2d']]);
});
