import { downloadFile } from '../shared/runtime.js';
import { readWordDocument, createWordDocument } from '../shared/document-text.mjs';
import { buildOutput, decodeInput, languageFor, lf, readStructured, textStats } from './merge.mjs';
import { bindCardDrag } from './sort.mjs';
import { createViewer } from './viewer.mjs';
import './offline.mjs';
import { registerWebMCP, schema } from '../shared/webmcp.mjs';
import { receiveBatch } from '../shared/local-pipeline.mjs';

const el = id => document.getElementById(`tm-${id}`);
const board = el('board');
const list = el('list');
const picker = el('files');
const folder = el('folder');
const form = el('export');
const zh = document.documentElement.lang === 'zh-CN';
const t = (en, cn) => zh ? cn : en;
const number = new Intl.NumberFormat(zh ? 'zh-CN' : 'en');
const records = new WeakMap();
const cards = () => Array.from(list.children);
const encoder = new TextEncoder();
const mediaTypes = { md: 'text/markdown', txt: 'text/plain', json: 'application/json', jsonl: 'application/x-ndjson' };
const preview = createViewer({ dialog: el('viewer'), screen: el('screen'), title: el('view-title'), meta: el('view-meta'),
  wrap: el('wrap'), copy: el('copy'), status: el('view-status'), zh });
let pending = 0;
let generation = 0;
let pasteNumber = 0;
let queue = Promise.resolve();
let output;
let updateTimer;

registerWebMCP({
  name: 'kannmu_text_file_merger_merge',
  description: 'Merge supplied named text snippets in order with the same formatter as Text File Merger. Returns text only; does not read local files or download anything. For JSON and JSON Lines, use .json and .jsonl input names.',
  inputSchema: schema({
    files: { type: 'array', minItems: 1, maxItems: 8, items: schema({
      name: { type: 'string', minLength: 1, maxLength: 120, pattern: '\\S' }, text: { type: 'string', maxLength: 6000 },
    }) },
    format: { type: 'string', enum: ['md', 'txt', 'json', 'jsonl'] },
    separator: { type: 'string', enum: ['blank', 'none', 'filename', 'comment', 'fence', 'custom'] },
    template: { type: 'string', maxLength: 120 }, titleLevel: { type: 'integer', minimum: 0, maximum: 3 },
    normalize: { type: 'boolean' }, smart: { type: 'boolean' }, newline: { type: 'string', enum: ['lf', 'crlf'] },
  }, ['files', 'format']),
  outputSchema: schema({ text: { type: 'string', maxLength: 16000 }, format: { type: 'string', enum: ['md', 'txt', 'json', 'jsonl'] } }),
  execute({ files, format, separator = 'blank', template = '--- {name} ---', titleLevel = 2, normalize = true, smart = true, newline = 'lf' }) {
    if (files.reduce((length, file) => length + file.text.length, 0) > 8000) throw new RangeError('Provide up to 8,000 UTF-16 code units in total.');
    const records = files.map(({ name, text }) => ({ name, text: lf(text), json: readStructured(name, text) }));
    const output = buildOutput(records, { format, separator, template, titleLevel, normalize: format !== 'txt' && normalize, smart, newline, bom: false });
    return { text: output.text, format };
  },
});

function displaySize(size) {
  if (size < 1024) return `${number.format(size)} B`;
  if (size < 1024 ** 2) return `${(size / 1024).toFixed(1)} KiB`;
  return `${(size / 1024 ** 2).toFixed(1)} MiB`;
}

function displayStats({ words, lines, size }) {
  return [t(`${number.format(words)} words`, `${number.format(words)} 字`),
    t(`${number.format(lines)} lines`, `${number.format(lines)} 行`), displaySize(size)];
}

function settings() {
  return {
    format: el('format').value, titleLevel: Number(el('heading').value), separator: el('separator').value,
    template: el('template').value, normalize: el('normalize').checked, smart: el('smart').checked,
    newline: el('newline').value, bom: el('bom').checked,
  };
}

