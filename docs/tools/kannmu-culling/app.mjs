import { downloadFile } from '../shared/runtime.js';
import { openProcessor, rankPhotos, rankingCSV } from './rank.mjs';
import { registerCulling } from './webmcp.mjs';

const PAGE_SIZE = 30;
const supported = file => /\.(?:jpe?g|jfif|png|webp)$/iu.test(file.name) || /^image\/(?:jpeg|png|webp)$/iu.test(file.type);

function mount(root, copy, lang) {
  const el = key => root.querySelector(`[data-cull-${key}]`);
  const number = new Intl.NumberFormat(lang);
  const scoreNumber = new Intl.NumberFormat(lang, { minimumFractionDigits: 1, maximumFractionDigits: 2 });
  const format = (key, values) => copy[key].replace(/\{(\w+)\}/g, (_, name) => number.format(values[name]));
  const files = el('files'), directory = el('directory');
  const pick = el('pick'), folder = el('folder'), clear = el('clear'), stop = el('stop');
  const status = el('status'), results = el('results'), gallery = el('gallery'), issues = el('issues'), retry = el('retry');
  const progress = el('progress'), progressPanel = el('progress-panel'), count = el('count');
  const pager = el('pagination'), pageLabel = el('page'), prev = el('prev'), next = el('next');
  const dialog = el('preview'), large = dialog.querySelector('img'), previewTitle = dialog.querySelector('h1');
  const previewError = dialog.querySelector('p');
  const lifecycle = new AbortController();
  let entries = [], batch, offset = 0, current, thumbnails, largeURL;
  const thumbnailURLs = new Set();
  const supportsPreview = typeof dialog.showModal === 'function';
  const announce = (text, tone = 'neutral') => { status.textContent = text; status.dataset.tone = tone; };
  const setInactive = (button, inactive) => button.setAttribute('aria-disabled', inactive);

  function releasePreview() {
    large.removeAttribute('src');
    if (largeURL) URL.revokeObjectURL(largeURL);
    largeURL = undefined;
  }
  dialog.addEventListener('close', releasePreview);
  large.addEventListener('error', () => {
    if (!largeURL) return;
    large.hidden = true;
    previewError.hidden = false;
    previewError.textContent = copy.previewError;
  });

  function showPreview(entry) {
    releasePreview();
    previewError.hidden = true;
    previewTitle.textContent = entry.id;
    large.hidden = false;
    largeURL = URL.createObjectURL(entry.blob);
    large.src = largeURL;
    dialog.showModal();
  }

  function releaseThumbnails() {
    thumbnails?.abort();
    thumbnails = undefined;
    for (const url of thumbnailURLs) URL.revokeObjectURL(url);
    thumbnailURLs.clear();
  }

  async function fillThumbnails(items, signal) {
    if (!items.length) return;
    let processor;
    try {
      processor = await openProcessor(signal);
      for (const { image, blob } of items) {
        signal.throwIfAborted();
        let preview;
        try { preview = await processor.run('thumbnail', blob); }
        catch (error) {
          if (signal.aborted) break;
          if (error?.code === 'processor') throw error;
          continue; // The full-size preview remains available.
        }
        signal.throwIfAborted();
        const url = URL.createObjectURL(preview.image);
        thumbnailURLs.add(url);
        image.width = preview.width;
        image.height = preview.height;
        image.src = url;
        image.hidden = false;
      }
    } catch { /* Scores remain available if a thumbnail cannot be rendered. */ }
    finally { processor?.close(); }
  }

  function renderGallery() {
    releaseThumbnails();
    const total = batch?.ranked.length ?? 0;
    const end = Math.min(total, offset + PAGE_SIZE);
    const fragment = document.createDocumentFragment(), work = [];
    for (let i = offset; i < end; i++) {
      const photo = batch.ranked[i];
      const entry = entries[photo.index];
      const item = el('card').content.firstElementChild.cloneNode(true);
      const button = item.querySelector('button'), image = item.querySelector('img');
      const rankText = `#${number.format(i + 1)}`;
      const scoreText = scoreNumber.format(photo.score);
      // A one-based rank, with the original relative path available on focus and in the dialog.
      item.querySelector('.cull-name').textContent = entry.id;
      item.querySelector('.cull-name').title = entry.id;
      item.querySelector('[data-rank]').textContent = rankText;
      item.querySelector('[data-score]').textContent = scoreText;
      item.dataset.score = photo.score.toFixed(2);
      button.setAttribute('aria-label', `${copy.view}: ${entry.id}, ${rankText}, ${scoreText}/100`);
      if (supportsPreview) button.addEventListener('click', () => showPreview(entry));
      else { button.removeAttribute('aria-haspopup'); button.disabled = true; }
      if (i - offset >= 6) image.loading = 'lazy';
      fragment.append(item);
      work.push({ image, blob: entry.blob });
    }
    gallery.start = offset + 1;
    gallery.replaceChildren(fragment);
    pager.hidden = total <= PAGE_SIZE;
    setInactive(prev, offset === 0);
    setInactive(next, end === total);
    pageLabel.textContent = total ? format('page', { start: offset + 1, end, total }) : '';
    thumbnails = new AbortController();
    void fillThumbnails(work, thumbnails.signal);
  }

  function renderIssues() {
    const failures = batch?.issues ?? [];
    issues.hidden = !failures.length;
    issues.open = !batch?.ranked.length && failures.length > 0;
    issues.querySelector('summary').textContent = format('skipped', { total: failures.length });
    const limit = 12;
    issues.querySelector('ul').replaceChildren(...failures.slice(0, limit).map(({ id, reason }) => {
      const item = document.createElement('li');
      item.textContent = `${id} — ${copy[reason]}`;
      return item;
    }));
    const note = el('more-issues');
    note.hidden = failures.length <= limit;
    note.textContent = note.hidden ? '' : format('unlisted', { count: failures.length - limit });
  }

  function refresh() {
    progressPanel.hidden = !current;
    setInactive(pick, !!current);
    setInactive(folder, !!current);
    clear.hidden = !!current || !entries.length;
    results.hidden = !batch || !(batch.ranked.length || batch.issues.length);
    el('csv').hidden = results.hidden;
    renderGallery();
    renderIssues();
  }

  function tick(checked, total) {
    progress.value = checked;
    count.textContent = format('count', { checked, total });
  }

  async function scoreFiles(selected) {
    if (current || !selected.length) return;
    retry.hidden = true;
    const photos = [], others = [];
    for (const blob of selected) {
      (supported(blob) ? photos : others).push({ id: blob.webkitRelativePath || blob.name, blob });
    }
    entries = photos.concat(others);
    const skipped = others.map(({ id }, index) => ({ id, index: photos.length + index, reason: 'unsupported' }));
    batch = undefined;
    offset = 0;
    if (!photos.length) {
      batch = { version: '', ranked: [], issues: skipped };
      refresh();
      announce(copy.empty, 'error');
      return;
    }
    const controller = new AbortController();
    current = controller;
    setInactive(stop, false);
    const total = photos.length;
    progress.max = total;
    progress.removeAttribute('value');
    count.textContent = '';
    refresh();
    announce(copy.loading);
    let checked = 0;
    try {
      const outcome = await rankPhotos(photos, {
        signal: controller.signal,
        onReady: () => { tick(0, total); announce(copy.running); },
        onProgress: done => {
          checked = done;
          // Don't announce on every file or hit the DOM for every very small image.
          if (done === total || done % Math.max(1, Math.ceil(total / 100)) === 0) tick(done, total);
        },
      });
      batch = { ...outcome, version: outcome.version ?? '', issues: outcome.issues.concat(skipped) };
      if (outcome.cancelled) announce(format('cancelled', { checked, total }));
      else if (!batch.ranked.length) announce(copy.nothing, 'error');
      else announce(format('finished', { scored: batch.ranked.length, skipped: batch.issues.length }));
    } catch {
      retry.hidden = false;
      announce(copy.unavailable, 'error');
    } finally {
      const focusStop = document.activeElement === stop;
      current = undefined;
      refresh();
      if (focusStop) pick.focus();
    }
  }

  for (const [button, input] of [[pick, files], [folder, directory]]) {
    button.addEventListener('click', () => { if (!current) input.click(); });
    input.addEventListener('change', () => {
      const selected = Array.from(input.files);
      input.value = '';
      void scoreFiles(selected);
    });
  }
  folder.hidden = !('webkitdirectory' in directory);
  retry.addEventListener('click', () => {
    if (current || retry.hidden) return;
    pick.focus();
    void scoreFiles(entries.map(entry => entry.blob));
  });
  clear.addEventListener('click', () => {
    retry.hidden = true;
    batch = undefined; entries = []; offset = 0;
    refresh();
    announce(copy.clearing);
    pick.focus();
  });
  stop.addEventListener('click', () => {
    if (!current || current.signal.aborted) return;
    setInactive(stop, true);
    current.abort();
  });
  function go(delta) {
    const index = offset + delta;
    if (index >= 0 && index < (batch?.ranked.length ?? 0)) { offset = index; renderGallery(); }
  }
  prev.addEventListener('click', () => go(-PAGE_SIZE));
  next.addEventListener('click', () => go(PAGE_SIZE));
  el('csv').addEventListener('click', () => {
    if (batch) downloadFile(rankingCSV(batch, entries), 'kannmu-culling.csv', 'text/csv;charset=utf-8');
  });

  const drop = el('drop');
  let dragDepth = 0;
  const targetsFiles = event => Array.from(event.dataTransfer?.types ?? []).includes('Files');
  drop.addEventListener('dragenter', event => {
    if (!targetsFiles(event)) return;
    event.preventDefault();
    if (++dragDepth === 1 && !current) drop.dataset.drag = 'active';
  });
  drop.addEventListener('dragover', event => {
    if (!targetsFiles(event)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = current ? 'none' : 'copy';
  });
  drop.addEventListener('dragleave', () => {
    dragDepth = Math.max(0, dragDepth - 1);
    if (!dragDepth) delete drop.dataset.drag;
  });
  drop.addEventListener('drop', event => {
    if (!targetsFiles(event)) return;
    event.preventDefault();
    dragDepth = 0;
    delete drop.dataset.drag;
    if (!current) void scoreFiles(Array.from(event.dataTransfer.files));
  });
  window.addEventListener('pagehide', event => {
    if (event.persisted) return;
    lifecycle.abort();
    current?.abort();
    releaseThumbnails();
    releasePreview();
  });
  registerCulling({ signal: lifecycle.signal });
  root.hidden = false;
}

const root = document.querySelector('[data-cull]');
if (root) mount(root, JSON.parse(document.querySelector('#cull-copy').textContent), document.documentElement.lang);
