(() => {
  'use strict';
  const root = document.documentElement;
  const themeButton = document.getElementById('themeToggle');
  const soundButton = document.querySelector('[data-site-sound]');
  const meta = document.querySelector('meta[name="color-scheme"]');
  const scheme = matchMedia('(prefers-color-scheme: dark)');
  const soundKey = 'kannmu-ui-sound-muted';
  let storage;
  try { storage = localStorage; } catch { /* In-memory preferences. */ }

  function read(key, fallback) {
    try { return storage ? storage.getItem(key) : fallback; } catch { return fallback; }
  }
  function write(key, value) {
    try {
      if (value === null) storage?.removeItem(key);
      else storage?.setItem(key, value);
    } catch { /* Controls still work for this document. */ }
  }

  const systemTheme = () => scheme.matches ? 'dark' : 'light';
  let override = read('theme', null);
  let muted = read(soundKey, null) === 'true';
  function updateTheme() {
    const explicit = override === 'light' || override === 'dark';
    const theme = explicit ? override : systemTheme();
    const changed = root.dataset.theme !== theme;
    if (meta && !meta.hasAttribute('data-site-chrome-only')) meta.content = explicit ? theme : 'light dark';
    root.dataset.theme = theme;
    themeButton.setAttribute('aria-pressed', String(theme === 'dark'));
    if (changed) window.dispatchEvent(new CustomEvent('themechange', { detail: { theme } }));
  }
  function updateSound(user = false) {
    soundButton.setAttribute('aria-pressed', String(!muted));
    window.dispatchEvent(new CustomEvent('uisoundchange', { detail: { user } }));
  }
  function sync() {
    override = read('theme', override);
    muted = read(soundKey, String(muted)) === 'true';
    updateTheme();
    updateSound();
  }

  themeButton.addEventListener('click', () => {
    const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
    override = next === systemTheme() ? null : next;
    write('theme', override);
    updateTheme();
  });
  soundButton.addEventListener('click', () => {
    muted = !muted;
    write(soundKey, String(muted));
    updateSound(true);
  });
  if (scheme.addEventListener) scheme.addEventListener('change', updateTheme);
  else scheme.addListener(updateTheme);
  window.addEventListener('storage', (event) => {
    if (event.storageArea === storage && [null, 'theme', soundKey].includes(event.key)) sync();
  });
  window.addEventListener('pageshow', (event) => { if (event.persisted) sync(); });
  updateTheme();
  updateSound();
  themeButton.hidden = soundButton.hidden = false;
})();
