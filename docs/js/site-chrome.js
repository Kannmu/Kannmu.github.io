(() => {
  'use strict';
  const root = document.documentElement;
  const header = document.getElementById('siteHeader');
  if (!header) return;

  const nav = document.getElementById('siteNav');
  const burger = document.getElementById('navBurger');
  const mobile = matchMedia('(max-width: 960px)');
  const menuIsOpen = () => burger.getAttribute('aria-expanded') === 'true';

  function setMenu(open, restoreFocus = false) {
    header.classList.toggle('nav-open', open);
    burger.setAttribute('aria-expanded', String(open));
    if (open) nav.querySelector('a')?.focus();
    else if (restoreFocus) burger.focus();
  }

  burger.addEventListener('click', () => setMenu(!menuIsOpen()));
  nav.addEventListener('click', (event) => {
    if (menuIsOpen() && event.target.closest('a')) setMenu(false);
  });
  function closeOutside(event) {
    if (menuIsOpen() && !nav.contains(event.target) && !burger.contains(event.target)) setMenu(false);
  }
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
  root.classList.add('site-nav-ready');

  const themeButton = document.getElementById('themeToggle');
  if (themeButton) {
    const scheme = matchMedia('(prefers-color-scheme: dark)');
    function savedTheme() {
      try {
        const value = localStorage.getItem('theme');
        return value === 'light' || value === 'dark' ? value : null;
      } catch { return null; }
    }
    function updateTheme(theme, remember = false) {
      root.dataset.theme = theme;
      themeButton.setAttribute('aria-pressed', String(theme === 'dark'));
      if (remember) {
        try { localStorage.setItem('theme', theme); } catch { /* Storage may be blocked. */ }
      }
      window.dispatchEvent(new CustomEvent('themechange', { detail: { theme } }));
    }
    updateTheme(savedTheme() || (scheme.matches ? 'dark' : 'light'));
    themeButton.hidden = false;
    themeButton.addEventListener('click', () => updateTheme(root.dataset.theme === 'dark' ? 'light' : 'dark', true));
    scheme.addEventListener('change', () => {
      if (!savedTheme()) updateTheme(scheme.matches ? 'dark' : 'light');
    });
  }

  const progress = document.getElementById('readProgress');
  if (progress) {
    let pending = 0;
    function paint() {
      pending = 0;
      const length = root.scrollHeight - window.innerHeight;
      progress.style.transform = `scaleX(${length > 0 ? Math.min(1, Math.max(0, window.scrollY / length)) : 0})`;
    }
    const schedule = () => { if (!pending) pending = requestAnimationFrame(paint); };
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    schedule();
  }
})();