function refreshOutput() {
  clearTimeout(updateTimer);
  updateTimer = undefined;
  const config = settings();
  const { format } = config;
  const word = format === 'docx';
  const plain = format === 'txt';
  const structured = format === 'json' || format === 'jsonl';
  el('ext').textContent = `.${format}`;
  el('structured').hidden = !structured;
  el('text-options').hidden = structured;
  el('plain-heading').hidden = !plain || !config.titleLevel;
  el('custom-field').hidden = config.separator !== 'custom';
  el('normalize-row').hidden = plain;
  el('smart-row').hidden = format !== 'md';
  el('newline-row').hidden = word;
  el('bom-row').hidden = word || structured;
  if (plain) config.normalize = false;
  output = undefined;
  if (list.childElementCount) {
    const built = buildOutput(cards().map(card => records.get(card)), config);
    const blob = word ? createWordDocument(built.text, { headingLines: built.headingLines })
      : new Blob([built.bom ? '\ufeff' : '', built.text], { type: `${mediaTypes[format]};charset=utf-8` });
    output = { ...built, blob, name: `merged.${format}`, language: word ? null : languageFor(`merged.${format}`, ''),
      stats: { ...textStats(built.text), size: blob.size } };
  }
  const stats = output?.stats ?? { words: 0, lines: 0, size: 0 };
  el('total-words').textContent = number.format(stats.words);
  el('total-lines').textContent = number.format(stats.lines);
  el('total-size').textContent = displaySize(stats.size);
  el('total-size').title = `${number.format(stats.size)} B`;
  el('download').disabled = el('output').disabled = pending > 0 || !output;
}

function updateTree(items) {
  const root = { directories: new Map(), files: [] };
  let directories = 0;
  for (const card of items) {
    const record = records.get(card);
    const segments = (record.path || record.name).split('/');
    let node = root;
    for (const part of segments.slice(0, -1)) {
      if (!node.directories.has(part)) {
        node.directories.set(part, { directories: new Map(), files: [] });
        directories++;
      }
      node = node.directories.get(part);
    }
    node.files.push(segments.at(-1));
  }
  function treeList(node) {
    const branch = document.createElement('ul');
    for (const [name, children] of node.directories) {
      const item = document.createElement('li');
      const label = document.createElement('span');
      label.textContent = name + '/';
      label.className = 'tm-tree-folder';
      item.append(label, treeList(children));
      branch.append(item);
    }
    for (const name of node.files) {
      const item = document.createElement('li');
      item.textContent = name;
      branch.append(item);
    }
    return branch;
  }
  el('tree').hidden = !items.length;
  el('tree-count').textContent = t(`${number.format(directories)} folders`, `${number.format(directories)} 个文件夹`);
  el('tree-items').replaceChildren(...(items.length ? [treeList(root)] : []));
}

function sync() {
  const items = cards();
  board.classList.toggle('has-files', items.length > 0);
  items.forEach((card, index) => {
    card.querySelector('.tm-pos').textContent = String(index + 1).padStart(2, '0');
    card.querySelector('[data-action="earlier"]').disabled = index === 0;
    card.querySelector('[data-action="later"]').disabled = index === items.length - 1;
  });
  el('count').textContent = number.format(items.length);
  el('clear').disabled = !items.length && !pending;
  updateTree(items);
  refreshOutput();
}

function makeCard({ name, path, text, encoding, bom = false, size, headings }) {
  const stats = { ...textStats(text), size };
  const json = readStructured(name, text);
  const card = el('card-template').content.firstElementChild.cloneNode(true);
  const record = { name, path, text, json, stats, headings, encoding, bom };
  records.set(card, record);
  const label = card.querySelector('.tm-name');
  label.textContent = name;
  label.title = path || name;
  const type = card.querySelector('.tm-type');
  type.textContent = (name.match(/\.([^./]+)$/u)?.[1] || t('TEXT', '文本')).toUpperCase();
  type.title = encoding ? `${encoding.toUpperCase()}${bom ? ' + BOM' : ''}` : 'DOCX';
  card.querySelector('.tm-snippet').textContent = text.slice(0, 256) || t('Empty file', '空文件');
  const metrics = card.querySelector('.tm-card-stats');
  for (const metric of displayStats(stats)) {
    const span = document.createElement('span');
    span.textContent = metric;
    metrics.append(span);
  }
  metrics.lastElementChild.title = `${number.format(size)} B`;
  for (const button of card.querySelectorAll('button')) button.setAttribute('aria-label', `${button.title}: ${name}`);
  return card;
}

function readError(error) {
  if (error.code === 'BINARY_FILE') return t('not a text file', '不是纯文本');
  if (error.code === 'INVALID_ENCODING') return t('choose the file’s encoding under Encoding & line endings, then add the file again', '请在「编码与换行」里选择文件的编码，再重新导入');
  if (error.code === 'INVALID_JSON') return t('invalid JSON', 'JSON 格式无效');
  if (error.code === 'INVALID_JSONL') return t(`invalid JSON on line ${error.line}`, `第 ${error.line} 行的 JSON 格式无效`);
  if (error.message === 'tooLarge') return t('Word document is too large', 'Word 文件过大');
  if (error.message === 'browser') return t('this browser cannot open this compressed Word document', '此浏览器无法打开该压缩的 Word 文件');
  return t('could not read file', '无法读取文件');
}

