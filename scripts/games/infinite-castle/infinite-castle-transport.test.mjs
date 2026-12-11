import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';
import {gunzipSync} from 'node:zlib';
import {profile, profileAlgorithm} from './infinite-castle-transport-bake.mjs';
import {bakeRevision, decodeTransport, loadTransport, transportFaceCount, transportKey} from '../../../public/games/infinite-castle/sdf-transport.js';

const asset = new URL('../../../public/games/infinite-castle/transport.bin', import.meta.url);
const digest = text => createHash('sha256').update(text).digest('hex');
const unpack = bytes => Uint8Array.from(gunzipSync(bytes)).buffer;

test('baked transport is lossless, small, and built from the current analytic catalogue', async () => {
  const packed = await readFile(asset);
  assert(packed.length <= 14 * 1024, `Transport payload grew to ${packed.length} bytes`);
  const {profiles, patches, bakeDigest} = decodeTransport(unpack(packed));
  assert.equal(digest(profileAlgorithm).slice(0, 16), bakeRevision, 'Update bakeRevision and regenerate transport.bin');
  assert.equal(Buffer.from(bakeDigest).toString('hex'), digest(profile), 'Regenerate transport.bin with the current shader');
  assert.equal(profiles.length, transportFaceCount);
  assert.equal(patches.length, transportFaceCount * 12);
  assert(profiles.some(x => x > 0) && profiles.every(x => x <= 65535));
  assert.deepEqual([...profiles.subarray(0, 6)], Array(6).fill(0)); // Shape zero is empty.
  let active = 0;
  for (let i = 0; i < patches.length; i += 12) {
    const [x,y,z,area,nx,ny,nz,faceArea,r,g,b,valid] = patches.subarray(i, i + 12);
    assert([x,y,z,area,nx,ny,nz,faceArea,r,g,b,valid].every(Number.isFinite));
    if (!valid) {
      assert(patches.subarray(i, i + 12).every(n => n === 0));
      continue;
    }
    active++;
    assert.equal(valid, 1);
    assert(area > 0 && faceArea > 0 && Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) <= 3.01);
    assert(Math.abs(Math.hypot(nx, ny, nz) - 1) < 1e-4);
    assert(Math.min(r,g,b) >= 0 && Math.max(r,g,b) <= 1);
  }
  assert(active > 0 && active < transportFaceCount);
});

test('transport loader versions the fetch and rejects stale or incomplete bytes', async t => {
  const packed = await readFile(asset), raw = unpack(packed);
  assert.throws(() => decodeTransport(raw.slice(0, -1)), /unexpected length/);
  const signal = new AbortController().signal;
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    assert.equal(url.searchParams.get('v'), transportKey.toString(16));
    assert.equal(opts.signal, signal);
    return new Response(packed);
  });
  assert.equal((await loadTransport(signal)).profiles.length, transportFaceCount);
  const corrupted = raw.slice(0);
  new DataView(corrupted).setUint32(8, transportKey ^ 1, true);
  assert.throws(() => decodeTransport(corrupted), /does not match the current geometry/);
});
