import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addWebmDuration } from '../../../public/tools/shared/webm-duration.mjs';

const mime = 'video/webm;codecs=vp8,opus';
const concat = (...bytes) => Buffer.concat(bytes);
const hex = (text) => Buffer.from(text.replaceAll(/\s/g, ''), 'hex');
const toBytes = async (blob) => Buffer.from(await blob.arrayBuffer());

function element(id, payload, width = 1) {
  const size = Buffer.alloc(width);
  let value = payload.length;
  for (let i = width - 1; i >= 0; i--) {
    size[i] = value % 256;
    value = Math.floor(value / 256);
  }
  size[0] |= 0x80 >> (width - 1);
  return concat(hex(id), size, payload);
}

function float(value, width = 8) {
  const bytes = Buffer.alloc(width);
  if (width === 8) bytes.writeDoubleBE(value);
  else bytes.writeFloatBE(value);
  return bytes;
}

// Header and Info children as produced by Chromium's live WebM muxer.
const ebml = hex('1A45DFA3 9F 4286 81 01 42F7 81 01 42F2 81 04 42F3 81 08 4282 84 7765626D 4287 81 04 4285 81 02');
const unknownSegment = hex('18538067 01FFFFFFFFFFFFFF');
const scale = hex('2AD7B1 83 0F4240');
const app = hex('4D80 86 4368726F6D65 5741 86 4368726F6D65');
const info = (...fields) => element('1549A966', concat(...fields, app), 2);
const track = hex('1654AE6B 8A AE 88 D7 81 01 86 83 565038');
const cluster = hex('1F43B675 FF E7 81 00 A3 85 81 0000 80 AA');
const sizeKnown = (...children) => concat(ebml, element('18538067', concat(...children), 4));
const live = (metadata, ...tail) => concat(ebml, unknownSegment, metadata, ...tail);

function uint(value) {
  const bytes = Buffer.alloc(4);
  bytes.writeUInt32BE(value);
  return bytes;
}

function indexed(metadata) {
  // Index points to each genuine top-level target. A deprecated Segment-relative
  // Position in Cluster and a CueClusterPosition must also retain their locations.
  const seek = (id, offset) => element('4DBB', concat(element('53AB', hex(id)), element('53AC', uint(offset))));
  const head = (infoAt, trackAt, clusterAt, cuesAt) => element('114D9B74', concat(
    seek('1549A966', infoAt), seek('1654AE6B', trackAt), seek('1F43B675', clusterAt), seek('1C53BB6B', cuesAt),
  ));
  const infoAt = head(0, 0, 0, 0).length;
  const trackAt = infoAt + metadata.length;
  const clusterAt = trackAt + track.length;
  const media = element('1F43B675', concat(hex('E78100'), element('A7', uint(clusterAt)), hex('A38581000080AA')));
  const cues = element('1C53BB6B', element('BB', concat(hex('B38100'), element('B7', concat(hex('F78101'), element('F1', uint(clusterAt)))))));
  return sizeKnown(head(infoAt, trackAt, clusterAt, clusterAt + media.length), metadata, track, media, cues);
}

test('adds Duration to timesliced Chrome WebM without touching other bytes or changing size/type', async () => {
  const source = live(info(scale), track, cluster);
  const blob = new Blob([source], { type: mime });
  const result = await addWebmDuration(blob, 6012.2);
  const expected = live(info(element('4489', float(6012.2, 4))), track, cluster);
  assert.notStrictEqual(result, blob);
  assert.equal(result.size, blob.size);
  assert.equal(result.type, blob.type);
  assert.deepEqual(await toBytes(result), expected);
  assert.strictEqual(await addWebmDuration(result, 4000), result);
});

test('preserves SeekHead, Cluster Position, and Cues even with a finite Segment size', async () => {
  const source = indexed(info(scale));
  const expected = indexed(info(element('4489', float(3200.5, 4))));
  const out = await addWebmDuration(new Blob([source]), 3200.5);
  assert.equal(out.size, source.length);
  assert.deepEqual(await toBytes(out), expected);
});

test('repairs a float32 or float64 placeholder without changing a non-default timestamp scale', async () => {
  const otherScale = hex('2AD7B1 83 1E8480'); // 2,000,000 ns/tick
  for (const [width, placeholder] of [[4, 0], [8, Infinity], [8, NaN]]) {
    const source = indexed(info(otherScale, element('4489', float(placeholder, width))));
    const blob = new Blob([source], { type: mime });
    const result = await addWebmDuration(blob, 1250.5);
    assert.deepEqual(await toBytes(result), indexed(info(otherScale, element('4489', float(625.25, width)))));
  }
});

