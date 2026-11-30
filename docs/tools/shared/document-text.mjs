// Only the main Word document part is needed. Leave images and attachments compressed.
const maxFileBytes = 8 * 1024 * 1024;
const maxXmlBytes = 6 * 1024 * 1024;
const wordNamespaces = new Set([
  'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
  'http://purl.oclc.org/ooxml/wordprocessingml/main',
]);
const fail = code => { throw new Error(code); };

// Share fence handling between Markdown import and tools that annotate pasted source.
export function* markdownLines(text) {
  let start = 0;
  let fence = '';
  for (const raw of text.split('\n')) {
    const line = raw.replace(/\r$/, '');
    const marker = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    const hidden = Boolean(fence || marker);
    if (marker) {
      if (!fence) fence = marker[1];
      else if (marker[1].startsWith(fence) && !marker[2].trim()) fence = '';
    }
    yield { line, start, hidden };
    start += raw.length + 1;
  }
}

export function markdownToText(source) {
  const lines = [];
  for (const { line, hidden } of markdownLines(source)) {
    if (hidden || /^\s*([-*_])(?:\s*\1){2,}\s*$/.test(line) || /^\s*\|?(?:\s*:?-+:?\s*\|)+/.test(line)) {
      if (lines.at(-1) !== '') lines.push('');
      continue;
    }
    lines.push(line.replace(/^ {0,3}(?:#{1,6}\s+|(?:>\s*)+|(?:[-*+]|\d+[.)])\s+)/, '')
      .replace(/^\[[ xX]\]\s+/, '')
      .replace(/!?\[([^\]\n]*)\]\((?:[^()\n]|\([^()\n]*\))*\)/g, '$1')
      .replace(/(`+)([^`\n]+)\1/g, '[…]')
      .replace(/(\*\*|__|~~)(?=\S)(.+?)\1/g, '$2')
      .replace(/(^|[\s(])([*_])([^*_\n]+?)\2(?=[\s.,!?):;]|$)/g, '$1$3')
      .replace(/<\/?[a-zA-Z][^>\n]*>/g, ''));
  }
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

function decodeText(bytes) {
  const bom = (a, b) => bytes[0] === a && bytes[1] === b;
  const encoding = bom(255, 254) ? 'utf-16le' : bom(254, 255) ? 'utf-16be' : 'utf-8';
  try { return new TextDecoder(encoding, { fatal: true }).decode(bytes); }
  catch { fail('encoding'); }
}

// Read the central directory so ZIPs with data descriptors work too. Accept both
// stored and deflated entries, and bound the actual stream as well as the ZIP sizes.
async function documentXml(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const u16 = i => view.getUint16(i, true);
  const u32 = i => view.getUint32(i, true);
  let end = bytes.length - 22;
  const min = Math.max(0, end - 65535);
  while (end >= min && !(u32(end) === 0x06054b50 && end + 22 + u16(end + 20) === bytes.length)) end--;
  if (end < min) fail('word');
  let p = u32(end + 16);
  for (let i = 0; i < u16(end + 10); i++) {
    if (p + 46 > end || u32(p) !== 0x02014b50) fail('word');
    const nameSize = u16(p + 28);
    const next = p + 46 + nameSize + u16(p + 30) + u16(p + 32);
    if (next > end) fail('word');
    const name = new TextDecoder().decode(bytes.subarray(p + 46, p + 46 + nameSize));
    if (name === 'word/document.xml') {
      const method = u16(p + 10), size = u32(p + 20), expected = u32(p + 24), local = u32(p + 42);
      if (expected > maxXmlBytes) fail('tooLarge');
      if ((u16(p + 8) & 1) || local + 30 > p || u32(local) !== 0x04034b50) fail('word');
      const start = local + 30 + u16(local + 26) + u16(local + 28);
      if (start + size > p) fail('word');
      const compressed = bytes.subarray(start, start + size);
      if (method === 0 && size === expected) return decodeText(compressed);
      if (method !== 8) fail('word');
      let inflate;
      try { inflate = new DecompressionStream('deflate-raw'); }
      catch { fail('browser'); }
      const reader = new Blob([compressed]).stream().pipeThrough(inflate).getReader();
      const plain = new Uint8Array(expected);
      let length = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (length + value.length > expected) { await reader.cancel(); fail('word'); }
        plain.set(value, length);
        length += value.length;
      }
      if (length !== expected) fail('word');
      return decodeText(plain);
    }
    p = next;
  }
  fail('word');
}

export function wordXmlToText(xml) {
  if (/<!DOCTYPE/i.test(xml)) fail('word');
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const root = doc.documentElement, ns = root.namespaceURI;
  if (root.localName !== 'document' || !wordNamespaces.has(ns)) fail('word');
  const body = root.getElementsByTagNameNS(ns, 'body')[0];
  if (!body) fail('word');
  const parts = [];
  const walker = doc.createTreeWalker(body, NodeFilter.SHOW_ELEMENT, {
    acceptNode(el) {
      return el.namespaceURI === ns && ['del', 'moveFrom', 'drawing', 'pict'].includes(el.localName)
        ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
    },
  });
  for (let el = walker.nextNode(); el; el = walker.nextNode()) {
    if (el.namespaceURI !== ns) continue;
    if (el.localName === 'p' && parts.length) parts.push('\n');
    else if (el.localName === 't') parts.push(el.textContent);
    else if (el.localName === 'tab') parts.push('\t');
    else if (el.localName === 'br' || el.localName === 'cr') parts.push('\n');
  }
  return parts.join('').trim();
}

// Errors have stable keys so individual tools can localize recovery instructions.
export async function readDocumentText(file) {
  const ext = file.name.split('.').at(-1).toLowerCase();
  if (ext === 'doc') fail('legacyWord');
  if (!['txt', 'text', 'md', 'markdown', 'docx'].includes(ext)) fail('format');
  if (file.size > maxFileBytes) fail('tooLarge');
  const bytes = new Uint8Array(await file.arrayBuffer());
  let text;
  if (ext === 'docx') {
    try { text = wordXmlToText(await documentXml(bytes)); }
    catch (err) { if (['tooLarge', 'browser'].includes(err.message)) throw err; fail('word'); }
  } else {
    text = decodeText(bytes);
    if (/[\u0000-\u0008\u000e-\u001f]/.test(text)) fail('encoding');
    if (ext === 'md' || ext === 'markdown') text = markdownToText(text);
  }
  if (!text.trim()) fail('empty');
  return text.replace(/\r\n?/g, '\n');
}
