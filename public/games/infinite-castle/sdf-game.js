import { CELL, seedNumber, waves } from './sdf-lattice.js';
import { primitiveBuffer, spans, bvhBuffer } from './sdf-shape.js';
import { Pages, pageSlot, cameraFrame } from './sdf-pages.js';
import { Traveller } from './sdf-traveller.js';
import { D, L, BOUNCE_LEVELS, bake, reduce, bounce } from './sdf-cascade.js';
import { loadTransport } from './sdf-transport.js';
import { PRIMARY_STEPS, PRIMARY_RANGE, PROBE_BYTES, primary, inspectPrimary, probe, lighting, resolve, bloom, present } from './sdf-rays.js';
import { INSPECTION, inspectionNames, lightingView } from './sdf-inspection.js';
import { decodeProbe } from './sdf-debug-model.js';
import { GpuFrameTiming } from './frame-timing.js';

import { shapes, orientations, atlasGrid } from './sdf-assembly.js';
const BRICK_SIZE = 32;
const WORKGROUP_SIZE = 4;
const CASCADE_GROUPS = D / WORKGROUP_SIZE;
const BOUNCE_LEVEL_BYTES = D ** 3 * Float32Array.BYTES_PER_ELEMENT;
const RECENTER_DISTANCE = 24;
const PAGE_COUNT = 7 ** 3;
const PAGE_BYTES = 8 ** 3 * Uint32Array.BYTES_PER_ELEMENT;
const PAGE_TAG_BYTES = 4 * Int32Array.BYTES_PER_ELEMENT;
const TICK_OFFSET = 36;
const ORIGIN_OFFSET = 40;
const FIELD_OFFSET = ORIGIN_OFFSET + 4 * L;

function pageOccupancy(chunk) {
  // The low bit marks a resident page. The next eight cover its 4³ octants.
  let result = 1;
  for (let i = 0; i < chunk.length; i++) {
    if (!chunk[i]) continue;
    const x = i & 7, y = (i >> 3) & 7, z = i >> 6;
    result |= 2 << ((x >> 2) | ((y >> 2) << 1) | ((z >> 2) << 2));
  }
  return result;
}
const RGBA16 = 'rgba16float';
const CLEAR = { r: 0, g: 0, b: 0, a: 0 };
const MAX_IN_FLIGHT = 2;
const SCREEN_TAN = .71;
// Cap the full-resolution ray and history buffers at a 1080p-equivalent area.
const MAX_RENDER_PIXELS = 1920 * 1080;
const RESOLUTION_QUALITY = [1, .9, .8, .7, .6];
const GPU_SAMPLE_COUNT = 6;
const GPU_SAMPLE_MAX_AGE_MS = 2500;
const RESOLUTION_SETTLE_MS = 1000;
const GPU_SLOW_MS = 18;
const GPU_FAST_MS = 12;

const errorWithCode = (code, message) => Object.assign(Error(message), { code });
const positionOf = ({ x, y, z }) => [x, y, z];
const recenterKey = pos => pos.map(v => Math.floor(v / RECENTER_DISTANCE)).join(',');
const geometryView = mode => mode !== INSPECTION.lit && mode !== INSPECTION.reconstruct && !lightingView(mode);

async function createPipeline(device, label, code, formats) {
  const module = device.createShaderModule({ label, code });
  const base = { label, layout: 'auto' };
  try {
    if (!formats) return await device.createComputePipelineAsync({
      ...base, compute: { module, entryPoint: 'main' },
    });
    return await device.createRenderPipelineAsync({
      ...base,
      vertex: { module, entryPoint: 'vertex' },
      fragment: { module, entryPoint: 'main', targets: formats.map(format => ({ format })) },
    });
  } catch (error) {
    const info = await module.getCompilationInfo().catch(() => null);
    const log = info?.messages.map(m => `${m.lineNum}:${m.linePos} ${m.message}`).join('; ');
    throw new Error(`${label}: ${log || error.message}`, { cause: error });
  }
}

