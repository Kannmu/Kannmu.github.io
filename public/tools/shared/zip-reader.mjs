import { zipCrc32 } from './zip-store.mjs';

const MAX_COMPRESSED = 256 * 1024 * 1024;
const MAX_UNCOMPRESSED = 256 * 1024 * 1024;
const MAX_FILE = 64 * 1024 * 1024;
const MAX_ENTRIES = 2500;
const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

const fail = message => { throw new Error(`Invalid ZIP archive: ${message}`); };
const cp437 = 'ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜ¢£¥₧ƒáíóúñÑªº¿⌐¬½¼¡«»░▒▓│┤╡╢╖╕╣║╗╝╜╛┐└┴┬├─┼╞╟╚╔╩╦╠═╬╧╨╤╥╙╘╒╓╫╪┘┌█▄▌▐▀αßΓπΣσµτΦΘΩδ∞φε∩≡±≥≤⌠⌡÷≈°∙·√ⁿ²■ ';

function zipName(raw, utf8) {
  let name;
  try { name = utf8 ? decoder.decode(raw) : Array.from(raw, byte => byte < 128 ? String.fromCharCode(byte) : cp437[byte - 128]).join(''); }
  catch { fail('a filename has invalid encoding'); }
  if (!name || name.startsWith('/') || name.includes('\\') || /[\x00-\x1f\x7f:]/.test(name)) fail('a filename is unsafe');
  const parts = name.replace(/\/$/, '').split('/');
  if (parts.some(part => !part || part === '.' || part === '..')) fail('a filename escapes its folder');
  return name;
}

async function inflateRaw(bytes, maxOutput) {
  if (typeof DecompressionStream !== 'function') throw new Error('This browser cannot open compressed ZIP entries. Use an uncompressed ZIP backup.');
  let stream;
  try { stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')); }
  catch { throw new Error('This browser cannot open deflated ZIP entries.'); }
  const reader = stream.getReader(), parts = [];
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.length;
      if (length > maxOutput) { await reader.cancel(); fail('an entry expands beyond its declared size'); }
      parts.push(value);
    }
  } catch (error) { if (error.message.startsWith('Invalid ZIP archive:')) throw error; fail('a deflated entry could not be decompressed'); }
  const output = new Uint8Array(length);
  let offset = 0;
  for (const part of parts) { output.set(part, offset); offset += part.length; }
  return output;
}

function findEndRecord(view) {
  const min = Math.max(0, view.byteLength - 65_557);
  for (let offset = view.byteLength - 22; offset >= min; offset -= 1) {
    if (view.getUint32(offset, true) === 0x06054b50) {
      const comment = view.getUint16(offset + 20, true);
      if (offset + 22 + comment === view.byteLength) return offset;
    }
  }
  fail('end record is missing');
}

function hasZip64Extra(view, start, end) {
  for (let position = start; position < end;) {
    if (position + 4 > end) fail('an extra field is truncated');
    const id = view.getUint16(position, true), size = view.getUint16(position + 2, true);
    if (position + 4 + size > end) fail('an extra field is truncated');
    if (id === 0x0001) return true;
    position += 4 + size;
  }
  return false;
}

function checkArchive(blob, maxBytes) {
  if (!(blob instanceof Blob) || blob.size < 22 || blob.size > maxBytes || blob.size > MAX_COMPRESSED) fail('archive size is outside the allowed limit');
}

function directoryBounds(view, base, maxEntries) {
  const end = findEndRecord(view), disk = view.getUint16(end + 4, true), directoryDisk = view.getUint16(end + 6, true);
  const diskCount = view.getUint16(end + 8, true), totalCount = view.getUint16(end + 10, true);
  const directorySize = view.getUint32(end + 12, true), directoryOffset = view.getUint32(end + 16, true);
  if (disk || directoryDisk || diskCount !== totalCount || totalCount === 0xffff) fail('multi-disk and ZIP64 archives are not supported');
  if (totalCount > maxEntries) fail('the archive has too many entries');
  if (directoryOffset + directorySize !== base + end) fail('central directory bounds are invalid');
  return { directoryOffset, directorySize, totalCount };
}

