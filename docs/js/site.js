/* ==========================================================================
   site.js — interactions for the Kannmu research site
   No dependencies. Everything degrades gracefully without JS.
   ========================================================================== */
(function () {
  'use strict';

  var body = document.body;
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------------------------------------------------------------- utils */
  function $(sel, ctx) { return (ctx || document).querySelector(sel); }
  function $$(sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); }
  function on(el, ev, fn, opts) { if (el) el.addEventListener(ev, fn, opts || false); }
  function raf(fn) { return window.requestAnimationFrame(fn); }

  /* ----------------------------------------------------------- tiny toast */
  var toastEl = null, toastTimer = null;
  function toast(msg) {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.setAttribute('role', 'status');
      toastEl.setAttribute('aria-live', 'polite');
      toastEl.style.cssText = [
        'position:fixed', 'left:50%', 'bottom:28px', 'z-index:10050',
        'transform:translate(-50%,14px)', 'opacity:0', 'pointer-events:none',
        'padding:10px 18px', 'border-radius:999px', 'font-size:13px',
        'font-family:var(--font-mono)', 'letter-spacing:.04em',
        'background:var(--ink)', 'color:var(--paper)',
        'box-shadow:var(--shadow-md)', 'transition:opacity .28s var(--ease),transform .28s var(--ease)'
      ].join(';');
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = msg;
    raf(function () {
      toastEl.style.opacity = '1';
      toastEl.style.transform = 'translate(-50%,0)';
    });
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toastEl.style.opacity = '0';
      toastEl.style.transform = 'translate(-50%,14px)';
    }, 2200);
  }

  /* -------------------------------------------------------- reveal on view */
  var revealables = $$('[data-reveal]');
  if (revealables.length) {
    if (reduceMotion || !('IntersectionObserver' in window)) {
      revealables.forEach(function (el) { el.classList.add('is-in'); });
    } else {
      /* Anything already on screen at load is shown straight away — the
         entrance animation is for content the visitor scrolls down to, not
         for the first screen. This also guarantees no invisible content if
         the observer is late to fire. */
      var inViewAtLoad = [];
      revealables.forEach(function (el) {
        var rect = el.getBoundingClientRect();
        if (rect.top < window.innerHeight * 0.98 && rect.bottom > 0) {
          el.classList.add('is-in');
          inViewAtLoad.push(el);
        }
      });

      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          var el = entry.target;
          var delay = el.getAttribute('data-reveal-delay');
          if (delay) el.style.setProperty('--reveal-delay', delay + 'ms');
          el.classList.add('is-in');
          io.unobserve(el);
        });
      }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });

      revealables.forEach(function (el) {
        if (inViewAtLoad.indexOf(el) !== -1) return;
        io.observe(el);
      });
    }
  }

  /* --------------------------------------------- section index (about page) */
  var indexLinks = $$('.about-index a');
  if (indexLinks.length && 'IntersectionObserver' in window) {
    var targets = indexLinks
      .map(function (a) { return document.getElementById(a.getAttribute('data-target')); })
      .filter(Boolean);

    var spy = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        var id = entry.target.id;
        indexLinks.forEach(function (a) {
          var active = a.getAttribute('data-target') === id;
          a.classList.toggle('is-active', active);
          if (active) a.setAttribute('aria-current', 'location');
          else a.removeAttribute('aria-current');
        });
      });
    }, { rootMargin: '-18% 0px -70% 0px', threshold: 0 });

    targets.forEach(function (t) { spy.observe(t); });
  }

  /* Preserve direct links from the previous About layout. */
  if (body.classList.contains('page-about')) {
    function followAboutLink() {
      var hash = window.location.hash;
      if (!hash.startsWith('#sp-about-') || document.getElementById(hash.slice(1))) return;
      var section = document.getElementById(hash.slice('#sp-about-'.length));
      if (section) section.scrollIntoView();
    }
    on(window, 'load', followAboutLink);
    on(window, 'hashchange', followAboutLink);
  }

  /* --------------------------------------------------- publications filters */
  var pubList = $('[data-publist]');
  if (pubList) {
    var filters = $$('.pub-filter');
    var empty = $('[data-pub-empty]');
    var activeFilter = 'all';

    function applyFilter(key) {
      var shown = 0;
      $$('.pub', pubList).forEach(function (p) {
        var role = p.getAttribute('data-role');
        var match = key === 'all' ||
          p.getAttribute('data-year') === key ||
          p.getAttribute('data-type') === key ||
          role === key || (key === 'first' && role === 'cofirst') ||
          (p.getAttribute('data-topics') || '').split('|').includes(key);
        p.classList.toggle('is-hidden', !match);
        if (match) shown++;
      });
      if (empty) empty.hidden = shown !== 0;
      var counter = $('[data-pub-count]');
      if (counter) counter.textContent = shown;
    }

    filters.forEach(function (btn) {
      on(btn, 'click', function () {
        filters.forEach(function (b) { b.setAttribute('aria-pressed', 'false'); });
        btn.setAttribute('aria-pressed', 'true');
        activeFilter = btn.getAttribute('data-filter');
        applyFilter(activeFilter);
      });
    });
    on(pubList, 'publicationsupdated', function () { applyFilter(activeFilter); });
  }

  /* ------------------------------------------- abstract / bibtex expansion */
  $$('[data-toggle-pub]').forEach(function (btn) {
    on(btn, 'click', function () {
      var pub = btn.closest('.pub');
      if (!pub) return;
      var target = btn.getAttribute('data-toggle-pub');
      if (target === 'abstract') {
        var open = pub.classList.toggle('is-open');
        btn.setAttribute('aria-expanded', String(open));
        var panel = document.getElementById(btn.getAttribute('aria-controls'));
        if (panel) panel.setAttribute('aria-hidden', String(!open));
        btn.querySelector('[data-zh]').textContent = open ? '收起摘要' : '摘要';
        btn.querySelector('[data-en]').textContent = open ? 'Hide abstract' : 'Abstract';
      }
    });
  });

  /* --------------------------------------------------------- copy helpers */
  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text);
    }
    return new Promise(function (resolve, reject) {
      try {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        resolve();
      } catch (err) { reject(err); }
    });
  }

  $$('[data-copy]').forEach(function (btn) {
    on(btn, 'click', function () {
      var sel = btn.getAttribute('data-copy');
      var src = sel === 'prev' ? btn.previousElementSibling : document.querySelector(sel);
      if (!src) return;
      copyText(src.textContent.trim()).then(function () {
        var original = btn.getAttribute('data-label') || btn.textContent;
        toast(btn.getAttribute('data-copied') || '已复制');
        btn.classList.add('pub__copy-flash');
        setTimeout(function () { btn.classList.remove('pub__copy-flash'); }, 1400);
        void original;
      }).catch(function () {
        toast(document.documentElement.lang === 'zh-CN' ? '复制失败' : 'Could not copy');
      });
    });
  });

  /* ------------------------------------------------------------ archive */
  var arcFilters = $$('[data-arc-filter]');
  if (arcFilters.length) {
    var arcItems = $$('.arc-item');
    var arcYears = $$('.arc-year');

    function applyArc(tag) {
      var shown = 0;
      arcItems.forEach(function (item) {
        var tags = (item.getAttribute('data-tags') || '').split('|');
        var match = tag === '*' || tags.indexOf(tag) !== -1;
        item.classList.toggle('is-hidden', !match);
        if (match) shown++;
      });
      arcYears.forEach(function (year) {
        var visible = $$('.arc-item', year).some(function (i) { return !i.classList.contains('is-hidden'); });
        year.classList.toggle('is-hidden', !visible);
      });
      arcFilters.forEach(function (b) {
        b.classList.toggle('is-active', b.getAttribute('data-arc-filter') === tag);
        b.setAttribute('aria-pressed', b.getAttribute('data-arc-filter') === tag ? 'true' : 'false');
      });
      var count = $('[data-arc-count]');
      if (count) count.textContent = shown;
      var empty = $('[data-arc-empty]');
      if (empty) empty.hidden = shown !== 0;

      if (tag !== '*') {
        try {
          var url = new URL(window.location.href);
          url.hash = 'tag-' + encodeURIComponent(tag);
          window.history.replaceState({}, '', url.toString());
        } catch (e) {}
      }
    }

    arcFilters.forEach(function (btn) {
      on(btn, 'click', function () { applyArc(btn.getAttribute('data-arc-filter')); });
    });

    var initial = null;
    try {
      var params = new URLSearchParams(window.location.search);
      initial = params.get('tag') || (window.location.hash || '').replace(/^#tag-/, '');
      if (initial) initial = decodeURIComponent(initial);
    } catch (e) {}
    if (initial) applyArc(initial);

    /* Reveal the long tail of single-post tags on demand */
    var cloud = document.getElementById('tagCloud');
    var more = document.getElementById('tagMore');
    var moreDefault = more ? more.innerHTML : '';
    on(more, 'click', function () {
      if (!cloud) return;
      var open = cloud.classList.toggle('is-expanded');
      more.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (open) {
        var zh = more.getAttribute('data-less-zh') || '收起低频标签';
        var en = more.getAttribute('data-less-en') || 'Collapse low-frequency topics';
        more.innerHTML =
          '<span data-zh>' + zh + '</span><span data-en>' + en + '</span>' +
          '<span aria-hidden="true"> ↑</span>';
      } else {
        more.innerHTML = moreDefault;
      }
    });
  }

  /* ------------------------------------------------ external link hardening */
  $$('a[href^="http"]').forEach(function (a) {
    if (a.hostname && a.hostname !== window.location.hostname) {
      a.setAttribute('target', '_blank');
      a.setAttribute('rel', 'noopener noreferrer');
    }
  });

  /* --------------------------------------------------------- image loading */
  $$('img').forEach(function (img) {
    if (!img.hasAttribute('loading') && !img.closest('.about-portrait')) {
      img.setAttribute('loading', 'lazy');
    }
    img.setAttribute('decoding', 'async');
  });
})();