export async function createGame(canvas, seedText, { wellEntry = false, inspection = 0, onError = () => {}, onWake = () => {} } = {}) {
  const gpu = navigator.gpu;
  const adapter = await gpu?.requestAdapter();
  if (!adapter) throw errorWithCode('unsupported', 'WebGPU adapter unavailable');

  let device;
  if (adapter.features.has('timestamp-query')) {
    try { device = await adapter.requestDevice({ requiredFeatures: ['timestamp-query'] }); }
    catch { /* Optional timing; rendering does not require the feature. */ }
  }
  device ??= await adapter.requestDevice();
  const queue = device.queue;
  const U = GPUBufferUsage;
  const T = GPUTextureUsage;
  const owned = [];
  let pages, context, timer, targets;
  let disposed = false, paused = false, ready = false;
  let inFlight = 0, redrawPending = false, lastPose, bounceIndex = 0, bounceRemaining = 16;
  let probeRequest, probeResources, lastRenderedView = inspection, lastHistory = false;
  let requestedInspection = inspection;
  let captureAbort;
  let skippedDraws = 0;
  const stats = {
    frames: 0, gpuMs: null, cpuMs: null, chunks: 0, bytes: 0,
    width: 0, height: 0, scale: 1, steps: PRIMARY_STEPS, cascades: L, atlasMiB: 0,
    gpuResourceBytes: 0, cascadeUpdates: 0, bounceUpdates: 0,
  };
  let persistentBytes = 0;

  let rejectStartup;
  const transportAbort = new AbortController();
  const startupError = new Promise((_, reject) => { rejectStartup = reject; });
  const duringStartup = work => Promise.race([work, startupError]);

  function dispose() {
    if (disposed) return;
    disposed = true;
    transportAbort.abort();
    captureAbort?.abort(Error('Renderer closed'));
    probeRequest?.reject(Error('Renderer closed'));
    probeRequest = null;
    device.removeEventListener('uncapturederror', onGpuError);
    pages?.dispose();
    timer?.dispose();
    context?.unconfigure();
    targets?.textures.forEach(texture => texture.destroy());
    for (const resource of owned) resource.destroy();
    device.destroy();
  }

  function fail(error) {
    if (disposed) return;
    if (!ready) {
      rejectStartup(error);
      return;
    }
    dispose();
    onError(error);
  }

  function onGpuError(event) {
    event.preventDefault();
    fail(event.error);
  }

  function wake() {
    if (ready && !paused && !disposed) onWake();
  }

  function buffer(label, data, usage = U.STORAGE) {
    const upload = typeof data !== 'number';
    const size = upload ? data.byteLength : data;
    const resource = device.createBuffer({ label, size, usage });
    owned.push(resource);
    persistentBytes += size;
    if (upload) queue.writeBuffer(resource, 0, data);
    return resource;
  }

  let scopesOpen = false;
  function popStartupScopes() {
    if (!scopesOpen) return [];
    scopesOpen = false;
    return [device.popErrorScope(), device.popErrorScope(), device.popErrorScope()];
  }

  try {
    device.addEventListener('uncapturederror', onGpuError);
    device.lost.then(info => fail(errorWithCode('context', info.message || 'WebGPU device lost')));
    device.pushErrorScope('internal');
    device.pushErrorScope('out-of-memory');
    device.pushErrorScope('validation');
    scopesOpen = true;

    const format = gpu.getPreferredCanvasFormat();
    const seed = seedNumber(seedText);
    const [atlasWidth,atlasHeight,atlasDepth]=atlasGrid.map(n=>n*BRICK_SIZE);
    if (Math.max(atlasWidth, atlasHeight, atlasDepth) > device.limits.maxTextureDimension3D) {
      throw errorWithCode('unsupported', 'Module atlas exceeds the WebGPU 3D texture limit');
    }

    const cells = buffer('Resident cells', PAGE_COUNT * PAGE_BYTES, U.STORAGE | U.COPY_DST);
    const tags = buffer('Resident page tags', PAGE_COUNT * PAGE_TAG_BYTES, U.STORAGE | U.COPY_DST);
    let sweepRequested = false, residentOrigin;
    pages = new Pages(seed, (p, chunk) => {
      if(disposed)return;
      try {
        const slot=pageSlot(p);
        queue.writeBuffer(cells,slot*PAGE_BYTES,chunk);
        queue.writeBuffer(tags,slot*PAGE_TAG_BYTES,new Int32Array([...p,pageOccupancy(chunk)]));
        // Only level zero reads resident cells. Its parents reduce those
        // nodes, and estimate everything outside the finer level's bounds.
        if(residentOrigin && p.every((v,k)=>8*v<residentOrigin[k]+D && 8*v+8>residentOrigin[k]))sweepRequested=true;
      }catch(error){fail(error);}
    },wake,fail);
    // Let workers find and populate the entrance during GPU pipeline compilation.
    const entrance=pages.entry(wellEntry).then(async spawn=>{
      const page=positionOf(spawn).map(v=>Math.floor(v/(8*CELL)));
      await Promise.all(Array.from({length:27},(_,i)=>pages.get(page.map((c,k)=>c+Math.floor(i/3**k)%3-1))));
      return spawn;
    });
    entrance.catch(fail);
    const compileInspection = () => createPipeline(device, 'Analytic inspection', inspectPrimary, [RGBA16, RGBA16]);
    const transportReady = loadTransport(transportAbort.signal);
    const startupPipelines = [
      ['bake', 'Distance bricks', bake],
      ['reduce', 'Radiance hierarchy', reduce],
      ['bounce', 'Diffuse transport', bounce],
      ['primary', 'Primary SDF rays', primary, [RGBA16, RGBA16]],
      ['lighting', 'Half resolution light', lighting, [RGBA16]],
      ['resolve', 'Reconstruct and accumulate color', resolve, [RGBA16]],
      ['bloom', 'Downsample highlights', bloom, [RGBA16]],
      ['present', 'Display', present, [format]],
    ].map(async ([name, label, code, formats]) => [name, await createPipeline(device, label, code, formats)]);
    if (geometryView(inspection)) startupPipelines.push(compileInspection().then(pipeline => ['inspectPrimary', pipeline]));
    const [pipelineEntries, transport] = await duringStartup(Promise.all([Promise.all(startupPipelines), transportReady]));
    const pipes = Object.fromEntries(pipelineEntries);

    const worldField = waves(seed);
    const fieldOffsets = worldField.flat();
    const uniforms = new Float32Array(FIELD_OFFSET + fieldOffsets.length);
    const ui = new Uint32Array(uniforms.buffer);
    const si = new Int32Array(uniforms.buffer);
    uniforms.set(fieldOffsets, FIELD_OFFSET);
    ui[TICK_OFFSET + 1] = seed;

    const scene = buffer('Scene', uniforms.byteLength, U.UNIFORM | U.COPY_DST);
    const prims = buffer('Primitives', primitiveBuffer, U.STORAGE | U.COPY_DST);
    const ranges = buffer('Primitive spans', Uint32Array.from(spans.flat()), U.STORAGE | U.COPY_DST);
    const bases = buffer('Orientation bases', Float32Array.from(orientations.flatMap(b => b.flatMap(v => [...v, 0]))), U.STORAGE | U.COPY_DST);
    const nodes = buffer('Cascade nodes', D ** 3 * L * 16);
    const profiles = buffer('Surface profiles', transport.profiles, U.STORAGE | U.COPY_DST);
    const bouncePatches = buffer('First-bounce patches', transport.patches, U.STORAGE | U.COPY_DST);
    const diffuse = [0, 1].map(i => buffer(`RGB bounce ${i}`, BOUNCE_LEVEL_BYTES * BOUNCE_LEVELS, U.STORAGE | U.COPY_DST));
    const bvh = buffer('Primitive BVH', bvhBuffer, U.STORAGE | U.COPY_DST);
    const atlas = device.createTexture({
      label: 'Module brick atlas', size: [atlasWidth, atlasHeight, atlasDepth], dimension: '3d',
      format: 'rgba8unorm', usage: T.STORAGE_BINDING | T.TEXTURE_BINDING,
    });
    owned.push(atlas);
    const farField = device.createTexture({
      label: 'Filterable distant radiance', size: [D, D, D * L], dimension: '3d',
      format: 'rgba8unorm', usage: T.STORAGE_BINDING | T.TEXTURE_BINDING,
    });
    const radiance = device.createTexture({
      label: 'Filterable bounce radiance', size: [D, D, D * BOUNCE_LEVELS], dimension: '3d',
      format: 'rgba8unorm', usage: T.STORAGE_BINDING | T.TEXTURE_BINDING,
    });
    owned.push(farField, radiance);
    const atlasBytes = atlasWidth * atlasHeight * atlasDepth * 4;
    persistentBytes += atlasBytes + D ** 3 * (L + BOUNCE_LEVELS) * 4;
    stats.atlasMiB = atlasBytes / 1048576;

    const asBuffer = buffer => ({ buffer });
    const resources = {
      0: asBuffer(scene), 1: asBuffer(prims), 2: asBuffer(ranges), 3: asBuffer(bases),
      4: asBuffer(cells), 5: asBuffer(tags), 6: asBuffer(nodes), 7: asBuffer(profiles),
      8: atlas.createView(), 9: device.createSampler({ minFilter: 'linear', magFilter: 'linear' }),
      18: asBuffer(bvh), 19: farField.createView(), 20: radiance.createView(), 23: asBuffer(bouncePatches),
    };

    function bind(pass, slots, overrides = {}) {
      return device.createBindGroup({
        label: pass, layout: pipes[pass].getBindGroupLayout(0),
        entries: slots.map(binding => ({ binding, resource: overrides[binding] ?? resources[binding] })),
      });
    }

    const bakeGroup = bind('bake', [1, 2, 8, 18]);
    const reduceGroups = Array.from({ length: L }, (_, level) => {
      const selector = buffer(`Cascade level ${level}`, new Uint32Array([level, 0, 0, 0]), U.UNIFORM | U.COPY_DST);
      return bind('reduce', [0, 3, 4, 5, 6, 7, 12, 19], { 12: asBuffer(selector) });
    });
    const bounceGroups = diffuse.map((input, i) => bind('bounce', [0, 6, 10, 11, 20], {
      10: asBuffer(input), 11: asBuffer(diffuse[1 - i]),
    }));
    const primaryGroup = bind('primary', [0, 1, 2, 3, 4, 5, 9, 18, 19]);
    const bindInspection = () => bind('inspectPrimary', [0, 1, 2, 3, 4, 5, 8, 9, 18]);
    let inspectPrimaryGroup = pipes.inspectPrimary ? bindInspection() : null;
    let inspectionCompile;
    function ensureInspectionPipeline() {
      if (inspectPrimaryGroup) return Promise.resolve();
      return inspectionCompile ??= compileInspection().then(pipeline => {
        if (disposed) return;
        pipes.inspectPrimary = pipeline;
        inspectPrimaryGroup = bindInspection();
      }).finally(() => { inspectionCompile = undefined; });
    }

    function dispatch(encoder, pass, group, x, y = 1, z = 1) {
      const compute = encoder.beginComputePass();
      compute.setPipeline(pipes[pass]);
      compute.setBindGroup(0, group);
      compute.dispatchWorkgroups(x, y, z);
      compute.end();
    }

    function reduceLevel(encoder, level) {
      dispatch(encoder, 'reduce', reduceGroups[level], CASCADE_GROUPS, CASCADE_GROUPS, CASCADE_GROUPS);
    }

    function originFor(pos, level) {
      const step = CELL * 2 ** level;
      return pos.map(v => Math.floor(v / step) - D / 2);
    }

    const atlasCommands = device.createCommandEncoder();
    dispatch(atlasCommands, 'bake', bakeGroup, atlasWidth / WORKGROUP_SIZE, atlasHeight / WORKGROUP_SIZE, atlasDepth / WORKGROUP_SIZE);
    queue.submit([atlasCommands.finish()]);

    let nextLevel = L;
    let sweepPosition;
    const spawn = await duringStartup(entrance);
    const spawnPos = positionOf(spawn);

    // Seed every origin before the first frame; fresh bounce buffers are already zero.
    let requestedCenter = recenterKey(spawnPos);
    for (let level = 0; level < L; level++) si.set(originFor(spawnPos, level), ORIGIN_OFFSET + 4 * level);
    residentOrigin = si.subarray(ORIGIN_OFFSET, ORIGIN_OFFSET + 3);
    queue.writeBuffer(scene, 0, uniforms);
    const bootstrap = device.createCommandEncoder();
    for (let level = 0; level < L; level++) reduceLevel(bootstrap, level);
    queue.submit([bootstrap.finish()]);
    sweepRequested = false;
    await duringStartup(queue.onSubmittedWorkDone());

    context = canvas.getContext('webgpu');
    if (!context) throw errorWithCode('unsupported', 'WebGPU canvas unavailable');
    context.configure({ device, format, alphaMode: 'opaque' });
    if (device.features.has('timestamp-query')) timer = new GpuFrameTiming(device);

    const gpuSampleMs = timer && new Float64Array(GPU_SAMPLE_COUNT);
    let qualityLevel = 0, resolutionSince = 0, lastTimingSample;

    function adaptResolution(now, latestSample) {
      if (!latestSample || latestSample === lastTimingSample || now - resolutionSince < RESOLUTION_SETTLE_MS) return;
      lastTimingSample = latestSample;

      // Read at most the timer's bounded history. Ignore stale and pre-resize measurements.
      const since = Math.max(resolutionSince, now - GPU_SAMPLE_MAX_AGE_MS);
      let count = 0;
      for (let i = timer.samples.length - 1; i >= 0 && count < GPU_SAMPLE_COUNT; i--) {
        const { time, ms } = timer.samples[i];
        if (time >= since && Number.isFinite(ms) && ms > 0) gpuSampleMs[count++] = ms;
      }
      if (count < GPU_SAMPLE_COUNT) return;

      // The median ignores occasional expensive cascade updates; separate thresholds avoid flapping.
      gpuSampleMs.sort();
      const median = (gpuSampleMs[GPU_SAMPLE_COUNT / 2 - 1] + gpuSampleMs[GPU_SAMPLE_COUNT / 2]) / 2;
      if (median > GPU_SLOW_MS && qualityLevel < RESOLUTION_QUALITY.length - 1) qualityLevel++;
      else if (median < GPU_FAST_MS && qualityLevel > 0) qualityLevel--;
      else return;
      resolutionSince = now;
    }

    function resize(now) {
      const cssWidth = canvas.clientWidth;
      const cssHeight = canvas.clientHeight;
      const dpr = globalThis.devicePixelRatio || 1;
      const limit = device.limits.maxTextureDimension2D;
      const nativeRatio = Math.min(dpr, limit / Math.max(cssWidth, cssHeight, 1));
      const nativeWidth = Math.max(1, Math.round(cssWidth * nativeRatio));
      const nativeHeight = Math.max(1, Math.round(cssHeight * nativeRatio));
      const overBudget = nativeWidth * nativeHeight > MAX_RENDER_PIXELS;
      const baseRatio = overBudget
        ? Math.min(nativeRatio, Math.sqrt(MAX_RENDER_PIXELS / (Math.max(cssWidth, 1) * Math.max(cssHeight, 1))))
        : nativeRatio;
      // A single ratio preserves aspect ratio. Round capped dimensions down to stay within budget.
      const pixelRatio = baseRatio * (inspection ? 1 : RESOLUTION_QUALITY[qualityLevel]);
      const round = overBudget ? Math.floor : Math.round;
      const width = Math.max(1, round(cssWidth * pixelRatio));
      const height = Math.max(1, round(cssHeight * pixelRatio));
      stats.scale = pixelRatio / dpr;
      if (targets?.width === width && targets.height === height && canvas.width === width && canvas.height === height) return;

      resolutionSince = now;
      targets?.textures.forEach(texture => texture.destroy());
      canvas.width = width;
      canvas.height = height;
      targets = makeTargets(width, height);
      const targetPixels = 5 * width * height + Math.ceil(width / 2) * Math.ceil(height / 2) +
        Math.ceil(width / 4) * Math.ceil(height / 4);
      Object.assign(stats, { width, height, gpuResourceBytes: persistentBytes + 8 * targetPixels });
      lastPose = null;
    }

    function makeTargets(width, height) {
      const textures = [];
      function attachment(label, w = width, h = height) {
        const texture = device.createTexture({
          label, size: [w, h], format: RGBA16, usage: T.RENDER_ATTACHMENT | T.TEXTURE_BINDING,
        });
        textures.push(texture);
        return texture.createView();
      }
      const color = attachment('Primary color');
      const geo = [attachment('Geometry A'), attachment('Geometry B')];
      const low = attachment('Half-resolution light', Math.ceil(width / 2), Math.ceil(height / 2));
      const hist = [attachment('Light history A'), attachment('Light history B')];
      const glow = attachment('Quarter-resolution glow', Math.ceil(width / 4), Math.ceil(height / 4));
      const lightingGroups = geo.map(view => bind('lighting', [0, 1, 2, 3, 4, 5, 8, 9, 13, 14, 18, 19, 20, 23], {
        13: view, 14: color,
      }));
      const resolveGroups = geo.map((view, i) => bind('resolve', [0, 13, 14, 15, 16, 17], {
        13: view, 14: color, 15: low, 16: hist[1 - i], 17: geo[1 - i],
      }));
      const bloomGroups = hist.map(view => bind('bloom', [9, 16], { 16: view }));
      const presentGroups = hist.map(view => bind('present', [0, 9, 16, 21], { 16: view, 21: glow }));
      const inspectGroup = bind('present', [0, 9, 16, 21], { 16: color, 21: glow });
      return { width, height, textures, color, geo, low, hist, glow, lightingGroups, resolveGroups, bloomGroups, presentGroups, inspectGroup };
    }

    await duringStartup(Promise.all(popStartupScopes()).then(errors => {
      const error = errors.find(Boolean);
      if (error) throw Error(error.message);
    }));
    ready = true;
    rejectStartup = undefined;

    function takeNextLevel(pos) {
      const center = recenterKey(pos);
      if (center !== requestedCenter) {
        requestedCenter = center;
        sweepRequested = true;
      }
      if (nextLevel === L) {
        if (!sweepRequested) return -1;
        sweepRequested = false;
        sweepPosition = pos;
        nextLevel = 0;
      }
      // Changes during this sweep only request another sweep; they never restart this one.
      return nextLevel++;
    }

    function updateCascade(encoder, level) {
      const offset = ORIGIN_OFFSET + 4 * level;
      const origin = originFor(sweepPosition, level);
      if (origin.some((v, i) => v !== si[offset + i])) {
        si.set(origin, offset);
        if (level < BOUNCE_LEVELS) {
          for (const light of diffuse) encoder.clearBuffer(light, level * BOUNCE_LEVEL_BYTES, BOUNCE_LEVEL_BYTES);
        }
      }
      if (level < BOUNCE_LEVELS) bounceRemaining = 12;
      reduceLevel(encoder, level);
    }

    function render(encoder, pass, group, views, stamp = null) {
      const draw = encoder.beginRenderPass({
        colorAttachments: views.map(view => ({ view, clearValue: CLEAR, loadOp: 'clear', storeOp: 'store' })),
        ...(stamp && { timestampWrites: { querySet: stamp.queries, endOfPassWriteIndex: 1 } }),
      });
      draw.setPipeline(pipes[pass]);
      draw.setBindGroup(0, group);
      draw.draw(3);
      draw.end();
    }

    function setScene(pos, cam, prev, { width, height }, { time, frame, history, mode, capture = false }) {
      uniforms.set([
        ...pos, time, ...cam.right, 0, ...cam.top, 0, ...cam.forward, 0,
        ...prev.pos, 0, ...prev.right, 0, ...prev.top, 0, ...prev.forward, 0,
        width, height, SCREEN_TAN, +capture,
      ]);
      ui[TICK_OFFSET] = frame;
      ui[TICK_OFFSET + 2] = +history;
      ui[TICK_OFFSET + 3] = mode;
    }

    function drawPasses(encoder, mode, k, target, output, stamp) {
      const { color, geo, low, hist, glow, lightingGroups, resolveGroups, bloomGroups, presentGroups, inspectGroup } = target;
      const runLight = mode === INSPECTION.lit || lightingView(mode);
      const runResolve = !geometryView(mode);
      render(encoder, runResolve ? 'primary' : 'inspectPrimary', runResolve ? primaryGroup : inspectPrimaryGroup, [color, geo[k]]);
      if (runLight) render(encoder, 'lighting', lightingGroups[k], [low]);
      if (runResolve) render(encoder, 'resolve', resolveGroups[k], [hist[k]]);
      if (!mode) render(encoder, 'bloom', bloomGroups[k], [glow]);
      render(encoder, 'present', runResolve ? presentGroups[k] : inspectGroup, [output], stamp);
    }

    async function settleCaptureWorld(pos, signal, progress, withCaptureAbort) {
      pages.paused = false;
      pages.focus(pos);
      pages.pump();
      // A full ring replaces any stale GPU slots. No page can change between views.
      const waiting = [...pages.jobs.values()].filter(job => pages.inRange(job.p));
      progress('stream', pages.cache.size, PAGE_COUNT);
      const settled = Promise.all(waiting.map(async job => {
        await job.promise;
        if (!signal.aborted) progress('stream', pages.cache.size, PAGE_COUNT);
      }));
      await withCaptureAbort(settled, signal);
      if (disposed || pages.cache.size !== PAGE_COUNT) throw Error('Capture world did not finish loading');
    }

    async function warmCaptureLighting(pos, iterations, signal, progress) {
      const total = L + iterations;
      progress('light', 0, total);
      const encoder = device.createCommandEncoder({ label: 'Capture radiance hierarchy' });
      for (let level = 0; level < L; level++) si.set(originFor(pos, level), ORIGIN_OFFSET + 4 * level);
      for (const light of diffuse) encoder.clearBuffer(light);
      for (let level = 0; level < L; level++) reduceLevel(encoder, level);
      queue.writeBuffer(scene, 0, uniforms);
      queue.submit([encoder.finish()]);
      await queue.onSubmittedWorkDone();
      progress('light', L, total);
      bounceIndex = 0;
      for (let i = 0; i < iterations; i += 4) {
        signal.throwIfAborted();
        const commands = device.createCommandEncoder({ label: 'Capture diffuse transport' });
        for (let j = i; j < Math.min(i + 4, iterations); j++) {
          dispatch(commands, 'bounce', bounceGroups[bounceIndex], CASCADE_GROUPS, CASCADE_GROUPS, CASCADE_GROUPS * BOUNCE_LEVELS);
          bounceIndex = 1 - bounceIndex;
        }
        queue.submit([commands.finish()]);
        await queue.onSubmittedWorkDone();
        progress('light', L + Math.min(i + 4, iterations), total);
      }
      requestedCenter = recenterKey(pos);
      nextLevel = L;
      sweepRequested = false;
      bounceRemaining = 0;
    }

    async function captureFrames(options = {}, onFrame, onProgress) {
      if (disposed || captureAbort) throw Error('Capture renderer is busy or closed');
      if (typeof onFrame !== 'function') throw new TypeError('Expected an image callback');
      if (onProgress !== undefined && typeof onProgress !== 'function') throw new TypeError('Expected a progress callback');
      const abort = captureAbort = new AbortController();
      const progress = (phase, done, total) => onProgress?.({ phase, done, total });
      const previousFocus = pages.center;
      let captureTargets, image, read, lightStarted, lightFinished;
      try {
        const signal = options.signal ? AbortSignal.any([abort.signal, options.signal]) : abort.signal;
        signal.throwIfAborted();
        const api = await import('./capture-frame.js');
        signal.throwIfAborted();
        const dpr = globalThis.devicePixelRatio || 1;
        const size = [canvas.clientWidth, canvas.clientHeight].map(side => Math.max(1, Math.round(side * dpr)));
        const { pose, modes, viewport } = api.captureSettings(options, spawn, size, device.limits.maxTextureDimension2D);
        const [width, height] = viewport;
        const iterations = modes.some(name => name === 'lit' || lightingView(INSPECTION[name])) ? api.CAPTURE_BOUNCES : 0;
        const pos = positionOf(pose), cam = cameraFrame(pose), previous = { ...cam, pos };
        const inspectionReady = modes.some(name => geometryView(INSPECTION[name]))
          ? api.withCaptureAbort(ensureInspectionPipeline(), signal) : undefined;
        await Promise.all([settleCaptureWorld(pos, signal, progress, api.withCaptureAbort), inspectionReady]);
        signal.throwIfAborted();
        if (targets?.width === width && targets.height === height) captureTargets = targets;
        else captureTargets = makeTargets(width, height);
        image = device.createTexture({ label: 'Capture pixels', size: viewport, format, usage: T.RENDER_ATTACHMENT | T.COPY_SRC });
        const output = image.createView();
        const bytesPerRow = api.rgbaRowPitch(width);
        const pack = format === 'bgra8unorm' ? api.packBgraReadbackPixels : api.packReadbackPixels;
        read = device.createBuffer({ label: 'Capture readback', size: bytesPerRow * height, usage: U.COPY_DST | U.MAP_READ });
        if (iterations) {
          lightStarted = true;
          await warmCaptureLighting(pos, iterations, signal, progress);
          lightFinished = true;
        }
        const frames = [];
        progress('frames', 0, modes.length);
        for (const name of modes) {
          signal.throwIfAborted();
          const mode = INSPECTION[name];
          const encoder = device.createCommandEncoder({ label: `Capture ${name}` });
          setScene(pos, cam, previous, captureTargets, { time: 0, frame: 0, history: false, mode, capture: true });
          drawPasses(encoder, mode, 0, captureTargets, output);
          encoder.copyTextureToBuffer({ texture: image }, { buffer: read, bytesPerRow }, viewport);
          queue.writeBuffer(scene, 0, uniforms);
          queue.submit([encoder.finish()]);
          await read.mapAsync(GPUMapMode.READ);
          let pixels;
          try {
            signal.throwIfAborted();
            pixels = pack(new Uint8Array(read.getMappedRange()), width, height, bytesPerRow);
          } finally { read.unmap(); }
          const blob = await api.encodeRgbaPng(pixels, width, height, { preferOffscreen: true });
          signal.throwIfAborted();
          const frame = { mode: name, filename: `${name}.png`, width, height };
          await onFrame({ ...frame }, blob);
          signal.throwIfAborted();
          frames.push(frame);
          progress('frames', frames.length, modes.length);
        }
        return {
          pose, viewport, frames, world: { center: [...pages.center], resident: PAGE_COUNT },
          render: { fovYRadians: 2 * Math.atan(SCREEN_TAN), primaryRange: PRIMARY_RANGE, rayBudget: PRIMARY_STEPS,
            jitter: false, history: false, lightIterations: iterations },
        };
      } finally {
        // Stop any parallel stream/compile wait before restoring the live focus.
        abort.abort();
        image?.destroy();
        read?.destroy();
        if (captureTargets !== targets) captureTargets?.textures.forEach(texture => texture.destroy());
        captureAbort = null;
        if (!disposed) {
          // The capture may have used both the live attachments and lighting volumes.
          lastPose = null;
          resolutionSince = performance.now();
          pages.paused = paused;
          if (previousFocus && pages.center !== previousFocus) pages.focus(previousFocus.map(value => value * 8 * CELL));
          if (lightStarted && !lightFinished) {
            requestedCenter = null;
            nextLevel = L;
            sweepRequested = true;
          }
          if (!paused) pages.pump();
          wake();
        }
      }
    }

    function renderDebug() {
      const mode = lastRenderedView;
      const game = mode === INSPECTION.lit, light = game || lightingView(mode);
      const reconstruction = mode === INSPECTION.reconstruct;
      const { width, height, frames } = stats;
      return {
        path: game ? 'game' : light ? 'lighting' : reconstruction ? 'reconstruction' : 'geometry',
        frame: frames, viewport: [width, height], halfLight: light ? [Math.ceil(width / 2), Math.ceil(height / 2)] : null,
        history: lastHistory, jitter: game, bloom: game, adaptive: game && !!timer,
        passes: ['primary', ...(light ? ['lighting'] : []), ...(light || reconstruction ? ['resolve'] : []),
          ...(game ? ['bloom'] : []), 'present'],
        queuedDraws: inFlight, skippedDraws, range: PRIMARY_RANGE, budget: PRIMARY_STEPS,
        bake: { variants: shapes.length - 1, parts: primitiveBuffer.length / 20,
          atlasDimensions: [atlasWidth, atlasHeight, atlasDepth], brickSize: BRICK_SIZE, bvhNodes: bvhBuffer.length / 8 },
        cascade: { levels: L, gridSize: D, nextLevel: nextLevel < L ? nextLevel : null, queued: sweepRequested,
          bounceRemaining, origins: Array.from({ length: L }, (_, level) =>
            [...si.subarray(ORIGIN_OFFSET + level * 4, ORIGIN_OFFSET + level * 4 + 3)]) },
      };
    }

    async function createProbeResources() {
      pipes.probe = await createPipeline(device, 'Reticle probe', probe);
      if (disposed) return null;
      const record = buffer('Reticle probe data', PROBE_BYTES, U.STORAGE | U.COPY_SRC);
      const read = buffer('Reticle probe readback', PROBE_BYTES, U.MAP_READ | U.COPY_DST);
      const group = bind('probe', [0, 1, 2, 3, 4, 5, 8, 9, 18, 22], { 22: asBuffer(record) });
      return { record, read, group };
    }

    function sampleDebug() {
      if (paused || disposed) return Promise.reject(Error('Renderer inactive'));
      if (probeRequest) return probeRequest.promise;
      const request = {};
      request.promise = new Promise((resolve, reject) => Object.assign(request, { resolve, reject }));
      probeRequest = request;
      (probeResources ??= createProbeResources()).then(resources => {
        if (probeRequest !== request) return;
        request.resources = resources;
        wake();
      }, error => {
        if (probeRequest !== request) return;
        probeRequest = null;
        probeResources = null;
        request.reject(error);
      });
      return request.promise;
    }

    async function readProbe(request, mode, pose) {
      const { read } = request.resources;
      const render = renderDebug();
      try {
        await read.mapAsync(GPUMapMode.READ);
        if (disposed) return;
        const pixel = render.viewport.map(n => Math.floor(n / 2));
        let model;
        try { model = decodeProbe(read.getMappedRange(), pixel, worldField); }
        finally { read.unmap(); }
        const hasCell = model.termination === 'hit' || model.termination === 'unloaded';
        const world = pages.debugSnapshot(hasCell ? model.cell : null);
        if (hasCell) {
          // A worker can upload a page while the GPU record is being read.
          world.matchesSample = world.cell?.geometry === (model.module?.assembly ?? null) &&
            world.cell?.word === (model.module?.word ?? null);
        }
        request.resolve({ view: inspectionNames[mode], pose, model, world, render });
      } catch (error) { request.reject(error); }
      finally { if (probeRequest === request) probeRequest = null; }
    }

    function draw(pose, time) {
      const cpuStart = performance.now();
      if (paused || disposed || captureAbort) return;
      if (inFlight >= MAX_IN_FLIGHT) {
        skippedDraws++;
        redrawPending = true;
        return;
      }

      try {
        resize(cpuStart);
        const pos = positionOf(pose);
        pages.focus(pos);
        const cam = cameraFrame(pose);
        const prev = lastPose ?? { ...cam, pos };
        const frame = stats.frames;
        setScene(pos, cam, prev, targets, { time, frame, history: !!lastPose, mode: inspection });

        const encoder = device.createCommandEncoder();
        const stamp = timer?.begin(encoder, cpuStart);
        const runLight = !inspection || lightingView(inspection);
        const level = runLight ? takeNextLevel(pos) : -1;
        if (level !== -1) {
          updateCascade(encoder, level);
          stats.cascadeUpdates++;
        }
        if (runLight && bounceRemaining > 0) {
          dispatch(encoder, 'bounce', bounceGroups[bounceIndex], CASCADE_GROUPS, CASCADE_GROUPS, CASCADE_GROUPS * BOUNCE_LEVELS);
          bounceIndex = 1 - bounceIndex;
          bounceRemaining--;
          stats.bounceUpdates++;
        }

        drawPasses(encoder, inspection, frame & 1, targets, context.getCurrentTexture().createView(), stamp);
        timer?.finish(encoder, stamp);
        // A probe requested during compilation must match the newly selected view.
        const request = requestedInspection === inspection && probeRequest?.resources && !probeRequest.encoded ? probeRequest : null;
        if (request) {
          const { record, read, group } = request.resources;
          dispatch(encoder, 'probe', group, 1);
          encoder.copyBufferToBuffer(record, 0, read, 0, PROBE_BYTES);
          request.encoded = true;
        }
        queue.writeBuffer(scene, 0, uniforms);
        queue.submit([encoder.finish()]);
        stats.frames = frame + 1;
        lastRenderedView = inspection;
        lastHistory = !inspection && !!lastPose;
        lastPose = { ...cam, pos };
        timer?.read(stamp);

        // Bound queued camera poses; a stationary preview still needs to finish a sweep.
        inFlight++;
        queue.onSubmittedWorkDone().then(() => {
          inFlight--;
          const needsFrame = redrawPending || (runLight && (nextLevel < L || sweepRequested || bounceRemaining > 0));
          redrawPending = false;
          if (needsFrame) wake();
        }, error => {
          inFlight--;
          fail(error);
        });
        stats.chunks = pages.cache.size;
        stats.bytes = stats.chunks * PAGE_BYTES;
        const latestSample = timer?.samples.at(-1);
        stats.gpuMs = latestSample?.ms ?? null;
        if (!inspection) adaptResolution(cpuStart, latestSample);
        // Synchronous draw entry through submission and bookkeeping; never GPU wait time.
        stats.cpuMs = performance.now() - cpuStart;
        if (request) void readProbe(request, inspection, { x: pose.x, y: pose.y, z: pose.z, yaw: pose.yaw, pitch: pose.pitch });
      } catch (error) { fail(error); }
    }

    function applyInspection(mode) {
      if (disposed || inspection === mode) return;
      const changedPath = !inspection !== !mode;
      inspection = mode;
      lastPose = null;
      if (changedPath) resolutionSince = performance.now();
      wake();
    }

    return {
      spawn, stats, draw, dispose, sampleDebug, captureFrames,
      debugState() { return { world: pages.debugSnapshot(), render: renderDebug() }; },
      createPlayer(pose) { return new Traveller(pages, { ...spawn, ...pose }); },
      setInspection(mode) {
        if (disposed || requestedInspection === mode) return;
        requestedInspection = mode;
        if (!geometryView(mode) || inspectPrimaryGroup) {
          applyInspection(mode);
          return;
        }
        // Keep rendering the current view until the requested pipeline is usable.
        void ensureInspectionPipeline().then(() => {
          if (requestedInspection === mode) applyInspection(mode);
        }, error => {
          if (requestedInspection === mode) fail(error);
        });
      },
      setPaused(flag) {
        if (disposed || paused === flag) return;
        paused = pages.paused = flag;
        if (!paused) {
          lastPose = null;
          pages.pump();
        }
      },
    };
  } catch (error) {
    void Promise.allSettled(popStartupScopes());
    dispose();
    throw error;
  }
}
