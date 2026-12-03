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

/** Decode UTF-8 (with or without BOM) or BOM-marked UTF-16. Never guess a legacy encoding. */
export function decodeText(buffer) {
  let bytes;
  if (ArrayBuffer.isView(buffer)) bytes = new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  else if (buffer instanceof ArrayBuffer) bytes = new Uint8Array(buffer);
  else throw new TypeError('Expected an ArrayBuffer or ArrayBuffer view.');

  const startsWith = header => header.every((value, i) => bytes[i] === value);
  if (startsWith([0xff, 0xfe, 0, 0]) || startsWith([0, 0, 0xfe, 0xff])) {
    throw fileError('INVALID_ENCODING', 'UTF-32 is not supported.');
  }
  if (binaryHeaders.some(startsWith)) throw fileError('BINARY_FILE', 'Binary file signature detected.');

  const encoding = startsWith([0xff, 0xfe]) ? 'utf-16le' : startsWith([0xfe, 0xff]) ? 'utf-16be' : 'utf-8';
  let text;
  try {
    text = new TextDecoder(encoding, { fatal: true }).decode(bytes);
  } catch (cause) {
    throw fileError('INVALID_ENCODING', `Invalid ${encoding.toUpperCase()} text.`, cause);
  }
  // Check decoded characters, not raw zero bytes, so valid UTF-16 ASCII survives.
  if (/[\x00-\x08\x0e-\x1f\x7f]/u.test(text)) throw fileError('BINARY_FILE', 'Binary control character detected.');
  return text;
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

function languageFor(name, text) {
  const base = name.split(/[\\/]/u).at(-1).toLowerCase();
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
    const language = smart && format === 'md' && languageFor(name, text);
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
