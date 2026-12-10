import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import test from 'node:test';
import { sha256Hex } from '../../../public/tools/shared/sha256.mjs';

if (!globalThis.crypto) Object.defineProperty(globalThis, 'crypto', { value: webcrypto });

test('sha256Hex returns the lowercase digest for byte views and buffers', async () => {
  const bytes = new TextEncoder().encode('Kannmu\u0000\u6c49\ud83d\ude80');
  assert.equal(await sha256Hex(bytes), '05fa3c8877598251619f14bc3261374ce9ad1373d6243d44dae127d5787f4aab');
  assert.equal(await sha256Hex(bytes.buffer), '05fa3c8877598251619f14bc3261374ce9ad1373d6243d44dae127d5787f4aab');
  assert.equal(await sha256Hex(bytes.subarray(1, bytes.length - 1)), 'b97d6dbe59b97c8da34f8d7f5727ad43fbb74c31c9f641c8efc11ff8d81eef33');
});
