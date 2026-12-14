import { sendButtons } from '../shared/local-pipeline.mjs';
import { downloadFile } from '../shared/runtime.js';
import { bindMarqueeSelection } from '../shared/marquee-selection.mjs';
import { bindFileDrop, bindFilePicker } from '../shared/file-intake.mjs';
import { compareScores, openProcessor, rankingCSV, scorePhoto } from './rank.mjs';
import { registerCulling } from './webmcp.mjs';

const PAGE_SIZE = 30;
const ISSUE_LIMIT = 12;
const supported = file => /\.(?:jpe?g|jfif|png|webp)$/iu.test(file.name) || /^image\/(?:jpeg|png|webp)$/iu.test(file.type);

function insertScore(ranked, photo) {
  let start = 0, end = ranked.length;
  while (start < end) {
    const middle = (start + end) >>> 1;
    if (compareScores(photo, ranked[middle]) < 0) end = middle;
    else start = middle + 1;
  }
  ranked.splice(start, 0, photo);
}

function mount(root, copy, lang) {
  const el = key => root.querySelector(`[data-cull-${key}]`);
  const number = new Intl.NumberFormat(lang);
  const scoreNumber = new Intl.NumberFormat(lang, { minimumFractionDigits: 1, maximumFractionDigits: 2 });
  const format = (key, values) => copy[key].replace(/\{(\w+)\}/g, (_, name) => number.format(values[name]));
  const pick = el('pick'), folder = el('folder'), clear = el('clear'), stop = el('stop');
  const retry = el('retry'), retryLabel = el('retry-label'), csv = el('csv');
  const status = el('status'), results = el('results'), heading = el('results-title'), gallery = el('gallery');
  const surface = el('surface'), template = el('card'), issues = el('issues'), remove = el('delete');
  const selectionCount = el('selection-count'), selectionStatus = el('selection-status');
  const progress = el('progress'), progressPanel = el('progress-panel'), count = el('count');
  const pager = el('pagination'), pageLabel = el('page'), prev = el('prev'), next = el('next');
  const dialog = el('preview'), large = dialog.querySelector('img'), previewTitle = dialog.querySelector('h1');
  const previewError = dialog.querySelector('p');
  const lifecycle = new AbortController();
  const pending = new Set(), failures = new Set(), cards = new Map();
  let ranked = [], shown = [], selected = new Set();
  let ordinal = 0, offset = 0, version = '', run, paused, thumbnailJob, preview, frame, dragBase;
  let issuesDirty = true;
  const supportsPreview = typeof dialog.showModal === 'function';
  const announce = (text, tone = 'neutral') => { status.textContent = text; status.dataset.tone = tone; };
  const setInactive = (button, inactive) => button.setAttribute('aria-disabled', inactive);
  const setText = (node, text) => { if (node.textContent !== text) node.textContent = text; };
  const totalPhotos = () => ranked.length + pending.size + failures.size;

  function releasePreview() {
    large.removeAttribute('src');
    if (preview) URL.revokeObjectURL(preview.url);
    preview = undefined;
  }
  dialog.addEventListener('close', () => {
    const trigger = preview?.trigger;
    releasePreview();
    if (trigger && !trigger.isConnected) (totalPhotos() ? heading : pick).focus();
  });
  large.addEventListener('error', () => {
    if (!preview) return;
    large.hidden = true;
    previewError.hidden = false;
    previewError.textContent = copy.previewError;
  });

  function showPreview(photo, trigger) {
    releasePreview();
    previewError.hidden = true;
    previewTitle.textContent = photo.id;
    large.hidden = false;
    preview = { url: URL.createObjectURL(photo.blob), trigger };
    large.src = preview.url;
    dialog.showModal();
  }

  function removeCard(photo, card) {
    cards.delete(photo);
    card.node.remove();
    if (card.url) URL.revokeObjectURL(card.url);
  }

  async function fillThumbnails() {
    const nextCard = () => shown.find(card => !card.attempted && !card.photo.reason);
    if (thumbnailJob || !nextCard()) return;
    const controller = new AbortController(), { signal } = controller;
    thumbnailJob = controller;
    let processor;
    try {
      processor = await openProcessor(signal);
      for (let card; (card = nextCard());) {
        signal.throwIfAborted();
        card.attempted = true;
        let thumb;
        try { thumb = await processor.run('thumbnail', card.photo.blob); }
        catch (error) {
          if (signal.aborted || error?.code === 'processor') break;
          continue;
        }
        if (signal.aborted || cards.get(card.photo) !== card || card.photo.reason) continue;
        card.url = URL.createObjectURL(thumb.image);
        card.image.width = thumb.width;
        card.image.height = thumb.height;
        card.image.src = card.url;
        card.image.hidden = false;
      }
    } catch { /* Scores and full-size previews don't depend on thumbnails. */ }
    finally {
      processor?.close();
      if (thumbnailJob === controller) thumbnailJob = undefined;
    }
  }

  function createCard(photo) {
    const node = template.content.firstElementChild.cloneNode(true);
    const button = node.querySelector('button'), checkbox = node.querySelector('input');
    const name = node.querySelector('.cull-name');
    name.textContent = photo.id;
    name.title = photo.id;
    checkbox.setAttribute('aria-label', `${copy.select}: ${photo.id}`);
    checkbox.addEventListener('change', () => {
      if (checkbox.checked) selected.add(photo);
      else selected.delete(photo);
      syncSelection();
    });
    button.addEventListener('click', () => {
      if (supportsPreview && photo.score !== undefined) showPreview(photo, button);
    });
    const card = { photo, node, button, checkbox, image: node.querySelector('img'),
      rank: node.querySelector('[data-rank]'), score: node.querySelector('[data-score]') };
    cards.set(photo, card);
    return card;
  }

  function updateCard(card, rank, pageIndex) {
    const { photo, node, button, image } = card;
    let label;
    if (photo.score !== undefined) {
      const rankText = `#${number.format(rank)}`, scoreText = scoreNumber.format(photo.score);
      setText(card.rank, rankText);
      setText(card.score, scoreText);
      if (node.dataset.score === undefined) node.dataset.score = photo.score.toFixed(2);
      label = `${copy.view}: ${photo.id}, ${rankText}, ${scoreText}/100`;
    } else {
      const state = photo.reason ? copy[photo.reason] : paused ? copy.paused : copy.queued;
      setText(card.rank, state);
      label = `${photo.id}, ${state}`;
      if (card.url && photo.reason) {
        URL.revokeObjectURL(card.url);
        card.url = undefined;
        image.removeAttribute('src');
        image.hidden = true;
      }
    }
    if (button.getAttribute('aria-label') !== label) button.setAttribute('aria-label', label);
    const canPreview = supportsPreview && photo.score !== undefined;
    if (button.disabled === canPreview) {
      button.disabled = !canPreview;
      if (canPreview) button.setAttribute('aria-haspopup', 'dialog');
      else button.removeAttribute('aria-haspopup');
    }
    const loading = pageIndex >= 6 ? 'lazy' : 'eager';
    if (image.loading !== loading) image.loading = loading;
  }

  let sending = false;
  const transfer = sendButtons('kannmu-culling', selectionCount.parentElement, async (to, send) => {
    if (sending || !selected.size) return;
    if (to === 'livecrop' && selected.size > 64) {
      setText(status, lang === 'zh-CN' ? 'LiveCrop 每批最多 64 张照片。' : 'LiveCrop accepts up to 64 photos per batch.');
      return;
    }
    const photos = [...selected].sort((a, b) => a.index - b.index);
    const order = new Map(ranked.map((photo, i) => [photo, i]));
    photos.sort((a, b) => (order.get(a) ?? Infinity) - (order.get(b) ?? Infinity));
    sending = true;
    syncSelection();
    setText(status, lang === 'zh-CN' ? '正在本机暂存所选照片…' : 'Saving selected photos locally…');
    try { await send(photos.map(photo => photo.blob)); }
    catch { setText(status, lang === 'zh-CN' ? '本地暂存失败，请检查可用空间或减少照片。' : 'Local storage failed. Check free space or select fewer photos.'); }
    finally { sending = false; syncSelection(); }
  });

  function syncSelection() {
    for (const button of transfer) button.disabled = sending || !selected.size;
    for (const { photo, checkbox } of shown) checkbox.checked = selected.has(photo);
    setInactive(remove, !selected.size);
    setText(selectionCount, format('selected', { count: selected.size }));
  }

  function visiblePhotos(end) {
    const photos = ranked.slice(offset, end);
    if (photos.length === end - offset) return photos;
    let index = ranked.length;
    // Walk only as far as the visible page, without allocating a full list every frame.
    for (const group of [pending, failures]) {
      if (index + group.size <= offset) { index += group.size; continue; }
      for (const photo of group) {
        if (index++ >= offset) photos.push(photo);
        if (index >= end) return photos;
      }
    }
    return photos;
  }

  function renderGallery() {
    const total = totalPhotos();
    const active = gallery.contains(document.activeElement) ? document.activeElement : null;
    const activeIndex = shown.findIndex(card => card.node.contains(active));
    offset = Math.min(offset, Math.max(0, Math.ceil(total / PAGE_SIZE) - 1) * PAGE_SIZE);
    const end = Math.min(total, offset + PAGE_SIZE);
    const photos = visiblePhotos(end), visible = new Set(photos);
    for (const [photo, card] of cards) if (!visible.has(photo)) removeCard(photo, card);
    shown = photos.map((photo, i) => {
      const card = cards.get(photo) ?? createCard(photo);
      updateCard(card, offset + i + 1, i);
      return card;
    });
    let before = gallery.firstElementChild;
    for (const { node } of shown) {
      if (node === before) before = node.nextElementSibling;
      else if (node.parentNode === gallery && gallery.moveBefore) gallery.moveBefore(node, before);
      else gallery.insertBefore(node, before);
    }
    gallery.start = offset + 1;
    if (active && document.activeElement !== active) {
      if (active.isConnected) active.focus({ preventScroll: true });
      else (shown[Math.min(activeIndex, shown.length - 1)]?.checkbox ?? pick).focus({ preventScroll: true });
    }
    syncSelection();
    const focusPager = pager.contains(document.activeElement);
    pager.hidden = total <= PAGE_SIZE;
    if (pager.hidden && focusPager) heading.focus();
    setInactive(prev, offset === 0);
    setInactive(next, end === total);
    setText(pageLabel, total ? format('page', { start: offset + 1, end, total }) : '');
    void fillThumbnails();
  }

  function renderIssues() {
    if (!issuesDirty) return;
    issuesDirty = false;
    issues.hidden = !failures.size;
    const list = [];
    for (const { id, reason } of failures) {
      const item = document.createElement('li');
      item.textContent = `${id} — ${copy[reason]}`;
      list.push(item);
      if (list.length >= ISSUE_LIMIT) break;
    }
    setText(issues.querySelector('summary'), format('skipped', { total: failures.size }));
    issues.querySelector('ul').replaceChildren(...list);
    const note = el('more-issues');
    note.hidden = failures.size <= ISSUE_LIMIT;
    setText(note, note.hidden ? '' : format('unlisted', { count: failures.size - ISSUE_LIMIT }));
  }

  function refresh() {
    if (dragBase || lifecycle.signal.aborted) return;
    progressPanel.hidden = !run;
    if (run) {
      progress.max = Math.max(1, run.checked + pending.size);
      if (run.ready) progress.value = run.checked;
      else progress.removeAttribute('value');
      setText(count, run.ready ? format('count', { checked: run.checked, total: progress.max }) : copy.loading);
    }
    retry.hidden = !paused || !pending.size;
    setText(retryLabel, paused === 'error' ? copy.retry : copy.resume);
    clear.hidden = !totalPhotos();
    results.hidden = !totalPhotos();
    setInactive(csv, !(ranked.length || failures.size));
    renderGallery();
    renderIssues();
  }

  function scheduleRefresh() {
    if (frame !== undefined || lifecycle.signal.aborted) return;
    frame = requestAnimationFrame(() => { frame = undefined; refresh(); });
  }

  function summarize() {
    if (ranked.length) announce(format('finished', { scored: ranked.length, skipped: failures.size }));
    else if (failures.size) { issues.open = true; announce(copy.nothing, 'error'); }
    else announce('');
  }

  async function drain() {
    if (run || paused || !pending.size || lifecycle.signal.aborted) return;
    const controller = new AbortController(), { signal } = controller;
    const active = { controller, checked: 0, ready: false };
    run = active;
    setInactive(stop, false);
    announce('');
    refresh();
    let processor;
    try {
      processor = await openProcessor(signal);
      const modelVersion = await processor.run('load');
      signal.throwIfAborted();
      version = modelVersion;
      active.ready = true;
      scheduleRefresh();
      for (const photo of pending) {
        signal.throwIfAborted();
        const outcome = await scorePhoto(processor, photo);
        signal.throwIfAborted();
        if (!pending.delete(photo)) continue;
        active.checked++;
        if (outcome.reason) {
          photo.reason = outcome.reason;
          // Unreadable files only need their name and error from now on.
          photo.blob = undefined;
          failures.add(photo);
          issuesDirty = true;
        } else {
          Object.assign(photo, outcome);
          insertScore(ranked, photo);
        }
        scheduleRefresh();
      }
    } catch {
      if (run === active) {
        paused = signal.aborted ? 'stopped' : 'error';
        if (paused === 'error') announce(copy.unavailable, 'error');
        else announce(format('cancelled', { checked: active.checked, total: active.checked + pending.size }));
      }
    } finally {
      processor?.close();
      if (run === active) {
        const focusStop = document.activeElement === stop;
        run = undefined;
        if (!pending.size) { paused = undefined; summarize(); }
        refresh();
        if (focusStop) (retry.hidden ? pick : retry).focus();
      }
    }
  }

  function addFiles(files) {
    if (!files.length) return;
    for (const blob of files) {
      const photo = { id: blob.webkitRelativePath || blob.name, index: ordinal++ };
      if (supported(blob)) { photo.blob = blob; pending.add(photo); }
      else { photo.reason = 'unsupported'; failures.add(photo); issuesDirty = true; }
    }
    if (run) scheduleRefresh();
    else if (pending.size && !paused) void drain();
    else { if (!paused) summarize(); refresh(); }
  }

  function abortRun() {
    const active = run;
    run = undefined;
    active?.controller.abort();
  }

  const marquee = bindMarqueeSelection(surface, {
    overlay: el('overlay'), items: () => shown.map(card => card.node), signal: lifecycle.signal,
    onStart(event) {
      dragBase = { original: selected, additive: event.ctrlKey || event.metaKey || event.shiftKey };
    },
    onChange(elements) {
      const hits = new Set(elements);
      selected = new Set(dragBase.additive ? dragBase.original : []);
      for (const { node, photo } of shown) if (hits.has(node)) selected.add(photo);
      syncSelection();
    },
    onEnd({ cancelled }) {
      if (cancelled) selected = dragBase.original;
      else surface.focus({ preventScroll: true });
      dragBase = undefined;
      refresh();
    },
  });

  function removeSelection() {
    if (!selected.size) return;
    const removed = selected.size;
    for (const photo of selected) {
      pending.delete(photo);
      if (failures.delete(photo)) issuesDirty = true;
    }
    ranked = ranked.filter(photo => !selected.has(photo));
    selected = new Set();
    if (!pending.size && (run || paused)) {
      const focusStop = document.activeElement === stop;
      abortRun(); paused = undefined;
      summarize();
      if (focusStop) pick.focus();
    } else if (!run && !paused) summarize();
    const focusRemoved = results.contains(document.activeElement) && !totalPhotos();
    refresh();
    if (focusRemoved) pick.focus();
    setText(selectionStatus, format('removed', { count: removed }));
  }

  const directory = el('directory');
  bindFilePicker(el('files'), addFiles, { triggers: [pick], signal: lifecycle.signal });
  bindFilePicker(directory, addFiles, { triggers: [folder], signal: lifecycle.signal });
  folder.hidden = !('webkitdirectory' in directory);
  retry.addEventListener('click', () => {
    if (run || !pending.size) return;
    paused = undefined;
    void drain();
    stop.focus();
  });
  clear.addEventListener('click', () => {
    marquee.cancel();
    abortRun();
    thumbnailJob?.abort(); thumbnailJob = undefined;
    pending.clear(); failures.clear(); selected = new Set(); ranked = [];
    offset = 0; paused = undefined; version = ''; issuesDirty = true;
    issues.open = false;
    refresh();
    announce(copy.clearing);
    pick.focus();
  });
  stop.addEventListener('click', () => {
    if (!run || run.controller.signal.aborted) return;
    setInactive(stop, true);
    run.controller.abort();
  });
  remove.addEventListener('click', removeSelection);
  results.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.isComposing || dragBase || event.key !== 'Delete' || !selected.size) return;
    event.preventDefault();
    removeSelection();
  });
  function go(delta) {
    const index = offset + delta;
    if (index >= 0 && index < totalPhotos()) { offset = index; renderGallery(); }
  }
  prev.addEventListener('click', () => go(-PAGE_SIZE));
  next.addEventListener('click', () => go(PAGE_SIZE));
  csv.addEventListener('click', () => {
    if (ranked.length || failures.size) downloadFile(rankingCSV({ version, ranked, issues: failures }), 'kannmu-culling.csv', 'text/csv;charset=utf-8');
  });

  bindFileDrop(el('drop'), addFiles, { activeValue: 'active', dropEffect: 'copy', signal: lifecycle.signal });
  window.addEventListener('pagehide', event => {
    if (event.persisted) return;
    lifecycle.abort();
    abortRun();
    if (frame !== undefined) cancelAnimationFrame(frame);
    thumbnailJob?.abort();
    for (const [photo, card] of cards) removeCard(photo, card);
    releasePreview();
  });
  registerCulling({ signal: lifecycle.signal });
  root.hidden = false;
}

const root = document.querySelector('[data-cull]');
if (root) mount(root, JSON.parse(document.querySelector('#cull-copy').textContent), document.documentElement.lang);
