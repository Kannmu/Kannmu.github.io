import assert from 'node:assert/strict';
import test from 'node:test';
import { createWordDocument } from '../../../public/tools/shared/document-text.mjs';
import { buildOutput, decodeText, mergeParts } from '../../../public/tools/text-file-merger/merge.mjs';

const encoded = text => new TextEncoder().encode(text);
const file = (name, text) => ({ name, text });
const merged = (files, options) => [...mergeParts(files, options)].join('');

function utf16(text, little) {
  const view = new DataView(new ArrayBuffer(2 + 2 * text.length));
  view.setUint16(0, 0xfeff, little);
  for (let i = 0; i < text.length; i++) view.setUint16(2 + 2 * i, text.charCodeAt(i), little);
  return view;
}

test('UTF-8, BOM UTF-8/16 LE/BE, supplementary characters and exact newlines', () => {
  const text = '\u4e2d\u{1f642}\r\n\t\f\r\ufffd';
  for (const data of [encoded(text).buffer, encoded('\ufeff' + text), utf16(text, true), utf16(text, false)]) {
    assert.equal(decodeText(data), text);
  }
  assert.equal(decodeText(encoded('\ufeff\ufeffx')), '\ufeffx');
  const padded = Uint8Array.of(0xff, 65, 66, 0xff);
  assert.equal(decodeText(padded.subarray(1, 3)), 'AB');
  assert.equal(decodeText(new DataView(padded.buffer, 1, 2)), 'AB');
});

test('empty files and BOM-only files are valid', () => {
  for (const data of [new ArrayBuffer(0), encoded('\ufeff'), utf16('', true), utf16('', false)]) {
    assert.equal(decodeText(data), '');
  }
});

test('malformed, incomplete and unsupported encodings are rejected, not repaired', () => {
  for (const bytes of [[0xc0, 0xaf], [0xe2, 0x82], [0xff, 0xfe, 65], [0xff, 0xfe, 0, 0xd8],
    [0xfe, 0xff, 0xdc, 0], [0xff, 0xfe, 0, 0, 65, 0, 0, 0], [0, 0, 0xfe, 0xff]]) {
    assert.throws(() => decodeText(Uint8Array.from(bytes)), { name: 'TypeError', code: 'INVALID_ENCODING' });
  }
  assert.throws(() => decodeText('not bytes'), TypeError);
});

test('recognizes binary signatures and control characters beyond a short prefix', () => {
  for (const bytes of [encoded('%PDF-1.7\n'), encoded('GIF89a'), Uint8Array.of(0x50, 0x4b, 3, 4),
    Uint8Array.of(0xff, 0xd8, 0xff), encoded('a'.repeat(10000) + '\x00'), utf16('a\x01', false),
    Uint8Array.of(65, 0, 66, 0)]) {
    assert.throws(() => decodeText(bytes), { name: 'TypeError', code: 'BINARY_FILE' });
  }
});

test('raw unnamed output is exact concatenation, including Blob bytes', async () => {
  const files = [file('a.js', '  a'), file('empty', ''), file('b.md', 'b\r\n\r'), file('c', '\u{1f642} ')];
  const expected = '  ab\r\n\r\u{1f642} ';
  for (const format of ['md', 'txt']) {
    const options = { format, smart: false, names: false };
    assert.equal(merged(files, options), expected);
    assert.deepEqual(new Uint8Array(await new Blob(mergeParts(files, options)).arrayBuffer()), encoded(expected));
    assert.equal(merged([], options), '');
  }
});

test('raw names begin on their own line without altering file bodies', () => {
  const files = [file('a.js', 'X'), file('b\r\nname', ''), file('c.md', ' # head\r\n'), file('d.txt', '\t Y')];
  for (const format of ['md', 'txt']) {
    assert.equal(merged(files, { format, smart: false, names: true }), 'a.js\nX\nb name\nc.md\n # head\r\nd.txt\n\t Y');
  }
});

test('smart Markdown recognizes extensions, dotfiles and extensionless config names', () => {
  for (const [name, lang] of Object.entries({
    'App.TSX': 'tsx', 'bundle.mjs': 'javascript', 'types.d.ts': 'typescript', 'file.CPP': 'cpp',
    'main.py': 'python', 'Cargo.toml': 'toml', 'config.yaml': 'yaml', 'script.ps1': 'powershell',
    '.gitignore': 'gitignore', '.env.local': 'dotenv', '.bashrc': 'bash', '.editorconfig': 'ini',
    'Makefile': 'makefile', 'Dockerfile': 'dockerfile', 'Containerfile.dev': 'dockerfile', 'CMakeLists.txt': 'cmake',
  })) {
    assert.equal(merged([file(name, 'x\r\n')], { format: 'md', smart: true, names: false }), '```' + lang + '\nx\r\n```', name);
  }
});

