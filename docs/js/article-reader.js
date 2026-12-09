/* Shared by the article and plain-page reading layouts. */
import { createCopyFeedback } from '../tools/shared/copy-feedback.mjs';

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

    if (isPost) {
      for (const element of body.querySelectorAll('p, li, blockquote, dd')) {
        const text = element.textContent;
        if (text.trim() && !cjk.test(text)) element.lang = 'en';
      }
      for (const table of body.querySelectorAll('table:not(.rouge-table)')) {
        const wrapper = document.createElement('div');
        wrapper.className = 'rd-tablewrap';
        wrapper.tabIndex = 0;
        wrapper.setAttribute('role', 'region');
        wrapper.setAttribute('aria-label', zh ? '可滚动表格' : 'Scrollable table');
        table.before(wrapper);
        wrapper.append(table);
      }
      enhanceCodeBlocks();
    }

    function enhanceCodeBlocks() {
      const candidates = [...body.querySelectorAll('div.highlighter-rouge, pre')];
      const blocks = [];
      const seen = new Set();
      for (const candidate of candidates) {
        if (candidate.matches('pre') && candidate.closest('div.highlighter-rouge')) continue;
        const block = candidate;
        const pre = block.matches('pre') ? block : block.querySelector('td.rouge-code pre, .rouge-code pre, pre');
        if (!pre || seen.has(block)) continue;
        seen.add(block);
        blocks.push({ block, pre });
      }
      if (!blocks.length) return;

      const feedback = document.createElement('div');
      feedback.className = 'rd-code-feedback';
      const status = document.createElement('span');
      status.className = 'rd-code-feedback__status';
      status.setAttribute('role', 'status');
      status.setAttribute('aria-live', 'polite');
      const reveal = document.createElement('div');
      reveal.className = 'rd-code-feedback__manual';
      reveal.hidden = true;
      const field = document.createElement('input');
      field.className = 'rd-code-feedback__field';
      field.type = 'text';
      field.readOnly = true;
      field.setAttribute('aria-label', zh ? '代码文本' : 'Code text');
      reveal.append(field);
      feedback.append(status, reveal);
      body.append(feedback);

      const copyFeedback = createCopyFeedback({
        status,
        field,
        reveal,
        copied: zh ? '代码已复制。' : 'Code copied.',
        manual: zh ? '请选择并复制代码。' : 'Select and copy the code.',
        clearAfter: 3200,
      });

      for (const { block, pre } of blocks) {
        if (block.classList.contains('rd-code-block')) continue;
        block.classList.add('rd-code-block');
        const code = pre.querySelector('code') || pre;
        const language = codeLanguage(block, pre, code);
        block.dataset.codeLanguage = language;
        const bar = document.createElement('div');
        bar.className = 'rd-code__bar';
        const label = document.createElement('span');
        label.className = 'rd-code__language';
        label.textContent = language;
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'rd-code__copy';
        button.textContent = zh ? '复制' : 'Copy';
        button.setAttribute('aria-label', zh ? '复制代码' : 'Copy code');
        button.title = zh ? '复制代码' : 'Copy code';
        bar.append(label, button);
        const inner = block.matches('pre') ? block : block.querySelector(':scope > .highlight');
        (inner || pre).before(bar);
        button.addEventListener('click', () => {
          const source = pre.querySelector('.rouge-code pre') || code;
          const value = source.textContent.replace(/^\n/, '').replace(/\n\s*$/, '');
          copyFeedback.copy(value, { button, updateTitle: true });
        });
      }
    }

    function codeLanguage(block, pre, code) {
      const classes = [...block.classList, ...pre.classList, ...code.classList];
      const raw = classes.find(name => /^(?:language|lang)-/.test(name))?.replace(/^(?:language|lang)-/, '').toLowerCase();
      const labels = {
        bash: 'BASH', sh: 'SHELL', shell: 'SHELL', ps1: 'POWERSHELL', powershell: 'POWERSHELL',
        py: 'PYTHON', python: 'PYTHON', js: 'JAVASCRIPT', javascript: 'JAVASCRIPT', mjs: 'JAVASCRIPT',
        ts: 'TYPESCRIPT', typescript: 'TYPESCRIPT', html: 'HTML', xml: 'XML', css: 'CSS',
        glsl: 'GLSL', cs: 'C#', cpp: 'C++', c: 'C', java: 'JAVA', json: 'JSON',
        yaml: 'YAML', yml: 'YAML', sql: 'SQL', md: 'MARKDOWN', markdown: 'MARKDOWN',
      };
      return labels[raw] || (raw ? raw.toUpperCase() : (zh ? '代码' : 'CODE'));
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

    function update() {
      pending = false;
      const { top, height } = article.getBoundingClientRect();
      const viewport = window.innerHeight || 800;
      const span = Math.max(1, height - viewport * 0.9);
      const fraction = Math.min(1, Math.max(0, -top / span));
      const value = fraction.toFixed(4);
      const label = Math.round(fraction * 100) + '%';
      let active = items.length - 1;
      // Read heading geometry before updating the bar or the active links.
      for (; active >= 0; active--) {
        const rect = items[active].heading.getClientRects()[0];
        if (rect && rect.top <= viewport * 0.28) break;
      }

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

  function prepareComments(mount) {
    const host = document.getElementById('rd-comments');
    if (!host) return;
    let started = false;

    function load() {
      if (started) return;
      started = true;
      const reveal = () => { mount.dataset.loaded = '1'; };
      const frames = new MutationObserver(() => {
        const frame = host.querySelector('iframe');
        if (!frame) return;
        frames.disconnect();
        frame.addEventListener('load', reveal, { once: true });
        if (frame.contentDocument) reveal();
      });
      frames.observe(host, { childList: true, subtree: true });

      const script = document.createElement('script');
      script.src = 'https://giscus.app/client.js';
      script.async = true;
      script.fetchPriority = 'low';
      script.crossOrigin = 'anonymous';
      for (const { name, value } of mount.attributes) {
        if (name.startsWith('data-') && name !== 'data-loaded') script.setAttribute(name, value);
      }
      if (!script.dataset.loading) script.dataset.loading = 'lazy';
      script.addEventListener('error', () => frames.disconnect(), { once: true });
      host.append(script);
    }

    if ('IntersectionObserver' in window) {
      const nearby = new IntersectionObserver(([entry]) => {
        if (!entry.isIntersecting) return;
        nearby.disconnect();
        load();
      }, { rootMargin: '600px 0px' });
      nearby.observe(mount);
    } else if (document.readyState === 'complete') {
      load();
    } else {
      window.addEventListener('load', load, { once: true });
    }
  }
})();
