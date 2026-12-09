import { bindFileDrop, bindFilePicker } from '../../../shared/file-intake.mjs';
import { capturedText, prepareCapture } from './capture.mjs';
import { confirmAction, dialog, make, makeButton, optionMenu } from './dom.mjs';
import { downloadName, editableTarget, formatBytes, itemType, matchesTerms, originalIsText, searchIndex, searchTerms, sortItems, sourceText, types, undoMillis } from './model.mjs';
import { openStash } from './store.mjs';
import { timeline } from './timeline.mjs';
import { createToast } from '../../../shared/toast.mjs';
import { playUISound } from '../../../shared/ui-sound.mjs';

const pageSize = 36;
const day = 86_400_000;
const nativeZip = file => /\.zip$/i.test(file.name) || file.type === 'application/zip';

export async function mount({ root, lang, report, downloadFile, storage, createCopyFeedback, icon }) {
  const t = (en, zh) => lang === 'zh-CN' ? zh ?? en : en;
  let db;
  try { db = await openStash(); }
  catch {
    report(t('The browser could not open local storage. Enable site storage and reload.', '无法打开本地存储。请启用站点存储后刷新。'), 'error');
    return;
  }
  void navigator.storage?.persist?.().catch(() => {});
  const items = new Map();
  for (const item of await db.all()) items.set(item.id, item);

  root.classList.add('stash-app');
  let view = storage.get('view') === 'list' ? 'list' : 'grid';
  let sort = storage.get('sort') === 'recent' ? 'recent' : 'created';
  let filter = 'all', folded = Boolean(storage.get('folded')), batch = false, shown = pageSize, anchor = null;
  let pendingAction = Promise.resolve(), activeDetail = null, detailLoading = false, queryFrame = 0, restorePending = false;
  let displayed = [];
  const checked = new Set(), undo = [];
  const updates = typeof BroadcastChannel === 'function' ? new BroadcastChannel('kannmu-stash:changes') : null;
  const button = makeButton(icon);
  const bar = make('div', 'stash-topbar');
  const toolbar = make('div', 'stash-toolbar');
  const searchWrap = make('div', 'stash-search');
  const search = make('input');
  search.type = 'search'; search.autocomplete = 'off'; search.spellcheck = false; search.maxLength = 250;
  search.placeholder = t('Search content, files and notes', '搜索内容、文件名、备注');
  search.setAttribute('aria-label', t('Search stash', '搜索暂存台'));
  search.setAttribute('aria-keyshortcuts', '/ Control+K Meta+K');
  searchWrap.append(search);
  const actions = make('div', 'stash-actions');
  const filters = make('div', 'stash-filters');
  filters.setAttribute('aria-label', t('Filter by type', '按类型筛选'));
  const results = make('p', 'stash-result-summary');
  results.setAttribute('role', 'status');
  const cards = make('div', 'stash-timeline');
  const fileInput = make('input'); fileInput.type = 'file'; fileInput.multiple = true; fileInput.hidden = true;
  const restoreInput = make('input'); restoreInput.type = 'file'; restoreInput.accept = '.zip,application/zip'; restoreInput.hidden = true;
  restoreInput.dataset.role = 'restore-file';
  const hint = make('p', 'stash-drop-hint', t('Paste anywhere outside an editor, or drop files and text here.', '可在输入框外直接粘贴，也可把文件和选中的文字拖进来。'));
  const batchbar = make('div', 'stash-batchbar');
  const toast = make('aside', 'stash-toast'); toast.hidden = true;
  toast.setAttribute('aria-label', t('Undo deletion', '撤销删除'));
  toast.setAttribute('aria-live', 'polite');
  const toastUI = createToast(toast);
  report = (message, tone = 'neutral') => {
    if (!message) { toastUI.clear(); return; }
    const text = make('span', '', message);
    text.dataset.tone = tone;
    toastUI.show(text);
  };
  const makeCopy = status => {
    const field = make('textarea', 'kt-field stash-copy-manual'); field.hidden = true; field.readOnly = true;
    field.setAttribute('aria-label', t('Text to copy manually', '手动复制的文本'));
    const feedback = createCopyFeedback({ status, field, copied: t('Copied.', '已复制。'), manual: t('Clipboard access was denied. Select and copy the text below.', '剪贴板权限不可用，请选中下方文本后复制。') });
    return { feedback, field };
  };
  const copyStatus = make('span', 'kt-visually-hidden'); copyStatus.setAttribute('role', 'status');
  const { feedback, field } = makeCopy(copyStatus);
  const fail = error => {
    let text = t('The operation failed. Try again.', '操作失败，请重试。');
    if (error?.name === 'QuotaExceededError') text = t('Storage is full. Export a backup or remove unused items to free up space.', '存储空间不足，请先备份或清理不再使用的条目。');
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

  const pasteButton = button(t('Paste', '粘贴'), fromClipboard, { symbol: 'plus', primary: true, name: 'paste' });
  const filesButton = button(t('Add files', '添加文件'), null, { symbol: 'arrow-up-to-line', name: 'add-files' });
  const newButton = button(t('New text', '新建文本'), () => queue(async () => {
    const { item, blob } = await prepareCapture({ text: '', blank: true });
    const result = await db.add(item, blob);
    storeItems([result.item]);
    reveal(item.id);
    await open(item, cardButton(item.id) ?? newButton, true);
  }), { symbol: 'pen-line', name: 'new-text' });
  const selectButton = button(t('Select', '多选'), () => setBatch(!batch), { pressed: false, name: 'select' });
  const soundButton = button(t('Mute sounds', '静音'), async () => {
    const sound = await import('../../../shared/ui-sound.mjs');
    sound.setSoundMuted(!sound.soundMuted());
    soundButton.setAttribute('aria-pressed', String(sound.soundMuted()));
    soundButton.textContent = sound.soundMuted() ? t('Enable sounds', '开启声音') : t('Mute sounds', '静音');
  }, { name: 'sound' });
  void import('../../../shared/ui-sound.mjs').then(sound => {
    soundButton.setAttribute('aria-pressed', String(sound.soundMuted()));
    soundButton.textContent = sound.soundMuted() ? t('Enable sounds', '开启声音') : t('Mute sounds', '静音');
  });
  const storageButton = button(t('Storage', '存储'), openStorage, { symbol: 'chart', name: 'storage' });
  const viewButton = button(t('List view', '列表视图'), () => {
    view = view === 'grid' ? 'list' : 'grid';
    storage.set('view', view); updateViewButton(); render();
  }, { symbol: 'list-tree', only: true, name: 'view' });
  function updateViewButton() {
    const list = view === 'list';
    viewButton.replaceChildren(icon(list ? 'layout-grid' : 'list-tree'));
    const label = list ? t('Grid view', '网格视图') : t('List view', '列表视图');
    viewButton.setAttribute('aria-label', label); viewButton.title = label;
  }
  updateViewButton();
  const sortMenu = optionMenu(t('Sort items', '排序'), [['created', t('Created', '创建时间')], ['recent', t('Recently used', '最近使用')], ['size', t('Largest files', '大文件')]], sort, next => {
    sort = next; shown = pageSize;
    if (next !== 'size') storage.set('sort', next);
    render();
  });
  actions.append(pasteButton, filesButton, newButton, selectButton, storageButton, viewButton, soundButton, sortMenu);
  toolbar.append(searchWrap, actions);
  const feedbackArea = make('div', 'stash-toolbar-feedback');
  feedbackArea.append(results);
  const sharedStatus = document.getElementById('tool-status');
  if (sharedStatus) sharedStatus.hidden = true;
  bar.append(toolbar, filters, feedbackArea, copyStatus, field);
  root.append(bar, fileInput, restoreInput, cards, hint, batchbar, toast);

  const paintTimeline = timeline({ container: cards, t, locale: lang, button, icon,
    onOpen: (item, target, shift) => batch ? choose(item.id, shift) : open(item, target),
    onCopy: copyItem,
    onVisit: item => void touch(item),
    onFavorite: item => queue(async () => { const updated = await db.favorite(item.id); if (updated) storeItems([updated]); playUISound('favorite'); render(); }),
    onDelete: item => queue(async () => { await remove([item.id], { allowFavorites: true }); }),
    onReorder: (from, to) => queue(async () => {
      const order = active().filter(item => item.favorite).sort(favoritesByOrder).map(item => item.id);
      const index = order.indexOf(from), next = typeof to === 'number' ? index + to : order.indexOf(to);
      if (index < 0 || next < 0 || next >= order.length || index === next) return;
      order.splice(next, 0, ...order.splice(index, 1));
      const changed = await db.reorder(order);
      storeItems(changed); render();
    }),
    onMore: () => { shown += pageSize; render(); },
    onFold: value => { folded = value; storage.set('folded', folded); render(); cards.querySelector('.stash-favorites > summary')?.focus(); },
  });

  function render() {
    const all = active(), terms = searchTerms(search.value);
    const available = new Set(all.map(itemType));
    if (filter !== 'all' && !available.has(filter)) filter = 'all';
    const typeKeys = Object.keys(types).filter(key => available.has(key));
    const nextFilters = ['all', ...typeKeys].join(' ');
    if (filters.dataset.keys !== nextFilters) {
      filters.dataset.keys = nextFilters;
      filters.replaceChildren(...['all', ...typeKeys].map(key => {
        const control = button(key === 'all' ? t('All', '全部') : t(...types[key]), () => { filter = key; shown = pageSize; render(); });
        control.classList.add('stash-filter');
        control.dataset.filter = key;
        return control;
      }));
    }
    for (const control of filters.children) control.setAttribute('aria-pressed', String(control.dataset.filter === filter));
    const found = all.filter(item => (filter === 'all' || itemType(item) === filter) && (sort !== 'size' || !originalIsText(item)) && matchesTerms(item.searchText, terms));
    const favorites = found.filter(item => item.favorite).sort(favoritesByOrder);
    const rest = sortItems(found.filter(item => !item.favorite), sort);
    displayed = [...(folded ? [] : favorites.slice(0, shown)), ...rest.slice(0, shown)].map(item => item.id);
    results.textContent = t(`${found.length.toLocaleString(lang)} ${found.length === 1 ? 'item' : 'items'}`, `${found.length.toLocaleString(lang)} 个条目`);
    const empty = make('div', 'stash-empty');
    empty.append(make('strong', '', all.length ? t('No matching items', '没有匹配的条目') : t('Paste your first item', '粘贴第一条内容')));
    empty.append(make('p', '', all.length ? t('Try a different search or filter.', '试试其他关键词或筛选条件。') : t('Text, links, tables, images and files stay in this browser.', '文本、链接、表格、图片和文件都保存在当前浏览器。')));
    paintTimeline({ favorites, items: rest, terms, view, sort, batch, checked, folded, shown, total: found.length, empty, largeHeading: t('Largest files', '大文件') });
    renderBatch();
  }

  function cardButton(id) { return cards.querySelector(`[data-id="${CSS.escape(id)}"] .stash-card-main`); }
  function reveal(id) {
    if (!items.has(id)) return;
    if (search.value || filter !== 'all') { search.value = ''; filter = 'all'; }
    if (sort === 'size') { sort = 'created'; sortMenu.value = sort; }
    const item = items.get(id);
    if (item.favorite && folded) { folded = false; storage.set('folded', false); }
    const candidates = active().filter(row => row.favorite === item.favorite);
    const index = (item.favorite ? candidates.sort(favoritesByOrder) : sortItems(candidates, sort)).findIndex(row => row.id === id);
    shown = Math.max(shown, Math.ceil((index + 1) / pageSize) * pageSize);
    render();
    const node = cardButton(id)?.closest('.stash-card');
    if (node) {
      node.classList.add('stash-highlight');
      node.scrollIntoView({ block: 'nearest' });
      setTimeout(() => node.classList.remove('stash-highlight'), 1600);
    }
  }

  function ingest(inputs, mode = 'capture') {
    return queue(async () => {
      let last, duplicates = 0, count = 0, failure;
      let imageFiles = 0;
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
            if (!duplicate) playUISound('paste');
            if (duplicate && !item.deletedAt) {
              for (let i = undo.length - 1; i >= 0; i--) {
                undo[i].items = undo[i].items.filter(entry => entry.id !== item.id);
                if (!undo[i].items.length) undo.splice(i, 1);
              }
              paintToast();
            }
            if (duplicate) duplicates += 1;
            else { count += 1; if (value.imageFallback) imageFiles += 1; }
          } catch (error) { failure = error; }
        }
      }
      if (last) reveal(last);
      if (failure) fail(failure);
      else if (duplicates && !count) report(t('Already saved. Existing item located.', '内容已存在，已定位到原条目。'));
      else if (count) {
        const saved = t(`Saved ${count} ${count === 1 ? 'item' : 'items'}.`, `已保存 ${count} 个条目。`);
        report(imageFiles ? `${saved} ${t('Images that cannot be edited in this browser were kept as files.', '无法在此浏览器编辑的图片已按原文件保存。')}` : saved);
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
    } catch { report(t('Use Ctrl+V or ⌘V to paste into the workspace.', '请在工作区按 Ctrl+V 或 ⌘V 粘贴。'), 'error'); }
  }

  const readBlob = item => db.blob(item.id, item.instance);
  const touch = item => queue(async () => {
    const updated = await db.touch(item.id);
    if (!updated) return;
    storeItems([updated]);
    if (sort === 'recent' && !activeDetail) render();
  });
  async function copyImage(blob, state, notice = report) {
    try {
      if (!navigator.clipboard?.write || !globalThis.ClipboardItem) throw new Error('clipboard-unavailable');
      const image = Promise.all([blob, import('./image-editor.mjs')]).then(([source, editor]) => editor.renderImageBlob(source, state, { format: 'image/png' }));
      void image.catch(() => {});
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': image })]);
      notice(t('Image copied.', '图片已复制。'));
      return true;
    } catch { notice(t('Could not copy the image. Download it from the detail view.', '无法复制图片，可在详情中下载。'), true); return false; }
  }

  async function copySVGImage(text, notice = report) {
    try {
      if (!navigator.clipboard?.write || !globalThis.ClipboardItem) throw new Error('clipboard-unavailable');
      const { renderSVGBlob } = await import('../../../shared/svg-render.mjs');
      const png = await renderSVGBlob(text, 'image/png', 2);
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
      notice(t('Image copied.', '图片已复制。'));
      return true;
    } catch { notice(t('Could not copy the image. Download it as PNG.', '无法复制图片，请下载 PNG。'), true); return false; }
  }

  async function copyItem(item, control) {
    try {
      if (item.originalType === 'file') {
        const blob = await readBlob(item);
        if (!blob) throw new Error('missing-file');
        downloadFile(blob, downloadName(item.name));
      } else if (item.originalType === 'image') {
        if (!await copyImage(readBlob(item), item.imageState, (message, error) => report(message, error ? 'error' : 'neutral'))) return;
      } else {
        await feedback.copy(sourceText(item), { button: control, updateTitle: true });
        if (copyStatus.dataset.copyState !== 'copied') { report(t('Select the text below to copy it manually.', '请选中下方文本手动复制。')); return; }
        report(t('Copied.', '已复制。'));
      }
      void touch(item);
    } catch (error) { fail(error); }
  }

  async function open(item, invoker, blank = false) {
    if (activeDetail || detailLoading || document.querySelector('.stash-dialog[open]')) return;
    detailLoading = true;
    try {
      const { openDetail } = await import('./detail.mjs');
      item = items.get(item.id);
      if (!item || item.deletedAt || document.querySelector('.stash-dialog[open]')) return;
      activeDetail = openDetail({ root, item, invoker, t, locale: lang, button, icon, downloadFile, makeCopy, copyImage, copySVGImage, readBlob, blank,
        onSave: async (expected, changes) => {
          const next = { ...changes, searchText: searchIndex({ ...expected, ...changes }) };
          if (expected.originalType === 'image' && Object.hasOwn(changes, 'imageState')) {
            const source = await readBlob(expected);
            const editor = await import('./image-editor.mjs');
            const rendered = changes.imageState ? await editor.renderImageBlob(source, changes.imageState) : source;
            const thumb = await editor.prepareImage(rendered);
            next.thumbnail = thumb.thumbnail;
            next.width = thumb.width;
            next.height = thumb.height;
          }
          let updated;
          try { updated = await db.update(item.id, next, expected); }
          catch (error) { throw new Error(error.name === 'QuotaExceededError' ? t('Storage is full. Copy your changes before closing.', '存储空间不足，请先复制编辑内容。') : t('Saving failed. Try again.', '保存失败，请重试。')); }
          if (!updated) throw new Error(t('This item changed in another tab. Copy your changes before reloading.', '此条目已在另一个标签页更改，请先复制编辑内容再刷新。'));
          storeItems([updated]);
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
    if (!removed.items.length) { report(t('No items to remove.', '没有需要清理的条目。')); return; }
    storeItems(removed.items);
    undo.push(removed);
    const expires = removed.deletedAt + undoMillis;
    setTimeout(() => queue(async () => { await purge(); paintToast(); }), Math.max(0, expires - Date.now()) + 10);
    render(); paintToast();
  }

  function paintToast() {
    while (undo.length && undo.at(-1).deletedAt <= Date.now() - undoMillis) undo.pop();
    const latest = undo.at(-1);
    if (!latest) { toastUI.clear(); return; }
    const number = latest.items.length;
    const message = make('span', '', t(`Removed ${number} ${number === 1 ? 'item' : 'items'}.`, `已删除 ${number} 个条目。`));
    message.setAttribute('role', 'status');
    const content = document.createDocumentFragment();
    content.append(message, button(t('Undo', '撤销'), undoRemove, { name: 'undo-delete' }));
    toastUI.show(content, { persistent: true });
  }

  function undoRemove() {
    return queue(async () => {
      const entry = undo.pop();
      if (entry) {
        const restored = await db.undoRemove(entry.token, Date.now() - undoMillis);
        storeItems(restored); render();
        if (restored.length) report(t('Items restored.', '已恢复条目。'));
      }
      paintToast();
    });
  }

  async function purge() {
    for (const id of await db.purgeExpired(Date.now() - undoMillis)) if (items.get(id)?.deletedAt) items.delete(id);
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
    const meter = make('p', 'stash-storage-meter', t('Calculating storage…', '正在计算存储用量…'));
    const privateData = make('p', '', t('Use a ZIP backup to move items between browsers. It contains original files, including images with edits.', '可用 ZIP 备份在不同浏览器之间迁移。备份包含原文件，包括已编辑图片的原图。'));
    const clean = make('div', 'stash-editor-tools');
    for (const days of [7, 30]) clean.append(button(t(`Unused for ${days} days`, `${days} 天未使用`), () => {
      modal.close();
      void queue(() => remove(active().map(item => item.id), { usedBefore: Date.now() - days * day }));
    }));
    clean.append(button(t('Largest files', '查看大文件'), () => { sort = 'size'; filter = 'all'; sortMenu.value = sort; shown = pageSize; modal.close(); render(); }));
    clean.append(button(t('Clear non-favorites', '清空非收藏'), async () => {
      modal.close();
      if (await confirmAction(root, button, t, t('Clear non-favorites?', '清空非收藏条目？'), t('This removes every non-favorite item. You have five seconds to undo.', '将删除全部非收藏条目，可以在 5 秒内撤销。'), t('Clear items', '确认清空'))) await queue(() => remove(active().map(item => item.id)));
    }, { danger: true }));
    body.append(meter, privateData, clean);
    const restore = button(t('Restore ZIP', '导入 ZIP'), () => { modal.close(); restoreInput.click(); }, { symbol: 'arrow-up-to-line', name: 'restore-zip' });
    foot.append(restore, button(t('Back up ZIP', '备份 ZIP'), () => { modal.close(); exportZip(); }, { symbol: 'download', primary: true, name: 'backup-zip' }));
    modal.showModal();
    Promise.resolve(navigator.storage?.estimate?.()).then(estimate => {
      const stashBytes = active().reduce((bytes, item) => bytes + item.size, 0);
      meter.textContent = t(`Stash originals: ${formatBytes(stashBytes, lang)}`, `暂存台原件：${formatBytes(stashBytes, lang)}`);
      if (estimate?.usage !== undefined && estimate.quota) meter.append(document.createElement('br'), t(`Site storage: ${formatBytes(estimate.usage, lang)} of ${formatBytes(estimate.quota, lang)}`, `站点存储：已用 ${formatBytes(estimate.usage, lang)}，配额 ${formatBytes(estimate.quota, lang)}`));
    }).catch(() => { meter.textContent = t('The browser did not report a storage estimate.', '当前浏览器无法提供存储估算。'); });
  }

  function showRestore(entries, name) {
    if (restorePending || document.querySelector('.stash-dialog[open]')) {
      report(t('Close the current dialog before restoring a backup.', '请先关闭当前对话框，再恢复备份。'), 'error');
      return;
    }
    restorePending = true;
    const { modal, body, foot } = dialog(root, button, t, t('Restore backup', '恢复备份'), true);
    body.append(make('p', 'stash-file-detail', `${name} · ${t(`${entries.length} items`, `${entries.length} 个条目`)}`),
      make('p', '', t('Merge keeps current items and skips duplicates. Replace clears the current stash and imports this backup.', '增量合并保留现有条目并跳过重复项。覆盖恢复会清空当前暂存台，再导入此备份。')));
    const apply = mode => {
      modal.close();
      return queue(async () => {
        const { added, skipped } = await db.restore(entries, mode);
        if (mode === 'replace') { items.clear(); undo.length = 0; paintToast(); }
        storeItems(added);
        search.value = ''; filter = 'all'; shown = pageSize;
        if (sort === 'size') sort = sortMenu.value = 'created';
        setBatch(false);
        report(t(`Restored ${added.length} items. Skipped ${skipped} duplicates.`, `已恢复 ${added.length} 项，跳过 ${skipped} 个重复项。`));
      });
    };
    foot.append(button(t('Merge backup', '增量合并'), () => apply('merge'), { primary: true }),
      button(t('Replace stash', '覆盖恢复'), async () => {
        modal.close();
        if (await confirmAction(root, button, t, t('Replace all items?', '覆盖全部条目？'), t('This permanently replaces the current stash, including favorites.', '此操作将永久替换目前全部条目，包括收藏。'), t('Replace all items', '确认覆盖'))) await apply('replace');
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
        report(''); showRestore(entries, file.name);
      } catch { report(t('This is not a valid Kannmu Stash backup, or it exceeds the backup limit.', '此文件不是有效的暂存台备份，或超过备份大小上限。'), 'error'); }
    });
  }

  bindFilePicker(fileInput, files => ingest(files.map(file => ({ file }))), { triggers: [filesButton] });
  bindFilePicker(restoreInput, ([file]) => inspectFile(file));
  bindFileDrop(root, files => ingest(files.map(file => ({ file })), 'drop'), { dropEffect: 'copy' });
  const droppable = transfer => ['Files', 'text/plain', 'text/html', 'text/uri-list'].some(type => transfer?.types?.includes(type));
  document.addEventListener('dragover', event => {
    if (!droppable(event.dataTransfer) || (editableTarget(event.target) && !event.dataTransfer.types.includes('Files'))) return;
    event.preventDefault();
  });
  document.addEventListener('drop', event => {
    const data = event.dataTransfer;
    if (!data || event.defaultPrevented || !droppable(data)) return;
    if (data.files.length) { event.preventDefault(); void ingest([...data.files].map(file => ({ file })), 'drop'); return; }
    if (editableTarget(event.target)) return;
    event.preventDefault();
    const input = capturedText(data);
    if (input) void ingest([input], 'drop');
  });
  document.addEventListener('paste', event => {
    if (editableTarget(event.target) || event.defaultPrevented) return;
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
    queryFrame = requestAnimationFrame(render);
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
    } else if (modifier && !editing && !event.altKey && key === 'z' && !event.shiftKey && undo.length) {
      event.preventDefault(); void undoRemove();
    } else if (modifier && !editing && !event.altKey && key === 'c' && !window.getSelection()?.toString()) {
      const selected = event.target.closest?.('.stash-card')?.dataset.id ?? document.querySelector('.stash-card:hover')?.dataset.id ?? (checked.size === 1 ? [...checked][0] : null);
      if (selected && items.has(selected) && items.get(selected).originalType !== 'file') { event.preventDefault(); void copyItem(items.get(selected)); }
    }
  });
  updates?.addEventListener('message', () => queue(async () => {
    const snapshot = await db.all();
    items.clear();
    for (const item of snapshot) items.set(item.id, item);
    if (!activeDetail) render();
  }));
  window.addEventListener('pagehide', () => { void activeDetail?.save(); });

  render();
  void queue(async () => {
    await purge();
    const latest = [...items.values()].filter(item => item.deletedAt > Date.now() - undoMillis).sort((a, b) => b.deletedAt - a.deletedAt)[0];
    if (latest) {
      undo.push({ token: latest.deleteToken, items: [...items.values()].filter(item => item.deleteToken === latest.deleteToken), deletedAt: latest.deletedAt });
      paintToast();
      setTimeout(() => queue(async () => { await purge(); paintToast(); }), Math.max(0, latest.deletedAt + undoMillis - Date.now()) + 10);
    }
  });
  if (document.modelContext) void import('./webmcp.mjs').then(module => module.registerStashTransforms()).catch(() => {});
}