test('extensionless scripts use only the interpreter on their first line', () => {
  const options = { format: 'md', smart: true, names: false };
  for (const [line, lang] of [['#!/usr/bin/env -S python3.12 -u', 'python'], ['#!/bin/sh', 'bash'], ['#!/usr/bin/env node', 'javascript']]) {
    assert.equal(merged([file('run', line)], options), `\`\`\`${lang}\n${line}\n\`\`\``);
  }
  for (const body of ['#!/bin/echo node', 'notes\n#!/bin/sh']) assert.equal(merged([file('notes', body)], options), body);
  assert.equal(merged([file('notes.md', '#!/bin/sh')], options), '#!/bin/sh');
});

test('nested, mixed fences and bare CR cannot close the outer code block', () => {
  const body = 'a\r  ``````\r\n~~~\n```js\nend';
  const result = merged([file('nested.js', body)], { format: 'md', smart: true, names: false });
  const fence = /^(`{3,}|~{3,})javascript\n/u.exec(result)[1];
  assert.ok(!body.includes(fence));
  assert.equal(result, `${fence}javascript\n${body}\n${fence}`);
});

test('smart Markdown leaves prose and Markdown source unchanged', () => {
  const body = '\n\t# Heading\r\n~~~js\r\n<em>original</em>  \r\n';
  for (const name of ['README', 'README.MD', 'notes.markdown', 'a.txt', 'x.unknown', 'x.constructor']) {
    assert.equal(merged([file(name, body)], { format: 'md', smart: true, names: false }), body);
  }
});

test('smart Markdown names are one safe heading; raw file content stays untouched', () => {
  const name = 'x\n# [`file`](url)<img>&lt;\u202e.md';
  const result = merged([file(name, '<em>body</em>')], { format: 'md', smart: true, names: true });
  const [title, body] = result.split('\n\n');
  assert.equal(body, '<em>body</em>');
  assert.ok(title.startsWith('## '));
  assert.doesNotMatch(title.slice(3).replace(/&#\d+;/gu, ''), /[#[\]`<>&()\n\u202e]/u);
  assert.equal(title.slice(3).replace(/&#(\d+);/gu, (_, code) => String.fromCodePoint(Number(code))), 'x # [`file`](url)<img>&lt; .md');
});

test('smart TXT separates files with only text and whitespace, never generated Markdown', () => {
  const files = [file('a.js', 'let x = 1;'), file('b.md', '# user heading')];
  assert.equal(merged(files, { format: 'txt', smart: true, names: false }), 'let x = 1;\n\n# user heading');
  assert.equal(merged(files, { format: 'txt', smart: true, names: true }), 'a.js\nlet x = 1;\n\nb.md\n# user heading');
});

test('bounded preview stops before later files and agrees with the full output prefix', () => {
  function* files() {
    yield file('big.py', 'print(1)\n'.repeat(100000));
    throw new Error('preview read past its limit');
  }
  let preview = '';
  for (const piece of mergeParts(files(), { format: 'md', smart: true, names: true })) {
    preview += piece.slice(0, 42 - preview.length);
    if (preview.length === 42) break;
  }
  assert.equal(preview, ('## big.py\n\n```python\n' + 'print(1)\n'.repeat(3)).slice(0, 42));
});

test('Word paragraphs with literal Markdown fences cannot absorb the next file', () => {
  const files = [
    { name: 'manual.docx', text: 'Example\n~~~js\nhello\n~~~\n  ```python\nprint(1)\n  ```',
      headings: new Map([[0, { level: 1, text: 'Example' }]]) },
    file('notes.txt', 'Keep this outside the fences.'),
  ];
  const { text } = buildOutput(files, { format: 'md', separator: 'blank', titleLevel: 2, normalize: true, smart: true });
  assert.equal(text, [
    '## manual.docx', '', '### Example', '\\~~~js', 'hello', '\\~~~',
    '  \\```python', 'print(1)', '  \\```', '', '## notes.txt', '', 'Keep this outside the fences.',
  ].join('\n'));
});

test('Word export preserves text joined to a heading without separators', async () => {
  const { text, headingLines } = buildOutput([
    file('one.txt', 'ALPHA'), file('two.md', '# BETA'), file('three.txt', 'GAMMA'),
  ], { format: 'docx', separator: 'none', titleLevel: 0, normalize: true });
  assert.equal(text, 'ALPHABETAGAMMA');
  // The Word writer stores its XML parts uncompressed.
  const contents = new TextDecoder().decode(await createWordDocument(text, { headingLines }).arrayBuffer());
  assert.match(contents, /<w:pStyle w:val="Heading1"\/><\/w:pPr><w:r><w:t xml:space="preserve">ALPHABETAGAMMA<\/w:t>/u);
});

test('Word export without explicit headings still strips Markdown heading syntax', async () => {
  const contents = new TextDecoder().decode(await createWordDocument('# Title ##\n\n```\n# Literal\n```').arrayBuffer());
  assert.match(contents, /<w:pStyle w:val="Heading1"\/><\/w:pPr><w:r><w:t xml:space="preserve">Title<\/w:t>/u);
  assert.match(contents, /<w:p><w:r><w:t xml:space="preserve"># Literal<\/w:t>/u);
});
