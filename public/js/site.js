/* ==========================================================================
   site.js — interactions for the Kannmu research site
   No dependencies. Everything degrades gracefully without JS.
   ========================================================================== */
(function () {
  'use strict';

  /* ---------------------------------------------------------------- utils */
  function $(sel, ctx) { return (ctx || document).querySelector(sel); }
  function $$(sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); }
  function on(el, ev, fn, opts) { if (el) el.addEventListener(ev, fn, opts || false); }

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
