import { codeLanguage, dateSection, formatBytes, itemType, normalizeSearch, searchFields, sourceText, types, urlLines } from './model.mjs';
import { excerpt, highlighted, make } from './dom.mjs';
import { colorFormats, parseColor } from '../../../shared/color-values.mjs';
import { parseHttpUrl } from '../../../shared/url-tools.mjs';
import { svgPreviewBlob } from '../../../shared/svg-render.mjs';

export function timeline({ container, t, locale, button, icon, onOpen, onCopy, onVisit, onFavorite, onDelete, onReorder, onMore, onFold }) {
  const shortTime = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const fullTime = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'medium' });
  const month = new Intl.DateTimeFormat(locale, { year: 'numeric', month: 'long' });
  const dateTitles = { today: t('Today', '今天'), yesterday: t('Yesterday', '昨天'), week: t('This week', '本周'), month: t('This month', '本月') };
  const typeLabel = type => t(...types[type]);
  const dragType = 'application/x-kannmu-stash-favorite';

  function summary(item, text) {
    switch (itemType(item)) {
      case 'image': return `${item.width} × ${item.height}`;
      case 'file': return formatBytes(item.size, locale);
      case 'table': {
        const rows = (item.table ?? item.originalTable)?.rows;
        if (rows?.length) return `${rows.length} × ${rows[0]?.length ?? 0}`;
        break;
      }
      case 'url': return t(`${urlLines(text).length} links`, `${urlLines(text).length} 个链接`);
    }
    return t(`${text.length.toLocaleString(locale)} chars`, `${text.length.toLocaleString(locale)} 字符`);
  }

  function card(item, terms, view, batch, checked, favorite) {
    const type = itemType(item), text = sourceText(item), node = make('article', 'stash-card');
    node.dataset.id = item.id;
    node.dataset.type = type;
    node.dataset.selected = String(checked.has(item.id));
    const main = make('button', 'stash-card-main');
    main.type = 'button';
    if (batch) main.setAttribute('aria-pressed', String(checked.has(item.id)));
    else main.setAttribute('aria-haspopup', 'dialog');
    main.dataset.action = 'open-item';
    main.addEventListener('click', event => onOpen(item, main, event.shiftKey));
    const title = make('span', 'stash-card-title');
    title.append(icon(types[type][2]), typeLabel(type));
    if (type === 'code') title.append(` · ${codeLanguage(text.slice(0, 8000)) || t('Snippet', '片段')}`);
    if (batch) title.prepend(checked.has(item.id) ? '☑ ' : '☐ ');
    const preview = make('span', 'stash-card-preview');
    preview.dataset.kind = type;
    const annotate = (target, value, limit) => target.append(highlighted(excerpt(value, terms, limit), terms));
    if (type === 'image') {
      if (item.thumbnail) {
        const image = make('img');
        image.src = item.thumbnail;
        image.alt = '';
        image.loading = 'lazy';
        image.decoding = 'async';
        preview.append(image);
      } else preview.append(icon('images'));
      if (terms.length) annotate(preview, item.name, 95);
    } else if (type === 'file') {
      const extension = item.name.split('.').at(-1);
      if (view === 'grid' && extension !== item.name) preview.append(make('span', 'stash-file-badge', extension.slice(0, 10)));
      const name = make('span', 'stash-file-name');
      annotate(name, item.name || t('File', '文件'), 170);
      preview.append(name);
    } else if (type === 'table' && !terms.length && view === 'grid' && (item.table ?? item.originalTable)) {
      const mini = make('span', 'stash-mini-grid');
      const rows = (item.table ?? item.originalTable).rows;
      const columns = Math.min(3, rows[0]?.length || 1);
      mini.style.gridTemplateColumns = `repeat(${columns}, minmax(0, 1fr))`;
      for (const row of rows.slice(0, 3)) for (const cell of row.slice(0, columns)) mini.append(make('span', '', cell));
      preview.append(mini);
    } else {
      if (type === 'svg') {
        preview.classList.add('stash-svg-preview');
        void svgPreviewBlob(text).then(blob => {
          if (!preview.isConnected) return;
          const image = make('img');
          const url = URL.createObjectURL(blob);
          image.src = url; image.alt = ''; image.decoding = 'async'; image.loading = 'lazy';
          image.addEventListener('load', () => URL.revokeObjectURL(url), { once: true });
          image.addEventListener('error', () => URL.revokeObjectURL(url), { once: true });
          preview.replaceChildren(image);
        }).catch(() => { preview.textContent = t('Invalid SVG', '无效 SVG'); });
      }
      if (type === 'color' && view === 'grid') {
        const color = parseColor(text);
        if (color) { const swatch = make('span', 'stash-swatch'); swatch.style.backgroundColor = colorFormats(color).rgb; preview.append(swatch); }
      }
      const matched = terms.length && searchFields(item).find(value => value !== item.note && terms.some(term => normalizeSearch(value).includes(term)));
      const url = type === 'url' && !terms.length ? parseHttpUrl(urlLines(text)[0] ?? '') : null;
      if (url) preview.append(make('strong', 'stash-file-name', url.host), excerpt(`${url.pathname}${url.search}${url.hash}`, terms));
      else if (type !== 'svg') annotate(preview, matched || text || t('Blank text', '空白文本'));
    }
    const note = make('span', 'stash-preview-note');
    if (item.note) annotate(note, item.note, 120);
    const meta = make('span', 'stash-card-meta');
    const when = make('time', '', view === 'list' ? fullTime.format(item.createdAt) : shortTime.format(item.createdAt));
    when.dateTime = new Date(item.createdAt).toISOString();
    when.title = fullTime.format(item.createdAt);
    meta.append(make('span', '', summary(item, text)), when);
    main.append(title, preview);
    if (item.note && view === 'grid') main.append(note);
    else if (item.note && terms.length) preview.append(note);
    main.append(meta);
    node.append(main);
    if (!batch) {
      const controls = make('div', 'stash-card-actions');
      const first = type === 'url' && parseHttpUrl(urlLines(text)[0] ?? '');
      if (first) controls.append(button(t('Open link', '打开链接'), () => {
        window.open(first.href, '_blank', 'noopener,noreferrer');
        onVisit(item);
      }, { symbol: 'arrow-up-right', only: true }));
      controls.append(
        button(type === 'file' ? t('Download file', '下载文件') : t('Copy', '复制'), event => onCopy(item, event.currentTarget), { symbol: type === 'file' ? 'download' : 'copy', only: true, name: 'copy-item' }),
        button(item.favorite ? t('Unfavorite', '取消收藏') : t('Favorite', '收藏'), () => onFavorite(item), { symbol: 'bookmark', only: true, pressed: item.favorite, name: 'favorite-item' }),
        button(t('Delete', '删除'), () => onDelete(item), { symbol: 'x', only: true, name: 'delete-item' }),
      );
      if (favorite) {
        const moveUp = button(t('Move earlier', '前移收藏'), () => onReorder(item.id, -1), { symbol: 'arrow-up-to-line', only: true });
        controls.append(moveUp);
        node.draggable = true;
        node.addEventListener('dragstart', event => event.dataTransfer.setData(dragType, item.id));
        node.addEventListener('dragover', event => { if (event.dataTransfer.types.includes(dragType)) event.preventDefault(); });
        node.addEventListener('drop', event => {
          const from = event.dataTransfer.getData(dragType);
          if (!from) return;
          event.preventDefault();
          event.stopPropagation();
          onReorder(from, item.id);
        });
      }
      node.append(controls);
    }
    return node;
  }

  return ({ favorites, items, terms, view, sort, batch, checked, folded, shown, total, empty, largeHeading }) => {
    const active = document.activeElement;
    const activeCard = active?.closest?.('.stash-card');
    const activeId = activeCard?.dataset.id;
    const action = active?.dataset?.action;
    const grouped = new Map(), now = new Date(), fragment = document.createDocumentFragment();
    const list = `stash-${view}`;
    if (favorites.length) {
      const pinned = make('details', 'stash-favorites');
      pinned.open = !folded;
      const toggle = make('summary', '', t(`Favorites (${favorites.length})`, `收藏（${favorites.length}）`));
      const grid = make('div', list);
      if (!folded) for (const item of favorites.slice(0, shown)) grid.append(card(item, terms, view, batch, checked, true));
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
      const heading = make('h2', 'stash-date-heading', name === 'size' ? largeHeading : dateTitles[name] || month.format(new Date(year, m - 1, 1)));
      const grid = make('div', list);
      for (const item of group) grid.append(card(item, terms, view, batch, checked, false));
      section.append(heading, grid);
      fragment.append(section);
    }
    if (Math.max(items.length, folded ? 0 : favorites.length) > shown) {
      const pager = make('div', 'stash-pager');
      pager.append(button(t('Show more', '显示更多'), onMore, { symbol: 'chevron-down', name: 'show-more' }));
      fragment.append(pager);
    }
    if (!total) fragment.append(empty);
    container.replaceChildren(fragment);
    if (activeId) {
      const match = container.querySelector(`[data-id="${CSS.escape(activeId)}"]`);
      (match?.querySelector(`[data-action="${CSS.escape(action ?? '')}"]`) ?? match?.querySelector('.stash-card-main'))?.focus({ preventScroll: true });
    }
  };
}
