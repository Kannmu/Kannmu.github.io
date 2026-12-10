const EBML = 0x1a45dfa3;
const DOC_TYPE = 0x4282;
const SEGMENT = 0x18538067;
const INFO = 0x1549a966;
const TIMESTAMP_SCALE = 0x2ad7b1;
const DURATION = 0x4489;
const VOID = 0xec;
const DEFAULT_SCALE = 1_000_000; // nanoseconds per Segment Tick
const MAX_HEADER_BYTES = 4096;
const MAX_INFO_BYTES = 64 * 1024;
const MAX_SEGMENT_HEADERS = 64;
const BEFORE_INFO = new Set([0x114d9b74, 0x1654ae6b, VOID]); // SeekHead, Tracks, Void
const INFO_FIELDS = new Set([
  TIMESTAMP_SCALE, DURATION, VOID,
  0x73a4, 0x7384, 0x3cb923, 0x3c83ab, 0x3eb923, 0x3e83bb, 0x4444, 0x6924, // IDs, links, chapter translation
  0x4461, 0x7ba9, 0x4d80, 0x5741, // DateUTC, Title, MuxingApp, WritingApp
]);

function vintWidth(byte) {
  for (let width = 1, bit = 0x80; bit; width++, bit >>= 1) {
    if (byte & bit) return width;
  }
  return 0;
}

// Only the header must be in bytes; limit can also describe a larger parent Blob.
function elementAt(bytes, start, limit) {
  const idWidth = vintWidth(bytes[start]);
  if (!idWidth || idWidth > 4) return null;
  const sizeAt = start + idWidth;
  const sizeWidth = vintWidth(bytes[sizeAt]);
  const data = sizeAt + sizeWidth;
  if (!sizeWidth || data > bytes.length || data > limit) return null;

  let id = 0;
  for (let i = start; i < sizeAt; i++) id = id * 256 + bytes[i];
  const mask = 0xff >> sizeWidth;
  let size = bytes[sizeAt] & mask;
  let unknown = size === mask;
  for (let i = sizeAt + 1; i < data; i++) {
    size = size * 256 + bytes[i];
    unknown &&= bytes[i] === 0xff;
  }
  if (!unknown && (!Number.isSafeInteger(size) || size > limit - data)) return null;
  return { id, start, data, end: unknown ? null : data + size };
}

async function readBytes(blob, start, end) {
  return new Uint8Array(await blob.slice(start, end).arrayBuffer());
}

async function readElementHeader(blob, start, limit) {
  const header = elementAt(await readBytes(blob, start, Math.min(start + 12, limit)), 0, limit - start);
  return header && {
    id: header.id,
    data: start + header.data,
    end: header.end === null ? null : start + header.end,
  };
}

function readUint(bytes, { data, end }) {
  if (end - data > 8) return NaN;
  let value = 0;
  for (let i = data; i < end; i++) value = value * 256 + bytes[i];
  return Number.isSafeInteger(value) ? value : NaN;
}

function isWebmHeader(bytes) {
  let type;
  for (let at = 0; at < bytes.length;) {
    const child = elementAt(bytes, at, bytes.length);
    if (child?.end == null) return false;
    if (child.id === DOC_TYPE) {
      if (type !== undefined || child.end - child.data !== 4) return false;
      type = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })
        .decode(bytes.subarray(child.data, child.end));
    }
    if (child.id === 0x42f7 && readUint(bytes, child) !== 1) return false; // EBMLReadVersion
    if (child.id === 0x4285 && !(readUint(bytes, child) <= 4)) return false; // DocTypeReadVersion
    at = child.end;
  }
  return type === 'webm';
}

function positiveFinite(value) {
  return Number.isFinite(value) && value > 0;
}

function writeFloat(value, width) {
  const bytes = new Uint8Array(width);
  const view = new DataView(bytes.buffer);
  if (width === 8) view.setFloat64(0, value);
  else if (width === 4 && positiveFinite(Math.fround(value))) view.setFloat32(0, value);
  else return null;
  return bytes;
}

