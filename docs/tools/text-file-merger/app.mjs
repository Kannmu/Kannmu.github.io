import { downloadFile } from '../shared/runtime.js';
import { decodeText, mergeParts } from './merge.mjs';
import { bindCardDrag } from './sort.mjs';

const el = id => document.getElementById(`tm-${id}`);
const board = el('board');
const list = el('list');
const picker = el('files');
const form = el('export');
const zh = document.documentElement.lang === 'zh-CN';
const records = new WeakMap();
const cards = () => Array.from(list.children);
const options = () => ({ format: form.elements.format.value, smart: el('smart').checked, names: el('names').checked });
let pending = 0;
let queue = Promise.resolve();

function refreshOutput() {
  const { format } = options();
  el('ext').textContent = `.${format}`;
  el('download').disabled = pending > 0 || !list.childElementCount;
  const panel = el('output');
  panel.hidden = !list.childElementCount;
  if (!panel.open || panel.hidden) {
    el('preview').textContent = '';
    return;
  }
  const limit = 8192;
  let preview = '';
  for (const part of mergeParts(cards().map(card => records.get(card)), options())) {
    const room = limit - preview.length;
    preview += part.slice(0, room);
    if (part.length > room) {
      preview += zh ? '\n…（仅预览前 8192 个字符）' : '\n… (preview limited to 8192 characters)';
      break;
    }
  }
  el('preview').textContent = preview;
}

function sync() {
  const items = cards();
  board.classList.toggle('has-files', items.length > 0);
  items.forEach((card, index) => {
    card.querySelector('.tm-pos').textContent = String(index + 1).padStart(2, '0');
    card.querySelector('[data-action="earlier"]').disabled = index === 0;
    card.querySelector('[data-action="later"]').disabled = index === items.length - 1;
  });
  el('count').textContent = String(items.length);
  refreshOutput();
}

function makeCard(file, text) {
  const card = el('card-template').content.firstElementChild.cloneNode(true);
  records.set(card, { name: file.name, text });
  const name = card.querySelector('.tm-name');
  name.textContent = name.title = file.name;
  card.querySelector('.tm-type').textContent = (file.name.match(/\.([^./]+)$/)?.[1] || (zh ? '文本' : 'TEXT')).toUpperCase();
  card.querySelector('.tm-snippet').textContent = text.slice(0, 256) || (zh ? '空文件' : 'Empty file');
  card.querySelector('.tm-size').textContent = file.size < 1024 ? `${file.size} B` : file.size < 1024 ** 2 ? `${(file.size / 1024).toFixed(1)} KiB` : `${(file.size / 1024 ** 2).toFixed(1)} MiB`;
  for (const button of card.querySelectorAll('button')) button.setAttribute('aria-label', `${button.title}: ${file.name}`);
  return card;
}

function addFiles(fileList) {
  const files = Array.from(fileList);
  if (!files.length) return;
  if (!pending) {
    el('errors').textContent = '';
    el('errors').hidden = true;
  }
  pending++;
  el('download').disabled = true;
  el('count').textContent = zh ? '读取中…' : 'Reading…';
  // Queue batches as well as individual reads: a second drop must not overtake the first.
  queue = queue.then(async () => {
    const fragment = document.createDocumentFragment();
    const errors = [];
    for (const file of files) {
      try {
        fragment.append(makeCard(file, decodeText(await file.arrayBuffer())));
      } catch (error) {
        const reason = error.code === 'BINARY_FILE' ? (zh ? '不是纯文本' : 'not a text file')
          : error.code === 'INVALID_ENCODING' ? (zh ? '请另存为 UTF-8 后重试' : 'save as UTF-8 and try again')
          : (zh ? '无法读取' : 'could not read file');
        errors.push(`${file.name}: ${reason}`);
      }
    }
    list.append(fragment);
    if (errors.length) {
      el('errors').hidden = false;
      el('errors').textContent = [el('errors').textContent, ...errors].filter(Boolean).join('\n');
    }
  }).finally(() => {
    pending--;
    sync();
    el('status').textContent = zh ? `共 ${list.childElementCount} 个文件` : `${list.childElementCount} files in order`;
  });
}

picker.addEventListener('change', () => { addFiles(picker.files); picker.value = ''; });
function isFileDrag(event) { return Array.from(event.dataTransfer?.types || []).includes('Files'); }
// Suppress the browser's file-navigation default, but only import drops inside the board.
for (const type of ['dragover', 'drop']) window.addEventListener(type, event => {
  if (!isFileDrag(event)) return;
  event.preventDefault();
  const inside = board.contains(event.target);
  if (type === 'dragover') {
    event.dataTransfer.dropEffect = inside ? 'copy' : 'none';
    board.classList.toggle('is-over', inside);
  } else {
    board.classList.remove('is-over');
    if (inside) addFiles(event.dataTransfer.files);
  }
});
board.addEventListener('dragleave', event => { if (!board.contains(event.relatedTarget)) board.classList.remove('is-over'); });

function move(card, before, focus) {
  if (before === card || card.nextElementSibling === before) return;
  if (list.moveBefore) list.moveBefore(card, before);
  else list.insertBefore(card, before);
  sync();
  if (focus) {
    const button = !focus.disabled ? focus : card.querySelector('button:not(:disabled)');
    button.focus({ preventScroll: true });
  }
  card.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  const n = cards().indexOf(card) + 1;
  const { name } = records.get(card);
  el('status').textContent = zh ? `${name} 已移至第 ${n} 位` : `${name} moved to position ${n}`;
}
list.addEventListener('click', event => {
  const button = event.target.closest('button[data-action]');
  if (!button || button.disabled) return;
  const card = button.closest('.tm-card');
  if (button.dataset.action === 'remove') {
    const next = card.nextElementSibling || card.previousElementSibling;
    card.remove();
    sync();
    (next?.querySelector('[data-action="remove"]') || picker).focus();
    el('status').textContent = zh ? `已移除 ${records.get(card).name}` : `Removed ${records.get(card).name}`;
  } else {
    move(card, button.dataset.action === 'earlier' ? card.previousElementSibling : card.nextElementSibling.nextElementSibling, button);
  }
});
bindCardDrag(list, move);
form.addEventListener('change', refreshOutput);
el('output').addEventListener('toggle', refreshOutput);
form.addEventListener('submit', event => {
  event.preventDefault();
  if (pending || !list.childElementCount) return;
  const settings = options();
  const parts = mergeParts(cards().map(card => records.get(card)), settings);
  const type = settings.format === 'md' ? 'text/markdown' : 'text/plain';
  downloadFile(new Blob(parts, { type: `${type};charset=utf-8` }), `merged.${settings.format}`);
});
sync();
