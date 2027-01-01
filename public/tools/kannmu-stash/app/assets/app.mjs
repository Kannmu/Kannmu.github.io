import { receiveBatch } from '../../../shared/local-pipeline.mjs';
import { bindFilePicker } from '../../../shared/file-intake.mjs';
import { capturedText, prepareCapture } from './capture.mjs';
import { confirmAction, dialog, make, makeButton, optionMenu, markCopied } from './dom.mjs';
import { downloadName, editableTarget, formatBytes, itemType, matchesTerms, originalIsText, searchIndex, searchTerms, sortItems, sourceText, types, undoMillis } from './model.mjs';
import { openStash } from './store.mjs';
import { timeline } from './timeline.mjs';
import { createToast } from '../../../shared/toast.mjs';
import { playUISound } from '/js/ui-sound.mjs';
import { writeClipboardPNG } from '../../../shared/clipboard-image.mjs';
import { renderSVGBlob } from '../../../shared/svg-render.mjs';
import { sendButtons } from '../../../shared/local-pipeline.mjs';

const pageSize = 36;
const day = 86_400_000;
const systemMotion = matchMedia('(prefers-reduced-motion: reduce)');
const deleteAction = 'undo-delete';
const nativeZip = file => /\.zip$/i.test(file.name) || file.type === 'application/zip';

