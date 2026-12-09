const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

export function base64Bytes(text) {
  return Uint8Array.from(atob(text), char => char.charCodeAt(0));
}

export function encodeUtf8Base64(text) {
  const bytes = encoder.encode(text);
  if (bytes.toBase64) return bytes.toBase64();
  const chunks = [];
  for (let offset = 0; offset < bytes.length; offset += 8192) chunks.push(String.fromCharCode(...bytes.subarray(offset, offset + 8192)));
  return btoa(chunks.join(''));
}

export const decodeUtf8Base64 = text => decoder.decode(base64Bytes(text));

const whitespace = char => char === ' ' || char === '\t' || char === '\n' || char === '\r';
const punctuation = '{}[]:,';

// Validate syntax, but format the source tokens rather than reserializing a
// JS object. Large integers, duplicate keys and escaped strings stay unchanged.
export function formatJsonText(source, spaces = 2, maxLength = 4 * 1024 * 1024) {
  if (typeof source !== 'string' || !Number.isInteger(spaces) || spaces < 0 || spaces > 8 || !Number.isSafeInteger(maxLength) || maxLength < 0) {
    throw new TypeError('Invalid JSON formatting options');
  }
  source = source.replace(/^\uFEFF/, '');
  JSON.parse(source);
  const parts = [];
  let length = 0, depth = 0, prior = '';
  const append = (piece, indent = 0) => {
    length += piece.length + indent;
    if (length > maxLength) throw new RangeError('text-limit');
    parts.push(indent ? piece + ' '.repeat(indent) : piece);
  };
  const line = () => { if (spaces) append('\n', depth * spaces); };
  for (let offset = 0; offset < source.length;) {
    const char = source[offset];
    if (whitespace(char)) { offset++; continue; }
    const start = offset++;
    if (char === '}' || char === ']') {
      depth--;
      if (prior !== '{' && prior !== '[') line();
    } else if (prior === '{' || prior === '[' || prior === ',') line();
    if (char === '{' || char === '[') depth++;
    if (char === '"') {
      while (source[offset] !== '"') offset += source[offset] === '\\' ? 2 : 1;
      offset++;
    } else if (!punctuation.includes(char)) {
      while (offset < source.length && !whitespace(source[offset]) && !punctuation.includes(source[offset])) offset++;
    }
    append(source.slice(start, offset));
    if (char === ':' && spaces) append(' ');
    prior = char;
  }
  return parts.join('');
}
