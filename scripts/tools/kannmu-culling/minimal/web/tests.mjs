import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { tunePhotoHeader } from './stage.mjs';
import { jpegFacts } from './fixtures.mjs';
import { distribution, spearman } from './qa-utils.mjs';
import { safeName, replaceExactly } from './lib.mjs';

const segment = (marker, payload) => {
  const head = Buffer.alloc(4);
  head.writeUInt16BE(marker, 0);
  head.writeUInt16BE(payload.length + 2, 2);
  return Buffer.concat([head, payload]);
};

const jpeg = (...segments) => Buffer.concat([Buffer.from([255, 216]), ...segments, Buffer.from([255, 217])]);
const sof = segment(0xffc0, Buffer.from([8, 0, 100, 1, 200]));
const exifNoRotation = segment(0xffe1, Buffer.from('45786966000049492a00080000000100120103000100000001000000', 'hex'));
const exifRotation = segment(0xffe1, Buffer.from('45786966000049492a00080000000100120103000100000006000000', 'hex'));

test('range and size reporting preserves unrounded timing samples', () => {
  const actual = distribution([0.75, .125, 1.75, 4.25]);
  assert.deepEqual(actual, { n: 4, min: 0.125, median: 1.25, p95: 3.874999999999999, max: 4.25, mean: 1.71875 });
  assert.throws(() => distribution([NaN]));
});

test('rank correlation handles ties, inverse ranks and constant predictions', () => {
  assert.equal(spearman([1, 2, 2, 4], [2, 3, 3, 9]), 1);
  assert.equal(spearman([1, 2, 2, 4], [9, 3, 3, 2]), -1);
  assert.equal(spearman([1, 2, 2, 4], [2, 2, 2, 2]), null);
  assert.throws(() => spearman([1, 2], [1]));
});

test('original fixture header checks identify orientation and not model input features', () => {
  assert.deepEqual(jpegFacts(jpeg(sof, exifNoRotation)), { width: 456, height: 100, exif_orientation: 1,
    icc_sha256: null, gamut_triangle_ratio_to_srgb: null });
  assert.deepEqual(jpegFacts(jpeg(sof, exifRotation)), { width: 100, height: 456, exif_orientation: 6,
    icc_sha256: null, gamut_triangle_ratio_to_srgb: null });
  assert.throws(() => jpegFacts(Buffer.from('not jpeg')));
});

test('private preview manifest cannot address outside its static allowlist', () => {
  assert.equal(safeName('tools/app/private-21.onnx'), true);
  for (const bad of ['', '/tools/a.js', '../a.js', 'a/./b.js', 'a//b.js', 'a/%2e%2e/b.js', 'a/\\b.js']) assert.equal(safeName(bad), false);
  assert.equal(replaceExactly('a b c', 'b', 'X'), 'a X c');
  assert.throws(() => replaceExactly('a b b', 'b', 'X'));
  assert.throws(() => replaceExactly('a b b', 'c', 'X'));
});

test('private header probe keeps the prior fallback and does not change decoded image acceptance', async () => {
  const shared = (await readFile(new URL('../../../../../public/tools/shared/local-photo.mjs', import.meta.url), 'utf8')).replaceAll('\r\n', '\n');
  const { checkPhoto } = await import('data:text/javascript;base64,' + Buffer.from(tunePhotoHeader(shared)).toString('base64'));
  const seen = [];
  const photo = bytes => ({ size: bytes.length, slice(start, end) {
    seen.push(end);
    return new Blob([bytes.subarray(start, end)]);
  } });
  assert.equal(await checkPhoto(photo(jpeg(sof))), 'jpeg');
  assert.deepEqual(seen.splice(0), [16*1024]);
  const oversizedMetadata = segment(0xffe1, Buffer.alloc(20*1024));
  assert.equal(await checkPhoto(photo(jpeg(oversizedMetadata, sof))), 'jpeg');
  assert.deepEqual(seen.splice(0), [16*1024, 1024*1024]);
  await assert.rejects(() => checkPhoto(photo(Buffer.from('not a photo'))), /type/u);
  await assert.rejects(() => checkPhoto({ size: 128*1024*1024 + 1 }), /size/u);
});
