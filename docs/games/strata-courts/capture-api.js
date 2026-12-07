import { createWorldDiagnostics } from './world-diagnostics.js';
import { TILE, WIDTH, bandAt, coord } from './world-native-grid.js';

const MAX_DISTRICT = Math.floor((Number.MAX_SAFE_INTEGER - 4096) / WIDTH);
const compareDistrict = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
const key = ([x, y, z]) => coord(x, z, y);
const slot = cell => cell.map(v => (v % 9 + 9) % 9).join(',');
const triple = (v, valid) => Array.isArray(v) && v.length === 3 && v.every(valid);
const integer = (name, value, min, max) => {
  if (!Number.isSafeInteger(value) || value < min || value > max) throw RangeError(`${name} must be ${min} to ${max}`);
  return value;
};

export const residentDistricts = land => [...land.chunks.values()]
  .map(c => [c.cx, c.cy ?? 0, c.cz]).sort(compareDistrict);

function sceneSpec(options, live) {
  const { source = 'seed', mobile = false, width = 960, height = 540, frames = 32 } = options;
  integer('frames', frames, 1, 128);
  if (source !== 'seed' && source !== 'live') throw RangeError('source must be seed or live');
  if (typeof mobile !== 'boolean') throw TypeError('mobile must be boolean');
  integer('width', width, 1, 2048);
  integer('height', height, 1, 2048);
  if (width * height > 2_500_000) throw RangeError('Capture exceeds 2,500,000 pixels');
  const { position, yaw, pitch } = options.camera ?? live.camera;
  if (!triple(position, n => Number.isFinite(n) && Math.abs(n) <= MAX_DISTRICT * WIDTH) ||
      !Number.isFinite(yaw) || !Number.isFinite(pitch) || Math.abs(pitch) > Math.PI / 2) throw RangeError('Invalid camera');
  const camera = { position: [...position], yaw, pitch };
  const origin = position.map(bandAt);
  const radius = source === 'live' || options.districts ? null : integer('radius', options.radius ?? 1, 0, 2);
  const far = options.far ?? (source === 'live' ? live.view.diagnostics().farDistance ?? 32 : Math.max(32, (radius ?? 2) * WIDTH));
  if (!Number.isFinite(far) || far < 8 || far > 146) throw RangeError('far must be 8 to 146 metres');
  let districts = options.districts;
  if (!districts) {
    if (source === 'live') districts = residentDistricts(live.land);
    else {
      districts = [];
      for (let x = -radius; x <= radius; x++) for (let y = -radius; y <= radius; y++) for (let z = -radius; z <= radius; z++) {
        districts.push([origin[0] + x, origin[1] + y, origin[2] + z]);
      }
    }
  }
  if (!Array.isArray(districts) || !districts.length || districts.length > 125 ||
      !districts.every(p => triple(p, Number.isSafeInteger) && p.every((v, axis) => Math.abs(v) <= MAX_DISTRICT && Math.abs(v - origin[axis]) <= 8))) {
    throw RangeError('Supply 1 to 125 XYZ districts within eight districts of the camera');
  }
  if (new Set(districts.map(slot)).size !== districts.length) throw RangeError('Districts overlap in GPU storage');
  return { source, camera, width, height, frames, far, mobile, radius, districts: districts.map(p => [...p]).sort(compareDistrict) };
}

async function generatePages(url, seed, districts) {
  const jobs = districts.map(([cx, cy, cz], id) => ({ cx, cy, cz, id, seed, detail: true, debug: true }));
  let worker;
  try { worker = new Worker(url, { type: 'module', name: 'Strata Courts capture' }); } catch { /* Use the same generator below. */ }
  if (worker) {
    try {
      return await new Promise((resolve, reject) => {
        const chunks = [];
        worker.onerror = event => { event.preventDefault(); reject(new Error(event.message || 'Capture worker could not start')); };
        worker.onmessageerror = () => reject(new Error('Cannot read the capture worker response'));
        worker.onmessage = ({ data }) => {
          if (data.id !== chunks.length || data.error || !data.chunk) { reject(new Error(data.error || 'Invalid capture worker response')); return; }
          chunks.push(data.chunk);
          if (chunks.length === jobs.length) resolve(chunks);
          else worker.postMessage(jobs[chunks.length]);
        };
        worker.postMessage(jobs[0]);
      });
    } finally { worker.terminate(); }
  }
  const { generateCooperatively } = await import(url);
  const chunks = [];
  for (const job of jobs) {
    chunks.push(await generateCooperatively(job));
  }
  return chunks;
}

async function encodePNG(rgba, width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.getContext('2d').putImageData(new ImageData(rgba, width, height), 0, 0);
  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw Error('Cannot encode capture as PNG');
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.slice('data:image/png;base64,'.length));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

const poseReport = (camera, feetMeters = null) => ({ cameraMeters: camera.position, feetMeters,
  yawRadians: camera.yaw, pitchRadians: camera.pitch });

