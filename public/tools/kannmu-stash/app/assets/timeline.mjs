import { dateSection, itemType, normalizeSearch, searchFields, sourceText, types, urlLines } from './model.mjs';
import { excerpt, highlighted, make } from './dom.mjs';
import { colorFormats, parseColor } from '../../../shared/color-values.mjs';
import { parseHttpUrl } from '../../../shared/url-tools.mjs';
import { sanitizeSVG, setSVGImage } from '../../../shared/svg-render.mjs';

const dragType = 'application/x-kannmu-stash-favorite';

export function timeline({ container, t, locale, button, icon, onOpen, onCopy, onVisit, onFavorite, onDelete, onReorder, onMore, onFold }) {
  const time = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const fullTime = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' });
  const month = new Intl.DateTimeFormat(locale, { year: 'numeric', month: 'long' });
  const dates = { today: t('Today', '今天'), yesterday: t('Yesterday', '昨天'), week: t('This week', '本周'), month: t('This month', '本月') };
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const previews = new Map(), pending = new Map();
  let releaseImages = [], svgFrame = 0, dragging;
  const observer = new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) if (isIntersecting && pending.has(target)) {
      observer.unobserve(target);
      pending.get(target).ready = true;
    }
    if (!svgFrame) svgFrame = requestAnimationFrame(nextGraphic);
  }, { rootMargin: '120px' });

  function nextGraphic() {
    svgFrame = 0;
    for (const [target, job] of pending) {
      if (!target.isConnected) { pending.delete(target); continue; }
      if (!job.ready) continue;
      pending.delete(target);
      let cached = previews.get(job.id);
      if (cached?.text !== job.text) {
        cached = { text: job.text, blob: null };
        try { cached.blob = sanitizeSVG(job.text); } catch { /* Offer the source in detail. */ }
        previews.set(job.id, cached);
        if (previews.size > 48) previews.delete(previews.keys().next().value);
      }
      if (cached.blob) {
        const image = make('img'); image.alt = ''; image.decoding = 'async'; image.draggable = false;
        releaseImages.push(setSVGImage(image, cached.blob));
        target.replaceChildren(image);
      } else target.replaceChildren(icon('code'));
      svgFrame = requestAnimationFrame(nextGraphic);
      break;
    }
  }

  function card(item, terms, view, batch, checked, favorite) {
    const type = itemType(item), text = sourceText(item), node = make('article', 'stash-card');
    node.dataset.id = item.id;
    node.dataset.type = type;
    node.dataset.selected = String(checked.has(item.id));
    const main = make('button', 'stash-card-main');
    main.type = 'button'; main.dataset.action = 'open-item';
    if (batch) main.setAttribute('aria-pressed', node.dataset.selected);
    else main.setAttribute('aria-haspopup', 'dialog');
    const name = item.name || (['image', 'svg'].includes(type) ? '' : text.trimStart().slice(0, 68).replace(/\s+/gu, ' '));
    const when = new Date(item.createdAt);
    main.setAttribute('aria-label', [t(...types[type]), name, fullTime.format(when)].filter(Boolean).join(' — '));
    main.addEventListener('click', event => onOpen(item, main, event.shiftKey));
    const title = make('span', 'stash-card-title');
    title.setAttribute('aria-hidden', 'true');
    title.append(icon(batch ? checked.has(item.id) ? 'check' : 'square' : types[type][2]));
    const preview = make('span', 'stash-card-preview');
    preview.dataset.kind = type;
    const annotate = (target, value, limit) => target.append(highlighted(excerpt(value, terms, limit, view === 'list'), terms));
    if (type === 'image') {
      // A stale or legacy thumbnail must never expose an unredacted original.
      if (item.thumbnail && (!item.imageState || item.thumbnailCurrent)) {
        const image = make('img');
        image.src = item.thumbnail; image.alt = ''; image.loading = 'lazy'; image.decoding = 'async';
        preview.append(image);
      } else preview.append(icon('images'));
    } else if (type === 'svg') {
      preview.classList.add('stash-svg-preview');
      preview.append(icon('image'));
      pending.set(preview, { id: item.id, text }); observer.observe(preview);
    } else if (type === 'file') {
      const extension = item.name.split('.').at(-1);
      if (extension !== item.name) preview.append(make('span', 'stash-file-badge', extension.slice(0, 10)));
      const file = make('span', 'stash-file-name');
      annotate(file, item.name || t('File', '文件'), 170);
      preview.append(file);
    } else if (type === 'table' && !terms.length && (item.table ?? item.originalTable)) {
      const mini = make('span', 'stash-mini-grid');
      const rows = (item.table ?? item.originalTable).rows;
      const columns = Math.min(3, rows[0]?.length || 1);
      mini.style.gridTemplateColumns = `repeat(${columns}, minmax(0, 1fr))`;
      for (const row of rows.slice(0, view === 'list' ? 1 : 4)) for (const cell of row.slice(0, columns)) mini.append(make('span', '', cell));
      preview.append(mini);
    } else {
      if (type === 'color') {
        const color = parseColor(text);
        if (color) { const swatch = make('span', 'stash-swatch'); swatch.style.backgroundColor = colorFormats(color).rgb; preview.append(swatch); }
      }
      const matched = terms.length && searchFields(item).find(value => value !== item.note && terms.some(term => normalizeSearch(value).includes(term)));
      const url = type === 'url' && !terms.length ? parseHttpUrl(urlLines(text)[0] ?? '') : null;
      if (url) {
        preview.append(make('strong', 'stash-file-name', url.host));
        if (url.pathname !== '/' || url.search || url.hash) preview.append(excerpt(`${url.pathname}${url.search}${url.hash}`, terms, 200, false));
      } else if (matched || text) annotate(preview, matched || text, view === 'grid' ? 700 : 170);
      else preview.append(icon('pen-line'));
    }
    const note = make('span', 'stash-preview-note');
    if (item.note) annotate(note, item.note, 120);
    const timestamp = make('time', 'stash-card-time', time.format(when));
    timestamp.dateTime = when.toISOString(); timestamp.title = fullTime.format(when);
    if (type !== 'svg' && type !== 'image' || batch) main.append(title);
    main.append(preview);
    if (item.note || terms.length && item.name && type === 'image') {
      if (!item.note) annotate(note, item.name, 120);
      main.append(note);
    }
    if (view === 'list') main.append(timestamp);
    node.append(main);
    if (batch) return node;

    const controls = make('div', 'stash-card-actions');
    const first = type === 'url' && parseHttpUrl(urlLines(text)[0] ?? '');
    if (first) controls.append(button(t('Open link', '打开链接'), () => {
      window.open(first.href, '_blank', 'noopener,noreferrer'); onVisit(item);
    }, { symbol: 'arrow-up-right', only: true }));
    const copyLabel = type === 'svg' || type === 'image' ? t('Copy image', '复制图片') : t('Copy', '复制');
    controls.append(button(type === 'file' ? t('Download file', '下载文件') : copyLabel, event => onCopy(item, event.currentTarget), {
      symbol: type === 'file' ? 'download' : type === 'svg' || type === 'image' ? 'image' : 'copy', only: true, name: 'copy-item', copied: type !== 'file',
    }));
    if (type === 'svg') controls.append(button(t('Copy source', '复制源码'), event => onCopy(item, event.currentTarget, 'source'), { symbol: 'code', only: true, name: 'copy-source', copied: true }));
    controls.append(
      button(item.favorite ? t('Unfavorite', '取消收藏') : t('Favorite', '收藏'), () => onFavorite(item), { symbol: 'bookmark', only: true, pressed: item.favorite, name: 'favorite-item' }),
      button(t('Delete', '删除'), () => onDelete(item), { symbol: 'trash', only: true, name: 'delete-item' }),
    );
    if (favorite) {
      const moveUp = button(t('Move earlier', '前移收藏'), () => onReorder(item.id, -1), { symbol: 'arrow-up', only: true, name: 'move-favorite' });
      controls.append(moveUp);
      node.draggable = true;
      for (const image of preview.querySelectorAll('img')) image.draggable = false;
      node.addEventListener('dragstart', event => { dragging = item.id; event.dataTransfer.setData(dragType, item.id); event.dataTransfer.effectAllowed = 'move'; node.dataset.dragging = ''; });
      node.addEventListener('dragend', () => { dragging = undefined; delete node.dataset.dragging; clearDrop(); });
      function after(event) {
        const rect = node.getBoundingClientRect();
        return view === 'list' ? event.clientY > rect.top + rect.height / 2 : event.clientX > rect.left + rect.width / 2;
      }
      node.addEventListener('dragover', event => {
        if (dragging === item.id || !event.dataTransfer.types.includes(dragType)) return;
        event.preventDefault(); event.dataTransfer.dropEffect = 'move';
        if (node.dataset.drop !== (after(event) ? 'after' : 'before')) { clearDrop(); node.dataset.drop = after(event) ? 'after' : 'before'; }
      });
      node.addEventListener('dragleave', event => { if (!node.contains(event.relatedTarget)) delete node.dataset.drop; });
      node.addEventListener('drop', event => {
        const from = event.dataTransfer.getData(dragType);
        if (!from) return;
        event.preventDefault(); event.stopPropagation(); clearDrop(); onReorder(from, item.id, after(event));
      });
    }
    node.append(controls);
    return node;
  }
  function clearDrop() { for (const row of container.querySelectorAll('[data-drop]')) delete row.dataset.drop; }

  function paint({ favorites, items, terms, view, sort, batch, checked, folded, shown, total, empty, appearing, largeHeading }) {
    observer.disconnect(); pending.clear(); cancelAnimationFrame(svgFrame); svgFrame = 0;
    for (const release of releaseImages) release();
    releaseImages = [];
    const active = document.activeElement;
    const activeId = active?.closest?.('.stash-card')?.dataset.id;
    const action = active?.dataset?.action;
    const grouped = new Map(), now = new Date(), fragment = document.createDocumentFragment();
    const list = `stash-${view}`;
    const append = (grid, item, favorite) => {
      const node = card(item, terms, view, batch, checked, favorite);
      if (appearing?.has(item.id)) node.classList.add('stash-appearing');
      grid.append(node);
    };
    if (favorites.length) {
      const pinned = make('details', 'stash-favorites'); pinned.open = !folded;
      const toggle = make('summary');
      toggle.append(icon('bookmark'), make('span', 'kt-visually-hidden', t('Favorites', '收藏')), make('span', '', favorites.length), icon('chevron-down'));
      const grid = make('div', list);
      if (!folded) for (const item of favorites.slice(0, shown)) append(grid, item, true);
      pinned.append(toggle, grid);
      toggle.addEventListener('click', event => { event.preventDefault(); onFold(!folded); });
      fragment.append(pinned);
    }
    for (const item of items.slice(0, shown)) {
      const group = sort === 'size' ? 'size' : dateSection(sort === 'recent' ? item.lastUsedAt : item.createdAt, now);
      if (!grouped.has(group)) grouped.set(group, []);
      grouped.get(group).push(item);
    }
    for (const [name, group] of grouped) {
      const [year, m] = name.split('-').map(Number);
      const section = make('section');
      const heading = make('h2', 'stash-date-heading', name === 'size' ? largeHeading : dates[name] || month.format(new Date(year, m - 1, 1)));
      const grid = make('div', list);
      for (const item of group) append(grid, item, false);
      section.append(heading, grid); fragment.append(section);
    }
    if (Math.max(items.length, folded ? 0 : favorites.length) > shown) {
      const pager = make('div', 'stash-pager');
      pager.append(button(t('Show more', '显示更多'), onMore, { symbol: 'chevron-down', only: true, name: 'show-more' }));
      fragment.append(pager);
    }
    if (!total) fragment.append(empty);
    container.replaceChildren(fragment);
    if (activeId) {
      const match = container.querySelector(`[data-id="${CSS.escape(activeId)}"]`);
      (match?.querySelector(`[data-action="${CSS.escape(action ?? '')}"]`) ?? match?.querySelector('.stash-card-main'))?.focus({ preventScroll: true });
    }
  }

  function animateRemoval(ids) {
    if (motion.matches) return;
    for (const id of ids.slice(0, 16)) {
      const node = container.querySelector(`[data-id="${CSS.escape(id)}"]`);
      if (!node) continue;
      const bounds = node.getBoundingClientRect();
      if (bounds.bottom < 0 || bounds.top > innerHeight) continue;
      const sample = node.cloneNode(true);
      sample.removeAttribute('data-id');
      sample.classList.add('stash-departing'); sample.inert = true;
      sample.setAttribute('aria-hidden', 'true');
      Object.assign(sample.style, { left: `${bounds.left}px`, top: `${bounds.top}px`, width: `${bounds.width}px`, height: `${bounds.height}px` });
      container.after(sample);
      sample.animate([{ opacity: .8 }, { opacity: 0, transform: 'scale(.98) translateY(3px)' }], { duration: 150, easing: 'ease-out' }).finished.then(() => sample.remove(), () => sample.remove());
    }
  }
  return { paint, animateRemoval };
}
