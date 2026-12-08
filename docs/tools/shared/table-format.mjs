import { csvField, quotedCsvField, serializeCsv } from './csv-export.mjs';

const maxExpandedCells = 250_000;

// RFC-style quoting also works for tabs. The record terminator never changes
// line endings inside a quoted cell. Ragged records are valid in this parser.
export function parseDelimited(text, delimiter) {
  const source = String(text ?? '').replace(/^\uFEFF/, '');
  if (typeof delimiter !== 'string' || delimiter.length !== 1 || /["\r\n]/.test(delimiter) || !source) return null;
  const rows = [];
  let row = [];
  let i = 0;
  const separator = char => char === delimiter || char === '\n' || char === '\r';
  for (;;) {
    let cell;
    if (source[i] === '"') {
      const parts = [];
      let start = ++i;
      for (;;) {
        const quote = source.indexOf('"', start);
        if (quote === -1) return null;
        parts.push(source.slice(start, quote));
        i = quote + 1;
        if (source[i] !== '"') break;
        parts.push('"');
        start = i + 1;
      }
      if (i < source.length && !separator(source[i])) return null;
      cell = parts.join('');
    } else {
      const start = i;
      while (i < source.length && !separator(source[i])) {
        if (source[i++] === '"') return null;
      }
      cell = source.slice(start, i);
    }
    row.push(cell);
    if (source[i] === delimiter) { i++; continue; }
    rows.push(row);
    if (source[i] === '\r' && source[i + 1] === '\n') i++;
    if (++i >= source.length) return rows;
    row = [];
  }
}

export function detectTable(text) {
  for (const delimiter of ['\t', ',']) {
    const rows = parseDelimited(text, delimiter);
    if (!rows) continue;
    const records = rows.filter(row => row.length > 1 || row[0] !== '');
    const width = records[0]?.length ?? 0;
    if (records.length >= 2 && width >= 2 && records.every(row => row.length === width)) {
      if (rows.length !== records.length && width * rows.length > maxExpandedCells) continue;
      return { rows: rows.map(row => row.length === 1 ? Array(width).fill('') : row), delimiter };
    }
  }
  return null;
}

const asString = value => String(value ?? '');
const columnName = index => `column_${index + 1}`;
const rowWidth = rows => rows.reduce((width, row) => Math.max(width, row.length), 0);

function jsonKeys(header, width) {
  const names = Array.from({ length: width }, (_, i) => asString(header[i]));
  const reserved = new Set(names.filter(name => name.trim()));
  const used = new Set();
  const nextSuffix = new Map();
  return names.map((name, i) => {
    if (name.trim() && !used.has(name)) { used.add(name); return name; }
    const base = name.trim() ? name : columnName(i);
    let key = base;
    let suffix = nextSuffix.get(base) ?? 2;
    while (used.has(key) || reserved.has(key)) key = `${base}_${suffix++}`;
    nextSuffix.set(base, suffix);
    used.add(key);
    return key;
  });
}

function markdownCell(value) {
  return asString(value)
    .replace(/[&<>]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[char])
    .replace(/[\\|*_~`\[\]]/g, '\\$&')
    .replace(/^ +| +$|[\t\r\n]/g, chars => Array.from(chars, char => `&#${char.charCodeAt(0)};`).join(''));
}

// Values remain text, not typed data or formula-sanitized spreadsheet cells.
// The headers option chooses whether the first row supplies Markdown/JSON keys.
export function tableAs(format, rows, headers = true) {
  if (format === 'csv') {
    return serializeCsv(rows, { field: (value, i, row) => {
      const text = asString(value);
      return (!text && row.length === 1) || (i === 0 && text.startsWith('\uFEFF')) ? quotedCsvField(text) : csvField(text);
    } });
  }
  if (format === 'tsv') {
    return rows.map(row => row.map((value, i) => {
      const text = asString(value);
      return /["\t\r\n]/.test(text) || (!text && row.length === 1) || (i === 0 && text.startsWith('\uFEFF')) ? quotedCsvField(text) : text;
    }).join('\t')).join('\n');
  }
  const width = rowWidth(rows);
  const heading = headers ? rows[0] ?? [] : [];
  const body = headers ? rows.slice(1) : rows;
  if (format === 'json') {
    const keys = jsonKeys(heading, width);
    return JSON.stringify(body.map(row => Object.fromEntries(keys.map((key, i) => [key, asString(row[i])]))), null, 2);
  }
  if (format === 'markdown' || format === 'md') {
    if (!width) return '';
    const record = row => '| ' + Array.from({ length: width }, (_, i) => markdownCell(row[i])).join(' | ') + ' |';
    return [record(headers ? heading : Array.from({ length: width }, (_, i) => columnName(i))),
      record(Array(width).fill('---')), ...body.map(record)].join('\n');
  }
  throw new RangeError(`Unknown table format: ${format}`);
}

function markdownRow(line) {
  const cells = [];
  let start = 0;
  let end = line.length;
  if (line.startsWith('|')) start++;
  if (line.endsWith('|')) {
    let i = end - 2;
    while (line[i] === '\\') i--;
    if ((end - 2 - i) % 2 === 0) end--;
  }
  for (let i = start; i < end; i++) {
    if (line[i] === '\\') i++;
    else if (line[i] === '|') { cells.push(line.slice(start, i)); start = i + 1; }
  }
  cells.push(line.slice(start, end));
  return cells.map(cell => cell.replace(/^[ \t]+|[ \t]+$/g, '')
    .replace(/\\([!"#$%&'()*+,\-./:;<=>?@[\]\\^_`{|}~])/g, '$1')
    .replace(/&(?:#(9|10|13|32)|(amp|lt|gt));/g, (_, number, name) => number ? String.fromCharCode(Number(number)) : ({ amp: '&', lt: '<', gt: '>' })[name]));
}

// Explicit editor conversions only: do not classify Markdown or JSON as table on paste.
export function parseMarkdownTable(text) {
  const lines = String(text ?? '').trim().split(/\r\n|\r|\n/).map(line => line.trim());
  if (lines.length < 2 || !lines[0].includes('|') || !lines[1].includes('|')) return null;
  const rows = lines.map(markdownRow);
  const width = rows[0].length;
  if (lines.some(line => !line) || !rows[1].every(cell => /^:?-+:?$/.test(cell)) || rows.some(row => row.length !== width)) return null;
  return { rows: [rows[0], ...rows.slice(2)], headers: true };
}

export function parseJsonTable(text) {
  let list;
  try { list = JSON.parse(String(text ?? '')); }
  catch { return null; }
  if (!Array.isArray(list) || !list.length) return null;
  const stringCell = value => value && typeof value === 'object' ? JSON.stringify(value) : asString(value);
  try {
    if (list.every(Array.isArray)) return { rows: list.map(row => row.map(stringCell)), headers: false };
    if (!list.every(row => row && typeof row === 'object' && !Array.isArray(row))) return null;
    const keys = new Set();
    for (const row of list) {
      for (const key of Object.keys(row)) keys.add(key);
      if (keys.size * (list.length + 1) > maxExpandedCells) return null;
    }
    if (!keys.size) return null;
    const header = [...keys];
    return {
      rows: [header, ...list.map(row => header.map(key => Object.hasOwn(row, key) ? stringCell(row[key]) : ''))],
      headers: true,
    };
  } catch { return null; } // Nested JSON values may be too deep to stringify into a cell.
}

const maxHtmlLength = 2 * 1024 * 1024;
const maxHtmlRows = 10_000;
const maxHtmlColumns = 512;
const skipElements = new Set(['script', 'style', 'template', 'table', 'noscript']);
const blockElements = new Set(['p', 'div', 'li', 'ul', 'ol', 'pre', 'blockquote']);

function cellText(cell) {
  const parts = [];
  let softBreak = false;
  const append = text => {
    if (!text) return;
    if (softBreak && parts.length && !parts.at(-1).endsWith('\n') && !text.startsWith('\n')) parts.push('\n');
    softBreak = false;
    parts.push(text);
  };
  let node = cell.firstChild;
  while (node) {
    if (node.nodeType === 3) append(node.data);
    else if (!skipElements.has(node.localName)) {
      if (node.localName === 'br') { softBreak = false; append('\n'); }
      else if (blockElements.has(node.localName)) softBreak = true;
      if (node.firstChild) { node = node.firstChild; continue; }
    }
    while (node !== cell && !node.nextSibling) {
      if (blockElements.has(node.localName)) softBreak = true;
      node = node.parentNode;
    }
    if (node === cell) break;
    if (blockElements.has(node.localName)) softBreak = true;
    node = node.nextSibling;
  }
  return parts.join('');
}

// Anchor merged text at the top left and fill its covered slots with blanks.
// No clipboard markup is connected to the live document or used as output HTML.
export function parseHtmlTable(html, doc = globalThis.document) {
  if (typeof html !== 'string' || !html || html.length > maxHtmlLength || !doc?.createElement) return null;
  const template = doc.createElement('template');
  if (!template.content) return null;
  template.innerHTML = html;
  const table = template.content.querySelector('table');
  const source = table?.rows;
  if (!source?.length || source.length > maxHtmlRows) return null;
  const rows = Array.from({ length: source.length }, () => []);
  let width = 0;
  let groupEnd = 0;
  for (let r = 0; r < source.length; r++) {
    const original = source[r];
    if (r === groupEnd) {
      groupEnd++;
      while (groupEnd < source.length && source[groupEnd].parentNode === original.parentNode) groupEnd++;
    }
    let c = 0;
    for (const cell of original.cells) {
      while (rows[r][c] !== undefined) c++;
      const spanX = cell.colSpan;
      const spanY = Math.min(cell.rowSpan || groupEnd - r, groupEnd - r);
      width = Math.max(width, c + spanX);
      if (width > maxHtmlColumns || width * rows.length > maxExpandedCells) return null;
      const text = cellText(cell);
      for (let y = r; y < r + spanY; y++) {
        for (let x = c; x < c + spanX; x++) {
          if (rows[y][x] !== undefined) return null; // Overlapping spans are not a valid table grid.
          rows[y][x] = y === r && x === c ? text : '';
        }
      }
      c += spanX;
    }
  }
  if (!width) return null;
  const first = source[0];
  const headers = first.parentNode.localName === 'thead' || (first.cells.length > 0 &&
    Array.from(first.cells).every(cell => cell.localName === 'th' && !['row', 'rowgroup'].includes(cell.scope)));
  return { rows: rows.map(row => Array.from({ length: width }, (_, i) => row[i] ?? '')), headers };
}
