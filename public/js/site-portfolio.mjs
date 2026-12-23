const page = document.querySelector('.pf-page[data-media-origin]');
const room = document.querySelector('[data-pf-room]');
const grid = document.querySelector('.pf-grid');
const gallery = document.querySelector('#sp-pf-photography');
const yearSelect = document.querySelector('select[data-pf-year]');
const count = document.querySelector('[data-pf-count]');
const status = document.querySelector('[data-pf-status]');
const dialog = document.getElementById('pf-lightbox');

if (page && grid && gallery && dialog?.showModal) {
  const copyButton = dialog.querySelector('[data-pf-copy]');
  const copyStatus = dialog.querySelector('[data-pf-copy-status]');
  const copyField = dialog.querySelector('[data-pf-copy-field]');
  const strip = dialog.querySelector('[data-pf-filmstrip]');
  const image = dialog.querySelector('#pf-lightbox-image');
  const media = dialog.querySelector('[data-pf-media]');
  const photoStatus = dialog.querySelector('[data-pf-photo-status]');
  const retry = dialog.querySelector('[data-pf-retry]');
  const caption = dialog.querySelector('[data-pf-caption]');
  const idLabel = dialog.querySelector('[data-pf-id-label]');
  const previous = dialog.querySelector('[data-pf-prev]');
  const next = dialog.querySelector('[data-pf-next]');
  const lang = document.documentElement.lang.toLowerCase().startsWith('zh') ? 'zh' : 'en';
  const labels = lang === 'zh' ? {
    failed: '图库暂时无法更新，仍可浏览已收录的照片。', copied: '编号已复制。', manual: '请选择并复制编号。',
    photo: '照片', generic: '摄影作品', loading: '正在加载照片…', preview: '暂时无法加载原图，正在显示预览。', missing: '无法加载这张照片。',
  } : {
    failed: 'The gallery could not refresh. The saved collection is still available.', copied: 'Photo ID copied.', manual: 'Select and copy the photo ID.',
    photo: 'Photo', generic: 'Photograph', loading: 'Loading photo…', preview: 'Showing the preview. The full-size photo could not load.', missing: 'This photo could not load.',
  };
  const version = new URL(import.meta.url).searchParams.get('v') || '';
  const pholo = import(`./pholo-layout.mjs?v=${version}`).catch(() => null);
  const mediaBase = page.dataset.mediaOrigin || document.baseURI;
  const install = dialog.querySelector('[data-pf-install]');
  let exhibition, fetchJson;
  let returnToRoom;
  let installId;
  const loadRoom = room && window.WebGL2RenderingContext && window.DecompressionStream
    ? import('/portfolio/gallery/viewer.mjs').catch(() => null) : null;
  let cancelPhotoLoad;
  let photoRequest = 0;
  let links = [];
  let sequence = [];
  let sequenceIndex = 0;
  let openerId = '';
  let pendingCatalog;
  let copyFeedback;
  let filmstripFrame;
  let filmstripObserver;
  const photoPreloads = new Map();
  const warmedPhotoUrls = new Set();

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
    return link;
  }

  function makePhotoLink(entry, index) {
    const link = setPhotoData(document.createElement('a'), entry, index);
    const thumbUrl = new URL(entry.thumb.path, mediaBase).href;
    const photoImage = Object.assign(document.createElement('img'), {
      alt: entry.alt?.[lang] || labels.generic,
      decoding: 'async',
      width: entry.thumb.width, height: entry.thumb.height,
      loading: 'lazy', src: thumbUrl,
    });
    link.append(photoImage);
    return link;
  }

  function makeTile(link) {
    const number = document.createElement('span');
    number.className = 'pf-tile__number';
    number.setAttribute('aria-hidden', 'true');
    number.textContent = String(Number(link.dataset.pfIndex) + 1);
    link.append(number);
    const tile = document.createElement('li');
    tile.className = 'pf-tile';
    tile.dataset.pfTile = '';
    tile.dataset.year = link.dataset.pfYear;
    const img = link.querySelector('img');
    tile.style.setProperty('--ratio', img.getAttribute('width') / img.getAttribute('height'));
    tile.append(link);
    return tile;
  }

  function photoLinks() {
    return [...grid.querySelectorAll('[data-pf-photo]')];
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
      const tile = link.closest('[data-pf-tile]');
      if (tile) tile.hidden = selected !== 'all' && link.dataset.pfYear !== selected;
    }
    const visible = filteredPhotos();
    count.textContent = visible.length;
    delete grid.dataset.layout;
    layoutGallery(visible);
  }

  // Use one coordinate system per density. Percentages scale continuously between breakpoints.
  const compact = matchMedia('(max-width: 640px)');
  const medium = matchMedia('(max-width: 960px)');
  let layoutRequest;
  for (const query of [compact, medium]) {
    query.addEventListener('change', () => layoutGallery(filteredPhotos()));
  }

  function gallerySpreads(visible) {
    const [canvasWidth, gap, sizes, targetAspect] = compact.matches
      ? [390, 4, [3, 5, 4], 0.85]
      : medium.matches
        ? [800, 6, [3, 5, 4, 3, 6, 5], 1.46]
        : [1200, 8, [3, 5, 7, 3, 6, 5], 1.93];
    const spreads = [];
    for (let start = 0; start < visible.length;) {
      const index = spreads.length;
      let size = sizes[index % sizes.length];
      // PhoLo needs at least two photos. Absorb an orphan into this spread.
      if (visible.length - start === size + 1) size++;
      const group = visible.slice(start, start + size);
      const feature = index % 2 ? group.length - 1 : 0;
      const images = group.map((link, i) => {
        const img = link.querySelector('img');
        const width = Number(img.getAttribute('width'));
        const height = Number(img.getAttribute('height'));
        const weight = i === feature && width > height ? 2.4 : 1;
        return { id: String(start + i), width, height, aspect: width / height, weight };
      });
      const config = {
        canvasWidth, gap, targetAspect, fixedFrame: false, balance: 0.65,
        order: 'rows', iterations: 400, seed: 90117 + index,
      };
      // Alternate large prints with ordered rows. PhoLo solves the exact cuts and gutters.
      if (!compact.matches && images.length === 3 && images.filter(image => image.aspect > 1).length >= 2) {
        const [a, b, c] = images.map(({ id }) => ({ kind: 'leaf', id }));
        const pair = (cut, left, right) => ({ kind: 'branch', cut, left, right });
        const largeRight = images[2].aspect < 1 || (index % 2 === 1 && images[0].aspect > 1);
        config.order = 'manual';
        config.manualTree = largeRight ? pair('H', pair('V', a, b), c) : pair('H', a, pair('V', b, c));
      }
      spreads.push({ images, config });
      start += group.length;
    }
    return spreads;
  }

  async function layoutGallery(visible) {
    layoutRequest?.abort();
    layoutRequest = new AbortController();
    const { signal } = layoutRequest;
    const engine = await pholo;
    if (!engine || signal.aborted || visible.length < 2) return;
    try {
      const results = await engine.layoutSpreads(gallerySpreads(visible), signal);
      if (signal.aborted) return;
      const { canvasWidth, gap } = results[0];
      const height = results.reduce((sum, result) => sum + result.canvasHeight + gap, -gap);
      let offset = 0;
      for (const result of results) {
        for (const rect of result.rects) {
          const tile = visible[rect.id].parentElement;
          tile.style.left = `${100 * rect.x / canvasWidth}%`;
          tile.style.top = `${100 * (offset + rect.y) / height}%`;
          tile.style.setProperty('--width', `${100 * rect.width / canvasWidth}%`);
        }
        offset += result.canvasHeight + gap;
      }
      grid.style.setProperty('--canvas', `${canvasWidth} / ${height}`);
      grid.dataset.layout = 'pholo';
    } catch (error) {
      if (!signal.aborted) {
        delete grid.dataset.layout;
        console.warn('Using the natural-ratio gallery', error);
      }
    }
  }

  function matchesPrefix(catalog) {
    return catalog.length >= links.length && links.every((link, index) => {
      const entry = catalog[index];
      const data = link.dataset;
      const img = link.querySelector('img');
      return data.pfId === entry.id && data.pfYear === String(entry.year ?? '') &&
        link.href === new URL(entry.full.path, mediaBase).href &&
        data.fullWidth === String(entry.full.width) && data.fullHeight === String(entry.full.height) &&
        img.src === new URL(entry.thumb.path, mediaBase).href &&
        img.getAttribute('width') === String(entry.thumb.width) &&
        img.getAttribute('height') === String(entry.thumb.height) &&
        img.alt === (entry.alt?.[lang] || labels.generic);
    });
  }

  function renderCatalog(catalog, appendOnly) {
    // Keep decoded images, selection and focus when the live album only grew.
    if (appendOnly) {
      const added = catalog.slice(links.length).map((entry, i) => makePhotoLink(entry, links.length + i));
      grid.append(...added.map(makeTile));
      links.push(...added);
      refreshYearFilter();
      return;
    }
    const focusedPhoto = document.activeElement?.dataset.pfId;
    grid.replaceChildren(...catalog.map((entry, index) => makeTile(makePhotoLink(entry, index))));
    links = photoLinks();
    refreshYearFilter();
    if (focusedPhoto) restoreFocus(focusedPhoto);
  }

  function filteredPhotos() {
    const selected = yearSelect.value || 'all';
    if (selected === 'all') return links;
    return links.filter(link => link.dataset.pfYear === selected);
  }

  function restoreFocus(id) {
    const link = filteredPhotos().find(link => link.dataset.pfId === id);
    const fallback = yearSelect.closest('[data-pf-filter]').hidden ? links[0] : yearSelect;
    (link ?? fallback)?.focus({ preventScroll: true });
  }

  function renderFilmstrip() {
    filmstripObserver?.disconnect();
    strip.replaceChildren(...sequence.map((link, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.tabIndex = -1;
      button.dataset.pfStripIndex = String(index);
      button.dataset.thumbUrl = link.querySelector('img').src;
      button.setAttribute('aria-label', `${labels.photo} ${Number(link.dataset.pfIndex) + 1}, ${link.dataset.pfId}`);
      return button;
    }));

    if ('IntersectionObserver' in window) {
      filmstripObserver = new IntersectionObserver((observations, observer) => {
        for (const observation of observations) {
          if (!observation.isIntersecting) continue;
          appendFilmstripThumb(observation.target);
          observer.unobserve(observation.target);
        }
      }, { root: strip, rootMargin: '0px 160px' });
      for (const button of strip.children) filmstripObserver.observe(button);
    } else {
      filmstripObserver = undefined;
      scheduleFilmstripThumbs();
    }
  }

  function appendFilmstripThumb(button) {
    if (button.firstElementChild) return;
    const thumb = Object.assign(document.createElement('img'), {
      alt: '',
      decoding: 'async',
      loading: 'lazy',
    });
    thumb.src = button.dataset.thumbUrl;
    button.append(thumb);
  }

  function syncFilmstripThumbs() {
    if (filmstripObserver) return;
    const bounds = strip.getBoundingClientRect();
    const margin = 160;
    for (const button of strip.children) {
      const rect = button.getBoundingClientRect();
      if (rect.right >= bounds.left - margin && rect.left <= bounds.right + margin) {
        appendFilmstripThumb(button);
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

  let preloadTimer;
  function showPhoto(position, direction = 1) {
    const previousKey = strip.children[sequenceIndex];
    previousKey?.removeAttribute('aria-current');
    if (previousKey) previousKey.tabIndex = -1;
    sequenceIndex = (position + sequence.length) % sequence.length;
    const link = sequence[sequenceIndex];
    const absoluteIndex = Number(link.dataset.pfIndex) + 1;
    image.width = Number(link.dataset.fullWidth);
    image.height = Number(link.dataset.fullHeight);
    image.alt = link.querySelector('img').alt;
    loadPhoto(link, { direction });
    caption.textContent = yearSelect.value === 'all' ? `${absoluteIndex} / ${links.length}` : `${sequenceIndex + 1} / ${sequence.length}`;
    idLabel.textContent = link.dataset.pfId;
    idLabel.title = link.dataset.pfId;
    previous.disabled = next.disabled = sequence.length < 2;
    const currentKey = strip.children[sequenceIndex];
    currentKey.setAttribute('aria-current', 'true');
    currentKey.tabIndex = 0;
    currentKey.scrollIntoView({ block: 'nearest', inline: 'center' });
    syncFilmstripThumbs();
    copyFeedback?.reset();
  }

  async function loadPhoto(link, { retrying = false, direction = 1 } = {}) {
    clearTimeout(preloadTimer);
    for (const [url, preload] of photoPreloads) {
      if (url !== link.href) preload.removeAttribute('src');
      photoPreloads.delete(url);
    }
    cancelPhotoLoad?.();
    const request = ++photoRequest;
    const message = (state, label) => {
      media.dataset.photoState = state;
      photoStatus.textContent = label;
      const busy = state === 'loading' && retrying;
      const showRetry = busy || state === 'missing' || state === 'preview';
      if (busy) retry.setAttribute('aria-disabled', 'true');
      else retry.removeAttribute('aria-disabled');
      if (!showRetry && document.activeElement === retry) dialog.querySelector('[autofocus]')?.focus();
      retry.hidden = !showRetry;
    };
    const decode = async url => {
      image.src = url;
      let timer;
      let cancel;
      const abandoned = new Promise((_, reject) => {
        cancel = () => reject(new Error('Preview cancelled'));
        timer = setTimeout(cancel, 8000);
      });
      cancelPhotoLoad = cancel;
      try {
        await Promise.race([image.decode(), abandoned]);
      } finally {
        clearTimeout(timer);
        if (cancelPhotoLoad === cancel) cancelPhotoLoad = undefined;
      }
    };
    message('loading', labels.loading);
    try {
      await decode(link.href);
      if (request !== photoRequest) return;
      message('ready', '');
      warmedPhotoUrls.add(link.href);
      // Rapid scrubbing should never compete with speculative full-resolution downloads.
      preloadTimer = setTimeout(() => {
        if (!document.hidden && dialog.open && request === photoRequest) preloadAdjacentPhoto(direction);
      }, 350);
    } catch {
      if (request !== photoRequest) return;
      const thumb = link.querySelector('img').src;
      if (thumb !== link.href) {
        try {
          await decode(thumb);
          if (request === photoRequest) message('preview', labels.preview);
          return;
        } catch {
          if (request !== photoRequest) return;
        }
      }
      image.removeAttribute('src');
      message('missing', labels.missing);
    }
  }

  function preloadAdjacentPhoto(direction) {
    const network = navigator.connection;
    if (sequence.length < 2 || network?.saveData || /(?:2|3)g$/.test(network?.effectiveType) || navigator.onLine === false) return;
    const url = sequence[(sequenceIndex + direction + sequence.length) % sequence.length].href;
    if (url === image.currentSrc || warmedPhotoUrls.has(url) || photoPreloads.has(url)) return;
    const preload = new Image();
    preload.decoding = 'async';
    preload.fetchPriority = 'low';
    photoPreloads.set(url, preload);
    preload.onload = preload.onerror = event => {
      if (photoPreloads.get(url) !== preload) return;
      photoPreloads.delete(url);
      if (event.type === 'load') warmedPhotoUrls.add(url);
    };
    preload.src = url;
  }

  function movePhoto(direction) {
    if (sequence.length > 1) showPhoto(sequenceIndex + direction, direction);
  }

  image.loading = 'eager';
  image.decoding = 'async';
  image.fetchPriority = 'high';
  yearSelect.addEventListener('change', () => {
    applyFilter();
    const { top, bottom } = yearSelect.getBoundingClientRect();
    if (top < 16 || bottom > innerHeight) gallery.scrollIntoView({ block: 'start', behavior: 'instant' });
  });
  retry.addEventListener('click', () => {
    if (!retry.hasAttribute('aria-disabled')) loadPhoto(sequence[sequenceIndex], { retrying: true });
  });
  page.addEventListener('click', event => {
    const link = event.target.closest('[data-pf-photo]');
    if (!link || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    openViewer(link, filteredPhotos());
  });

  function openViewer(link, list, fromRoom = false) {
    if (!link || dialog.open) return;
    openerId = link.dataset.pfId;
    returnToRoom = fromRoom ? document.activeElement : null;
    sequence = list;
    renderFilmstrip();
    dialog.showModal();
    document.body.classList.add('no-scroll');
    showPhoto(sequence.indexOf(link));
  }

  async function startRoom() {
    if (!room || !links.length) return;
    const fallback = () => {
      room.querySelector('[data-room-status]').textContent = lang === 'zh'
        ? '当前无法打开三维展馆，可在下方图库浏览照片。'
        : 'The 3D exhibition is unavailable. Browse the photos below.';
    };
    try {
      if (!fetchJson) return fallback();
      const viewer = await loadRoom;
      if (!viewer) return fallback();
      exhibition = await viewer.mountExhibition(room, {
        lang, fetchJson,
        photos: links.map(link => {
          const img = link.querySelector('img');
          return {id: link.dataset.pfId, full: link.href, thumb: img.src, alt: img.alt};
        }),
        openPhoto: id => openViewer(links.find(link => link.dataset.pfId === id), links, true),
        slotChanged(code) {
          install.textContent = lang === 'zh' ? '挂到 ' + code : 'Hang in ' + code;
        },
      });
      install.hidden = false;
      room.querySelector('canvas').addEventListener('webglcontextlost', () => {
        delete room.dataset.interactive;
        install.hidden = true;
        fallback();
      }, { once: true });
    } catch {
      fallback();
    }
  }

  install.addEventListener('click', () => {
    if (!exhibition || !sequence[sequenceIndex]) return;
    installId = sequence[sequenceIndex].dataset.pfId;
    dialog.close();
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
    clearTimeout(preloadTimer);
    photoRequest++;
    cancelPhotoLoad?.();
    image.removeAttribute('src');
    for (const preload of photoPreloads.values()) preload.removeAttribute('src');
    photoPreloads.clear();
    warmedPhotoUrls.clear();
    filmstripObserver?.disconnect();
    filmstripObserver = undefined;
    if (filmstripFrame) cancelAnimationFrame(filmstripFrame);
    filmstripFrame = undefined;
    strip.replaceChildren();
    copyFeedback?.reset();
    if (pendingCatalog) {
      renderCatalog(pendingCatalog.catalog, pendingCatalog.appendOnly);
      page.dataset.catalogLoaded = 'true';
      pendingCatalog = undefined;
      startRoom();
    }
    if (installId) {
      exhibition.install(installId);
      installId = undefined;
    } else if (returnToRoom) {
      const target = room.contains(returnToRoom) ? returnToRoom : room.querySelector('canvas');
      target.focus({preventScroll: true});
    } else restoreFocus(openerId);
    returnToRoom = null;
  });

  let pointerStart;
  media.addEventListener('pointerdown', event => {
    if (event.pointerType === 'touch') pointerStart = { x: event.clientX, y: event.clientY };
  });
  media.addEventListener('pointerup', event => {
    if (!pointerStart || event.pointerType !== 'touch') return;
    const deltaX = event.clientX - pointerStart.x;
    const deltaY = event.clientY - pointerStart.y;
    pointerStart = undefined;
    if (Math.abs(deltaX) >= 48 && Math.abs(deltaX) > Math.abs(deltaY) * 1.25) movePhoto(deltaX < 0 ? 1 : -1);
  });
  media.addEventListener('pointercancel', () => { pointerStart = undefined; });

  links = photoLinks();
  refreshYearFilter();

  try {
    const [network, { createCopyFeedback }] = await Promise.all([
      import(`./fetch-json.mjs?v=${version}`),
      import(`./copy-feedback.mjs?v=${version}`),
    ]);
    fetchJson = network.fetchJson;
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
    copyButton.disabled = false;
    const catalogUrl = new URL('/catalog.json', mediaBase);
    const catalog = await fetchJson(catalogUrl, { credentials: 'omit', cache: 'no-cache' });
    if (!validCatalog(catalog)) throw new TypeError('Invalid photo catalog');
    const appendOnly = matchesPrefix(catalog);
    const changed = !appendOnly || catalog.length !== links.length;
    if (changed && dialog.open) pendingCatalog = { catalog, appendOnly };
    else {
      if (changed) renderCatalog(catalog, appendOnly);
      page.dataset.catalogLoaded = 'true';
    }
  } catch {
    status.textContent = labels.failed;
  }
  if (!pendingCatalog) startRoom();
}