export async function mount({ root, lang, downloadFile, storage, createCopyFeedback, icon }) {
  root.classList.add('stash-app');
  const t = (en, zh) => lang === 'zh-CN' ? zh ?? en : en;
  const toast = root.parentElement.querySelector('[data-tool-toast]') ?? make('aside');
  const toastHome = root;
  toastHome.append(toast);
  const toastUI = createToast(toast);
  let db;
  try { db = await openStash(); }
  catch {
    toastUI.show(t('Local storage is unavailable.', '本地存储不可用。'), { tone: 'error', duration: 4500 });
    return;
  }
  void navigator.storage?.persist?.().catch(() => {});
  const items = new Map();
  for (const item of await db.all()) items.set(item.id, item);

  let view = storage.get('view') === 'list' ? 'list' : 'grid';
  let sort = storage.get('sort') === 'recent' ? 'recent' : 'created';
  let filter = 'all', folded = Boolean(storage.get('folded')), batch = false, shown = pageSize, anchor = null;
  let pendingAction = Promise.resolve(), activeDetail = null, detailLoading = false, queryFrame = 0, restorePending = false;
  let displayed = [];
  const checked = new Set(), undo = new Map(), staleThumbs = new Set(), thumbFailures = new WeakSet();
  let renewingThumbnails = false;
  let undoVisible = false, undoDeadline = 0, undoTimer, toastModal;
  const updates = typeof BroadcastChannel === 'function' ? new BroadcastChannel('kannmu-stash:changes') : null;
  const button = makeButton(icon);
  const bar = make('div', 'stash-topbar');
  const toolbar = make('div', 'stash-toolbar');
  const searchWrap = make('div', 'stash-search');
  const search = make('input');
  search.type = 'search'; search.autocomplete = 'off'; search.spellcheck = false; search.maxLength = 250;
  search.placeholder = t('Search', '搜索');
  search.setAttribute('aria-label', t('Search stash', '搜索暂存台'));
  search.setAttribute('aria-keyshortcuts', '/ Control+K Meta+K');
  const shortcut = make('kbd', '', '/'); shortcut.setAttribute('aria-hidden', 'true');
  searchWrap.append(icon('search'), search, shortcut);
  const actions = make('div', 'stash-actions');
  const filters = make('div', 'stash-filters');
  filters.setAttribute('aria-label', t('Filter by type', '按类型筛选'));
  const results = make('p', 'kt-visually-hidden stash-result-summary');
  results.setAttribute('role', 'status');
  const cards = make('div', 'stash-timeline');
  const fileInput = make('input'); fileInput.type = 'file'; fileInput.multiple = true; fileInput.hidden = true;
  const restoreInput = make('input'); restoreInput.type = 'file'; restoreInput.accept = '.zip,application/zip'; restoreInput.hidden = true;
  restoreInput.dataset.role = 'restore-file';
  const dropZone = make('div', 'stash-drop-zone');
  dropZone.hidden = true;
  dropZone.setAttribute('aria-hidden', 'true');
  const landing = make('div'); landing.append(icon('tray'), make('span', '', t('Drop to stash', '松开即可暂存')));
  dropZone.append(landing);
  const batchbar = make('div', 'stash-batchbar');
  function placeToast() {
    const modal = root.querySelector('.stash-dialog[open]');
    if (!modal) { toastUI.moveTo(toastHome); return; }
    if (toastModal === modal) return;
    toastModal = modal;
    toastUI.moveTo(modal);
    modal.addEventListener('close', () => {
      if (toastModal === modal) { toastModal = null; toastUI.moveTo(toastHome); }
    }, { once: true });
  }
  const report = (message, tone = 'neutral') => {
    if (!message) return;
    if (undoVisible) {
      undoDeadline = Date.now() + toastUI.remaining();
      undoVisible = false;
      clearTimeout(undoTimer);
      undoTimer = setTimeout(expireUndo, Math.max(0, undoDeadline - Date.now()));
    }
    placeToast();
    toastUI.show(message, { tone, onExpire: () => { if (undo.size) paintUndo(undoDeadline - Date.now()); } });
  };
  const makeCopy = () => {
    const status = make('span', 'kt-visually-hidden');
    const field = make('textarea', 'kt-field stash-copy-manual'); field.hidden = true; field.readOnly = true;
    field.setAttribute('aria-label', t('Text to copy manually', '手动复制的文本'));
    const feedback = createCopyFeedback({ status, field, clearAfter: 1300, copied: t('Copied', '已复制') });
    let attempt = 0;
    return { field, reset() { attempt++; feedback.reset(); }, async copy(text, control) {
      const current = ++attempt;
      await feedback.copy(text, { button: control });
      if (current !== attempt) return false;
      if (status.dataset.copyState === 'copied') {
        playUISound('copy'); report(t('Copied', '已复制')); return true;
      }
      if (status.dataset.copyState === 'manual') report(t('Select and copy the text', '请选中下方文本复制'), 'error');
      return false;
    } };
  };
  const textCopy = makeCopy();
  const fail = error => {
    let text = t('The operation failed. Try again.', '操作失败，请重试。');
    if (error?.name === 'QuotaExceededError') text = t('Storage is full. Back up anything you need to keep, then remove unused items to make room.', '存储空间不足。先备份要保留的内容，再删除不再使用的条目来腾出空间。');
    else if (error?.message === 'file-limit') text = t('Files can be up to 64 MiB.', '单个文件最大 64 MiB。');
    else if (error?.message === 'text-limit') text = t('Text can be up to 4 MiB.', '单条文本最大 4 MiB。');
    else if (error?.message === 'zip-limit') text = t('This backup exceeds the 256 MiB ZIP limit. Export a smaller selection.', '备份超过 256 MiB，请分批导出。');
    report(text, 'error');
  };
  const queue = operation => {
    const run = pendingAction.then(operation);
    pendingAction = run.catch(fail);
    return pendingAction;
  };
  const storeItems = changed => {
    for (const item of changed) items.set(item.id, item);
    updates?.postMessage('changed');
  };
  const active = () => [...items.values()].filter(item => !item.deletedAt);
  const favoritesByOrder = (a, b) => a.favoriteOrder - b.favoriteOrder || b.createdAt - a.createdAt || a.id.localeCompare(b.id);

  const pasteButton = button(t('Paste', '粘贴'), fromClipboard, { symbol: 'clipboard', primary: true, name: 'paste' });
  const filesButton = button(t('Add files', '添加文件'), null, { symbol: 'arrow-up-to-line', only: true, name: 'add-files' });
  const newButton = button(t('New text', '新建文本'), () => queue(async () => {
    const { item, blob } = await prepareCapture({ text: '', blank: true });
    const result = await db.add(item, blob);
    storeItems([result.item]);
    reveal(item.id);
    await open(item, cardButton(item.id) ?? newButton, true);
  }), { symbol: 'pen-line', only: true, name: 'new-text' });
  const selectButton = button(t('Select', '多选'), () => setBatch(!batch), { symbol: 'multi-select', only: true, pressed: false, name: 'select' });
  const storageButton = button(t('Storage', '存储'), openStorage, { symbol: 'hard-drive', only: true, name: 'storage' });
  const viewButton = button(t('List view', '列表视图'), () => {
    view = view === 'grid' ? 'list' : 'grid';
    storage.set('view', view); updateViewButton(); render();
  }, { symbol: 'list', only: true, name: 'view' });
  function updateViewButton() {
    const list = view === 'list';
    viewButton.replaceChildren(icon(list ? 'layout-grid' : 'list'));
    const label = list ? t('Grid view', '网格视图') : t('List view', '列表视图');
    viewButton.setAttribute('aria-label', label); viewButton.title = label;
  }
  updateViewButton();
  const sortMenu = optionMenu(t('Sort items', '排序'), [['created', t('Created', '创建时间')], ['recent', t('Recently used', '最近使用')], ['size', t('Largest files', '大文件')]], sort, next => {
    sort = next; shown = pageSize;
    if (next !== 'size') storage.set('sort', next);
    render();
  });
  const sorting = make('label', 'stash-sort kt-key kt-key--icon');
  sorting.title = t('Sort items', '排序');
  sorting.append(icon('sort'), sortMenu);
  const insertKeys = make('div', 'kt-keybank'), viewKeys = make('div', 'kt-keybank');
  insertKeys.append(filesButton, newButton, selectButton);
  viewKeys.append(viewButton, sorting, storageButton);
  actions.append(pasteButton, insertKeys, viewKeys);
  toolbar.append(searchWrap, actions);
  bar.append(toolbar, filters, results, textCopy.field);
  root.append(bar, fileInput, restoreInput, cards, batchbar, dropZone);

  const { paint: paintTimeline, animateRemoval } = timeline({ container: cards, t, locale: lang, button, icon,
    onOpen: (item, target, shift) => batch ? choose(item.id, shift) : open(item, target),
    onCopy: copyItem,
    onVisit: item => void touch(item),
    onFavorite: item => queue(async () => { const updated = await db.favorite(item.id); if (updated) { storeItems([updated]); playUISound(updated.favorite ? 'favorite' : 'unfavorite'); render(); } }),
    onDelete: item => queue(async () => { await remove([item.id], { allowFavorites: true }); }),
    onReorder: (from, to, after) => queue(async () => {
      const order = active().filter(item => item.favorite).sort(favoritesByOrder).map(item => item.id);
      const index = order.indexOf(from);
      if (index < 0 || from === to) return;
      order.splice(index, 1);
      const next = typeof to === 'number' ? index + to : order.indexOf(to) + Number(Boolean(after));
      if (next < 0 || next > order.length || typeof to !== 'number' && !order.includes(to)) return;
      order.splice(next, 0, from);
      const changed = await db.reorder(order);
      storeItems(changed); render();
    }),
    onMore: () => { shown += pageSize; render(); },
    onFold: value => { folded = value; storage.set('folded', folded); render(); cards.querySelector('.stash-favorites > summary')?.focus(); },
  });

  function render(appearing) {
    const all = active(), terms = searchTerms(search.value);
    const counts = new Map();
    for (const item of all) {
      const type = itemType(item);
      counts.set(type, (counts.get(type) ?? 0) + 1);
    }
    filters.hidden = counts.size <= 1;
    if (filter !== 'all' && (filters.hidden || !counts.has(filter))) filter = 'all';
    const typeKeys = Object.keys(types).filter(key => counts.has(key));
    const nextFilters = ['all', ...typeKeys].join(' ');
    if (filters.dataset.keys !== nextFilters) {
      filters.dataset.keys = nextFilters;
      filters.replaceChildren(...['all', ...typeKeys].map(key => {
        const control = button(key === 'all' ? t('All', '全部') : t(...types[key]), () => { filter = key; shown = pageSize; render(); }, { symbol: types[key]?.[2] ?? 'layout-grid' });
        control.classList.add('stash-filter');
        control.dataset.filter = key;
        const count = make('span', 'stash-filter-count'); count.setAttribute('aria-hidden', 'true');
        control.append(count);
        return control;
      }));
    }
    for (const control of filters.children) {
      const key = control.dataset.filter;
      control.setAttribute('aria-pressed', String(key === filter));
      control.lastChild.textContent = key === 'all' ? all.length : counts.get(key);
    }
    const found = all.filter(item => (filter === 'all' || itemType(item) === filter) && (sort !== 'size' || !originalIsText(item)) && matchesTerms(item.searchText, terms));
    const favorites = found.filter(item => item.favorite).sort(favoritesByOrder);
    const rest = sortItems(found.filter(item => !item.favorite), sort);
    displayed = [...(folded ? [] : favorites.slice(0, shown)), ...rest.slice(0, shown)].map(item => item.id);
    results.textContent = t(`${found.length.toLocaleString(lang)} ${found.length === 1 ? 'item' : 'items'}`, `${found.length.toLocaleString(lang)} 个条目`);
    const empty = make('div', 'stash-empty');
    if (all.length) empty.append(icon('search'), make('p', '', t('No matches', '没有匹配项')));
    else empty.append(button(t('Paste', '粘贴'), fromClipboard, { symbol: 'tray', only: true, name: 'paste-empty' }));
    paintTimeline({ favorites, items: rest, terms, view, sort, batch, checked, folded, shown, total: found.length, empty, appearing, largeHeading: t('Largest files', '大文件') });
    renderBatch();
    for (const id of displayed) {
      const item = items.get(id);
      if (item.imageState && !item.thumbnailCurrent && !thumbFailures.has(item)) staleThumbs.add(id);
    }
    void renewThumbnails();
  }

  function imageOptions(item) { return { intrinsicViewBox: !item.svgNormalized }; }
  async function thumbnailFor(item, imageState) {
    const source = await readBlob(item);
    const editor = await import('./image-canvas.mjs');
    return editor.prepareImage(source, imageState, imageOptions(item));
  }
  async function renewThumbnails() {
    if (renewingThumbnails) return;
    renewingThumbnails = true;
    while (staleThumbs.size) {
      const id = staleThumbs.values().next().value;
      staleThumbs.delete(id);
      const item = items.get(id);
      if (!item || item.deletedAt || !item.imageState || item.thumbnailCurrent || thumbFailures.has(item)) continue;
      try {
        await new Promise(resolve => setTimeout(resolve, 0));
        const changes = await thumbnailFor(item, item.imageState);
        await queue(async () => {
          const updated = await db.refreshThumbnail(item, changes);
          if (updated) { storeItems([updated]); if (!activeDetail) render(); }
        });
      } catch { thumbFailures.add(item); /* Keep the edited placeholder, never the older image. */ }
    }
    renewingThumbnails = false;
  }

  function cardButton(id) { return cards.querySelector(`[data-id="${CSS.escape(id)}"] .stash-card-main`); }
  function reveal(id, { highlight = false, appearing } = {}) {
    if (!items.has(id)) return;
    if (search.value || filter !== 'all') { search.value = ''; filter = 'all'; }
    if (sort === 'size') { sort = 'created'; sortMenu.value = sort; }
    const item = items.get(id);
    if (item.favorite && folded) { folded = false; storage.set('folded', false); }
    const candidates = active().filter(row => row.favorite === item.favorite);
    const index = (item.favorite ? candidates.sort(favoritesByOrder) : sortItems(candidates, sort)).findIndex(row => row.id === id);
    shown = Math.max(shown, Math.ceil((index + 1) / pageSize) * pageSize);
    render(appearing);
    const node = cardButton(id)?.closest('.stash-card');
    if (node) {
      if (highlight) {
        node.classList.add('stash-highlight');
        setTimeout(() => node.classList.remove('stash-highlight'), 1500);
      }
      node.scrollIntoView({ block: highlight ? 'center' : 'nearest', behavior: highlight && !systemMotion.matches ? 'smooth' : 'instant' });
    }
  }

  function ingest(inputs, mode = 'capture') {
    return queue(async () => {
      let last, duplicates = 0, count = 0, failure;
      let imageFiles = 0;
      const fresh = new Set();
      for (let index = 0; index < inputs.length; index += 3) {
        const ready = await Promise.allSettled(inputs.slice(index, index + 3).map(async input => {
          if (input.file && mode === 'drop' && nativeZip(input.file)) {
            const archive = await import('./archive.mjs');
            if (await archive.hasStashManifest(input.file)) {
              const entries = await archive.inspectBackup(input.file);
              if (entries) return { backup: entries, file: input.file };
            }
          }
          return prepareCapture(input);
        }));
        for (const result of ready) {
          if (result.status === 'rejected') { failure = result.reason; continue; }
          const value = result.value;
          if (value.backup) { showRestore(value.backup, value.file.name); continue; }
          try {
            const { item, duplicate } = await db.add(value.item, value.blob);
            last = item.id;
            storeItems([item]);
            if (duplicate) duplicates += 1;
            else { fresh.add(item.id); count += 1; if (value.imageFallback) imageFiles += 1; }
          } catch (error) { failure = error; }
        }
      }
      if (duplicates) pruneUndo();
      if (last) reveal(last, { highlight: !fresh.has(last), appearing: fresh });
      if (count || duplicates) playUISound(count ? 'paste' : 'duplicate');
      if (failure) fail(failure);
      else if (duplicates && !count) report(t('Already saved · found it', '内容已存在，已定位'));
      else if (count) {
        const saved = t(`Saved ${count} ${count === 1 ? 'item' : 'items'}`, `已保存 ${count} 项`);
        report(imageFiles ? `${saved} ${t('Images that could not be opened in the editor were saved as files.', '无法在编辑器里打开的图片已存为普通文件。')}` : saved);
      }
    });
  }

  async function fromClipboard() {
    try {
      const clipboard = navigator.clipboard;
      if (!clipboard?.read && !clipboard?.readText) throw new Error('clipboard-unavailable');
      const inputs = [];
      if (clipboard.read) {
        for (const item of await clipboard.read()) {
          const type = item.types.find(type => type.startsWith('image/'));
          if (type) { const blob = await item.getType(type); inputs.push({ file: new File([blob], 'clipboard-image', { type }) }); }
          else {
            const read = async type => item.types.includes(type) ? (await item.getType(type)).text() : '';
            const [text, html] = await Promise.all([read('text/plain'), read('text/html')]);
            const capture = capturedText({ getData: type => ({ 'text/plain': text, 'text/html': html })[type] ?? '' });
            if (capture) inputs.push(capture);
          }
        }
      } else {
        const text = await clipboard.readText();
        if (text) inputs.push({ text });
      }
      if (inputs.length) void ingest(inputs);
      else report(t('The clipboard has no supported content.', '剪贴板没有可录入的内容。'));
    } catch { report(t('Could not read the clipboard. Click outside a text field and press Ctrl+V or ⌘V to paste.', '无法直接读取剪贴板。请点到输入框外，再按 Ctrl+V 或 ⌘V 粘贴。'), 'error'); }
  }

  const readBlob = item => db.blob(item.id, item.instance);
  const touch = (item, copied) => queue(async () => {
    const updated = await db.touch(item.id);
    if (!updated) return;
    storeItems([updated]);
    if (sort === 'recent' && !activeDetail) {
      const action = copied?.dataset.action;
      render();
      if (action) markCopied(cardButton(item.id)?.closest('.stash-card')?.querySelector(`[data-action="${CSS.escape(action)}"]`));
    }
  });
  async function copyGraphic(render, control) {
    try {
      await writeClipboardPNG(render);
      markCopied(control);
      playUISound('copy');
      report(t('Image copied', '图片已复制'));
      return true;
    } catch (error) {
      if (error?.message?.startsWith('svg-')) svgError(error);
      else report(t('Could not copy image. Try downloading it.', '无法复制图片，可改为下载。'), 'error');
      return false;
    }
  }
  function svgError(error) {
    const message = error?.message === 'svg-size' ? t('Choose a smaller image size', '请选择较小的尺寸') : t('This SVG cannot be previewed', '此 SVG 无法预览');
    report(message, 'error');
  }
  const copyImage = (blob, state, control, options) => copyGraphic(async () => {
    const [source, editor] = await Promise.all([blob, import('./image-canvas.mjs')]);
    return editor.renderImageBlob(source, state, { ...options, format: 'image/png' });
  }, control);
  const copySVGImage = (text, control, options) => copyGraphic(() => renderSVGBlob(text, 'image/png', options), control);

  async function copyItem(item, control, kind) {
    try {
      if (item.originalType === 'file') {
        const blob = await readBlob(item);
        if (!blob) throw new Error('missing-file');
        downloadFile(blob, downloadName(item.name));
      } else if (item.originalType === 'image') {
        if (!await copyImage(readBlob(item), item.imageState, control, imageOptions(item))) return;
      } else if (itemType(item) === 'svg' && kind !== 'source') {
        if (!await copySVGImage(sourceText(item), control)) return;
      } else if (!await textCopy.copy(sourceText(item), control)) return;
      void touch(item, control?.hasAttribute('data-copied') ? control : null);
    } catch (error) { fail(error); }
  }

  async function open(item, invoker, blank = false) {
    if (activeDetail || detailLoading || document.querySelector('.stash-dialog[open]')) return;
    detailLoading = true;
    try {
      const { openDetail } = await import('./detail.mjs');
      item = items.get(item.id);
      if (!item || item.deletedAt || document.querySelector('.stash-dialog[open]')) return;
      activeDetail = openDetail({ root, item, invoker, t, locale: lang, button, icon, downloadFile, makeCopy, copyGraphic, copySVGImage, report, svgError, imageOptions: imageOptions(item), readBlob, blank,
        onSave: async (expected, changes, thumbnail) => {
          const next = { ...changes, searchText: searchIndex({ ...expected, ...changes }) };
          if (expected.originalType === 'image' && (expected.imageState !== changes.imageState || !expected.thumbnailCurrent)) {
            Object.assign(next, thumbnail ? thumbnail(changes.imageState) : await thumbnailFor(expected, changes.imageState));
          }
          let updated;
          try { updated = await db.update(item.id, next, expected); }
          catch (error) { throw new Error(error.name === 'QuotaExceededError' ? t('Storage is full. Copy your changes before closing.', '存储空间不足，请先复制编辑内容。') : t('Saving failed. Try again.', '保存失败，请重试。')); }
          if (!updated) throw new Error(t('This item changed in another tab. Copy your changes before reloading.', '此条目已在另一个标签页更改，请先复制编辑内容再刷新。'));
          storeItems([updated]);
          if (expected.imageState !== changes.imageState) render();
          return updated;
        },
        onClose: (target, record) => {
          activeDetail = null;
          render();
          (cardButton(record.id) ?? (target.isConnected ? target : newButton)).focus({ preventScroll: true });
        },
      });
      void touch(item);
    } catch (error) { fail(error); }
    finally { detailLoading = false; }
  }

  function setBatch(next) {
    batch = next;
    selectButton.setAttribute('aria-pressed', String(batch));
    checked.clear(); anchor = null; render();
  }
  function choose(id, range) {
    const start = displayed.indexOf(anchor), end = displayed.indexOf(id);
    if (range && start >= 0 && end >= 0) {
      for (const key of displayed.slice(Math.min(start, end), Math.max(start, end) + 1)) checked.add(key);
    } else if (checked.has(id)) checked.delete(id);
    else checked.add(id);
    anchor = id;
    render();
  }

  function renderBatch() {
    batchbar.hidden = !batch;
    if (!batch) return;
    for (const id of checked) if (!items.has(id) || items.get(id).deletedAt) checked.delete(id);
    const selected = [...checked].map(id => items.get(id));
    const number = make('span', '', t(`${selected.length} selected`, `已选 ${selected.length} 项`));
    const del = button(t('Delete selected', '删除所选'), () => queue(async () => { await remove([...checked], { allowFavorites: true }); setBatch(false); }), { danger: true });
    const save = button(t('Export selected ZIP', '导出所选 ZIP'), () => exportZip([...checked]), { symbol: 'download' });
    del.disabled = save.disabled = !selected.length;
    const nodes = [number, del, save];
    if (selected.length > 1 && selected.every(originalIsText)) nodes.push(button(t('Merge text', '合并文本'), () => mergeSelected(selected)));
    nodes.push(button(t('Done', '完成'), () => { setBatch(false); selectButton.focus(); }));
    batchbar.replaceChildren(...nodes);
    const transfer = sendButtons('kannmu-stash', batchbar, async (_to, send) => {
      if (!selected.length) return;
      await send(await Promise.all(selected.map(async item => {
        const blob = await readBlob(item);
        return new File([blob], item.name || 'stash-item', { type: item.type || blob.type, lastModified: item.updatedAt || item.createdAt || Date.now() });
      })));
      setBatch(false);
    });
    for (const control of transfer) control.disabled = !selected.length;
  }

  function mergeSelected(selected) {
    const { modal, body, foot } = dialog(root, button, t, t('Merge selected text', '合并所选文本'), true);
    const label = make('label', 'kt-label', t('Separator', '分隔符'));
    const field = make('textarea'); field.rows = 3; field.value = '\n\n';
    label.append(field); body.append(label);
    foot.append(button(t('Merge', '合并'), () => {
      const text = sortItems(selected, 'created').reverse().map(sourceText).join(field.value);
      modal.close(); setBatch(false); void ingest([{ text, forceText: true }]);
    }, { primary: true }));
    modal.showModal(); field.focus();
  }

  async function remove(ids, options) {
    const removed = await db.remove(ids, options);
    if (!removed.items.length) { report(t('Nothing to remove', '没有需要清理的条目')); return; }
    animateRemoval(removed.items.map(item => item.id));
    storeItems(removed.items);
    for (const item of removed.items) undo.set(item.id, removed.token);
    playUISound('delete');
    const oldFocus = document.activeElement?.closest?.('.stash-card');
    render();
    paintUndo(undoMillis);
    if (oldFocus && !oldFocus.isConnected) pasteButton.focus({ preventScroll: true });
  }

  function paintUndo(left) {
    clearTimeout(undoTimer);
    if (!undo.size) return;
    if (left <= 0) { expireUndo(); return; }
    undoVisible = true;
    placeToast();
    const number = undo.size;
    toastUI.show(t(`Removed ${number} ${number === 1 ? 'item' : 'items'}`, `已删除 ${number} 项`), {
      duration: left, total: undoMillis, tone: 'undo', onExpire: expireUndo,
      action: { label: t('Undo', '撤销'), run: undoRemove, name: deleteAction },
    });
  }

  function pruneUndo() {
    const count = undo.size;
    for (const [id, token] of undo) if (items.get(id)?.deleteToken !== token) undo.delete(id);
    if (undo.size === count) return;
    if (undoVisible && undo.size) paintUndo(toastUI.remaining());
    if (!undo.size) {
      clearTimeout(undoTimer);
      if (undoVisible) toastUI.clear();
      undoVisible = false;
    }
  }

  function finishUndo() {
    const tokens = [...new Set(undo.values())];
    undo.clear(); clearTimeout(undoTimer);
    if (undoVisible) toastUI.clear();
    undoVisible = false;
    return tokens;
  }

  function expireUndo() {
    const tokens = finishUndo();
    if (!tokens.length) return;
    void queue(async () => {
      for (const id of await db.expireRemove(tokens)) if (items.get(id)?.deletedAt) items.delete(id);
    });
  }

  function undoRemove() {
    const restoreFocus = toast.contains(document.activeElement);
    const tokens = finishUndo();
    if (!tokens.length) return;
    return queue(async () => {
      const restored = await db.undoRemove(tokens);
      if (restored.length) {
        storeItems(restored); render(new Set(restored.map(item => item.id)));
        playUISound('restore'); report(t('Restored', '已恢复'));
        if (restoreFocus) (cardButton(restored[0].id) ?? pasteButton).focus({ preventScroll: true });
      }
    });
  }

  function exportZip(ids) {
    void queue(async () => {
      report(t('Preparing ZIP backup…', '正在打包 ZIP 备份…'));
      await activeDetail?.save();
      const { createBackup } = await import('./archive.mjs');
      const blob = await createBackup(await db.snapshot(ids));
      downloadFile(blob, `kannmu-stash-${new Date().toISOString().slice(0, 10)}.zip`);
      report(t('ZIP backup downloaded.', 'ZIP 备份已下载。'));
    });
  }

  function openStorage() {
    const { modal, body, foot } = dialog(root, button, t, t('Storage and cleanup', '存储与清理'), true);
    const meter = make('section', 'stash-storage-meter');
    const data = new Map();
    for (const item of active()) data.set(itemType(item), (data.get(itemType(item)) ?? 0) + item.size);
    const total = [...data.values()].reduce((sum, size) => sum + size, 0);
    const overview = make('div', 'stash-storage-total');
    overview.append(icon('hard-drive'), make('strong', '', formatBytes(total, lang)));
    const quota = make('span', 'stash-quota');
    const progress = make('progress', 'stash-quota-bar');
    progress.setAttribute('aria-label', t('Browser storage used', '浏览器空间已用'));
    progress.hidden = true;
    meter.append(overview, progress, quota);
    const distribution = make('ul', 'stash-storage-types');
    for (const [type, bytes] of [...data.entries()].sort((a, b) => b[1] - a[1])) {
      const row = make('li'); row.append(icon(types[type][2]), make('span', '', t(...types[type])), make('span', '', formatBytes(bytes, lang)));
      const segment = make('progress'); segment.max = Math.max(1, total); segment.value = bytes;
      segment.setAttribute('aria-label', t(`${types[type][0]} share`, `${types[type][1]}占比`));
      row.append(segment); distribution.append(row);
    }
    meter.append(distribution);
    const clean = make('div', 'stash-editor-tools');
    for (const days of [7, 30]) clean.append(button(t(`Unused for ${days} days`, `${days} 天未使用`), () => {
      modal.close();
      void queue(() => remove(active().map(item => item.id), { usedBefore: Date.now() - days * day }));
    }));
    clean.append(button(t('Clear non-favorites', '清空非收藏'), async () => {
      modal.close();
      if (await confirmAction(root, button, t, t('Clear non-favorites?', '清空非收藏条目？'), t('This removes every non-favorite item. You have five seconds to undo.', '将删除全部非收藏条目，可以在 5 秒内撤销。'), t('Clear items', '确认清空'))) await queue(() => remove(active().map(item => item.id)));
    }, { danger: true }));
    body.append(meter, clean);
    foot.title = t('ZIP backups include originals', 'ZIP 备份包含原件');
    const restore = button(t('Restore ZIP', '导入 ZIP'), () => { modal.close(); restoreInput.click(); }, { symbol: 'arrow-up-to-line', name: 'restore-zip' });
    foot.append(restore, button(t('Back up ZIP', '备份 ZIP'), () => { modal.close(); exportZip(); }, { symbol: 'download', primary: true, name: 'backup-zip' }));
    modal.showModal();
    Promise.resolve(navigator.storage?.estimate?.()).then(estimate => {
      if (!estimate?.quota) return;
      progress.max = estimate.quota;
      progress.value = estimate.usage ?? total;
      progress.hidden = false;
      quota.textContent = t(`Browser: ${formatBytes(progress.value, lang)} / ${formatBytes(progress.max, lang)}`, `浏览器：${formatBytes(progress.value, lang)}／${formatBytes(progress.max, lang)}`);
    }).catch(() => {});
  }

  function showRestore(entries, name) {
    if (restorePending || document.querySelector('.stash-dialog[open]')) {
      report(t('Close the current dialog before restoring a backup.', '请先关闭当前对话框，再恢复备份。'), 'error');
      return;
    }
    restorePending = true;
    const { modal, body, foot } = dialog(root, button, t, t('Restore backup', '恢复备份'), true);
    body.append(make('p', 'stash-file-detail', `${name} · ${t(`${entries.length} items`, `${entries.length} 个条目`)}`),
      make('p', '', t('Merge backup keeps your existing items and skips duplicates. Replace stash removes all existing items, including favorites, before loading this ZIP.', '「增量合并」会保留已有条目并跳过重复项。「覆盖恢复」会删除已有条目和收藏，再导入这份 ZIP。')));
    const apply = mode => {
      modal.close();
      return queue(async () => {
        const { added, skipped } = await db.restore(entries, mode);
        if (mode === 'replace') { items.clear(); finishUndo(); }
        storeItems(added); pruneUndo();
        if (added.length) playUISound('restore');
        search.value = ''; filter = 'all'; shown = pageSize;
        if (sort === 'size') sort = sortMenu.value = 'created';
        setBatch(false);
        report(t(`Restored ${added.length} items. Skipped ${skipped} duplicates.`, `已恢复 ${added.length} 项，跳过 ${skipped} 个重复项。`));
      });
    };
    foot.append(button(t('Merge backup', '增量合并'), () => apply('merge'), { primary: true }),
      button(t('Replace stash', '覆盖恢复'), async () => {
        modal.close();
        if (await confirmAction(root, button, t, t('Replace all items?', '覆盖全部条目？'), t('All existing items, including favorites, will be removed. This cannot be undone. Back up anything you want to keep before replacing the stash.', '已有条目和收藏都会被删除，而且无法撤销。要保留的内容请先备份，再做覆盖恢复。'), t('Replace all items', '确认覆盖'))) await apply('replace');
      }, { danger: true }));
    modal.addEventListener('close', () => { restorePending = false; }, { once: true });
    modal.showModal();
  }

  function inspectFile(file) {
    return queue(async () => {
      report(t('Checking ZIP backup…', '正在校验 ZIP 备份…'));
      try {
        const entries = await (await import('./archive.mjs')).inspectBackup(file);
        if (!entries) throw new Error('invalid-backup');
        showRestore(entries, file.name);
      } catch { report(t('This ZIP is not a valid Kannmu Stash backup or exceeds 256 MiB. Choose a ZIP exported from Stash that fits the limit.', '这份 ZIP 无法通过备份校验，或大小超过 256 MiB。请选一份从暂存台导出且未超限的 ZIP。'), 'error'); }
    });
  }

  const takeFiles = files => ingest(files.map(file => ({ file })));
  void receiveBatch('kannmu-stash', takeFiles, message => {
    const error = make('p'); error.role = 'alert'; error.textContent = message; root.prepend(error);
  });
  bindFilePicker(fileInput, takeFiles, { triggers: [filesButton] });
  bindFilePicker(restoreInput, ([file]) => inspectFile(file));
  const droppable = transfer => !transfer?.types?.includes('application/x-kannmu-stash-favorite') &&
    ['Files', 'text/plain', 'text/html', 'text/uri-list'].some(type => transfer?.types?.includes(type));
  const hideDrop = () => { dropZone.hidden = true; };
  const showDrop = event => {
    if (!droppable(event.dataTransfer) || event.defaultPrevented) return;
    const files = event.dataTransfer.types.includes('Files');
    if (!files && editableTarget(event.target)) { hideDrop(); return; }
    event.preventDefault();
    if (document.querySelector('dialog[open]')) return;
    event.dataTransfer.dropEffect = 'copy';
    dropZone.hidden = false;
  };
  document.addEventListener('dragenter', showDrop);
  document.addEventListener('dragover', showDrop);
  document.addEventListener('dragleave', event => { if (!event.relatedTarget) hideDrop(); });
  document.addEventListener('dragend', hideDrop);
  window.addEventListener('blur', hideDrop);
  document.addEventListener('drop', event => {
    hideDrop();
    const data = event.dataTransfer;
    if (!data || event.defaultPrevented || !droppable(data) || (!data.files.length && editableTarget(event.target))) return;
    event.preventDefault();
    if (document.querySelector('dialog[open]')) return;
    if (data.files.length) { void ingest([...data.files].map(file => ({ file })), 'drop'); return; }
    const input = capturedText(data);
    if (input) void ingest([input], 'drop');
  });
  document.addEventListener('paste', event => {
    if (editableTarget(event.target) || event.defaultPrevented || document.querySelector('dialog[open]')) return;
    const data = event.clipboardData;
    const files = Array.from(data?.files ?? []);
    if (!files.length) for (const item of data?.items ?? []) if (item.kind === 'file') { const file = item.getAsFile(); if (file) files.push(file); }
    const input = files.length ? null : capturedText(data);
    if (!files.length && !input) return;
    event.preventDefault();
    void ingest(files.length ? files.map(file => ({ file })) : [input]);
  });

  search.addEventListener('input', () => {
    shown = pageSize;
    cancelAnimationFrame(queryFrame);
    queryFrame = requestAnimationFrame(() => render());
  });
  document.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.isComposing || document.querySelector('dialog[open]')) return;
    const modifier = event.ctrlKey || event.metaKey, editing = editableTarget(event.target), key = event.key.toLowerCase();
    if ((key === '/' && !editing && !modifier && !event.altKey) || (key === 'k' && modifier && !event.altKey)) {
      event.preventDefault(); search.focus(); search.select();
    } else if (key === 'escape' && (search.value || batch)) {
      event.preventDefault();
      if (search.value) { search.value = ''; shown = pageSize; render(); }
      else setBatch(false);
    } else if (modifier && !editing && !event.altKey && key === 'z' && !event.shiftKey && undo.size) {
      event.preventDefault(); void undoRemove();
    } else if (modifier && !editing && !event.altKey && key === 'c' && !window.getSelection()?.toString()) {
      const card = event.target.closest?.('.stash-card') ?? cards.querySelector('.stash-card:hover');
      const selected = card?.dataset.id ?? (checked.size === 1 ? [...checked][0] : null);
      const item = items.get(selected);
      if (item && item.originalType !== 'file') { event.preventDefault(); void copyItem(item, card?.querySelector('[data-action="copy-item"]')); }
    }
  }, { capture: true }); // The workspace owns /; the shared search still has its dock key.
  updates?.addEventListener('message', () => queue(async () => {
    const snapshot = await db.all();
    items.clear();
    for (const item of snapshot) items.set(item.id, item);
    pruneUndo();
    if (!activeDetail) render();
  }));
  window.addEventListener('pagehide', () => { void activeDetail?.save(); });

  render();
  void queue(async () => {
    // Crash/closed-tab cleanup only; another tab may legitimately have a paused toast.
    for (const id of await db.purgeExpired(Date.now() - day)) if (items.get(id)?.deletedAt) items.delete(id);
    if (undo.size) return;
    const recent = [...items.values()].filter(item => item.deletedAt > Date.now() - undoMillis);
    if (recent.length) {
      for (const item of recent) undo.set(item.id, item.deleteToken);
      paintUndo(Math.max(...recent.map(item => item.deletedAt)) + undoMillis - Date.now());
    }
  });
  void import('./webmcp.mjs').then(module => module.registerStashTransforms()).catch(() => {});
}
