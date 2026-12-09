const page = document.querySelector('.pf-page[data-media-origin]');
const feature = document.querySelector('[data-pf-feature]');
const grid = document.querySelector('.pf-grid');
const gallery = document.querySelector('#sp-pf-photography');
const yearSelect = document.querySelector('select[data-pf-year]');
const count = document.querySelector('[data-pf-count]');
const status = document.querySelector('[data-pf-status]');
const dialog = document.getElementById('pf-lightbox');

if (page && feature && grid && gallery && dialog?.showModal) {
  const copyButton = dialog.querySelector('[data-pf-copy]');
  const copyStatus = dialog.querySelector('[data-pf-copy-status]');
  const copyField = dialog.querySelector('[data-pf-copy-field]');
  const strip = dialog.querySelector('[data-pf-filmstrip]');
  const image = dialog.querySelector('#pf-lightbox-image');
  const caption = dialog.querySelector('[data-pf-caption]');
  const idLabel = dialog.querySelector('[data-pf-id-label]');
  const previous = dialog.querySelector('[data-pf-prev]');
  const next = dialog.querySelector('[data-pf-next]');
  const lang = document.documentElement.lang.toLowerCase().startsWith('zh') ? 'zh' : 'en';
  const labels = lang === 'zh'
    ? { failed: '图库暂时无法更新。', copied: '编号已复制。', manual: '请选择并复制编号。', photo: '照片', id: '编号' }
    : { failed: 'The gallery could not refresh.', copied: 'Photo ID copied.', manual: 'Select and copy the photo ID.', photo: 'Photo', id: 'ID' };
  const version = new URL(import.meta.url).searchParams.get('v') || '';
  const mediaBase = page.dataset.mediaOrigin || document.baseURI;
  let entries = [];
  let links = [];
  let sequence = [];
  let sequenceIndex = 0;
  let openerId = '';
  let pendingCatalog;
  let copyFeedback;
  let filmstripFrame;

  const validVariant = variant => variant &&
    typeof variant.path === 'string' && /^\/photos\/[a-f0-9]{64}\.webp$/.test(variant.path) &&
    Number.isInteger(variant.width) && variant.width > 0 && variant.width <= 2400 &&
    Number.isInteger(variant.height) && variant.height > 0 && variant.height <= 2400;

  function validCatalog(value) {
    if (!Array.isArray(value) || value.length < 1 || value.length > 9999) return false;
    const ids = new Set();
    return value.every(entry => {
      if (!entry || typeof entry.id !== 'string' || !/^[a-z0-9][a-z0-9-]{0,80}$/.test(entry.id) ||
          ids.has(entry.id) || !validVariant(entry.full) || !validVariant(entry.thumb)) return false;
      if (entry.year !== undefined && (!Number.isInteger(entry.year) || entry.year < 1800 || entry.year > 2200)) return false;
      if (entry.alt !== undefined && (!entry.alt || typeof entry.alt !== 'object' ||
          ['en', 'zh'].some(key => entry.alt[key] !== undefined && typeof entry.alt[key] !== 'string'))) return false;
      ids.add(entry.id);
      return true;
    });
  }

  function setPhotoData(link, entry, index) {
    link.href = new URL(entry.full.path, mediaBase).href;
    link.dataset.pfPhoto = '';
    link.dataset.pfId = entry.id;
    link.dataset.pfIndex = String(index);
    link.dataset.pfYear = entry.year ? String(entry.year) : '';
    link.dataset.fullWidth = String(entry.full.width);
    link.dataset.fullHeight = String(entry.full.height);
    link.dataset.thumbPath = entry.thumb.path;
    return link;
  }

  function makePhotoLink(entry, index, isFeature) {
    const link = setPhotoData(document.createElement('a'), entry, index);
    const thumbUrl = new URL(entry.thumb.path, mediaBase).href;
    const fullUrl = new URL(entry.full.path, mediaBase).href;
    const photoImage = Object.assign(document.createElement('img'), {
      alt: entry.alt?.[lang] || (lang === 'zh' ? '摄影作品' : 'Photograph'),
      decoding: 'async',
      width: isFeature ? entry.full.width : entry.thumb.width,
      height: isFeature ? entry.full.height : entry.thumb.height,
    });
    if (isFeature) {
      photoImage.src = thumbUrl;
      photoImage.loading = 'eager';
      photoImage.fetchPriority = 'high';
      photoImage.srcset = `${thumbUrl} ${entry.thumb.width}w, ${fullUrl} ${entry.full.width}w`;
      photoImage.sizes = '(max-width: 1400px) 94vw, 1280px';
    } else {
      photoImage.src = thumbUrl;
      photoImage.loading = 'lazy';
    }
    link.append(photoImage);
    if (!isFeature) {
      const number = document.createElement('span');
      number.className = 'pf-tile__number';
      number.setAttribute('aria-hidden', 'true');
      number.textContent = String(index + 1);
      link.append(number);
    }
    return link;
  }

  function photoLinks() {
    return [...page.querySelectorAll('[data-pf-photo]')]
      .sort((a, b) => Number(a.dataset.pfIndex) - Number(b.dataset.pfIndex));
  }

  function refreshYearFilter() {
    const selected = yearSelect.value || 'all';
    const years = [...new Set(links.map(link => link.dataset.pfYear).filter(Boolean))]
      .sort((a, b) => Number(b) - Number(a));
    yearSelect.replaceChildren(new Option(lang === 'zh' ? '全部年份' : 'All years', 'all'));
    for (const year of years) yearSelect.add(new Option(year, year));
    yearSelect.closest('[data-pf-filter]').hidden = years.length === 0;
    yearSelect.value = years.includes(selected) ? selected : 'all';
    applyFilter();
  }

  function applyFilter() {
    const selected = yearSelect.value || 'all';
    for (const link of links) {
      const hidden = selected !== 'all' && link.dataset.pfYear !== selected;
      if (link.closest('[data-pf-feature]')) feature.hidden = hidden;
      else link.closest('[data-pf-tile]').hidden = hidden;
    }
    count.textContent = links.filter(link => selected === 'all' || link.dataset.pfYear === selected).length;
  }

  function renderCatalog(catalog) {
    const preferred = feature.querySelector('[data-pf-photo]')?.dataset.pfId;
    const featuredEntry = catalog.find(entry => entry.id === preferred) || catalog[0];
    const featureIndex = catalog.indexOf(featuredEntry);
    feature.dataset.year = featuredEntry.year || '';
    feature.replaceChildren(makePhotoLink(featuredEntry, featureIndex, true));
    grid.replaceChildren(...catalog.flatMap((entry, index) => {
      if (index === featureIndex) return [];
      const tile = document.createElement('li');
      tile.className = 'pf-tile';
      tile.dataset.pfTile = '';
      tile.dataset.year = entry.year || '';
      tile.append(makePhotoLink(entry, index, false));
      return [tile];
    }));
    entries = catalog;
    links = photoLinks();
    refreshYearFilter();
  }

  function filteredPhotos() {
    const selected = yearSelect.value || 'all';
    return links.filter(link => selected === 'all' || link.dataset.pfYear === selected);
  }

  function renderFilmstrip() {
    strip.replaceChildren(...sequence.map((link, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.pfStripIndex = String(index);
      button.dataset.thumbUrl = new URL(link.dataset.thumbPath, mediaBase).href;
      button.setAttribute('aria-label', `${labels.photo} ${Number(link.dataset.pfIndex) + 1}, ${link.dataset.pfId}`);
      return button;
    }));
  }

  function syncFilmstripThumbs() {
    const bounds = strip.getBoundingClientRect();
    const margin = 160;
    const loadable = new Set([...strip.children].filter(button => {
      const rect = button.getBoundingClientRect();
      return rect.right >= bounds.left - margin && rect.left <= bounds.right + margin;
    }));
    for (const button of strip.children) {
      const image = button.querySelector('img');
      if (loadable.has(button) && !image) {
        const thumb = document.createElement('img');
        thumb.src = button.dataset.thumbUrl;
        thumb.alt = '';
        thumb.decoding = 'async';
        button.append(thumb);
      } else if (!loadable.has(button) && image) {
        image.remove();
      }
    }
  }

  function scheduleFilmstripThumbs() {
    if (filmstripFrame) return;
    filmstripFrame = requestAnimationFrame(() => {
      filmstripFrame = undefined;
      syncFilmstripThumbs();
    });
  }

  function showPhoto(position) {
    sequenceIndex = (position + sequence.length) % sequence.length;
    const link = sequence[sequenceIndex];
    const absoluteIndex = Number(link.dataset.pfIndex) + 1;
    image.width = Number(link.dataset.fullWidth);
    image.height = Number(link.dataset.fullHeight);
    image.alt = link.querySelector('img').alt;
    image.src = link.href;
    caption.textContent = `${absoluteIndex} / ${entries.length}`;
    idLabel.textContent = link.dataset.pfId;
    idLabel.title = link.dataset.pfId;
    previous.disabled = next.disabled = sequence.length < 2;
    for (const [index, item] of [...strip.children].entries()) {
      if (index === sequenceIndex) {
        item.setAttribute('aria-current', 'true');
        item.tabIndex = 0;
      } else {
        item.removeAttribute('aria-current');
        item.tabIndex = -1;
      }
    }
    strip.children[sequenceIndex]?.scrollIntoView({ block: 'nearest', inline: 'center' });
    syncFilmstripThumbs();
    copyFeedback?.reset();
  }

  function movePhoto(direction) {
    if (sequence.length > 1) showPhoto(sequenceIndex + direction);
  }

  yearSelect.addEventListener('change', applyFilter);
  page.addEventListener('click', event => {
    const link = event.target.closest('[data-pf-photo]');
    if (!link || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    openerId = link.dataset.pfId;
    sequence = filteredPhotos();
    renderFilmstrip();
    dialog.showModal();
    document.body.classList.add('no-scroll');
    showPhoto(sequence.indexOf(link));
  });
  previous.addEventListener('click', () => movePhoto(-1));
  next.addEventListener('click', () => movePhoto(1));
  strip.addEventListener('click', event => {
    const button = event.target.closest('[data-pf-strip-index]');
    if (button) showPhoto(Number(button.dataset.pfStripIndex));
  });
  strip.addEventListener('scroll', scheduleFilmstripThumbs, { passive: true });
  dialog.addEventListener('keydown', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey ||
        event.target.matches('input, textarea, select, [contenteditable="true"]')) return;
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    movePhoto(event.key === 'ArrowLeft' ? -1 : 1);
    if (event.target.closest('[data-pf-strip-index]')) strip.children[sequenceIndex]?.focus();
  });
  dialog.addEventListener('close', () => {
    document.body.classList.remove('no-scroll');
    image.removeAttribute('src');
    copyFeedback?.reset();
    if (pendingCatalog) {
      renderCatalog(pendingCatalog);
      page.dataset.catalogLoaded = 'true';
      pendingCatalog = undefined;
    }
    photoLinks().find(link => link.dataset.pfId === openerId)?.focus({ preventScroll: true });
  });

  let pointerStart;
  image.addEventListener('pointerdown', event => {
    if (event.pointerType === 'touch') pointerStart = { x: event.clientX, y: event.clientY };
  });
  image.addEventListener('pointerup', event => {
    if (!pointerStart || event.pointerType !== 'touch') return;
    const deltaX = event.clientX - pointerStart.x;
    const deltaY = event.clientY - pointerStart.y;
    pointerStart = undefined;
    if (Math.abs(deltaX) >= 48 && Math.abs(deltaX) > Math.abs(deltaY) * 1.25) movePhoto(deltaX < 0 ? 1 : -1);
  });
  image.addEventListener('pointercancel', () => { pointerStart = undefined; });

  links = photoLinks();
  entries = links.map(link => ({ id: link.dataset.pfId }));
  refreshYearFilter();

  try {
    const [{ fetchJson }, { createCopyFeedback }] = await Promise.all([
      import(`./fetch-json.mjs?v=${version}`),
      import(`../tools/shared/copy-feedback.mjs?v=${version}`),
    ]);
    copyFeedback = createCopyFeedback({
      status: copyStatus,
      field: copyField,
      copied: labels.copied,
      manual: labels.manual,
      clearAfter: 2200,
    });
    copyButton.addEventListener('click', () => {
      const current = sequence[sequenceIndex];
      if (current) copyFeedback.copy(current.dataset.pfId, { button: copyButton });
    });
    const catalogUrl = new URL('/catalog.json', mediaBase);
    const catalog = await fetchJson(catalogUrl, { credentials: 'omit', cache: 'no-store' });
    if (!validCatalog(catalog)) throw new TypeError('Invalid photo catalog');
    if (dialog.open) pendingCatalog = catalog;
    else {
      renderCatalog(catalog);
      page.dataset.catalogLoaded = 'true';
    }
  } catch {
    status.textContent = labels.failed;
  }
}