function parseDirectory(bytes, totalCount, maxBytes, maxFileBytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), end = view.byteLength;
  const entries = [], names = new Set();
  let cursor = 0, expandedTotal = 0;
  for (let index = 0; index < totalCount; index += 1) {
    if (cursor + 46 > end || view.getUint32(cursor, true) !== 0x02014b50) fail('central directory entry is malformed');
    const madeBy = view.getUint16(cursor + 4, true), flags = view.getUint16(cursor + 8, true), method = view.getUint16(cursor + 10, true);
    const checksum = view.getUint32(cursor + 16, true), compressedSize = view.getUint32(cursor + 20, true), size = view.getUint32(cursor + 24, true);
    const nameLength = view.getUint16(cursor + 28, true), extraLength = view.getUint16(cursor + 30, true), commentLength = view.getUint16(cursor + 32, true);
    const startDisk = view.getUint16(cursor + 34, true), external = view.getUint32(cursor + 38, true), localOffset = view.getUint32(cursor + 42, true);
    const next = cursor + 46 + nameLength + extraLength + commentLength;
    if (next > end) fail('central directory fields are truncated');
    const name = zipName(bytes.subarray(cursor + 46, cursor + 46 + nameLength), Boolean(flags & 0x0800));
    if (names.has(name)) fail('duplicate paths are not allowed');
    names.add(name);
    if (hasZip64Extra(view, cursor + 46 + nameLength, cursor + 46 + nameLength + extraLength)) fail('ZIP64 entries are not supported');
    if ((flags & ~(method === 8 ? 0x080e : 0x0808)) || ![0, 8].includes(method) || startDisk !== 0) fail('encrypted, split, or unsupported compression entries are not supported');
    if (compressedSize === 0xffffffff || size === 0xffffffff || localOffset === 0xffffffff) fail('ZIP64 entries are not supported');
    const unixMode = madeBy >>> 8 === 3 ? external >>> 16 : 0;
    if ((unixMode & 0xf000) === 0xa000) fail('symbolic links are not allowed');
    if (size > maxFileBytes || compressedSize > maxBytes) fail('an entry is larger than the allowed limit');
    expandedTotal += size;
    if (expandedTotal > MAX_UNCOMPRESSED) fail('expanded data exceeds the archive limit');
    if (name.endsWith('/') && size) fail('a directory entry contains data');
    entries.push({ name, method, flags, checksum, compressedSize, size, localOffset });
    cursor = next;
  }
  if (cursor !== end) fail('central directory has trailing data');
  return entries;
}

// Cheap format sniff for callers routing unknown drops; checks the directory
// only, not contents or CRC. Call readZip before importing anything.
export async function hasZipMember(blob, filename, { maxBytes = MAX_COMPRESSED, maxEntries = MAX_ENTRIES, maxFileBytes = MAX_FILE } = {}) {
  checkArchive(blob, maxBytes);
  const start = Math.max(0, blob.size - 65_557);
  const tail = new DataView(await blob.slice(start).arrayBuffer());
  const { directoryOffset, directorySize, totalCount } = directoryBounds(tail, start, maxEntries);
  if (directorySize > 32 * 1024 * 1024) fail('central directory is too large to inspect');
  const bytes = new Uint8Array(await blob.slice(directoryOffset, directoryOffset + directorySize).arrayBuffer());
  return parseDirectory(bytes, totalCount, maxBytes, maxFileBytes).some(entry => entry.name === filename && !filename.endsWith('/'));
}

// Reads bounded ZIP32 archives without trusting paths, size headers, or CRCs.
// Supports standard STORE and raw DEFLATE entries; ZIP64 and encrypted entries are rejected.
export async function readZip(blob, { maxBytes = MAX_COMPRESSED, maxEntries = MAX_ENTRIES, maxFileBytes = MAX_FILE } = {}) {
  checkArchive(blob, maxBytes);
  const bytes = new Uint8Array(await blob.arrayBuffer()), view = new DataView(bytes.buffer);
  const { directoryOffset, directorySize, totalCount } = directoryBounds(view, 0, maxEntries);
  const entries = parseDirectory(bytes.subarray(directoryOffset, directoryOffset + directorySize), totalCount, maxBytes, maxFileBytes);

  const result = new Map();
  const sorted = entries.sort((a, b) => a.localOffset - b.localOffset);
  for (const [index, entry] of sorted.entries()) {
    const { localOffset, name, method, flags, compressedSize, size, checksum } = entry;
    if (localOffset + 30 > directoryOffset || view.getUint32(localOffset, true) !== 0x04034b50) fail('local entry header is malformed');
    const localFlags = view.getUint16(localOffset + 6, true), localMethod = view.getUint16(localOffset + 8, true);
    const localNameLength = view.getUint16(localOffset + 26, true), localExtraLength = view.getUint16(localOffset + 28, true);
    const nameStart = localOffset + 30, dataStart = nameStart + localNameLength + localExtraLength, dataEnd = dataStart + compressedSize;
    const nextOffset = sorted[index + 1]?.localOffset ?? directoryOffset;
    if (localFlags !== flags || localMethod !== method || dataEnd > nextOffset) fail('local and central headers disagree');
    let localName;
    try { localName = zipName(bytes.subarray(nameStart, nameStart + localNameLength), Boolean(flags & 0x0800)); }
    catch { fail('local filename is invalid'); }
    if (localName !== name || hasZip64Extra(view, nameStart + localNameLength, dataStart)) fail('local filename or extra fields disagree');
    if (flags & 8) {
      const descriptorMatches = offset => offset + 12 <= nextOffset && view.getUint32(offset, true) === checksum &&
        view.getUint32(offset + 4, true) === compressedSize && view.getUint32(offset + 8, true) === size;
      if (!descriptorMatches(dataEnd) && !(dataEnd + 4 <= nextOffset && view.getUint32(dataEnd, true) === 0x08074b50 && descriptorMatches(dataEnd + 4))) {
        fail('an entry data descriptor is invalid');
      }
    } else if (view.getUint32(localOffset + 14, true) !== checksum ||
        view.getUint32(localOffset + 18, true) !== compressedSize || view.getUint32(localOffset + 22, true) !== size) {
      fail('local and central entry sizes or checksums disagree');
    }
    const compressed = bytes.subarray(dataStart, dataEnd);
    const output = method === 0 ? compressed.slice() : await inflateRaw(compressed, size);
    if (output.length !== size || zipCrc32(output) !== checksum) fail('an entry failed its size or CRC check');
    if (!name.endsWith('/')) result.set(name, output);
  }
  return result;
}