test('uses Info Void for a non-default or implicit scale, including a one-byte leftover', async () => {
  const otherScale = hex('2AD7B1 83 07A120'); // 500,000 ns/tick
  const pad = element('EC', Buffer.alloc(14, 0x42));
  const source = indexed(info(otherScale, pad));
  const result = await addWebmDuration(new Blob([source]), 525.25);
  const remainingPad = element('EC', Buffer.alloc(3, 0x42));
  assert.deepEqual(await toBytes(result), indexed(info(otherScale, element('4489', float(1050.5)), remainingPad)));

  const narrow = live(info(element('EC', Buffer.alloc(6))), track, cluster);
  const narrowResult = await addWebmDuration(new Blob([narrow]), 42.25);
  assert.deepEqual(await toBytes(narrowResult), live(info(element('4489', float(42.25, 4), 2)), track, cluster));
});

test('returns the original blob if already finalized (including Firefox-style positive float duration)', async () => {
  for (const width of [4, 8]) {
    const blob = new Blob([indexed(info(scale, element('4489', float(239.125, width))))], { type: mime });
    assert.strictEqual(await addWebmDuration(blob, 9999), blob);
  }
});

test('returns the original blob when rewriting would be unsafe or the input is unsupported', async () => {
  const otherScale = hex('2AD7B1 83 1E8480');
  const crc = hex('BF 84 12345678');
  const infoUnknownSize = concat(hex('1549A966 FF'), scale);
  const oversized = element('1549A966', element('EC', Buffer.alloc(65536), 3), 3);
  const invalid = [
    hex(''), hex('000000186674797069736F6D'), // empty, MP4
    concat(ebml.subarray(0, 20), unknownSegment), // truncated EBML
    concat(element('1A45DFA3', element('4282', Buffer.from('matroska'))), unknownSegment, info(scale)),
    live(infoUnknownSize, track, cluster),
    live(hex('1549A966 87 2AD7B1 850F4240'), track, cluster), // child crosses Info boundary
    live(info(scale, scale), track, cluster),
    live(info(scale, element('4489', Buffer.alloc(3))), track, cluster),
    live(info(scale, hex('81 82 0000')), track, cluster), // unsupported Info child
    live(oversized, track, cluster),
    live(info(crc, scale), track, cluster),
    live(concat(crc, info(scale)), track, cluster), // Segment-level checksum
    concat(sizeKnown(info(scale), track, cluster), ebml), // unsupported trailing document
    indexed(info(otherScale)), // length-changing insertion would break known offsets
    live(info(), track, cluster), // no space for Duration
    live(concat(track, cluster), info(scale)), // don't scan into media for an Info-like ID
  ];
  for (const source of invalid) {
    const blob = new Blob([source], { type: mime });
    assert.strictEqual(await addWebmDuration(blob, 1234), blob, source.subarray(0, 80).toString('hex'));
  }
});

test('invalid active durations and read errors leave the original Blob available', async () => {
  const blob = new Blob([live(info(scale), track, cluster)]);
  for (const duration of [0, -1, NaN, Infinity, undefined, '1200', Number.MAX_VALUE]) {
    assert.strictEqual(await addWebmDuration(blob, duration), blob);
  }
  class UnreadableBlob extends Blob {
    slice() { throw new Error('inaccessible range'); }
  }
  const unreadable = new UnreadableBlob([blob]);
  assert.strictEqual(await addWebmDuration(unreadable, 1234), unreadable);
});

test('reads only bounded metadata on a large recording and leaves the media blob-backed', async () => {
  const prefix = live(info(scale), track);
  const reads = [];
  class WatchedBlob extends Blob {
    arrayBuffer() { assert.fail('whole-recording read'); }
    slice(start, end, type) {
      const part = super.slice(start, end, type);
      const read = part.arrayBuffer.bind(part);
      part.arrayBuffer = () => {
        reads.push([start, end]);
        assert.ok(end <= prefix.length, 'only metadata slices are read');
        return read();
      };
      return part;
    }
  }
  const opaque = new Uint8Array(8 * 1024 * 1024).fill(0xa6);
  const blob = new WatchedBlob([prefix, cluster, opaque], { type: mime });
  const result = await addWebmDuration(blob, 2400);
  assert.notStrictEqual(result, blob);
  assert.equal(result.size, blob.size);
  assert.ok(reads.length >= 3);
  assert.ok(reads.reduce((sum, [a, b]) => sum + b - a, 0) < 150);
  assert.deepEqual(await toBytes(result.slice(-32)), Buffer.alloc(32, 0xa6));
});
