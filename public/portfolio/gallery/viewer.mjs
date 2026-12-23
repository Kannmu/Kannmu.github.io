import { createScene, loadImage } from './scene.mjs';

export async function mountExhibition(root, { photos, openPhoto, lang, slotChanged, fetchJson }) {
  const $ = (q) => root.querySelector(q);
  const canvas = $('canvas'),
    frame = $('[data-frame]');
  const failed = lang === 'zh' ? '照片加载失败' : 'Unable to load photograph';
  const planUrl = new URL('hanging.json' + new URL(import.meta.url).search, import.meta.url);
  const thumbs = new Map(),
    highRes = new Map();

  function get(p, size = 'thumb') {
    const url = p[size],
      cache = size === 'thumb' ? thumbs : highRes;
    if (!cache.has(url)) {
      cache.set(
        url,
        loadImage(url).catch((e) => {
          cache.delete(url);
          throw e;
        }),
      );
      if (cache.size > (cache === thumbs ? 36 : 3)) cache.delete(cache.keys().next().value);
    }
    return cache.get(url);
  }
  let scene,
    camera,
    selected = 'A01',
    view = 'home',
    action = 0,
    activeLoad = 0;
  let albumReady = false,
    albumJob = false;
  const assignment = {},
    versions = {},
    sheets = {};
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const wrapped = (i) => ((i % photos.length) + photos.length) % photos.length;
  const caption = (p) => p.alt;
  // Keep the full-quality still when idle. Only the raster size changes in motion.
  let settle;
  function size(moving = false) {
    const w = Math.max(1, canvas.clientWidth),
      h = Math.max(1, canvas.clientHeight);
    const cap = moving ? 1450000 : 6400000;
    const ratio = Math.min(
      moving ? 1.2 : 2.25,
      Math.max(1.8, devicePixelRatio || 1),
      Math.sqrt(cap / (w * h)),
    );
    const width = Math.round(w * ratio),
      height = Math.round(h * ratio);
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
  }
  function interact() {
    size(true);
    clearTimeout(settle);
    settle = setTimeout(() => {
      size();
      scene.invalidate();
    }, 160);
    scene.invalidate();
  }
  function target(name) {
    const aspect = canvas.clientWidth / canvas.clientHeight;
    if (name === 'home') return [[0, 0, 2.24], 31.78, 26.04, Math.max(13.5, 20.4 / aspect)];
    if (name === 'archive') return [[4.6, -3.29, 0.94], 0, 79, Math.max(2.68, 4.35 / aspect)];
    if (name === 'zone') return [[1.407, -1.24, 1.534], 24, 16, Math.max(0.98, 1.27 / aspect)];
    const f = scene.frames[name];
    return [f.center, name[0] === 'B' ? 82 : 8, 9, Math.max(f.height + 0.8, (f.width + 0.8) / aspect) * 1.19];
  }
  function go(name, snap = false) {
    const token = ++action;
    view = name;
    canvas.dataset.view = name;
    for (const b of root.querySelectorAll('button[data-view]'))
      b.setAttribute('aria-pressed', String(b.dataset.view === name));
    const [dest, yaw, pitch, span] = target(name);
    const near = { A01: 3.6, A03: 3.9, B02: 1.74, B03: 1.74 }[name] ?? 96;
    const previous = camera.front ?? 96;
    camera.focusSpan = span;
    const start = performance.now(),
      old = [...camera.center],
      angle = camera.yaw,
      tilt = camera.pitch,
      from = camera.span;
    const turn = ((yaw - angle + 540) % 360) - 180;
    const tick = (now) => {
      if (token !== action) return;
      const t =
        snap || matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : clamp((now - start) / 570, 0, 1);
      const f = t * t * (3 - 2 * t);
      camera.center = dest.map((e, k) => old[k] + (e - old[k]) * f);
      camera.span = from + (span - from) * f;
      camera.front = 1 / ((1 - f) / previous + f / near);
      camera.angles(angle + turn * f, tilt + (pitch - tilt) * f);
      if (t < 1) {
        interact();
        requestAnimationFrame(tick);
      } else {
        clearTimeout(settle);
        size();
        scene.invalidate();
      }
    };
    tick(start);
    if (name === 'archive') fillAlbum(true);
  }
  function label() {
    frame.value = selected;
    slotChanged(selected);
    if (!photos.length) return;
    const i = assignment[selected];
    $('[data-number]').textContent = String(i + 1).padStart(3, '0') + ' / ' + photos.length;
    $('[data-caption]').textContent = caption(photos[i]);
    $('[data-caption]').title = photos[i].id;
  }
  async function hang(code, index) {
    const i = wrapped(index),
      photo = photos[i];
    assignment[code] = i;
    if (code === selected) label();
    const version = (versions[code] = (versions[code] || 0) + 1);
    const present = (image) => {
      if (versions[code] !== version) return;
      scene.photo(code, image);
      scene.frames[code].id = photo.id;
      if (code === selected) {
        canvas.dataset.photo = photo.id;
        label();
      }
    };
    try {
      present(await get(photo).catch(() => get(photo, 'full')));
      if (versions[code] !== version) return;
      if (code === selected && view === code) {
        const full = await get(photo, 'full').catch(() => null);
        if (full && code === selected) present(full);
      }
    } catch {
      if (versions[code] !== version) return;
      scene.photo(code, null);
      if (code === selected) {
        delete canvas.dataset.photo;
        $('[data-caption]').textContent = failed;
      }
    }
  }
  function choose(code, focus = true) {
    if (!scene.frames[code]) return;
    const previous = selected;
    selected = code;
    label();
    if (photos.length && previous !== code) hang(previous, assignment[previous]);
    if (focus) go(code);
    if (photos.length) hang(code, assignment[code]);
  }
  function step(delta) {
    if (!photos.length) return;
    if (view !== selected) go(selected);
    hang(selected, assignment[selected] + delta);
  }
  function detail(index) {
    openPhoto(photos[index].id);
  }
  function sheetIndex(f, x, y) {
    const a = f.corners.map((p) => camera.project(p, canvas.clientWidth, canvas.clientHeight));
    const [X, Y] = a[0],
      ux = a[1][0] - X,
      uy = a[1][1] - Y,
      vx = a[3][0] - X,
      vy = a[3][1] - Y;
    const d = ux * vy - uy * vx,
      u = ((x - X) * vy - (y - Y) * vx) / d,
      v = ((y - Y) * ux - (x - X) * uy) / d;
    return [u, 1 - v];
  }
  // The reading table requests just a few thumbnails until a visitor approaches.
  async function fillAlbum(full = false) {
    if (!photos.length || albumReady || albumJob === 'full' || (!full && albumJob)) return;
    canvas.dataset.album = 'loading';
    const ticket = ++activeLoad;
    albumJob = full ? 'full' : 'preview';
    const queue = [];
    for (let k = 0; k < 6; k++) {
      const code = 'F0' + (k + 1);
      const first = Math.round((k * photos.length) / 6),
        last = Math.round(((k + 1) * photos.length) / 6);
      const end = full ? last : Math.min(last, first + 5);
      const cols = full ? Math.max(4, Math.ceil(Math.sqrt(((end - first + 1) * 4) / 3))) : 3;
      const rows = full ? Math.max(3, Math.ceil((end - first + 1) / cols)) : 2;
      const c = document.createElement('canvas');
      c.width = full ? 1280 : 384;
      c.height = c.width * 0.75;
      const g = c.getContext('2d');
      g.fillStyle = '#f5f2ea';
      g.fillRect(0, 0, c.width, c.height);
      const w = c.width / cols,
        h = c.height / rows;
      g.fillStyle = '#884122';
      g.font = Math.round(0.33 * h) + 'px Georgia';
      g.fillText('0' + (k + 1), w * 0.17, h * 0.58);
      const sheet = (sheets[code] = { first, end, cols, rows, canvas: c, dirty: true });
      for (let j = first; j < end; j++) queue.push({ code, j, n: j - first + 1, g, w, h, sheet });
    }
    let waiting = false;
    function paint() {
      if (waiting) return;
      waiting = true;
      setTimeout(() => {
        waiting = false;
        if (ticket !== activeLoad) return;
        for (const [code, v] of Object.entries(sheets))
          if (v.dirty) {
            scene.photo(code, v.canvas);
            v.dirty = false;
            v.visible = true;
          }
      }, 180);
    }
    paint();
    async function worker() {
      while (queue.length && ticket === activeLoad) {
        const { j, n, g, w, h, sheet } = queue.shift();
        try {
          const img = await get(photos[j]);
          const f = Math.min((w * 0.925) / img.width, (h * 0.88) / img.height),
            px = w * (n % sheet.cols),
            py = h * Math.floor(n / sheet.cols);
          g.drawImage(
            img,
            px + (w - img.width * f) * 0.5,
            py + (h - img.height * f) * 0.5,
            img.width * f,
            img.height * f,
          );
          sheet.dirty = true;
          paint();
        } catch {
          /* Leave the neutral mount visible if a file is unavailable. */
        }
      }
    }
    await Promise.all(Array.from({ length: 5 }, worker));
    if (ticket === activeLoad) {
      albumReady = full;
      canvas.dataset.album = full ? 'full' : 'preview';
      paint();
    }
  }
  function hit(x, y) {
    const code = scene.pick(x, y);
    if (!code) return;
    if (!code.startsWith('F')) {
      if (view === code && selected === code) detail(assignment[code]);
      else choose(code);
      return;
    }
    if (view !== 'archive') {
      go('archive');
      return;
    }
    const sheet = sheets[code];
    if (!sheet || !sheet.visible) return;
    const [u, v] = sheetIndex(scene.frames[code], x, y);
    if (u < 0 || u >= 1 || v < 0 || v >= 1) return;
    const j = sheet.first + Math.floor(u * sheet.cols) + Math.floor(v * sheet.rows) * sheet.cols - 1;
    if (j >= sheet.first && j < sheet.end) detail(j);
  }
  function zoom(f, x, y) {
    ++action;
    const span = clamp(camera.span * f, 0.56, Math.max(34, (25 * canvas.clientHeight) / canvas.clientWidth));
    camera.zoom(span / camera.span, canvas.clientWidth, canvas.clientHeight, x, y);
    interact();
  }
  function bind() {
    for (const button of root.querySelectorAll('button[data-view]'))
      button.onclick = () => go(button.dataset.view);
    $('[data-zoom-in]').onclick = () => zoom(0.79);
    $('[data-zoom-out]').onclick = () => zoom(1 / 0.79);
    $('[data-reset]').onclick = () => go('home');
    $('[data-prev]').onclick = () => step(-1);
    $('[data-next]').onclick = () => step(1);
    $('[data-open]').onclick = () => detail(assignment[selected]);
    frame.onchange = () => choose(frame.value);
    const ptr = new Map();
    let moved = false,
      sx = 0,
      sy = 0;
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        zoom(Math.exp(clamp(e.deltaY * (e.deltaMode ? 16 : 1) * 0.0013, -0.38, 0.38)), e.offsetX, e.offsetY);
      },
      { passive: false },
    );
    canvas.onpointerdown = (e) => {
      ++action;
      canvas.setPointerCapture(e.pointerId);
      ptr.set(e.pointerId, [e.offsetX, e.offsetY]);
      moved = ptr.size > 1;
      sx = e.offsetX;
      sy = e.offsetY;
    };
    canvas.onpointermove = (e) => {
      if (!ptr.has(e.pointerId)) return;
      const [x, y] = ptr.get(e.pointerId),
        dx = e.offsetX - x,
        dy = e.offsetY - y;
      ptr.set(e.pointerId, [e.offsetX, e.offsetY]);
      if (!moved && Math.hypot(sx - e.offsetX, sy - e.offsetY) < 4) return;
      moved = true;
      if (ptr.size === 2) {
        const other = [...ptr.entries()].find(([id]) => id !== e.pointerId)[1];
        const l = Math.hypot(x - other[0], y - other[1]);
        zoom(
          l / Math.max(1, Math.hypot(e.offsetX - other[0], e.offsetY - other[1])),
          (x + other[0]) / 2,
          (y + other[1]) / 2,
        );
        camera.pan(dx / 2, dy / 2, canvas.clientHeight);
      } else if (e.shiftKey || e.buttons === 2 || e.buttons === 4) camera.pan(dx, dy, canvas.clientHeight);
      else camera.angles(camera.yaw - dx * 0.33, clamp(camera.pitch + dy * 0.24, 5, 87));
      interact();
    };
    canvas.onpointerup = (e) => {
      ptr.delete(e.pointerId);
      if (!moved && e.button === 0) hit(e.offsetX, e.offsetY);
    };
    canvas.onpointercancel = (e) => ptr.delete(e.pointerId);

    document.addEventListener('keydown', (e) => {
      if (
        e.defaultPrevented ||
        e.target === frame ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        document.querySelector('dialog[open]')
      )
        return;
      if (!root.contains(e.target)) {
        if (e.target !== document.body) return;
        const rect = canvas.getBoundingClientRect();
        if (rect.bottom < innerHeight * 0.35 || rect.top > innerHeight * 0.7) return;
      }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        step(e.key === 'ArrowLeft' ? -1 : 1);
        e.preventDefault();
      }
      if (e.key === 'Enter' && e.target === canvas) detail(assignment[selected]);
      if (e.key === 'Escape' || e.key === 'Home') {
        e.preventDefault();
        go('home');
      }
      if (e.key === '+' || e.key === '=') zoom(0.8);
      if (e.key === '-') zoom(1.25);
    });
    let lastWidth = canvas.clientWidth,
      lastHeight = canvas.clientHeight;
    new ResizeObserver(() => {
      if (lastWidth === canvas.clientWidth && lastHeight === canvas.clientHeight) return;
      lastWidth = canvas.clientWidth;
      lastHeight = canvas.clientHeight;
      size();
      go(view, true);
    }).observe(canvas);
  }
  const [model, plan] = await Promise.all([createScene(canvas), fetchJson(planUrl).catch(() => ({}))]);
  scene = model;
  camera = scene.camera;
  const codes = Object.keys(scene.frames)
    .filter((key) => !key.startsWith('F'))
    .sort();
  for (const k of codes) frame.add(new Option(k, k));
  for (const [j, code] of codes.entries()) {
    const i = photos.findIndex((p) => p.id === plan?.[code]?.photo);
    assignment[code] = i < 0 ? j % photos.length : i;
  }
  root.dataset.interactive = 'true';
  label();
  go('home', true);
  bind();
  Promise.all(codes.map((c) => hang(c, assignment[c]))).then(() => {
    canvas.dataset.ready = 'true';
    if (!navigator.connection?.saveData && !/(?:2|3)g$/.test(navigator.connection?.effectiveType))
      fillAlbum(false);
  });
  return {
    install(id) {
      const index = photos.findIndex((p) => p.id === id);
      if (index < 0) return;
      go(selected);
      hang(selected, index);
      root.scrollIntoView({ block: 'start', behavior: 'instant' });
      canvas.focus({ preventScroll: true });
    },
  };
}
