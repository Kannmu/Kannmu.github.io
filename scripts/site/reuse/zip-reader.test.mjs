import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deflateRawSync } from 'node:zlib';
import { hasZipMember, readZip } from '../../../public/tools/shared/zip-reader.mjs';
import { zipCrc32, zipStored } from '../../../public/tools/shared/zip-store.mjs';

const file = (name, content = '123456789') => ({ name, blob: new Blob([content]) });

// Independent fixture writer with mutable buffers for precise corruptions.
function crc32Reference(bytes) {
  let crc = -1;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (~crc) >>> 0;
}

function header(size, shortFields, longFields) {
  const buffer = Buffer.alloc(size);
  for (const [offset, value] of shortFields) buffer.writeUInt16LE(value, offset);
  for (const [offset, value] of longFields) buffer.writeUInt32LE(value, offset);
  return buffer;
}

function fixture(entries, comment = '') {
  let offset = 0, directorySize = 0;
  const locals = [], directory = [];
  const records = entries.map(({
    name, content = '', method = 0, utf8 = true, descriptor = false,
    localExtra = [], centralExtra = [], entryComment = '',
  }) => {
    const label = Buffer.from(name), plain = Buffer.from(content), note = Buffer.from(entryComment);
    const data = method === 8 ? deflateRawSync(plain) : plain;
    const flags = (utf8 ? 0x0800 : 0) | (descriptor ? 8 : 0);
    const checksum = crc32Reference(plain);
    const local = header(30, [[4, 20], [6, flags], [8, method], [12, 33], [26, label.length], [28, localExtra.length]], [
      [0, 0x04034b50], [14, descriptor ? 0 : checksum], [18, descriptor ? 0 : data.length], [22, descriptor ? 0 : plain.length],
    ]);
    const central = header(46, [
      [4, 20], [6, 20], [8, flags], [10, method], [14, 33], [28, label.length], [30, centralExtra.length], [32, note.length],
    ], [[0, 0x02014b50], [16, checksum], [20, data.length], [24, plain.length], [42, offset]]);
    const trailer = descriptor ? header(16, [], [[0, 0x08074b50], [4, checksum], [8, data.length], [12, plain.length]]) : Buffer.alloc(0);
    locals.push(local, label, Buffer.from(localExtra), data, trailer);
    directory.push(central, label, Buffer.from(centralExtra), note);
    offset += local.length + label.length + localExtra.length + data.length + trailer.length;
    directorySize += central.length + label.length + centralExtra.length + note.length;
    return { local, central, data, trailer };
  });
  const note = Buffer.from(comment);
  const end = header(22, [[8, entries.length], [10, entries.length], [20, note.length]], [[0, 0x06054b50], [12, directorySize], [16, offset]]);
  return { records, end, blob: () => new Blob([...locals, ...directory, end, note]) };
}

test('STORE writes known CRC-32 and round-trips UTF-8 names, binary data, and empty files', async () => {
  const bytes = Uint8Array.of(0x00, 0x01, 0x80, 0xff);
  const names = ['简体📎.txt', 'bytes.bin', '\uFEFFempty.txt'];
  async function* entries() {
    yield file(names[0]);
    yield file(names[1], bytes);
    yield file(names[2], '');
  }
  const zip = await zipStored(entries());
  assert.equal(zip.type, 'application/zip');
  const raw = new DataView(await zip.arrayBuffer());
  assert.equal(raw.getUint16(6, true), 0x0800);
  assert.equal(raw.getUint16(8, true), 0);
  assert.equal(raw.getUint32(14, true), 0xcbf43926);
  assert.equal(zipCrc32(new TextEncoder().encode('123456789')), 0xcbf43926);
  const result = await readZip(zip);
  assert.deepEqual([...result.keys()], names);
  assert.equal(new TextDecoder().decode(result.get(names[0])), '123456789');
  assert.deepEqual(result.get(names[1]), bytes);
  assert.deepEqual(result.get(names[2]), new Uint8Array(0));
  assert.deepEqual(await readZip(await zipStored([])), new Map());
});

test('writer rejects duplicate or non-flat names and enforces exact archive byte budget', async () => {
  for (const name of ['', '.', '..', 'folder/item', 'folder\\item', 'bad\0name', 'C:drive', 'bad\x7f', 'bad\ud800']) {
    await assert.rejects(zipStored([file(name)]), /filename/i, JSON.stringify(name));
  }
  await assert.rejects(zipStored([file('same'), file('same')]), /filename/i);
  const entry = file('☃.txt');
  const actual = await zipStored([entry]);
  assert.equal((await zipStored([entry], actual.size)).size, actual.size);
  await assert.rejects(zipStored([entry], actual.size - 1), /zip-limit/);
  await assert.rejects(zipStored([], 21), /zip-limit/);
});

test('reader accepts comments, valid local/central extra fields, and legacy names', async () => {
  const centralExtra = [0x55, 0x54, 5, 0, 1, 0x88, 0x6d, 0x38, 0x69]; // Extended timestamp
  const localExtra = [0xfe, 0xca, 0, 0, ...centralExtra];
  const archive = fixture([
    { name: 'assets/' },
    { name: [0x82, 0x2e, 0x74, 0x78, 0x74], utf8: false, content: 'legacy', entryComment: 'archived', localExtra, centralExtra },
    { name: 'assets/雪.txt', content: 'nested file' },
  ], 'archive comment');
  const map = await readZip(archive.blob());
  assert.equal(await hasZipMember(archive.blob(), 'assets/雪.txt'), true);
  assert.equal(await hasZipMember(archive.blob(), 'assets/'), false);
  assert.equal(await hasZipMember(archive.blob(), 'absent'), false);
  assert.deepEqual([...map].map(([name, data]) => [name, new TextDecoder().decode(data)]), [
    ['é.txt', 'legacy'], ['assets/雪.txt', 'nested file'],
  ]);
});