function reportErrors(lines) {
  el('errors').textContent = lines.join('\n');
  el('errors').hidden = !lines.length;
}

function addFiles(getEntries) {
  const current = generation;
  const selectedEncoding = el('encoding').value;
  if (!pending) reportErrors([]);
  pending++;
  el('download').disabled = el('output').disabled = true;
  el('clear').disabled = false;
  el('status').textContent = t('Reading files…', '正在读取文件…');
  queue = queue.then(async () => {
    if (current !== generation) return;
    const fragment = document.createDocumentFragment();
    const errors = [];
    for await (const { file, path } of getEntries()) {
      if (current !== generation) return;
      try {
        const { name, size } = file;
        const headings = /\.docx$/iu.test(name) ? new Map() : undefined;
        const decoded = headings ? { text: await readWordDocument(file, { headingLines: headings }) }
          : decodeInput(await file.arrayBuffer(), selectedEncoding);
        if (current !== generation) return;
        fragment.append(makeCard({ ...decoded, name, path, size, headings, text: lf(decoded.text) }));
      } catch (error) {
        errors.push(`${file.name}: ${readError(error)}`);
      }
    }
    if (current !== generation) return;
    list.append(fragment);
    if (errors.length) reportErrors([el('errors').textContent, ...errors].filter(Boolean));
  }).catch(() => {
    if (current === generation) reportErrors([t('Could not open the dropped folder.', '无法打开拖入的文件夹。')]);
  }).finally(() => {
    if (current !== generation) return;
    pending--;
    sync();
    if (!pending) el('status').textContent = t(`${list.childElementCount} files in order`, `共 ${list.childElementCount} 个文件`);
  });
}

function addFileList(fileList) {
  const files = Array.from(fileList, file => ({ file, path: file.webkitRelativePath || file.name }));
  if (files.length) addFiles(() => files);
}

void receiveBatch('text-file-merger', addFileList, message => {
  el('errors').textContent = message;
  el('errors').hidden = false;
});

