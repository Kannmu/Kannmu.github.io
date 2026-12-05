// Some binary formats (notably PDF) can consist entirely of valid UTF-8.
const binaryHeaders = [
  [0x25, 0x50, 0x44, 0x46, 0x2d], // %PDF-
  [0x47, 0x49, 0x46, 0x38, 0x37, 0x61], [0x47, 0x49, 0x46, 0x38, 0x39, 0x61],
  [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], [0xff, 0xd8, 0xff],
  [0x50, 0x4b, 3, 4], [0x50, 0x4b, 5, 6], [0x50, 0x4b, 7, 8], // ZIP and Office
  [0x7f, 0x45, 0x4c, 0x46], [0x1f, 0x8b], [0x52, 0x61, 0x72, 0x21, 0x1a, 7],
];

function fileError(code, message, cause) {
  return Object.assign(new TypeError(message, { cause }), { code });
}

function decodeBytes(buffer, requested, detectUtf16) {
  let bytes;
  if (ArrayBuffer.isView(buffer)) bytes = new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  else if (buffer instanceof ArrayBuffer) bytes = new Uint8Array(buffer);
  else throw new TypeError('Expected an ArrayBuffer or ArrayBuffer view.');

  const startsWith = header => header.every((value, i) => bytes[i] === value);
  if (startsWith([0xff, 0xfe, 0, 0]) || startsWith([0, 0, 0xfe, 0xff])) {
    throw fileError('INVALID_ENCODING', 'UTF-32 is not supported.');
  }
  if (binaryHeaders.some(startsWith)) throw fileError('BINARY_FILE', 'Binary file signature detected.');

  const bom = startsWith([0xff, 0xfe]) ? 'utf-16le' : startsWith([0xfe, 0xff]) ? 'utf-16be' : startsWith([0xef, 0xbb, 0xbf]) ? 'utf-8' : null;
  let encoding = bom ?? (requested === 'auto' ? 'utf-8' : requested);
  if (!bom && requested === 'auto' && detectUtf16 && bytes.length >= 2 && bytes.length % 2 === 0) {
    const pairs = Math.min(bytes.length / 2, 1024);
    let evenZeros = 0, oddZeros = 0;
    for (let i = 0; i < pairs * 2; i += 2) {
      evenZeros += bytes[i] === 0;
      oddZeros += bytes[i + 1] === 0;
    }
    if (oddZeros >= pairs * 0.6 && evenZeros === 0) encoding = 'utf-16le';
    if (evenZeros >= pairs * 0.6 && oddZeros === 0) encoding = 'utf-16be';
  }
  let text;
  try {
    text = new TextDecoder(encoding, { fatal: true }).decode(bytes);
  } catch (cause) {
    throw fileError('INVALID_ENCODING', `Invalid ${encoding.toUpperCase()} text.`, cause);
  }
  // Check decoded characters, not raw zero bytes, so valid UTF-16 ASCII survives.
  if (/[\x00-\x08\x0e-\x1f\x7f]/u.test(text)) throw fileError('BINARY_FILE', 'Binary control character detected.');
  return { text, encoding, bom: Boolean(bom) };
}

export function decodeText(buffer) {
  return decodeBytes(buffer, 'auto', false).text;
}

export function decodeInput(buffer, encoding = 'auto') {
  return decodeBytes(buffer, encoding, true);
}

// A whitelist: an unknown extension is prose, never an untrusted fence info string.
const extensions = new Map();
function register(language, suffixes) {
  for (const suffix of suffixes.split(' ')) extensions.set(suffix, language);
}
register('javascript', 'js mjs cjs'); register('jsx', 'jsx');
register('typescript', 'ts mts cts'); register('tsx', 'tsx');
register('html', 'html htm xhtml'); register('css', 'css'); register('scss', 'scss'); register('sass', 'sass');
register('less', 'less'); register('vue', 'vue'); register('svelte', 'svelte'); register('astro', 'astro');
register('json', 'json jsonl ndjson geojson ipynb'); register('jsonc', 'jsonc'); register('json5', 'json5');
register('yaml', 'yml yaml'); register('toml', 'toml'); register('xml', 'xml xsl xslt xsd svg plist');
register('ini', 'ini cfg conf properties'); register('bash', 'sh bash zsh'); register('fish', 'fish');
register('powershell', 'ps1 psm1 psd1'); register('batch', 'bat cmd'); register('sql', 'sql');
register('python', 'py pyi pyw'); register('ruby', 'rb rake gemspec'); register('php', 'php phtml');
register('c', 'c h'); register('cpp', 'cc cxx cpp hpp hh hxx'); register('csharp', 'cs csx');
register('java', 'java'); register('kotlin', 'kt kts'); register('swift', 'swift'); register('go', 'go');
register('rust', 'rs'); register('dart', 'dart'); register('lua', 'lua'); register('r', 'r');
register('scala', 'scala sc'); register('perl', 'pl pm'); register('clojure', 'clj cljs cljc edn');
register('elixir', 'ex exs'); register('haskell', 'hs'); register('julia', 'jl'); register('zig', 'zig');
register('graphql', 'graphql gql'); register('protobuf', 'proto'); register('terraform', 'tf tfvars');
register('latex', 'tex sty'); register('diff', 'diff patch'); register('cmake', 'cmake');
register('makefile', 'mk'); register('dockerfile', 'dockerfile');

