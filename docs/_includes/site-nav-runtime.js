(() => {
  'use strict';
  const header = document.getElementById('siteHeader');
  const nav = document.getElementById('siteNav');
  const burger = document.getElementById('navBurger');
  if (!header || !nav || !burger) return;

  const mobile = matchMedia('(max-width: 960px)');
  const menuIsOpen = () => burger.getAttribute('aria-expanded') === 'true';

  function setMenu(open, restoreFocus = false) {
    header.classList.toggle('nav-open', open);
    burger.setAttribute('aria-expanded', String(open));
    if (open) nav.querySelector('a')?.focus();
    else if (restoreFocus) burger.focus();
  }

  function closeOutside(event) {
    if (menuIsOpen() && !nav.contains(event.target) && !burger.contains(event.target)) setMenu(false);
  }

  burger.addEventListener('click', () => setMenu(!menuIsOpen()));
  nav.addEventListener('click', (event) => {
    if (menuIsOpen() && event.target.closest('a')) setMenu(false);
  });
  document.addEventListener('pointerdown', closeOutside);
  document.addEventListener('focusin', closeOutside);
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !event.isComposing && menuIsOpen()) {
      event.preventDefault();
      setMenu(false, true);
    }
  });
  document.addEventListener('article-search:open', () => setMenu(false));
  mobile.addEventListener('change', () => {
    if (mobile.matches && nav.contains(document.activeElement)) burger.focus();
    setMenu(false);
  });
  burger.hidden = false;
  header.classList.add('nav-ready');
  document.documentElement.classList.add('site-nav-ready');
})();
