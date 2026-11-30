(() => {
  'use strict';
  const root = document.documentElement;
  if (!document.getElementById('siteHeader')) return;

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
})();