export function launchTiming() {
  const marks = { firstDistrict: 'origin-ready', firstSubmit: 'first-submit', firstGpu: 'first-gpu-frame' };
  return Object.fromEntries(Object.entries(marks).map(([key, suffix]) => [key,
    performance.getEntriesByName(`strata-courts-${suffix}`, 'mark').at(-1)?.startTime ?? null]));
}

export function auditRay(audit, land, explorer, stream, ray, { cell, vertex } = {}) {
  const hit = ray?.status === 'hit';
  const data = audit.sample(land, explorer, stream, { cell: cell ?? (hit ? ray.cell : undefined),
    vertex, position: hit ? ray.position : undefined, focusDistrict: true });
  return { ...data, ray, tileMatch: hit && !cell && data.model.packedWord !== null ? data.model.packedWord === ray.word : null };
}

// One serial queue owns the detached GPU scene; overlapping callers cannot alter a frame mid-readback.
export function createCaptureAPI({ context, modes, rendererURL, workerURL }) {
  const catalog = new Map(modes.map(mode => [mode.key, mode]));
  const audit = createWorldDiagnostics();
  let renderer, scene, nextScene = 0, queue = Promise.resolve();
  const serial = work => {
    const result = queue.then(work);
    queue = result.catch(() => {});
    return result;
  };
  async function prepare(options, live) {
    if (options.sceneId !== undefined) {
      if (scene?.spec.sceneId !== options.sceneId) throw Error('Prepared capture scene expired; call prepare again');
      return scene;
    }
    const spec = sceneSpec(options, live);
    const fingerprint = JSON.stringify([live.seed, spec, spec.source === 'live' ? live.land.revision : 0]);
    if (scene?.fingerprint === fingerprint) return scene;
    const pages = spec.source === 'seed' ? await generatePages(workerURL, live.seed, spec.districts) :
      spec.districts.map(p => live.land.chunks.get(key(p))).map(p => p && { ...p });
    if (pages.some(p => !p)) throw Error('A requested live district is no longer loaded');
    if (!renderer) renderer = await (await import(rendererURL)).createCaptureRenderer();
    spec.sceneId = ++nextScene;
    scene = null;
    renderer.load(spec, pages);
    scene = { spec, fingerprint, land: { chunks: new Map(pages.map(c => [coord(c.cx, c.cz, c.cy), c])) } };
    return scene;
  }
  function requestedMode(mode = 'lit') {
    const value = catalog.get(mode === 'steps' ? 'traversal' : mode);
    if (!value) throw RangeError(`Unknown render mode: ${String(mode)}`);
    return value;
  }
  function read(live, ray, options, spec, land) {
    // The detached camera is not a simulated player with a collision capsule.
    const isLive = !spec;
    const camera = spec?.camera ?? live.camera;
    const [x, footY, z] = camera.position;
    const data = auditRay(audit, land, isLive ? live.explorer : { x, footY, z }, isLive ? live.stream : null, ray, options);
    if (!isLive) data.world.collision = null;
    const render = isLive ? live.view.diagnostics() : renderer.diagnostics();
    const [width, height] = render.internalSize;
    return { schemaVersion: 1, seed: live.seed, build: live.build,
      scene: spec ?? { source: 'live', camera, width, height, far: render.farDistance, mobile: live.view.coarse, districts: residentDistricts(land) },
      pose: poseReport(camera, isLive ? [live.explorer.x, live.explorer.footY, live.explorer.z] : null),
      ...data, render, launchMs: launchTiming() };
  }
  function inspectOptions(options) {
    for (const name of ['vertex', 'cell']) {
      if (options[name] !== undefined && !triple(options[name], v => Number.isSafeInteger(v) && Math.abs(v) < MAX_DISTRICT * (WIDTH / TILE))) {
        throw RangeError(`${name} must be an integer XYZ tile coordinate`);
      }
    }
  }
  return Object.freeze({
    async describe() {
      const live = context();
      return { schemaVersion: 1, seed: live.seed, build: live.build, camera: live.camera, modes: structuredClone(modes),
        render: live.view.diagnostics?.() ?? null };
    },
    prepare(options = {}) {
      return serial(async () => structuredClone((await prepare(options, context())).spec));
    },
    capture(options = {}) {
      return serial(async () => {
        const mode = requestedMode(options.mode), { spec } = await prepare(options, context());
        const { width, height } = spec, { rgba, render } = await renderer.render(mode.id);
        return { mode: { ...mode }, width, height, png: await encodePNG(rgba, width, height), render };
      });
    },
    inspect(options = {}) {
      return serial(async () => {
        inspectOptions(options);
        const live = context(), { spec, land } = await prepare(options, live);
        return read(live, await renderer.probe(), options, structuredClone(spec), land);
      });
    },
    inspectLive(options = {}) {
      return serial(async () => {
        inspectOptions(options);
        const live = context();
        if (live.session === 'playing') throw Error('Pause before sampling the live scene');
        return read(live, await live.view.probeCenter(), options, null, live.land);
      });
    },
    close() {
      return serial(() => { renderer?.close(); renderer = scene = null; });
    },
  });
}
