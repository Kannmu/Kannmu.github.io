import { writeWordDocument } from './document-word-output.mjs';

// Only the main Word document and its styles are needed. Leave other parts compressed.
const maxFileBytes = 8 * 1024 * 1024;
const maxXmlBytes = 6 * 1024 * 1024;
const wordNamespaces = new Set([
  'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
  'http://purl.oclc.org/ooxml/wordprocessingml/main',
]);
const fail = code => { throw new Error(code); };

// Share fence handling between Markdown import and tools that annotate pasted source.
export function* markdownLines(text, { strictFences = false } = {}) {
  let start = 0;
  let fence = '';
  for (const raw of text.split('\n')) {
    const line = raw.replace(/\r$/, '');
    const marker = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    // Markdown forbids backticks in a backtick fence's info string.
    const opens = marker && !fence && !(strictFences && marker[1][0] === '`' && marker[2].includes('`'));
    const hidden = Boolean(fence || opens);
    if (opens) fence = marker[1];
    else if (fence && marker?.[1].startsWith(fence) && (strictFences ? /^[ \t]*$/.test(marker[2]) : !marker[2].trim())) fence = '';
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
async function documentXml(bytes, part = 'word/document.xml', optional = false) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const u16 = i => view.getUint16(i, true);
  const u32 = i => view.getUint32(i, true);
  let end = bytes.length - 22;
  const min = Math.max(0, end - 65535);
  while (end >= min && !(u32(end) === 0x06054b50 && end + 22 + u16(end + 20) === bytes.length)) end--;
  if (end < min) fail('word');
  let p = u32(end + 16);
  const names = new TextDecoder();
  for (let i = 0; i < u16(end + 10); i++) {
    if (p + 46 > end || u32(p) !== 0x02014b50) fail('word');
    const nameSize = u16(p + 28);
    const next = p + 46 + nameSize + u16(p + 30) + u16(p + 32);
    if (next > end) fail('word');
    const name = names.decode(bytes.subarray(p + 46, p + 46 + nameSize));
    if (name === part) {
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
  if (!optional) fail('word');
}

function parseWordXml(xml, rootName) {
  // Keep the XML detached and disallow DTDs. No package relationships are loaded.
  if (/<!DOCTYPE/i.test(xml)) fail('word');
  const parsed = new DOMParser().parseFromString(xml, 'application/xml');
  const root = parsed.documentElement;
  const errorNamespace = 'http://www.mozilla.org/newlayout/xml/parsererror.xml';
  if (root?.localName !== rootName || !wordNamespaces.has(root.namespaceURI) ||
      parsed.getElementsByTagNameNS(errorNamespace, 'parsererror').length) fail('word');
  return root;
}

function wordBody(xml) {
  const root = parseWordXml(xml, 'document');
  return wordChild(root, 'body') ?? fail('word');
}

function wordChild(el, name) {
  for (let child = el?.firstElementChild; child; child = child.nextElementSibling) {
    if (child.namespaceURI === el.namespaceURI && child.localName === name) return child;
  }
}

const skippedWordElements = new Set(['del', 'moveFrom', 'drawing', 'pict']);
const wordProperties = new Set(['pPr', 'rPr', 'tblPr', 'tblGrid', 'tcPr', 'trPr']);

function* wordElements(body, skipProperties = false) {
  const ns = body.namespaceURI;
  const walker = body.ownerDocument.createTreeWalker(body, NodeFilter.SHOW_ELEMENT, {
    acceptNode(el) {
      if (el.namespaceURI !== ns) return NodeFilter.FILTER_SKIP;
      if (skippedWordElements.has(el.localName) || (skipProperties && wordProperties.has(el.localName))) {
        return NodeFilter.FILTER_REJECT;
      }
      return NodeFilter.FILTER_ACCEPT;
    },
  });
  for (let el = walker.nextNode(); el; el = walker.nextNode()) yield el;
}

function wordRunText(el) {
  if (el.localName === 't') return el.textContent;
  if (el.localName === 'tab') return '\t';
  if (el.localName === 'br' || el.localName === 'cr') return '\n';
}

export function wordXmlToText(xml) {
  const parts = [];
  for (const el of wordElements(wordBody(xml))) {
    if (el.localName === 'p' && parts.length) parts.push('\n');
    const text = wordRunText(el);
    if (text !== undefined) parts.push(text);
  }
  return parts.join('').trim();
}

function wordAttribute(el, name) {
  return el?.getAttributeNS(el.namespaceURI, name);
}

function outlineLevel(properties) {
  const value = wordAttribute(wordChild(properties, 'outlineLvl'), 'val');
  if (/^[0-8]$/.test(value)) return Number(value) + 1;
  if (value === '9') return 0;
}

function builtInHeading(style) {
  const match = /^heading[ \t]*([1-9])$/i.exec(style);
  if (match) return Number(match[1]);
}

function wordHeadingLevels(styles) {
  const definitions = new Map(), levels = new Map();
  if (styles !== undefined) {
    const root = parseWordXml(styles, 'styles');
    for (const style of root.children) {
      if (style.namespaceURI !== root.namespaceURI || style.localName !== 'style' || wordAttribute(style, 'type') !== 'paragraph') continue;
      const id = wordAttribute(style, 'styleId');
      if (!id) continue;
      const name = wordAttribute(wordChild(style, 'name'), 'val');
      definitions.set(id, {
        level: outlineLevel(wordChild(style, 'pPr')) ?? builtInHeading(name) ?? builtInHeading(id),
        base: wordAttribute(wordChild(style, 'basedOn'), 'val'),
      });
    }
  }
  return id => {
    const visited = new Set();
    let level = 0;
    while (id && !visited.has(id)) {
      if (levels.has(id)) { level = levels.get(id); break; }
      visited.add(id);
      const style = definitions.get(id);
      const explicitLevel = style?.level ?? builtInHeading(id);
      if (explicitLevel !== undefined) { level = explicitLevel; break; }
      id = style?.base;
    }
    for (const styleId of visited) levels.set(styleId, level);
    return level;
  };
}

function normalizeLineEndings(text) {
  return text.replace(/\r\n?/g, '\n');
}

// Supply a heading map to keep the returned text literal and receive structure separately.
export async function readWordDocument(file, { headingLines } = {}) {
  if (file.size > maxFileBytes) fail('tooLarge');
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const body = wordBody(await documentXml(bytes));
    const styleLevel = wordHeadingLevels(await documentXml(bytes, 'word/styles.xml', true));
    const paragraphs = [];
    let runs, level, lineIndex = 0;
    headingLines?.clear();
    const finishParagraph = () => {
      if (!runs) return;
      const lines = normalizeLineEndings(runs.join('')).split('\n');
      const firstText = level ? lines.findIndex(line => line.trim()) : -1;
      if (firstText !== -1) {
        const text = lines[firstText];
        if (headingLines) headingLines.set(lineIndex + firstText, { level, text });
        else lines[firstText] = '#'.repeat(Math.min(level, 6)) + ' ' + text;
      }
      paragraphs.push(lines.join('\n'));
      lineIndex += lines.length;
    };
    for (const el of wordElements(body, true)) {
      if (el.localName === 'p') {
        finishParagraph();
        runs = [];
        const properties = wordChild(el, 'pPr');
        level = outlineLevel(properties) ?? styleLevel(wordAttribute(wordChild(properties, 'pStyle'), 'val'));
      } else if (runs) {
        const text = wordRunText(el);
        if (text !== undefined) runs.push(text);
      }
    }
    finishParagraph();
    return paragraphs.join('\n');
  } catch (err) {
    if (['tooLarge', 'browser'].includes(err.message)) throw err;
    throw new Error('word', { cause: err });
  }
}

function atxHeading(line) {
  const match = /^ {0,3}(#{1,6})[ \t]+(.*)$/s.exec(line);
  if (!match) return;
  const text = match[2].replace(/(?:^|[ \t]+)#+[ \t]*$/, '').replace(/^[ \t]+|[ \t]+$/g, '');
  if (text) return { level: match[1].length, text };
}

export function createWordDocument(text, { headingLines } = {}) {
  const source = normalizeLineEndings(text);
  function* paragraphs() {
    let index = 0;
    for (const { line, hidden } of markdownLines(source, { strictFences: true })) {
      const heading = headingLines ? headingLines.get(index) : (hidden ? undefined : atxHeading(line));
      index++;
      if (Number.isInteger(heading?.level) && heading.level >= 1 && heading.level <= 9 && typeof heading.text === 'string') {
        // An explicit map annotates the merged line, which may include text from adjacent files.
        yield { level: heading.level, text: headingLines ? line : heading.text };
      } else {
        yield { text: line };
      }
    }
  }
  return writeWordDocument(paragraphs());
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
  return normalizeLineEndings(text);
}
