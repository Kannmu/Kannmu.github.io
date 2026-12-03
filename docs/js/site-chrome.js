(() => {
  'use strict';
  const root = document.documentElement;
  const themeButton = document.getElementById('themeToggle');
  const schemeMeta = document.querySelector('meta[name="color-scheme"]');
  if (schemeMeta) {
    const scheme = matchMedia('(prefers-color-scheme: dark)');
    const systemTheme = () => scheme.matches ? 'dark' : 'light';
    const asOverride = (value) => value === 'light' || value === 'dark' ? value : null;
    const chromeOnly = schemeMeta.hasAttribute('data-site-chrome-only');
    let override = chromeOnly ? null : asOverride(schemeMeta.content);
    let storage;
    function readOverride() {
      try {
        storage = localStorage;
        override = asOverride(storage.getItem('theme'));
      } catch { /* Keep the current preference in memory. */ }
    }

    function updateTheme() {
      const theme = override || systemTheme();
      const changed = root.dataset.theme !== theme;
      if (!chromeOnly) schemeMeta.content = override || 'light dark';
      root.dataset.theme = theme;
      themeButton?.setAttribute('aria-pressed', String(theme === 'dark'));
      if (changed) window.dispatchEvent(new CustomEvent('themechange', { detail: { theme } }));
    }

    readOverride();
    updateTheme();
    if (themeButton) themeButton.hidden = false;
    themeButton?.addEventListener('click', () => {
      const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
      override = next === systemTheme() ? null : next;
      try {
        if (override) storage?.setItem('theme', override);
        else storage?.removeItem('theme');
      } catch { /* The toggle still works when storage is blocked. */ }
      updateTheme();
    });
    const updateSystemTheme = () => { if (!override) updateTheme(); };
    if (scheme.addEventListener) scheme.addEventListener('change', updateSystemTheme);
    else scheme.addListener(updateSystemTheme);
    window.addEventListener('storage', (event) => {
      if (event.storageArea !== storage || (event.key !== 'theme' && event.key !== null)) return;
      readOverride();
      updateTheme();
    });
    window.addEventListener('pageshow', (event) => {
      if (!event.persisted) return;
      readOverride();
      updateTheme();
    });
  }

  // These full-screen dialogs fill the viewport, so their blank surface is not ::backdrop.
  for (const dialog of document.querySelectorAll('dialog[data-surface-dismiss]')) {
    let pressedOnSurface = false;
    dialog.addEventListener('pointerdown', (event) => {
      if (event.isPrimary) pressedOnSurface = event.button === 0 && event.target === dialog;
    });
    dialog.addEventListener('pointercancel', (event) => {
      if (event.isPrimary) pressedOnSurface = false;
    });
    dialog.addEventListener('click', (event) => {
      const dismiss = pressedOnSurface && event.detail > 0 && event.target === dialog &&
        document.elementFromPoint(event.clientX, event.clientY) === dialog;
      pressedOnSurface = false;
      if (dismiss) dialog.close();
    });
  }
})();
