const canvas = document.querySelector('#vault');
let worker;
function fail(error) {
  worker?.terminate();
  worker = null;
  console.error(error);
  document.documentElement.classList.remove('running');
  document.documentElement.classList.add('failed');
  canvas.blur();
}
async function start() {
  // Fetch the bake modules in parallel with the camera, input and shaders.
  const version = new URL(import.meta.url).search;
  worker = new Worker(new URL('./generate.mjs' + version, import.meta.url), { type: 'module' });
  worker.onerror = fail;
  worker.onmessageerror = fail;
  const [{ navigation }, { walker, look, walk }, { renderer }] = await Promise.all([
    import('../shared/navigation.js'),
    import('./walk.mjs'),
    import('./view.mjs'),
  ]);
  if (!worker) return;
  const view = renderer(canvas);
  const player = walker();
  const tiles = new Map();
  const get = (i, j) => tiles.get(`${i},${j}`);
  let paused = false,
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
        look(player, x, y);
      },
      pause() {
        paused = true;
        input.enable(false);
      },
      cancel() {
        player.vx = player.vz = 0;
      },
    },
  );
  function resume() {
    paused = false;
    input.enable(true);
    canvas.focus({ preventScroll: true });
  }
  canvas.addEventListener('pointerdown', resume, { capture: true });
  canvas.addEventListener('click', (event) => {
    if (event.pointerType !== 'touch') input.capture();
  });
  window.addEventListener('keydown', (event) => {
    if (event.code === 'Enter' && paused) resume();
  });
  canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
  canvas.addEventListener('webglcontextrestored', () => location.reload());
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
      [i + 1, j],
      [i - 1, j],
      [i, j + 1],
      [i, j - 1],
    ]) {
      const id = `${x},${z}`;
      if (!tiles.has(id)) {
        tiles.set(id, null);
        worker.postMessage([x, z]);
      }
    }
  }
  worker.onmessage = ({ data: t }) => {
    if (t.error) return fail(t.error);
    const id = `${t.i},${t.j}`;
    if (tiles.get(id) !== null) return;
    view.upload(t);
    tiles.set(id, t);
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
      const { x, z, i, j } = player;
      const portal =
        tile.cuts.find((c) => c.dx * x + c.dz * z > 23 && Math.abs(c.dx * z + c.dz * x) < 18) ||
        tile.cuts.find((c) => c.axial);
      const neighbor = portal && get(i + portal.dx, j + portal.dz);
      view.draw(tile, player, clock, neighbor);
    }
    requestAnimationFrame(frame);
  }
  document.documentElement.classList.add('running');
  resume();
  refresh();
  requestAnimationFrame(frame);
}
start().catch(fail);
