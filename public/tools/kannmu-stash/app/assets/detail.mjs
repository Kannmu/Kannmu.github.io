import { dialog, make, optionMenu } from './dom.mjs';
import { editorTools, parseTable, tablePayload } from './edit-tools.mjs';
import { downloadName, formatBytes, itemType, noteLimit, originalIsText, sourceText, textLimit, types } from './model.mjs';
import { prepareSVG, renderSVGBlob, setSVGImage, svgRasterLimits } from '../../../shared/svg-render.mjs';

const fields = item => ({ editedText: item.editedText, table: item.table, asText: item.asText, imageState: item.imageState, note: item.note });
const imageExtension = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };
const textFormats = [['txt', 'TXT'], ['md', 'MD'], ['json', 'JSON'], ['csv', 'CSV']];
const graphicFormats = [['png', 'PNG'], ['jpg', 'JPG'], ['svg', 'SVG']];

export function openDetail({ root, item, invoker, t, locale, button, icon, downloadFile, makeCopy, copyGraphic, copySVGImage, report, svgError, imageOptions, readBlob, onSave, onClose, blank }) {
  const { modal, head, heading, body, foot, close } = dialog(root, button, t, t(...types[itemType(item)]), false, requestClose);
  modal.dataset.itemId = item.id;
  const controller = new AbortController();
  const isText = originalIsText(item), isImage = item.originalType === 'image';
  const blob = isText ? null : readBlob(item);
  blob?.catch(() => {});
  if (isImage) modal.dataset.image = '';

  let saved = item, draft = fields(item), persisted = draft, original = false, undo = [], redo = [], groupName = '', groupTime = 0;
  let timer, pending, closing = false, closed = false, invalidEdit = false, imageEditor, tools, activeType, textarea;
  let svgVisual = true, previewSource, releaseSVG, showNote = Boolean(item.note) && !isImage;
  const notice = (text, error = false) => { if (!closed && text) report(text, error ? 'error' : 'neutral'); };
  const asItem = () => ({ ...saved, ...draft });
  const value = () => original ? item.originalText ?? '' : sourceText(asItem());
  const originalType = itemType({ ...item, asText: false, editedText: null });
  const type = () => original ? originalType : itemType(asItem());
  const graphicMode = () => type() === 'svg';
  const table = () => original ? item.originalTable : draft.table ?? (draft.editedText === null ? item.originalTable : null);
  const key = (en, zh, symbol, fn, options) => button(t(en, zh), fn, { symbol, only: true, ...options });
  const group = name => { const node = make('div', 'kt-keybank'); node.setAttribute('role', 'group'); node.setAttribute('aria-label', name); return node; };
  const modes = make('div', 'stash-detail-modes');
  const variants = group(t('Item version', '条目版本'));
  const switchOriginal = choice => {
    imageEditor?.finish(); original = choice; groupName = ''; invalidEdit = false; copyUI.reset(); sync();
  };
  const originalTab = button(t('Original', '原件'), () => switchOriginal(true), { pressed: false });
  const currentTab = button(t('Current', '当前'), () => switchOriginal(false), { pressed: true });
  variants.append(originalTab, currentTab);
  const viewModes = group(t('SVG view', 'SVG 视图'));
  const graphicButton = key('Graphic', '图形', 'image', () => { svgVisual = true; sync(); }, { pressed: true, name: 'svg-graphic' });
  const sourceButton = key('Source', '源码', 'code', () => { svgVisual = false; sync(); textarea.focus({ preventScroll: true }); }, { pressed: false, name: 'svg-source' });
  viewModes.append(graphicButton, sourceButton); modes.append(variants, viewModes);
  head.insertBefore(modes, close);

  const view = make('div', 'stash-detail-view');
  const svgPreview = make('div', 'stash-svg-detail-preview stash-checker'); svgPreview.hidden = true;
  const transformations = make('div', 'stash-transformations');
  const noteLabel = make('label', 'stash-note'); noteLabel.append(icon('note'));
  const note = make('input'); note.type = 'text'; note.maxLength = noteLimit;
  note.setAttribute('aria-label', t('Note', '备注')); note.placeholder = t('Note', '备注');
  noteLabel.append(note);
  const copyUI = makeCopy();
  body.append(view, transformations, noteLabel, copyUI.field);

  async function save() {
    clearTimeout(timer);
    if (pending) return pending;
    if (persisted === draft) return true;
    pending = (async () => {
      try {
        do {
          const next = draft;
          saved = await onSave(saved, next, imageEditor?.thumbnail);
          persisted = next;
        } while (draft !== persisted && !closed);
        discard.hidden = true;
        return true;
      } catch (error) {
        notice(error.message || t('Could not save this item', '无法保存条目'), true);
        discard.hidden = false;
        return false;
      } finally { pending = undefined; }
    })();
    return pending;
  }
  function change(patch, { group = '', keepPanel = false, syncInput = true } = {}) {
    if (closing || !Object.keys(patch).some(key => patch[key] !== draft[key])) return;
    const time = Date.now();
    if (!group || group !== groupName || time - groupTime > 600) {
      undo.push(draft);
      if (undo.length > 80) undo.shift();
    }
    redo = [];
    groupName = group; groupTime = time;
    draft = { ...draft, ...patch };
    clearTimeout(timer); timer = setTimeout(save, 140);
    sync(syncInput, keepPanel);
  }
  function apply(next, data, options = {}) {
    if (new Blob([next]).size > textLimit) {
      invalidEdit ||= options.syncInput === false && options.group === 'typing';
      notice(t('Text exceeds 4 MiB', '文本超过 4 MiB'), true);
      return;
    }
    invalidEdit = false;
    const editedText = next === item.originalText ? null : next;
    const current = table();
    const nextTable = item.originalType !== 'table' ? null : data ?? (editedText === null && current?.headers === item.originalTable?.headers ? null :
      parseTable(next, current?.format ?? item.originalTable?.format ?? 'tsv', current?.headers ?? true));
    if (options.syncInput === false) svgVisual = false;
    change({ editedText, table: nextTable }, options);
  }
  function history(reverse) {
    imageEditor?.finish();
    const from = reverse ? redo : undo, to = reverse ? undo : redo;
    if (!from.length) return;
    to.push(draft); draft = from.pop();
    original = false; groupName = ''; invalidEdit = false;
    sync(); void save();
  }
  const undoButton = key('Undo', '撤销', 'undo', () => history(false));
  const redoButton = key('Redo', '重做', 'redo', () => history(true));
  const reset = key('Restore original', '还原原件', 'refresh-cw', () => {
    imageEditor?.finish(); original = false; invalidEdit = false;
    change({ editedText: null, table: null, asText: false, imageState: null });
    sync();
  });
  const plain = key('Use as plain text', '按普通文本处理', 'paragraph', () => change({ asText: !draft.asText }), { pressed: false });
  const noteKey = key('Note', '备注', 'note', () => {
    showNote = !showNote; sync(false, true);
    if (showNote) note.focus({ preventScroll: false });
  }, { pressed: showNote });
  const discard = button(t('Discard unsaved changes', '放弃未保存修改'), () => { clearTimeout(timer); modal.close(); finalize(); }, { danger: true });
  discard.hidden = true;
  const format = optionMenu(t('Download format', '下载格式'), textFormats, 'txt', sizeControls);
  const scale = optionMenu(t('Image resolution', '导出分辨率'), [[1, '1×'], [2, '2×'], [4, '4×'], ['custom', 'px']], 2, sizeControls);
  const longEdge = Object.assign(make('input', 'stash-svg-edge'), { type: 'number', inputMode: 'numeric', min: 1, max: svgRasterLimits.side, step: 1, value: '1600', placeholder: 'px' });
  longEdge.setAttribute('aria-label', t('Long edge in pixels', '长边像素'));
  const exportOptions = () => scale.value === 'custom' ? { longEdge: longEdge.valueAsNumber } : { scale: Number(scale.value) };
  const copy = (text, control) => copyUI.copy(text, control);
  const copyButton = button(t('Copy', '复制'), event => copy(value(), event.currentTarget), { symbol: 'copy', primary: true, copied: true, name: 'detail-copy' });
  const sourceCopy = key('Copy source', '复制源码', 'code', event => copy(value(), event.currentTarget), { copied: true, name: 'detail-copy-source' });
  const imageCopy = button(t('Copy image', '复制图片'), event => {
    if (isImage) return copyGraphic(() => imageEditor.output({ format: 'image/png' }), event.currentTarget);
    return copySVGImage(value(), event.currentTarget, exportOptions());
  }, { symbol: 'image', primary: true, copied: true, name: 'detail-copy-image' });
  function sizeControls() {
    scale.hidden = !graphicMode() || format.value === 'svg';
    longEdge.hidden = scale.hidden || scale.value !== 'custom';
  }
  async function exportText() {
    const content = value(), data = table(), kind = format.value;
    if (graphicMode()) {
      const safe = kind === 'svg' ? prepareSVG(content).blob() : await renderSVGBlob(content, kind === 'jpg' ? 'image/jpeg' : 'image/png', exportOptions());
      downloadFile(safe, `${downloadName(item.name || 'graphic').replace(/\.svg$/i, '')}.${kind}`);
      return;
    }
    const mime = { txt: 'text/plain', md: 'text/markdown', json: 'application/json', csv: 'text/csv' }[kind];
    const matchingTable = { md: 'markdown', json: 'json', csv: 'csv' }[kind];
    let output = data && matchingTable ? tablePayload(data, matchingTable) : content;
    if (!data && kind === 'json') {
      try { JSON.parse(output); } catch { output = JSON.stringify(output); }
    }
    if (!data && kind === 'csv') output = tablePayload({ rows: content.split(/\r\n?|\n/).map(line => [line]), headers: false }, 'csv');
    downloadFile(new Blob([output], { type: `${mime};charset=utf-8` }), `${downloadName(item.name || item.originalType)}.${kind}`);
  }
  const download = key('Download', '下载', 'download', async () => {
    try {
      if (isText) { await exportText(); return; }
      const result = isImage && !original && imageEditor ? await imageEditor.output() : (!isImage || original || !draft.imageState) ? await blob : null;
      if (!result) throw new Error(t('File unavailable', '文件不可用'));
      const name = downloadName(item.name || item.originalType), ext = imageExtension[result.type];
      downloadFile(result, isImage && !original && ext ? `${name.replace(/\.[^.]+$/, '')}-edited.${ext}` : name);
    } catch (error) {
      if (graphicMode()) svgError(error);
      else notice(t('Could not download the file', '无法下载文件'), true);
    }
  }, { name: 'detail-download' });
  const direct = group(t('Edit history', '编辑记录')), actions = make('div', 'stash-foot-main');
  direct.append(undoButton, redoButton, reset, plain, noteKey);
  actions.append(scale, longEdge, format, download, sourceCopy, copyButton, imageCopy);
  foot.append(direct, discard, actions);

  function setPreview(text, show) {
    if (!show) { releaseSVG?.(); releaseSVG = undefined; previewSource = null; svgPreview.replaceChildren(); return; }
    if (text === previewSource) return;
    releaseSVG?.(); releaseSVG = undefined; previewSource = text;
    const invalid = () => {
      const message = make('span', 'stash-svg-invalid');
      message.append(icon('triangle-alert'), make('span', '', t('Invalid SVG', 'SVG 无法预览')));
      svgPreview.replaceChildren(message);
    };
    try {
      const svg = prepareSVG(text);
      const image = make('img'); image.alt = t('SVG preview', 'SVG 图形预览');
      image.addEventListener('error', () => { if (!closed && svgVisual && previewSource === text) invalid(); }, { once: true });
      releaseSVG = setSVGImage(image, svg.blob());
      svgPreview.replaceChildren(image);
    } catch { invalid(); }
  }
  function sync(syncInput = true, keepPanel = false) {
    const edited = draft.asText || draft.editedText !== null || draft.table !== null || draft.imageState !== null;
    const currentType = type(), svg = graphicMode(), showSVG = svg && svgVisual;
    const title = t(...types[currentType]);
    heading.textContent = title;
    modal.setAttribute('aria-label', title);
    modal.toggleAttribute('data-has-note', showNote);
    noteKey.setAttribute('aria-pressed', String(showNote));
    noteLabel.hidden = !showNote;
    note.readOnly = original;
    if (note.value !== draft.note) note.value = draft.note;
    if (!edited && variants.contains(document.activeElement)) close.focus({ preventScroll: true });
    variants.hidden = !edited;
    originalTab.setAttribute('aria-pressed', String(original));
    currentTab.setAttribute('aria-pressed', String(!original));
    viewModes.hidden = !svg;
    graphicButton.setAttribute('aria-pressed', String(showSVG));
    sourceButton.setAttribute('aria-pressed', String(!showSVG));
    undoButton.disabled = !undo.length; redoButton.disabled = !redo.length;
    reset.hidden = !edited || original;
    plain.hidden = !isText || original || (currentType === 'text' && !draft.asText);
    plain.setAttribute('aria-pressed', String(draft.asText));
    const plainLabel = draft.asText ? t('Use detected type', '恢复识别类型') : t('Use as plain text', '按普通文本处理');
    plain.setAttribute('aria-label', plainLabel); plain.title = plainLabel;
    copyButton.hidden = !isText || svg;
    sourceCopy.hidden = !svg;
    imageCopy.hidden = !isImage && !svg;
    imageCopy.disabled = isImage && !imageEditor;
    download.disabled = isImage && !imageEditor && !original;
    format.hidden = !isText;
    if (format.dataset.kind !== (svg ? 'graphic' : 'text')) {
      format.dataset.kind = svg ? 'graphic' : 'text';
      format.replaceChildren(...(svg ? graphicFormats : textFormats).map(([key, name]) => new Option(name, key)));
    }
    sizeControls();
    svgPreview.hidden = !showSVG;
    setPreview(showSVG ? value() : '', showSVG);
    imageEditor?.setState(draft.imageState, original);
    if (!isText) return;
    textarea.hidden = showSVG;
    textarea.toggleAttribute('data-code', svg || currentType === 'code');
    if (activeType !== currentType) {
      activeType = currentType;
      transformations.replaceChildren();
      tools = svg ? null : editorTools({ type: currentType, container: transformations, t, button, icon, value, originalValue: () => item.originalText, currentTable: table, apply, copy, download: downloadFile, notice });
    }
    if (syncInput && textarea.value !== value()) textarea.value = value();
    textarea.readOnly = original;
    tools?.(original, keepPanel);
  }

  function requestClose() {
    if (closing) return;
    if (invalidEdit) { notice(t('Shorten the text, or undo the last edit', '请缩短文本，或撤销最后一次编辑'), true); return; }
    imageEditor?.finish();
    closing = true;
    save().then(result => {
      if (!result) { closing = false; return; }
      modal.close(); finalize();
    });
  }
  function finalize() {
    if (closed) return;
    closed = true;
    clearTimeout(timer); releaseSVG?.(); controller.abort(); imageEditor?.destroy();
    onClose(invoker, item);
  }
  modal.addEventListener('close', finalize, { once: true });
  modal.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.isComposing) return;
    if (event.key === 'Escape' && imageEditor?.escape()) { event.preventDefault(); return; }
    if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
    const key = event.key.toLowerCase();
    if (key === 'z' || key === 'y') {
      if (event.target === note) return;
      event.preventDefault();
      if (invalidEdit) { invalidEdit = false; textarea.value = value(); return; }
      history(key === 'y' || event.shiftKey);
    } else if (key === 'c' && !event.target.closest('input, textarea, select, [contenteditable=true]') && !window.getSelection()?.toString()) {
      const target = imageCopy.hidden ? copyButton : imageCopy;
      if (!target.hidden && !target.disabled) { event.preventDefault(); target.click(); }
    }
  });
  note.addEventListener('input', () => change({ note: note.value }, { group: 'note', syncInput: false, keepPanel: true }));
  note.addEventListener('blur', () => void save());

  if (isText) {
    textarea = make('textarea', 'stash-editor');
    textarea.spellcheck = false;
    textarea.setAttribute('aria-label', t('Item content', '条目内容'));
    textarea.addEventListener('input', () => apply(textarea.value, undefined, { group: 'typing', syncInput: false }));
    textarea.addEventListener('blur', () => void save());
    view.append(svgPreview, textarea);
  } else if (!isImage) {
    const detail = make('div', 'stash-file-detail');
    detail.append(icon('file'), make('strong', '', item.name), make('span', '', formatBytes(item.size, locale)));
    view.append(detail);
  } else {
    const loading = make('span', 'stash-img-loading'); loading.append(icon('images'));
    loading.setAttribute('role', 'status'); loading.setAttribute('aria-label', t('Opening image', '正在打开图片'));
    view.append(loading);
    Promise.all([blob, import('./image-editor.mjs')]).then(async ([source, editor]) => {
      if (!source) throw new Error('missing-file');
      if (controller.signal.aborted) return;
      loading.remove();
      imageEditor = await editor.mountImageEditor({ container: view, blob: source, state: draft.imageState, original, t, button, signal: controller.signal, imageOptions,
        onChange: imageState => change({ imageState }), onError: message => notice(message?.message ?? String(message), true) });
      if (!controller.signal.aborted) sync();
    }).catch(() => {
      if (controller.signal.aborted) return;
      loading.setAttribute('aria-label', t('Image unavailable', '图片不可用'));
      loading.replaceChildren(icon('triangle-alert'));
      view.append(loading);
      notice(t('Could not open the image', '无法打开图片'), true);
      download.disabled = false;
    });
  }
  sync();
  close.autofocus = true;
  modal.showModal();
  if (blank && textarea) textarea.focus({ preventScroll: true });
  return { modal, save };
}
