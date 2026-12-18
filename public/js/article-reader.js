/* Shared by the article and plain-page reading layouts. */
(() => {
  'use strict';

  const body = document.getElementById('rd-body');
  const icon = document.getElementById('rd-heading-icon');
  if (!body || !icon) return;

  const zh = document.documentElement.lang === 'zh-CN';
  const isPost = document.body.dataset.spPage === 'post';
  const anchorLabel = zh ? '链接到本节' : 'Link to section';
  const progress = document.querySelector('.rd-prog i');
  const percent = document.getElementById('rd-pct');
  const toc = document.getElementById('rd-toc');
  const list = document.getElementById('rd-toc-list');
  const mobile = document.getElementById('rd-toc-mobile');
  const items = [];
  const entries = document.createDocumentFragment();
  const cjk = /[\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef\u3000-\u303f]/;
  let section = 0;

  body.addEventListener('error', event => showImageFallback(event.target), true);
  for (const image of body.querySelectorAll('img[src]')) {
    if (image.complete && !image.naturalWidth) showImageFallback(image);
  }

  if (isPost) {
    for (const element of body.querySelectorAll('p, li, blockquote, dd')) {
      const text = element.textContent;
      if (text.trim() && !cjk.test(text)) element.lang = 'en';
    }
  }

  body.querySelectorAll('h2, h3').forEach((heading, index) => {
    const label = heading.textContent.trim();
    if (!heading.id) {
      const base = label.toLowerCase().replace(/\s+/g, '-').replace(/[^\w\u4e00-\u9fff-]/g, '') || `section-${index}`;
      let id = base;
      for (let suffix = 2; document.getElementById(id); suffix++) id = `${base}-${suffix}`;
      heading.id = id;
    }
    if (!heading.hasAttribute('tabindex')) heading.tabIndex = -1;
    const href = '#' + encodeURIComponent(heading.id);
    const anchor = document.createElement('a');
    anchor.className = 'rd-anchor';
    anchor.href = href;
    if (progress) anchor.title = anchorLabel;
    anchor.setAttribute('aria-label', anchorLabel);
    anchor.append(icon.content.cloneNode(true));
    heading.append(anchor);

    if (!toc || !list) return;
    const depth = heading.tagName === 'H2' ? 2 : 3;
    if (depth === 2) section++;
    const item = document.createElement('li');
    item.className = `rd-toc__li rd-toc__li--h${depth}`;
    const link = document.createElement('a');
    link.className = 'rd-toc__a';
    link.href = href;
    const number = document.createElement('span');
    number.className = 'rd-toc__no';
    number.setAttribute('aria-hidden', 'true');
    number.textContent = ('0' + section).slice(-2);
    const title = document.createElement('span');
    title.className = 'rd-toc__t';
    title.textContent = label;
    link.append(number, title);
    item.append(link);
    entries.append(item);
    items.push({ heading, links: [link] });
  });

  if (items.length) {
    list.append(entries);
    toc.dataset.empty = '0';
    if (mobile) {
      const mobileList = list.cloneNode(true);
      mobileList.removeAttribute('id');
      items.forEach((item, index) => item.links.push(mobileList.children[index].firstElementChild));
      mobile.append(mobileList);
      mobile.hidden = false;
    }
  }

  if (progress) trackReading(progress, percent, items);
  const comments = document.getElementById('rd-comments-mount');
  if (comments) prepareComments(comments);

  function trackReading(bar, percent, items) {
    const article = document.getElementById('rd-article') || body;
    let pending = false;
    let current = -1;
    let lastProgress;
    let lastPercent;

    // Headings follow document flow. Read live positions so images, disclosure
    // changes and font swaps never leave a stale table of offsets behind.
    function activeHeading(line) {
      let low = 0, high = items.length;
      while (low < high) {
        const middle = (low + high) >>> 1;
        const rect = items[middle].heading.getClientRects()[0];
        if (!rect) {
          // A collapsed section has no box and cannot partition the search.
          for (let i = high - 1; i >= low; i--) {
            if (items[i].heading.getClientRects()[0]?.top <= line) return i;
          }
          break;
        }
        if (rect.top <= line) low = middle + 1;
        else high = middle;
      }
      return low - 1;
    }

    function update() {
      pending = false;
      const { top, height } = article.getBoundingClientRect();
      const viewport = window.innerHeight || 800;
      const span = Math.max(1, height - viewport * 0.9);
      const fraction = Math.min(1, Math.max(0, -top / span));
      const value = fraction.toFixed(4);
      const label = Math.round(fraction * 100) + '%';
      const active = activeHeading(viewport * 0.28);

      if (value !== lastProgress) {
        bar.style.setProperty('--rd-p', value);
        lastProgress = value;
      }
      if (percent && label !== lastPercent) {
        percent.textContent = label;
        lastPercent = label;
      }
      if (active !== current) {
        if (current >= 0) items[current].links.forEach(link => link.removeAttribute('aria-current'));
        if (active >= 0) items[active].links.forEach(link => link.setAttribute('aria-current', 'location'));
        current = active;
      }
    }

    function schedule() {
      if (pending) return;
      pending = true;
      requestAnimationFrame(update);
    }

    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    if ('ResizeObserver' in window) new ResizeObserver(schedule).observe(article);
    else window.addEventListener('load', schedule, { once: true });
    schedule();
  }

  function showImageFallback(image) {
    if (!(image instanceof HTMLImageElement) || image.hidden) return;
    if (image.srcset && !image.closest('picture') && image.currentSrc && image.currentSrc !== image.src) {
      image.removeAttribute('srcset');
      return;
    }
    const src = image.currentSrc || image.getAttribute('src');
    if (!src) return;
    let source;
    try { source = new URL(src, document.baseURI); } catch { return; }
    if (!['https:', 'http:'].includes(source.protocol)) return;
    const parentLink = image.closest('a[href]');
    const fallback = document.createElement(parentLink ? 'span' : 'a');
    fallback.className = 'rd-image-unavailable';
    fallback.textContent = (zh ? '图片无法加载' : 'Image unavailable') + (image.alt.trim() ? ` · ${image.alt}` : '');
    if (!parentLink) fallback.href = source.href;
    image.hidden = true;
    image.after(fallback);
  }

  function prepareComments(mount) {
    const host = document.getElementById('rd-comments');
    const notice = mount.querySelector('.rd-comments__notice');
    if (!host || !notice) return;
    const origin = 'https://giscus.app';
    const root = document.documentElement;
    const adaptTheme = mount.dataset.theme === 'preferred_color_scheme';
    const theme = () => root.dataset.theme === 'dark' ? 'dark' : 'light';
    let timer;
    let started = false;

    function fail() {
      clearTimeout(timer);
      window.removeEventListener('message', ready);
      host.replaceChildren();
      mount.dataset.commentState = 'unavailable';
      notice.textContent = zh ? '暂时无法加载评论。' : 'Comments could not load.';
    }

    function ready(event) {
      if (event.origin !== origin) return;
      const frame = host.querySelector('iframe.giscus-frame');
      if (!frame || event.source !== frame.contentWindow || !(Number(event.data?.giscus?.resizeHeight) > 0)) return;
      window.removeEventListener('message', ready);
      clearTimeout(timer);
      mount.dataset.commentState = 'ready';
      notice.textContent = '';
      if (adaptTheme) {
        const syncTheme = () => frame.contentWindow?.postMessage({ giscus: { setConfig: { theme: theme() } } }, origin);
        new MutationObserver(syncTheme).observe(root, { attributeFilter: ['data-theme'] });
        syncTheme();
      }
    }

    function load() {
      if (started) return;
      started = true;
      mount.dataset.commentState = 'loading';
      notice.textContent = zh ? '正在加载评论…' : 'Loading comments…';
      window.addEventListener('message', ready);
      timer = setTimeout(fail, 10000);
      const script = document.createElement('script');
      script.src = `${origin}/client.js`;
      script.async = true;
      script.fetchPriority = 'low';
      script.crossOrigin = 'anonymous';
      for (const [key, value] of Object.entries(mount.dataset)) {
        if (key !== 'commentState') script.dataset[key] = value;
      }
      if (adaptTheme) script.dataset.theme = theme();
      // Visibility is controlled here, so don't add a second iframe-level lazy gate.
      script.addEventListener('error', fail, { once: true });
      host.append(script);
    }

    if ('IntersectionObserver' in window) {
      const nearby = new IntersectionObserver(([entry]) => {
        if (!entry.isIntersecting) return;
        nearby.disconnect();
        load();
      }, { rootMargin: '200px 0px' });
      nearby.observe(mount);
    } else if (document.readyState === 'complete') {
      load();
    } else {
      window.addEventListener('load', load, { once: true });
    }
  }
})();