const specialNames = new Map(Object.entries({
  'makefile': 'makefile', 'gnumakefile': 'makefile', 'dockerfile': 'dockerfile', 'containerfile': 'dockerfile',
  'cmakelists.txt': 'cmake', 'gemfile': 'ruby', 'rakefile': 'ruby', 'vagrantfile': 'ruby', 'jenkinsfile': 'groovy',
  '.gitignore': 'gitignore', '.gitattributes': 'gitattributes', '.dockerignore': 'gitignore',
  '.npmignore': 'gitignore', '.gitmodules': 'ini', '.gitconfig': 'ini', '.editorconfig': 'ini', '.npmrc': 'ini',
  '.bashrc': 'bash', '.bash_profile': 'bash', '.profile': 'bash', '.zshrc': 'bash', '.zprofile': 'bash',
  '.prettierrc': 'json', '.babelrc': 'json', '.eslintrc': 'json',
}));

export function languageFor(name, text) {
  const base = name.split(/[\\/]/u).at(-1).toLowerCase();
  if (/\.(?:md|markdown|mdown|mkd|docx)$/u.test(base)) return 'markdown';
  if (specialNames.has(base)) return specialNames.get(base);
  if (base === '.env' || base.startsWith('.env.')) return 'dotenv';
  if (/^(dockerfile|containerfile)\./u.test(base)) return 'dockerfile';
  const dot = base.lastIndexOf('.');
  if (dot >= 0) return extensions.get(base.slice(dot + 1));
  const interpreter = /^#![ \t]*(?:\/(?:[^\s/]+\/)*env[ \t]+(?:-S[ \t]+)?|\/(?:[^\s/]+\/)*)(python(?:[23](?:\.\d+)?)?|bash|sh|zsh|fish|node|ruby|perl|php|deno|bun)(?=\s|$)/u.exec(text.slice(0, 256))?.[1];
  if (interpreter?.startsWith('python')) return 'python';
  if (['node', 'deno', 'bun'].includes(interpreter)) return 'javascript';
  return interpreter === 'sh' || interpreter === 'zsh' ? 'bash' : interpreter;
}

function singleLine(name) {
  // Filenames can contain real newlines on Unix, and bidi overrides can disguise extensions.
  return name.replace(/[\x00-\x1f\x7f-\x9f\u061c\u200e\u200f\u2028-\u202e\u2066-\u2069]+/gu, ' ');
}

function heading(name) {
  // Numeric entities display the original characters without introducing HTML, links or inline Markdown.
  return singleLine(name).replace(/[^\p{L}\p{M}\p{N} .-]/gu, char => `&#${char.codePointAt(0)};`);
}

function fenceFor(text) {
  let backticks = 2;
  let tildes = 2;
  for (const [run] of text.matchAll(/`{3,}|~{3,}/gu)) {
    if (run[0] === '`') backticks = Math.max(backticks, run.length);
    else tildes = Math.max(tildes, run.length);
  }
  return backticks <= tildes ? '`'.repeat(backticks + 1) : '~'.repeat(tildes + 1);
}

const endsLine = text => text.endsWith('\n') || text.endsWith('\r');
export const lf = text => text.replace(/\r\n?/gu, '\n');

export function readStructured(name, text) {
  if (/\.(?:jsonl|ndjson)$/iu.test(name)) {
    const rows = [];
    for (const [index, line] of text.split('\n').entries()) {
      if (!line.trim()) continue;
      try { JSON.parse(line); } catch (cause) {
        throw Object.assign(fileError('INVALID_JSONL', 'Invalid JSON line.', cause), { line: index + 1 });
      }
      rows.push(line.trim());
    }
    return rows;
  }
  if (/\.json$/iu.test(name)) {
    try { JSON.parse(text); } catch (cause) { throw fileError('INVALID_JSON', 'Invalid JSON.', cause); }
    return text.trim();
  }
  return null;
}

// Keep numeric literals intact, including integers beyond the JS safe range.
function compactJson(text) {
  return text.replace(/"(?:[^"\\]|\\[\s\S])*"|[\t\n\r ]+/gu, token => token.startsWith('"') ? token : '');
}

