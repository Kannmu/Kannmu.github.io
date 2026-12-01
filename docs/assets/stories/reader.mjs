const reader = document.querySelector('[data-story]');

if (reader) {
  setupTextSize(reader);
  reader.querySelectorAll('[data-story-gauge]').forEach(setupGauge);
  setupNavigation(reader);
}

function setupTextSize(root) {
  const controls = root.querySelector('[data-story-type]');
  const buttons = [...controls.querySelectorAll('button[data-step]')];
  const key = 'kannmu:story-text-size';
  const maxLevel = 4;
  let level = 1;
  try {
    const stored = localStorage.getItem(key);
    if (/^[0-4]$/.test(stored ?? '')) level = Number(stored);
  } catch { /* The steppers still work with storage disabled. */ }

  function update() {
    root.dataset.textSize = level;
    for (const button of buttons) {
      const next = level + Number(button.dataset.step);
      button.setAttribute('aria-disabled', String(next < 0 || next > maxLevel));
    }
  }

  buttons.forEach((button) => {
    button.addEventListener('click', () => {
      if (button.getAttribute('aria-disabled') === 'true') return;
      level += Number(button.dataset.step);
      update();
      try { localStorage.setItem(key, String(level)); } catch {}
    });
  });
  update();
  controls.hidden = false;
}

function setupGauge(figure) {
  const samples = figure.querySelector('[data-gauge-samples]');
  const panel = figure.querySelector('[data-gauge-interactive]');
  const slider = panel.querySelector('input[type="range"]');
  const rows = [...samples.tBodies[0].rows];
  const kinds = ['outside', 'inside'];
  const largest = Math.max(...rows.flatMap((row) => kinds.map((kind) => Number(row.dataset[kind]))));
  const traces = kinds.map((kind) => ({
    kind,
    label: panel.querySelector(`[data-reading="${kind}"]`),
    bar: panel.querySelector(`[data-trace="${kind}"]`),
  }));

  function update() {
    const row = rows[slider.valueAsNumber];
    for (const { kind, label, bar } of traces) {
      const reading = row.dataset[kind];
      label.textContent = reading;
      bar.style.setProperty('--story-trace', Number(reading) / largest);
    }
    slider.setAttribute('aria-valuetext', `${row.cells[0].textContent}: ${row.cells[2].textContent}`);
  }

  slider.addEventListener('input', update);
  update();
  panel.hidden = false;
  samples.hidden = true;
}

function setupNavigation(root) {
  const copy = root.querySelector('[data-story-body]');
  const progress = root.querySelector('.story-progress span');
  const header = document.querySelector('#siteHeader');
  const languageLink = header?.querySelector('[data-site-language]');
  const entries = [...root.querySelectorAll('[data-story-scene-link]')].map((link) => ({
    link, heading: document.getElementById(link.hash.slice(1)),
  })).filter((entry) => entry.heading);
  const hasTimeline = CSS.supports('(view-timeline-name: --story-copy) and (timeline-scope: --story-copy) and (animation-range: contain)');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let current = null;
  let queued = false;

  function sync() {
    queued = false;
    const top = header?.offsetHeight ?? 0;
    const height = document.documentElement.clientHeight;
    const line = top + Math.min((height - top) * 0.26, 160);
    let next = null;
    for (const entry of entries) {
      if (entry.heading.getBoundingClientRect().top > line) break;
      next = entry;
    }
    if (!hasTimeline || motion.matches) {
      const rect = copy.getBoundingClientRect();
      const span = Math.max(1, rect.height - (height - top));
      progress.style.setProperty('--story-progress', Math.min(1, Math.max(0, (top - rect.top) / span)));
    }
    if (current === next) return;
    current?.link.removeAttribute('aria-current');
    next?.link.setAttribute('aria-current', 'location');
    current = next;

    // Both editions use the same scene anchors, even when the reader scrolled to one.
    if (languageLink) {
      const target = new URL(languageLink.href);
      target.hash = next?.heading.id ?? '';
      languageLink.href = target.href;
    }
  }

  function schedule() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(sync);
  }

  addEventListener('scroll', schedule, { passive: true });
  addEventListener('resize', schedule, { passive: true });
  addEventListener('pageshow', schedule);
  motion.addEventListener('change', schedule);
  if ('ResizeObserver' in window) new ResizeObserver(schedule).observe(copy);
  sync();
}