test('reader enforces archive, entry count, and uncompressed file budgets', async () => {
  const archive = fixture([{ name: 'item', content: '1234' }, { name: 'empty' }]).blob();
  assert.equal((await readZip(archive, { maxBytes: archive.size, maxEntries: 2, maxFileBytes: 4 })).size, 2);
  await assert.rejects(readZip(archive, { maxBytes: archive.size - 1 }), /archive size/i);
  await assert.rejects(readZip(archive, { maxEntries: 1 }), /too many entries/i);
  await assert.rejects(readZip(archive, { maxFileBytes: 3 }), /entry.*larger/i);
});

test('reader rejects malformed end records, central headers, and local headers', async () => {
  for (const [label, corrupt, message] of [
    ['end signature', ({ end }) => end.writeUInt32LE(0, 0), /end record/i],
    ['directory offset', ({ end }) => end.writeUInt32LE(0xffff_fffe, 16), /directory bounds/i],
    ['central signature', ({ records: [r] }) => r.central.writeUInt32LE(0, 0), /directory entry/i],
    ['central field length', ({ records: [r] }) => r.central.writeUInt16LE(0xffff, 28), /fields.*truncated/i],
    ['local signature', ({ records: [r] }) => r.local.writeUInt32LE(0, 0), /local entry header/i],
    ['local method mismatch', ({ records: [r] }) => r.local.writeUInt16LE(8, 8), /headers disagree/i],
    ['local CRC mismatch', ({ records: [r] }) => r.local.writeUInt32LE(0, 14), /checksums disagree/i],
    ['payload crosses next entry', ({ records: [r] }) => r.central.writeUInt32LE(3, 20), /headers disagree/i],
  ]) {
    const archive = fixture([{ name: 'item', content: 'OK' }, { name: 'next' }]);
    corrupt(archive);
    await assert.rejects(readZip(archive.blob()), message, label);
  }
});

test('reader rejects duplicate, unsafe, and malformed filenames and Unix symlinks', async () => {
  await assert.rejects(readZip(fixture([{ name: 'same' }, { name: 'same' }]).blob()), /duplicate paths/i);
  for (const name of ['/root', '../outside', 'assets/../outside', 'dot/./item', 'assets//item', 'C:drive', 'back\\slash', 'bad\x7f', 'bad\0name']) {
    await assert.rejects(readZip(fixture([{ name }]).blob()), /unsafe|escapes/i, JSON.stringify(name));
  }
  await assert.rejects(readZip(fixture([{ name: [0xff] }]).blob()), /invalid encoding/i);
  const symlink = fixture([{ name: 'link', content: 'target' }]);
  symlink.records[0].central.writeUInt16LE((3 << 8) | 20, 4);
  symlink.records[0].central.writeUInt32LE(0xa1ff_0000, 38);
  await assert.rejects(readZip(symlink.blob()), /symbolic links/i);
});

test('reader rejects encryption, ZIP64, and malformed extra fields in either header', async () => {
  for (const flags of [1, 0x0040]) {
    const archive = fixture([{ name: 'encrypted' }]);
    archive.records[0].central.writeUInt16LE(0x0800 | flags, 8);
    await assert.rejects(readZip(archive.blob()), /encrypted/i);
  }
  const sentinel = fixture([{ name: 'zip64' }]);
  sentinel.end.writeUInt16LE(0xffff, 8);
  sentinel.end.writeUInt16LE(0xffff, 10);
  await assert.rejects(readZip(sentinel.blob()), /ZIP64/i);
  for (const field of ['localExtra', 'centralExtra']) {
    const zip64 = [1, 0, 16, 0, ...new Array(16).fill(0)];
    await assert.rejects(readZip(fixture([{ name: 'zip64', [field]: zip64 }]).blob()), /ZIP64|extra fields disagree/i);
    for (const truncated of [[0xfe, 0xca], [0xfe, 0xca, 4, 0, 0xaa]]) {
      await assert.rejects(readZip(fixture([{ name: 'badextra', [field]: truncated }]).blob()), /extra field.*truncated/i);
    }
  }
});

test('reader validates STORE content CRC even when both header checksums agree', async () => {
  const archive = fixture([{ name: 'checksum', content: 'original' }]);
  archive.records[0].data[0] ^= 1;
  await assert.rejects(readZip(archive.blob()), /size or CRC check/i);
});

test('reader accepts standard raw DEFLATE with a data descriptor and bounds actual output', async () => {
  const content = 'compress me 雪\n'.repeat(12);
  const archive = fixture([{ name: 'compressed.txt', content, method: 8, descriptor: true }]);
  assert.ok(archive.records[0].data.length < Buffer.byteLength(content));
  const entries = await readZip(archive.blob());
  assert.equal(new TextDecoder().decode(entries.get('compressed.txt')), content);
  await assert.rejects(readZip(archive.blob(), { maxFileBytes: 32 }), /entry.*larger/i);
  archive.records[0].central.writeUInt32LE(4, 24); // contradict the actual output length
  await assert.rejects(readZip(archive.blob()), /data descriptor/i);
  archive.records[0].trailer.writeUInt32LE(4, 12);
  await assert.rejects(readZip(archive.blob()), /expands beyond/i);
});
