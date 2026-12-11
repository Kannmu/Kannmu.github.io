import assert from 'node:assert/strict';
import { test } from 'node:test';
import { recordingPlan } from '../../../public/tools/screen-recorder/app.js';

const plan = (overrides = {}) => recordingPlan({
  width: 3840, height: 2160, resolution: '1080', fps: 30, quality: 'balanced', ...overrides,
});

test('video bounds fit landscape, portrait and ultrawide sources without cropping or enlarging', () => {
  assert.deepEqual(plan(), { width: 1920, height: 1080, maxFps: 30, videoBitsPerSecond: 7_450_000 });
  assert.deepEqual(plan({ width: 2160, height: 3840 }), { ...plan(), width: 1080, height: 1920 });
  const wide = plan({ width: 3440, height: 1440, resolution: '720' });
  assert.deepEqual([wide.width, wide.height], [1280, 535]);
  const small = plan({ width: 781, height: 500, resolution: '2160' });
  assert.deepEqual([small.width, small.height], [781, 500]);
  const native = plan({ width: 5120, height: 2160, resolution: 'source' });
  assert.deepEqual([native.width, native.height], [5120, 2160]);
});

test('quality and frame rate affect target bitrate with a bounded range', () => {
  assert.ok(plan({ quality: 'compact' }).videoBitsPerSecond < plan().videoBitsPerSecond);
  assert.ok(plan({ quality: 'high' }).videoBitsPerSecond > plan().videoBitsPerSecond);
  assert.ok(plan({ fps: 24 }).videoBitsPerSecond < plan().videoBitsPerSecond);
  assert.equal(plan({ fps: 60 }).maxFps, 60);
  assert.equal(plan({ width: 1, height: 1 }).videoBitsPerSecond, 750_000);
  assert.equal(plan({ resolution: '2160', fps: 60, quality: 'high' }).videoBitsPerSecond, 36_000_000);
});
