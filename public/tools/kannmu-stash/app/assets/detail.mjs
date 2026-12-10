import { dialog, make, optionMenu } from './dom.mjs';
import { editorTools, parseTable, tablePayload } from './edit-tools.mjs';
import { downloadName, formatBytes, itemType, noteLimit, originalIsText, sourceText, textLimit, types } from './model.mjs';

const fields = item => ({ editedText: item.editedText, table: item.table, asText: item.asText, imageState: item.imageState, note: item.note });
const imageExtension = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };

export function openDetail({ root, item, invoker, t, locale, button, icon, downloadFile, makeCopy, copyImage, copySVGImage, readBlob, onSave, onClose, blank }) {
  const { modal, head, heading, body, foot, close } = dialog(root, button, t, t(...types[itemType(item)]), false, requestClose);
  modal.dataset.itemId = item.id;
  const controller = new AbortController();
  const variants = make('div', 'stash-segmented');
  const switchOriginal = choice => { original = choice; groupName = ''; invalidEdit = false; feedback.reset(); sync(true); };
  const originalTab = button(t('Original', '原件'), () => switchOriginal(true));
  const currentTab = button(t('Current', '修改态'), () => switchOriginal(false));
  variants.append(originalTab, currentTab);
  head.insertBefore(variants, close);

  const view = make('div', 'stash-detail-view');
  const transformations = make('div');
  const noteLabel = make('label', 'kt-label stash-note', t('Note', '备注'));
  const note = make('input'); note.type = 'text'; note.maxLength = noteLimit;
  noteLabel.append(note);
  const status = make('p', 'kt-status stash-detail-status'); status.setAttribute('role', 'status');
  const { feedback, field: manual } = makeCopy(status);
  body.append(view, transformations, noteLabel, status, manual);

  let saved = item, draft = fields(item), original = false, undo = [], redo = [], groupName = '', groupTime = 0;
  let timer, pending = Promise.resolve(), dirty = false, closing = false, closed = false, invalidEdit = false, imageEditor, tools, activeType, textarea;
  let svgVisual = true, svgPreview, svgGraphicButton, svgSourceButton;
  const isText = originalIsText(item), isImage = item.originalType === 'image', isSVG = item.originalType === 'svg';
  const blob = isText ? null : readBlob(item);
  blob?.catch(() => {});
  const notice = (text, error = false) => { status.textContent = text; status.dataset.tone = error ? 'error' : 'neutral'; };
  const asItem = () => ({ ...saved, ...draft });
  const value = () => original ? item.originalText ?? '' : sourceText(asItem());
  const table = () => original ? item.originalTable : draft.table ?? (draft.editedText === null ? item.originalTable : null);
  const label = (en, zh) => t(en, zh);

  async function save() {
    clearTimeout(timer);
    if (!dirty) return pending;
    dirty = false;
    const next = draft;
    pending = pending.then(async () => {
      try { saved = await onSave(saved, next); discard.hidden = true; return true; }
      catch (error) {
        dirty = true;
        notice(error.message, true);
        discard.hidden = false;
        return false;
      }
    });
    return pending;
  }

  const synchronizeHistory = () => { undoButton.disabled = !undo.length; redoButton.disabled = !redo.length; };
  function change(patch, { group = '', keepPanel = false, syncInput = true } = {}) {
    if (closing || !Object.keys(patch).some(key => patch[key] !== draft[key])) return;
    const time = Date.now();
    if (!group || group !== groupName || time - groupTime > 600) {
      undo.push(draft);
      if (undo.length > 80) undo.shift();
    }
    redo = [];
    groupName = group;
    groupTime = time;
    draft = { ...draft, ...patch };
    dirty = true;
    clearTimeout(timer);
    timer = setTimeout(save, 110);
    sync(syncInput, keepPanel);
  }

  function apply(next, data, options = {}) {
    if (new Blob([next]).size > textLimit) {
      invalidEdit ||= options.syncInput === false && options.group === 'typing';
      notice(t('Text exceeds the 4 MiB limit.', '文本超过 4 MiB 上限。'), true);
      return;
    }
    invalidEdit = false;
    notice('');
    const editedText = next === item.originalText ? null : next;
    const current = table();
    const nextTable = item.originalType !== 'table' ? null : data ?? (editedText === null && current?.headers === item.originalTable?.headers ? null :
      parseTable(next, current?.format ?? item.originalTable?.format ?? 'tsv', current?.headers ?? true));
    change({ editedText, table: nextTable }, options);
  }

  function history(reverse) {
    const from = reverse ? redo : undo, to = reverse ? undo : redo;
    if (!from.length) return;
    to.push(draft);
    draft = from.pop();
    original = false;
    groupName = '';
    invalidEdit = false;
    dirty = true;
    sync(true);
    void save();
  }

  const undoButton = button(label('Undo', '撤销'), () => history(false), { symbol: 'arrow-left' });
  const redoButton = button(label('Redo', '重做'), () => history(true), { symbol: 'refresh-cw' });
  const reset = button(label('Restore original', '还原原件'), () => {
    original = false;
    invalidEdit = false;
    change({ editedText: null, table: null, asText: false, imageState: null });
    sync(true);
  });
  const plain = button(label('Use as plain text', '按普通文本处理'), () => change({ asText: !draft.asText }));
  const discard = button(label('Discard unsaved changes', '放弃未保存修改'), () => {
    dirty = false;
    clearTimeout(timer);
    modal.close();
    finalize();
  }, { danger: true });
  discard.hidden = true;
  const format = optionMenu(label('Download format', '下载格式'), isSVG ? [['svg', 'SVG'], ['png', 'PNG'], ['jpg', 'JPG']] : [['txt', '.txt'], ['md', '.md'], ['json', '.json'], ['csv', '.csv']], isSVG ? 'svg' : 'txt', () => {});
  const copy = (text, control) => feedback.copy(text, { button: control });
  const copyButton = button(isImage ? label('Copy image', '复制成品图') : label('Copy', '复制'), event => {
    if (isImage) return copyImage(blob, original ? null : draft.imageState, notice);
    return copy(value(), event.currentTarget);
  }, { symbol: 'copy', primary: isImage || isText });
  const copyGraphicButton = isSVG ? button(label('Copy PNG image', '复制 PNG 图片'), () => copySVGImage(value(), notice), { symbol: 'image' }) : null;
  copyButton.hidden = !isText && !isImage;

  async function exportText() {
    const content = value(), data = table();
    if (isSVG) {
      const { svgPreviewBlob, renderSVGBlob } = await import('../../../shared/svg-render.mjs');
      const formatKey = format.value;
      const result = formatKey === 'svg' ? await svgPreviewBlob(content) : await renderSVGBlob(content, formatKey === 'jpg' ? 'image/jpeg' : 'image/png', 2);
      downloadFile(result, `${downloadName(item.name || 'graphic').replace(/\.svg$/i, '')}.${formatKey}`);
      return;
    }
    const mime = { txt: 'text/plain', md: 'text/markdown', json: 'application/json', csv: 'text/csv' }[format.value];
    const matchingTable = { md: 'markdown', json: 'json', csv: 'csv' }[format.value];
    let output = data && matchingTable ? tablePayload(data, matchingTable) : content;
    if (!data && format.value === 'json') {
      try { JSON.parse(output); } catch { output = JSON.stringify(output); }
    }
    if (!data && format.value === 'csv') output = tablePayload({ rows: content.split(/\r\n?|\n/).map(line => [line]), headers: false }, 'csv');
    downloadFile(new Blob([output], { type: `${mime};charset=utf-8` }), `${downloadName(item.name || item.originalType)}.${format.value}`);
  }

  const download = button(isImage ? label('Download image', '下载图片') : label('Download', '下载'), async () => {
    try {
      if (isText) { await exportText(); return; }
      const raw = await blob;
      if (!raw) throw new Error(label('The original file is unavailable.', '原文件不可用。'));
      const result = isImage && !original ? await imageEditor?.output() : raw;
      if (!result) return;
      const name = downloadName(item.name || item.originalType);
      const ext = imageExtension[result.type];
      downloadFile(result, isImage && !original && ext ? `${name.replace(/\.[^.]+$/, '')}-edited.${ext}` : name);
    } catch (error) { notice(error.message, true); }
  }, { symbol: 'download' });
  const direct = make('div', 'stash-foot-main'), actions = make('div', 'stash-foot-main');
  direct.append(undoButton, redoButton, reset, plain, discard);
  actions.append(copyButton);
  if (copyGraphicButton) actions.append(copyGraphicButton);
  actions.append(format, download);
  format.hidden = !isText;
  foot.append(direct, actions);

  function sync(syncInput, keepPanel = false) {
    originalTab.setAttribute('aria-pressed', String(original));
    currentTab.setAttribute('aria-pressed', String(!original));
    synchronizeHistory();
    reset.disabled = !draft.asText && draft.editedText === null && draft.table === null && draft.imageState === null;
    if (note.value !== draft.note) note.value = draft.note;
    const type = original ? item.originalType : itemType(asItem());
    heading.textContent = t(...types[type]);
    modal.setAttribute('aria-label', heading.textContent);
    plain.hidden = !isText || item.originalType === 'text' || original;
    const showSvgGraphic = item.originalType === 'svg' && svgVisual;
    if (svgPreview) {
      svgPreview.hidden = !showSvgGraphic;
      textarea.hidden = showSvgGraphic;
      svgGraphicButton.setAttribute('aria-pressed', String(svgVisual));
      svgSourceButton.setAttribute('aria-pressed', String(!svgVisual));
      if (showSvgGraphic) void import('../../../shared/svg-render.mjs').then(async module => {
        const blob = await module.svgPreviewBlob(value());
        if (closed || !svgVisual || !svgPreview.isConnected) return;
        const image = make('img', 'stash-svg-detail-image');
        const url = URL.createObjectURL(blob);
        image.alt = label('SVG preview', 'SVG 图形预览');
        image.src = url;
        image.addEventListener('load', () => URL.revokeObjectURL(url), { once: true });
        image.addEventListener('error', () => URL.revokeObjectURL(url), { once: true });
        svgPreview.replaceChildren(image);
      }).catch(() => { if (svgPreview) svgPreview.textContent = label('Invalid SVG source', 'SVG 源码无效'); });
    }
    plain.textContent = draft.asText ? label('Use detected type', '恢复识别类型') : label('Use as plain text', '按普通文本处理');
    if (isImage) imageEditor?.setState(draft.imageState, original);
    if (!isText) return;
    if (activeType !== type) {
      activeType = type;
      transformations.replaceChildren();
      tools = editorTools({ type, container: transformations, t, button, value, originalValue: () => item.originalText, currentTable: table, apply, copy, download: downloadFile, notice });
    }
    if (syncInput && textarea.value !== value()) textarea.value = value();
    textarea.readOnly = original;
    tools(original, keepPanel);
  }

  function requestClose() {
    if (closing) return;
    if (invalidEdit) { notice(t('Shorten the text before closing, or undo the last edit.', '请缩短文本后关闭，或撤销最后一次编辑。'), true); return; }
    closing = true;
    save().then(result => {
      if (result === false) { closing = false; return; }
      modal.close();
      finalize();
    });
  }

  function finalize() {
    if (closed) return;
    closed = true;
    controller.abort();
    imageEditor?.destroy();
    onClose(invoker, item);
  }
  modal.addEventListener('close', finalize, { once: true });
  modal.addEventListener('keydown', event => {
    if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
    const key = event.key.toLowerCase();
    if (key === 'z' || key === 'y') {
      event.preventDefault();
      if (invalidEdit) { invalidEdit = false; textarea.value = value(); notice(''); return; }
      history(key === 'y' || event.shiftKey);
    } else if (key === 'c' && !event.target.closest('input, textarea, select, [contenteditable=true]') && !window.getSelection()?.toString() && !copyButton.hidden) {
      event.preventDefault();
      copyButton.click();
    }
  });
  note.addEventListener('input', () => change({ note: note.value }, { group: 'note', syncInput: false, keepPanel: true }));
  note.addEventListener('blur', () => void save());

  if (isText) {
    textarea = make('textarea', 'stash-editor');
    textarea.spellcheck = false;
    textarea.setAttribute('aria-label', label('Item content', '条目内容'));
    textarea.addEventListener('input', () => apply(textarea.value, undefined, { group: 'typing', syncInput: false }));
    textarea.addEventListener('blur', () => void save());
    if (item.originalType === 'svg') {
      const controls = make('div', 'stash-svg-controls');
      svgGraphicButton = button(label('Graphic', '图形'), () => { svgVisual = true; sync(true); }, { symbol: 'image', pressed: true });
      svgSourceButton = button(label('Source', '源码'), () => { svgVisual = false; sync(true); textarea.focus(); }, { symbol: 'code', pressed: false });
      controls.append(svgGraphicButton, svgSourceButton);
      svgPreview = make('div', 'stash-svg-detail-preview');
      view.append(controls, svgPreview);
    }
    view.append(textarea);
  } else if (!isImage) {
    const detail = make('div', 'stash-file-detail');
    const list = make('dl');
    for (const [name, value] of [[label('File name', '文件名'), item.name], [label('Media type', '媒体类型'), item.mimeType || '—'], [label('Size', '大小'), formatBytes(item.size, locale)]]) list.append(make('dt', '', name), make('dd', '', value));
    detail.append(list);
    view.append(detail);
  } else {
    const loading = make('p', '', label('Opening image…', '正在打开图片…'));
    view.append(loading);
    const ready = Promise.all([blob, import('./image-editor.mjs')]);
    ready.then(async ([source, editor]) => {
      if (!source) throw new Error(label('The original image is unavailable.', '原图不可用。'));
      if (controller.signal.aborted) return;
      loading.remove();
      imageEditor = await editor.mountImageEditor({ container: view, blob: source, state: draft.imageState, original, t, button, icon, signal: controller.signal,
        onChange: imageState => change({ imageState }), onError: message => notice(message?.message ?? String(message), true) });
      if (!controller.signal.aborted) sync(true);
    }).catch(error => { loading.remove(); if (!controller.signal.aborted) notice(error.message, true); });
  }
  sync(true);
  modal.showModal();
  if (blank && textarea) textarea.focus();
  else originalTab.focus();
  return { modal, save };
}
