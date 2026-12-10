import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import test from 'node:test';
import {validQuad, quadHomography} from '../../../public/tools/livecrop/quad.mjs';
import {QUAD_MODEL_FILE, QUAD_MODEL_SHA256, CONTOUR_GATE, unpackQuadModel, predictQuad,
  correctionChoice, planeCrop, suggestQuads} from '../../../public/tools/livecrop/quad-model.mjs';

const site = new URL('../../../public/tools/livecrop/', import.meta.url);
const blob = await readFile(new URL(QUAD_MODEL_FILE, site));
const model = unpackQuadModel(blob.buffer.slice(blob.byteOffset, blob.byteOffset + blob.length));
const square = [.1, .1, .9, .1, .9, .9, .1, .9];
const skew = [.12, .16, .82, .08, .92, .82, .19, .91];
const pixels = new Uint8ClampedArray(96 * 96 * 4);
const close = (a, b, tolerance = 1e-12) => assert.ok(Math.abs(a - b) <= tolerance, `${a} vs ${b}`);
for (let y = 0; y < 96; y++) {
  for (let x = 0; x < 96; x++) {
    const p = (y*96+x)*4;
    pixels.set([(x*5+y*3)%256, (x*2+y*9)%256, (x*7+y)%256, 255], p);
  }
}

function apply(h, u, v) {
  const z = h[6]*u+h[7]*v+1;
  return [(h[0]*u+h[1]*v+h[2])/z, (h[3]*u+h[4]*v+h[5])/z];
}

function projectiveComponent(q) {
  return Math.hypot(q[0]+q[4]-q[2]-q[6], q[1]+q[5]-q[3]-q[7]);
}

test('artifact digest, layout and half-float endianness are reproducibly checked', () => {
  assert.equal(blob.length, 97650);
  assert.equal(createHash('sha256').update(blob).digest('hex'), QUAD_MODEL_SHA256);
  assert.deepEqual(model.map(layer => [layer.weights.length, layer.bias.length]),
    [[324,12], [2160,20], [4320,24], [41472,48], [432,9]]);
  const bad = new Uint8Array(blob).buffer;
  new DataView(bad).setUint16(8, 0x7c00, true);
  assert.throws(() => unpackQuadModel(bad), /non-finite/);
  assert.throws(() => unpackQuadModel(bad.slice(1)), /format/);
});

test('the same eight-coordinate model changes prediction with image content; alpha is ignored', () => {
  const different = new Uint8Array(96*96*4).fill(127);
  const first = predictQuad(model, pixels), second = predictQuad(model, different);
  assert.equal(first.quad.length, 8);
  assert.ok(first.quad.every(Number.isFinite));
  assert.ok(second.quad.some((x, i) => Math.abs(x-first.quad[i]) > .025));
  const transparent = new Uint8ClampedArray(pixels);
  for (let i = 3; i < transparent.length; i += 4) transparent[i] = 0;
  assert.deepEqual(predictQuad(model, transparent), first);
  assert.throws(() => predictQuad(model, pixels.subarray(4)), /96 x 96/);
});

test('ratio=0 preserves the trained correction; a locked ratio crops inside its projective plane', () => {
  assert.deepEqual(planeCrop(skew, 1200, 800, 0), skew);
  assert.deepEqual(planeCrop(square, 100, 100, 1), square);
  const h = quadHomography(skew), half = planeCrop(skew, 1200, 800, .8);
  assert.ok(validQuad(half));
  assert.notDeepEqual(half, skew);
  assert.ok(projectiveComponent(half) > .01);
  // A 4:5 portrait inside this landscape quad narrows U, keeping V=[0,1].
  const fraction = .8 * Math.max(Math.hypot((skew[4]-skew[2])*1200, (skew[5]-skew[3])*800),
    Math.hypot((skew[0]-skew[6])*1200, (skew[1]-skew[7])*800)) /
    Math.max(Math.hypot((skew[2]-skew[0])*1200, (skew[3]-skew[1])*800),
      Math.hypot((skew[6]-skew[4])*1200, (skew[7]-skew[5])*800));
  const uv = [[(1-fraction)/2,0], [(1+fraction)/2,0], [(1+fraction)/2,1], [(1-fraction)/2,1]];
  uv.flatMap(([u,v]) => apply(h,u,v)).forEach((n, i) => close(n, half[i]));
});

test('the learned threshold, bounds and winding gate invalid automatic suggestions', () => {
  assert.deepEqual(correctionChoice({quad:skew, confidence:CONTOUR_GATE}, 1200, 800, 0),
    {quad:skew, kind:'correction', score:CONTOUR_GATE});
  assert.equal(correctionChoice({quad:skew, confidence:CONTOUR_GATE-1e-5}, 1200, 800, 0), null);
  assert.equal(correctionChoice({quad:[.12,.16,.92,.82,.82,.08,.19,.91], confidence:1}, 1200, 800, 0), null);
  assert.equal(correctionChoice({quad:[-.12,...skew.slice(1)], confidence:1}, 1200, 800, 0), null);
  assert.equal(correctionChoice({quad:[NaN,...skew.slice(1)], confidence:1}, 1200, 800, 0), null);
  assert.equal(correctionChoice({quad:[-.01,...skew.slice(1)], confidence:1}, 1200, 800, 0).quad[0], 0);
});

test('downloads fail over to compatible crops, reject corrupt weights and can retry', async t => {
  const original = globalThis.fetch;
  t.after(() => { globalThis.fetch = original; });
  const urls = [];
  let step = 0;
  globalThis.fetch = async url => {
    const name = new URL(url).pathname.split('/').at(-1);
    urls.push(name);
    if (step === 0) return new Response(null, {status:503});
    if (step === 1 && name === QUAD_MODEL_FILE) {
      const corrupt = new Uint8Array(blob);
      corrupt[8] ^= 1;
      return new Response(corrupt);
    }
    return new Response(await readFile(new URL(name, site)));
  };
  await assert.rejects(suggestQuads(pixels, 0, 800, 1), /dimensions/);
  await assert.rejects(suggestQuads(pixels, 1200, 800, NaN), /ratio/);
  await assert.rejects(suggestQuads(new Uint8Array(32), 1200, 800), /96 x 96/);
  assert.equal(urls.length, 0);
  let result = await suggestQuads(pixels, 1200, 800, .8);
  assert.equal(result.quadModelAvailable, false);
  assert.equal(result.rectangleModelAvailable, false);
  assert.equal(result.candidates, 1);
  assert.equal(result.choices[0].kind, 'crop');
  const q = result.choices[0].quad;
  close((q[2]-q[0])*1200 / ((q[5]-q[3])*800), .8);
  step++;
  result = await suggestQuads(pixels, 1200, 800, .8);
  assert.equal(result.quadModelAvailable, false);
  assert.equal(result.rectangleModelAvailable, true);
  assert.ok(result.candidates > 1);
  step++;
  result = await suggestQuads(pixels, 1200, 800, .8);
  assert.equal(result.quadModelAvailable, true);
  assert.ok(result.choices.length >= 1 && result.choices.length <= 3);
  assert.ok(result.choices.every(({quad}) => validQuad(quad)));
  await suggestQuads(pixels, 800, 1200, 1);
  assert.equal(urls.filter(name => name === QUAD_MODEL_FILE).length, 3);
});