function structuredOutput(files, format) {
  const compact = format === 'jsonl';
  const rows = files.map(({ name, path, text, json }) => {
    const value = Array.isArray(json) ? `[${json.map(compactJson).join(',')}]`
      : typeof json === 'string' ? (compact ? compactJson(json) : json) : JSON.stringify(text);
    return `{"name":${JSON.stringify(path || name)},"content":${value}}`;
  });
  return compact ? `${rows.join('\n')}\n` : `[\n${rows.map(row => `  ${row.replaceAll('\n', '\n  ')}`).join(',\n')}\n]\n`;
}

// Recognize top-level ATX and Setext headings without touching fenced or indented code.
function markHeadings(text) {
  const lines = text.split('\n');
  const marks = new Map();
  let fence, comment = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const marker = /^ {0,3}(`{3,}|~{3,})([^\n]*)$/u.exec(line);
    if (fence) {
      if (marker?.[1].startsWith(fence) && !marker[2].trim()) fence = undefined;
      continue;
    }
    if (marker && !comment && (marker[1][0] === '~' || !marker[2].includes('`'))) {
      fence = marker[1];
      continue;
    }
    if (comment || /^ {0,3}<!--/u.test(line)) {
      comment = !line.includes('-->');
      continue;
    }
    const atx = /^ {0,3}(#{1,6})(?:[\t ]+|$)(.*)$/u.exec(line);
    if (atx) {
      marks.set(i, { level: atx[1].length, text: atx[2].replace(/(?:^|[\t ])#+[\t ]*$/u, '').trim() });
      continue;
    }
    const underline = /^ {0,3}(=+|-+)[\t ]*$/u.exec(lines[i + 1] ?? '');
    if (underline && /^ {0,3}[^\s#>|]/u.test(line) && !/^(?: {0,3}(?:[-+*]|\d+[.)])[\t ]| {0,3}[-*_]{3,}[\t ]*$)/u.test(line)) {
      marks.set(i, { level: underline[1][0] === '=' ? 1 : 2, text: line.trim(), setext: true });
      i++;
    }
  }
  return { lines, marks };
}

export function buildOutput(files, settings) {
  const { format, separator, template, titleLevel, normalize, smart, newline, bom } = settings;
  const headingLines = new Map();
  const word = format === 'docx';
  const structured = format === 'json' || format === 'jsonl';
  if (!files.length) return { text: '', headingLines, bom: false };
  if (structured) {
    const text = structuredOutput(files, format);
    return { text: newline === 'crlf' ? text.replaceAll('\n', '\r\n') : text, headingLines, bom: false };
  }
  const parts = [];
  let lineIndex = 0, previous = '', h1Used = false;
  function append(text) {
    if (!text) return;
    parts.push(text);
    previous = text;
    if (word) for (const _ of text.matchAll(/\n/gu)) lineIndex++;
  }
  function separate(blank = false) {
    if (previous) append(previous.endsWith('\n') ? (blank ? '\n' : '') : (blank ? '\n\n' : '\n'));
  }
  function uniqueH1(level) {
    if (!normalize || level !== 1) return level;
    if (h1Used) return 2;
    h1Used = true;
    return 1;
  }
  function title(level, name) {
    if (word) headingLines.set(lineIndex, { level, text: name });
    append(`${format === 'md' ? `${'#'.repeat(level)} ${heading(name)}` : name}\n`);
  }
  function appendHeadings({ lines, marks }, parentLevel = 0, wordInput = false) {
    const maxLevel = word ? 9 : 6;
    let base = maxLevel;
    for (const mark of marks.values()) base = Math.min(base, mark.level);
    let shift = normalize && parentLevel ? Math.max(0, parentLevel + 1 - base) : 0;
    for (let i = 0; i < lines.length; i++) {
      const mark = marks.get(i);
      if (!mark) {
        // Word has already told us which headings are real. Escape literal headings and fence openers,
        // including fences with an info string, so they cannot absorb subsequent files.
        const line = wordInput && format === 'md' ? lines[i].replace(/^( {0,3})(?=#{1,6}(?:\s|$)|[-=]+[\t ]*$|`{3,}|~{3,})/u, '$1\\') : lines[i];
        append(line);
      } else {
        const depth = Math.min(maxLevel, mark.level + shift);
        const adjusted = uniqueH1(depth);
        if (adjusted !== depth) shift = Math.max(shift, 1);
        if (word) headingLines.set(lineIndex, { level: adjusted, text: mark.text });
        if (word) append(mark.text);
        else if (!wordInput && adjusted === mark.level) {
          append(lines[i]);
          if (mark.setext) append(`\n${lines[++i]}`);
        } else append(`${'#'.repeat(adjusted)} ${wordInput ? heading(mark.text) : mark.text}`);
        if (mark.setext && (word || adjusted !== mark.level)) i++;
      }
      if (i < lines.length - 1) append('\n');
    }
  }
  files.forEach(({ name, path, text, headings }, index) => {
    const language = languageFor(name, text);
    const wrapped = separator === 'fence' || (smart && format === 'md' && language && language !== 'markdown');
    if (index && separator !== 'none') separate(true);
    if (separator === 'filename' || separator === 'comment' || separator === 'custom') {
      separate();
      const label = singleLine(path || name);
      const values = {
        name: singleLine(name), path: label, index: index + 1,
        ext: /\.([^.]+)$/u.exec(name)?.[1] ?? '', lang: language ?? '',
      };
      const divider = separator === 'filename' ? `--- ${label} ---`
        : separator === 'comment' ? `<!-- ${label.replaceAll(/-{2,}/gu, run => Array.from(run).join(' ')).replace(/-$/u, '- ')} -->`
        : lf(template.replace(/\{(name|path|index|ext|lang)\}/gu, (_, key) => singleLine(String(values[key]))));
      if (divider) {
        if (format === 'md' && normalize && separator === 'custom') appendHeadings(markHeadings(divider));
        else append(divider);
        separate();
        if (format === 'md') append('\n');
      }
    }
    const level = titleLevel ? uniqueH1(titleLevel) : 0;
    if (level) {
      separate();
      title(level, singleLine(name));
      if (format === 'md') append('\n');
    }
    if (wrapped) {
      separate();
      const fence = fenceFor(text);
      append(`${fence}${language ?? ''}\n`);
      append(text);
      separate();
      append(fence);
    } else if (headings && (format === 'md' || word)) {
      appendHeadings({ lines: text.split('\n'), marks: headings }, level, true);
    } else if ((format === 'md' && normalize) || (word && language === 'markdown')) {
      appendHeadings(markHeadings(text), level);
    } else append(text);
  });
  const text = parts.join('');
  return { text: !word && newline === 'crlf' ? text.replaceAll('\n', '\r\n') : text, headingLines, bom: !word && bom };
}

// Match each CJK character individually and count runs of letters/digits in other scripts.
const cjk = '[\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}]';
const wordRun = `(?:(?!${cjk})[\\p{L}\\p{N}\\p{M}])+`;
const words = new RegExp(`${cjk}|${wordRun}(?:['’]${wordRun})*`, 'gu');
export function textStats(text) {
  let wordCount = 0, lines = 0;
  for (const _ of text.matchAll(words)) wordCount++;
  for (let at = -1; (at = text.indexOf('\n', at + 1)) !== -1;) lines++;
  if (text && !text.endsWith('\n')) lines++;
  return { words: wordCount, lines };
}

/** Yield Blob-compatible string parts; previews may stop iteration without touching later files. */
export function* mergeParts(files, { format = 'md', smart = true, names = true } = {}) {
  if (format !== 'md' && format !== 'txt') throw new RangeError('Expected format "md" or "txt".');
  let first = true;
  let atLineStart = true;
  for (const { name, text } of files) {
    if (typeof name !== 'string' || typeof text !== 'string') throw new TypeError('Expected { name, text } strings.');
    if (!first && smart) yield atLineStart ? '\n' : '\n\n';
    else if (names && !atLineStart) yield '\n';
    first = false;

    if (names) {
      yield smart && format === 'md' ? `## ${heading(name)}\n\n` : `${singleLine(name)}\n`;
    }
    const detected = smart && format === 'md' && languageFor(name, text);
    const language = detected === 'markdown' ? null : detected;
    if (language) {
      const fence = fenceFor(text);
      yield `${fence}${language}\n`;
      yield text;
      if (text && !endsLine(text)) yield '\n';
      yield fence;
      atLineStart = false;
    } else {
      yield text;
      atLineStart = !text || endsLine(text);
    }
  }
}
