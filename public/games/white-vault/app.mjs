const canvas = document.querySelector('#vault');
const menu = document.querySelector('#access');
menu.close();
let worker, stop;
function fail(error) {
  stop?.();
  worker?.terminate();
  worker = null;
  console.error(error);
  document.documentElement.classList.remove('running');
  document.documentElement.classList.add('failed');
  canvas.blur();
  if (!menu.open) menu.show();
}
async function start() {
  // Fetch the bake modules in parallel with the camera, input and shaders.
  const version = new URL(import.meta.url).search;
  worker = new Worker(new URL('./generate.mjs' + version, import.meta.url), { type: 'module' });
  worker.onerror = fail;
  worker.onmessageerror = fail;
  const [{ navigation }, { walker, look, walk, immersion }, { renderer }, { acoustics }] = await Promise.all([
    import('../shared/navigation.js'),
    import('./walk.mjs'),
    import('./view.mjs'),
    import('./sound.mjs'),
  ]);
  if (!worker) return;
  const view = renderer(canvas);
  const player = walker();
  const tiles = new Map();
  const get = (i, j) => tiles.get(`${i},${j}`);
  const volume = menu.querySelector('#volume'),
    sound = menu.querySelector('#sound');
  const audio = acoustics(() => {
    menu.querySelector('#silent').hidden = false;
  });
  let muted = false;
  function setVolume() {
    const enabled = !muted && Number(volume.value) > 0;
    sound.setAttribute('aria-checked', String(enabled));
    audio.volume(enabled ? Number(volume.value) / 100 : 0);
  }
  sound.onclick = () => {
    muted = sound.getAttribute('aria-checked') === 'true';
    if (!muted && !Number(volume.value)) volume.value = 65;
    setVolume();
  };
  volume.oninput = () => {
    muted = false;
    setVolume();
  };
  setVolume();
  let paused = false,
    dragged = false,
    last = 0,
    clock = 0;
  const stick = document.createElement('div');
  stick.append(document.createElement('i'));
  const input = navigation(
    canvas,
    stick,
    {},
    {
      wake() {},
      look(x, y) {
        dragged = true;
        look(player, x, y);
      },
      pause,
      menu: resume,
      cancel() {
        player.vx = player.vz = 0;
      },
    },
  );
  stop = () => {
    audio.pause();
    input.enable(false);
    input.menu(false);
  };
  function pause() {
    if (paused || !worker) return;
    paused = true;
    input.enable(false);
    input.menu(true);
    audio.pause();
    menu.showModal();
    menu.querySelector('#resume').focus({ preventScroll: true });
  }
  function resume() {
    if (menu.open) menu.close();
    if (paused) audio.start();
    paused = false;
    input.menu(false);
    input.enable(true);
    canvas.focus({ preventScroll: true });
  }
  menu.oncancel = (e) => {
    e.preventDefault();
    resume();
  };
  menu.querySelector('#resume').onclick = resume;
  canvas.addEventListener(
    'pointerdown',
    () => {
      dragged = false;
      if (!paused) audio.start();
    },
    { capture: true },
  );
  // Some touch browsers grant audio activation only on release.
  canvas.addEventListener(
    'touchend',
    () => {
      if (!paused) audio.start();
    },
    { passive: true },
  );
  canvas.addEventListener(
    'touchstart',
    (event) => {
      if (event.touches.length >= 3) {
        event.preventDefault();
        pause();
      }
    },
    { passive: false },
  );
  canvas.addEventListener('click', (event) => {
    if (!dragged && event.pointerType !== 'touch') input.capture();
  });
  canvas.addEventListener('keydown', (event) => {
    if (event.code === 'Tab') {
      event.preventDefault();
      pause();
    } else if (!event.repeat && !paused) audio.start();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause();
  });
  window.addEventListener('pagehide', () => audio.pause());
  canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
  canvas.addEventListener('webglcontextrestored', () => location.reload());
  // One bake in flight. Turning back at an arcade must not leave the worker
  // serving a queue of discarded banks while a visible neighbour is missing.
  let baking = false;
  function requestNext() {
    if (baking) return;
    for (const [id, tile] of tiles) {
      if (tile) continue;
      baking = true;
      worker.postMessage(id.split(',').map(Number));
      return;
    }
  }
  function refresh() {
    const { i, j } = player;
    for (const [id, t] of tiles) {
      const [x, z] = id.split(',').map(Number);
      if (Math.abs(x - i) + Math.abs(z - j) > 1) {
        t?.dispose();
        tiles.delete(id);
      }
    }
    for (const [x, z] of [
      [i, j],
      [i, j - 1],
      [i, j + 1],
      [i + 1, j],
      [i - 1, j],
    ]) {
      const id = `${x},${z}`;
      if (!tiles.has(id)) tiles.set(id, null);
    }
    requestNext();
  }
  worker.onmessage = ({ data: t }) => {
    if (t.error) return fail(t.error);
    const id = `${t.i},${t.j}`;
    baking = false;
    try {
      if (tiles.get(id) === null) {
        view.upload(t, get);
        tiles.set(id, t);
      }
      requestNext();
    } catch (error) {
      fail(error);
    }
  };
  function frame(now) {
    if (!worker) return;
    const dt = Math.min(0.09, (now - last) * 0.001);
    last = now;
    const current = get(player.i, player.j);
    if (current && !paused) {
      input.flushLook();
      clock += dt;
      const tile = walk(player, input.axes(), dt, get);
      if (tile !== current) refresh();
      audio.update(player, tile, get, immersion(tile, player), dt);
      try {
        view.draw(tile, player, clock, get, dt);
      } catch (error) {
        return fail(error);
      }
    }
    requestAnimationFrame(frame);
  }
  document.documentElement.classList.add('running');
  resume();
  refresh();
  requestAnimationFrame(frame);
}
start().catch(fail);
