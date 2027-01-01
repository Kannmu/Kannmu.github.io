const marker = 'data-article-experience-frame';
const deny = [
  'autoplay', 'camera', 'microphone', 'display-capture', 'fullscreen', 'geolocation',
  'serial', 'usb', 'hid', 'bluetooth', 'payment', 'accelerometer', 'gyroscope', 'magnetometer',
].map(feature => `${feature} 'none'`).join('; ');

export function mountArticleExperiences() {
  if (window !== window.top) return;
  for (const host of document.querySelectorAll('.article-experience[data-experience-profile]')) {
    const toggle = host.querySelector('[data-experience-toggle]');
    const link = host.querySelector('[data-experience-link]');
    const slot = host.querySelector('.article-experience__slot');
    const status = host.querySelector('[data-experience-status]');
    const target = new URL(slot.dataset.src, location.href);
    if (target.origin !== location.origin || target.pathname !== new URL(link.href).pathname || target.searchParams.get('article-embed') !== '1') continue;
    const openText = toggle.textContent;
    const flow = host.dataset.experienceProfile === 'flow';
    let frame, watcher, raf, timer;

    function updateStatus(text = '') {
      status.hidden = !text;
      status.textContent = text;
    }

    function close(text) {
      clearTimeout(timer);
      cancelAnimationFrame(raf);
      watcher?.disconnect();
      frame?.remove();
      frame = undefined;
      slot.hidden = true;
      toggle.textContent = openText;
      toggle.setAttribute('aria-expanded', 'false');
      updateStatus(text);
    }

    toggle.addEventListener('click', () => {
      if (frame) { close(); return; }
      const current = frame = document.createElement('iframe');
      current.className = 'article-experience__frame';
      current.setAttribute(marker, '');
      // A same-origin trusted application, not an isolation boundary for untrusted code.
      // No top navigation, pointer lock, or powerful feature delegation.
      // Keep native form submission events for the enrolled apps’ JS handlers.
      current.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms allow-downloads allow-popups allow-popups-to-escape-sandbox');
      current.setAttribute('allow', deny);
      current.title = slot.dataset.title;
      current.src = target.href;
      current.addEventListener('load', () => {
        if (frame !== current) return;
        let doc, url;
        try {
          doc = current.contentDocument;
          url = new URL(current.contentWindow.location.href);
        } catch { close(status.dataset.failure); return; }
        if (url.protocol === 'about:') return;
        if (!doc?.documentElement.hasAttribute('data-article-frame') || url.origin !== target.origin || url.pathname !== target.pathname) {
          close(status.dataset.failure);
          return;
        }
        clearTimeout(timer);
        updateStatus();
        if (!flow) return;

        // Measure the actual workspace, not the document viewport. Watch width and
        // content, but never let repeated height-only changes drive a resize loop.
        const layout = doc.querySelector('#main, #game, #app') ?? doc.body;
        let width, last, lastWrite = 0, passes = 0;
        function resize() {
          const box = layout.getBoundingClientRect();
          const nextWidth = slot.clientWidth;
          if (width !== nextWidth) { width = nextWidth; passes = 0; }
          const height = Math.ceil(box.top + current.contentWindow.scrollY + Math.max(box.height, layout.scrollHeight));
          // Values above the CSS cap are equivalent. Do not write unbounded sizes.
          const bounded = Math.min(height + 2, 1600);
          if (Math.abs(bounded - (last ?? -Infinity)) < 2) return;
          const now = performance.now();
          if (now - lastWrite > 250) passes = 0;
          if (passes < 4) {
            last = bounded;
            lastWrite = now;
            passes++;
            current.style.setProperty('--experience-height', `${bounded}px`);
          }
        }
        watcher?.disconnect();
        if ('ResizeObserver' in window) {
          watcher = new ResizeObserver(() => {
            cancelAnimationFrame(raf);
            raf = requestAnimationFrame(resize);
          });
          watcher.observe(layout);
          watcher.observe(doc.body);
          watcher.observe(slot);
        }
        resize();
      });
      updateStatus(status.dataset.loading);
      timer = setTimeout(() => close(status.dataset.failure), 30000);
      slot.hidden = false;
      slot.append(current);
      toggle.textContent = toggle.dataset.closeText;
      toggle.setAttribute('aria-expanded', 'true');
    });
    toggle.hidden = false;
  }
}