async function* droppedEntries(entries) {
  for (const entry of entries) {
    if (entry.isFile) {
      const file = await new Promise((resolve, reject) => entry.file(resolve, reject));
      yield { file, path: entry.fullPath.replace(/^\//u, '') };
    } else if (entry.isDirectory) {
      const reader = entry.createReader();
      for (;;) {
        const children = await new Promise((resolve, reject) => reader.readEntries(resolve, reject));
        if (!children.length) break;
        yield* droppedEntries(children);
      }
    }
  }
}

for (const input of [picker, folder]) input.addEventListener('change', () => { addFileList(input.files); input.value = ''; });
if ('webkitdirectory' in folder) folder.hidden = el('folder-label').hidden = false;
function isFileDrag(event) { return Array.from(event.dataTransfer?.types || []).includes('Files'); }
for (const type of ['dragover', 'drop']) window.addEventListener(type, event => {
  if (!isFileDrag(event)) return;
  event.preventDefault();
  const inside = board.contains(event.target);
  if (type === 'dragover') {
    event.dataTransfer.dropEffect = inside ? 'copy' : 'none';
    board.classList.toggle('is-over', inside);
  } else {
    board.classList.remove('is-over');
    if (!inside) return;
    const entries = Array.from(event.dataTransfer.items, item => item.webkitGetAsEntry?.()).filter(Boolean);
    if (entries.some(entry => entry.isDirectory)) addFiles(() => droppedEntries(entries));
    else addFileList(event.dataTransfer.files);
  }
});
board.addEventListener('dragleave', event => { if (!board.contains(event.relatedTarget)) board.classList.remove('is-over'); });

el('clear').addEventListener('click', () => {
  generation++;
  pending = 0;
  queue = Promise.resolve();
  list.replaceChildren();
  el('tree').open = false;
  reportErrors([]);
  sync();
  picker.focus();
  el('status').textContent = t('Cleared all files', '已清空全部文件');
});

const compose = el('paste-dialog');
const pasteText = el('paste-text');
const pasteError = el('paste-error');
function showPasteError(message = '') {
  pasteError.textContent = message;
  pasteError.hidden = !message;
}
function importText(rawName, value) {
  const fallback = t(`pasted-${pasteNumber + 1}.txt`, `剪贴板-${pasteNumber + 1}.txt`);
  const name = rawName.trim().replace(/[\\/]/gu, '_') || fallback;
  if (/\.docx$/iu.test(name)) throw new Error('pasteWord');
  const text = lf(value.replace(/^\ufeff/u, ''));
  const card = makeCard({ name, path: name, text, encoding: 'utf-8', size: encoder.encode(text).byteLength });
  const current = generation;
  const insert = () => {
    if (current !== generation) return;
    list.append(card);
    sync();
    el('status').textContent = t(`Added ${name}`, `已添加 ${name}`);
  };
  pasteNumber++;
  if (pending) queue = queue.then(insert);
  else insert();
}
el('paste').addEventListener('click', () => compose.showModal());
el('paste-close').addEventListener('click', () => compose.close());
compose.addEventListener('close', () => { el('paste-form').reset(); showPasteError(); });
for (const input of [el('paste-name'), pasteText]) input.addEventListener('input', () => showPasteError());
el('clipboard').addEventListener('click', async () => {
  const use = generation;
  try {
    const text = await navigator.clipboard.readText();
    if (generation !== use || !compose.open) return;
    if (text) { pasteText.value = text; showPasteError(); }
    else showPasteError(t('The clipboard has no text.', '剪贴板里没有文本。'));
  } catch {
    if (!compose.open) return;
    showPasteError(t('Could not read the clipboard. You can paste the text directly into the box.', '无法读取剪贴板。你可以直接把文字粘贴到文本框里。'));
  }
  pasteText.focus();
});
el('paste-form').addEventListener('submit', event => {
  event.preventDefault();
  try {
    importText(el('paste-name').value, pasteText.value);
    compose.close();
  } catch (error) {
    showPasteError(error.message === 'pasteWord' ? t('Choose a text extension such as .txt or .md.', '请使用 .txt 或 .md 等文本扩展名。') : readError(error));
    pasteText.focus();
  }
});
document.addEventListener('paste', event => {
  if (event.defaultPrevented || compose.open || el('viewer').open || event.target.closest?.('input, textarea, select, [contenteditable]:not([contenteditable="false"])')) return;
  const text = event.clipboardData?.getData('text/plain');
  if (!text) return;
  event.preventDefault();
  importText('', text);
});

function move(card, before, focus) {
  if (before === card || card.nextElementSibling === before) return;
  if (list.moveBefore) list.moveBefore(card, before);
  else list.insertBefore(card, before);
  sync();
  if (focus) (!focus.disabled ? focus : card.querySelector('button:not(:disabled)')).focus({ preventScroll: true });
  card.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  const n = cards().indexOf(card) + 1;
  const { name } = records.get(card);
  el('status').textContent = t(`${name} moved to position ${n}`, `${name} 已移至第 ${n} 位`);
}
list.addEventListener('click', event => {
  const button = event.target.closest('button[data-action]');
  if (!button || button.disabled) return;
  const card = button.closest('.tm-card');
  const record = records.get(card);
  const action = button.dataset.action;
  if (action === 'preview') {
    const origin = record.encoding && `${record.encoding.toUpperCase()}${record.bom ? ' + BOM' : ''}`;
    preview({ name: record.path || record.name, text: record.text, language: record.headings ? null : languageFor(record.name, record.text),
      headings: record.headings, details: [...displayStats(record.stats), origin].filter(Boolean).join('  /  ') });
  } else if (action === 'remove') {
    const next = card.nextElementSibling || card.previousElementSibling;
    card.remove();
    sync();
    (next?.querySelector('[data-action="remove"]') || picker).focus();
    el('status').textContent = t(`Removed ${record.name}`, `已移除 ${record.name}`);
  } else {
    move(card, action === 'earlier' ? card.previousElementSibling : card.nextElementSibling.nextElementSibling, button);
  }
});
bindCardDrag(list, move);
form.addEventListener('change', refreshOutput);
el('template').addEventListener('input', () => {
  clearTimeout(updateTimer);
  updateTimer = setTimeout(refreshOutput, 110);
});
el('output').addEventListener('click', () => {
  if (updateTimer) refreshOutput();
  if (!pending && output) preview({ ...output, headings: output.headingLines, details: displayStats(output.stats).join('  /  ') });
});
form.addEventListener('submit', event => {
  event.preventDefault();
  if (updateTimer) refreshOutput();
  if (!pending && output) downloadFile(output.blob, output.name);
});
sync();