// Fill one element's footprint. Keep any unused room as a smaller Void and
// leave its payload as an original Blob slice (only the padding header changes).
function durationInSpace(ticks, room) {
  const float = writeFloat(ticks, room >= 11 ? 8 : 4);
  if (!float) return null;
  const sizeWidth = room - float.length === 4 ? 2 : 1; // absorb a 1-byte remainder
  const used = 2 + sizeWidth + float.length;
  const remaining = room - used;
  const voidWidth = remaining === 0 ? 0 : remaining <= 128 ? 1 : remaining <= 16385 ? 2 : 3;
  const patch = new Uint8Array(used + (voidWidth ? voidWidth + 1 : 0));
  patch.set(sizeWidth === 1 ? [0x44, 0x89, 0x80 | float.length] : [0x44, 0x89, 0x40, float.length]);
  patch.set(float, 2 + sizeWidth);
  if (voidWidth) {
    patch[used] = VOID;
    let size = remaining - 1 - voidWidth;
    for (let i = used + voidWidth; i > used; i--) {
      patch[i] = size & 0xff;
      size >>= 8;
    }
    patch[used + 1] |= 0x80 >> (voidWidth - 1);
  }
  return patch;
}

function infoPatch(bytes, durationMs) {
  let scaleField, duration, padding;
  for (let at = 0; at < bytes.length;) {
    const child = elementAt(bytes, at, bytes.length);
    if (child?.end == null || !INFO_FIELDS.has(child.id)) return null; // includes CRC-32
    if (child.id === TIMESTAMP_SCALE) {
      if (scaleField) return null;
      scaleField = child;
    } else if (child.id === DURATION) {
      if (duration) return null;
      duration = child;
    } else if (child.id === VOID && child.end - child.start >= 7) {
      if (!padding || child.end - child.start > padding.end - padding.start) padding = child;
    }
    at = child.end;
  }
  // An empty unsigned integer with a schema default also means the default.
  const scale = !scaleField || scaleField.data === scaleField.end ? DEFAULT_SCALE : readUint(bytes, scaleField);
  if (!positiveFinite(scale)) return null;
  const ticks = durationMs * (DEFAULT_SCALE / scale);
  if (!positiveFinite(ticks)) return null;

  if (duration) {
    const width = duration.end - duration.data;
    if (width !== 4 && width !== 8) return null;
    const view = new DataView(bytes.buffer, bytes.byteOffset + duration.data, width);
    const current = width === 4 ? view.getFloat32(0) : view.getFloat64(0);
    if (positiveFinite(current)) return null;
    return { at: duration.data, patch: writeFloat(ticks, width) };
  }

  // Chromium's streaming WebM has no Duration and writes the default TimestampScale
  // explicitly. EBML lets readers infer fields with schema defaults (RFC 8794 §11.1.19).
  // A 7-byte default TimestampScale can therefore become a 7-byte float32 Duration.
  // No Segment position moves, even when there are SeekHead, Cues or Cluster indices.
  const replaceableScale = scale === DEFAULT_SCALE && scaleField && scaleField.end - scaleField.start >= 7;
  const space = padding ?? (replaceableScale ? scaleField : null);
  return space && { at: space.start, patch: durationInSpace(ticks, space.end - space.start) };
}

/**
 * Finalize a complete single-Segment MediaRecorder WebM using active milliseconds
 * (exclude pauses) when no positive finite Duration is stored. Preserve MIME type.
 * Only bounded header/Info ranges are read; unchanged ranges are reused as Blob
 * slices. No media or index positions move, and missing Cues are not synthesized.
 * Returns the original Blob object for already-finalized files, unreadable/unsupported
 * headers, or when no same-length patch is possible. Not a full WebM validator/remuxer.
 */
export async function addWebmDuration(blob, durationMs) {
  if (!positiveFinite(durationMs)) return blob;
  try {
    const header = await readElementHeader(blob, 0, blob.size);
    if (header?.id !== EBML || header.end === null || header.end - header.data > MAX_HEADER_BYTES) return blob;
    if (!isWebmHeader(await readBytes(blob, header.data, header.end))) return blob;
    const segment = await readElementHeader(blob, header.end, blob.size);
    if (segment?.id !== SEGMENT || (segment.end !== null && segment.end !== blob.size)) return blob;
    const limit = segment.end ?? blob.size;
    let at = segment.data;
    for (let i = 0; i < MAX_SEGMENT_HEADERS && at < limit; i++) {
      const child = await readElementHeader(blob, at, limit);
      if (child?.end == null) return blob;
      if (child.id === INFO) {
        if (child.end - child.data > MAX_INFO_BYTES) return blob;
        const result = infoPatch(await readBytes(blob, child.data, child.end), durationMs);
        if (!result?.patch) return blob;
        const start = child.data + result.at;
        return new Blob([blob.slice(0, start), result.patch, blob.slice(start + result.patch.length)], { type: blob.type });
      }
      if (!BEFORE_INFO.has(child.id)) return blob; // never scan into a Cluster
      at = child.end;
    }
  } catch {
    // Metadata may be malformed or its Blob unreadable. Keep the recording usable.
  }
  return blob;
}
