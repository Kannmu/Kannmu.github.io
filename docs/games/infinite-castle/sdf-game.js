import { CELL, ROT, seedNumber, waves, modules } from './sdf-lattice.js';
import { primitiveBuffer, spans, bvhBuffer } from './sdf-shape.js';
import { Pages, pageSlot, cameraFrame } from './sdf-pages.js';
import { Traveller } from './sdf-traveller.js';
import { D, L, bake, profile, reduce, bounce } from './sdf-cascade.js';
import { primary, lighting, resolve, present } from './sdf-rays.js';
import { GpuFrameTiming } from './frame-timing.js';

const ATLAS_COLUMNS = 5;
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
const WAVE_OFFSET = ORIGIN_OFFSET + 4 * L;
const RGBA16 = 'rgba16float';
const CLEAR = { r: 0, g: 0, b: 0, a: 0 };
const MAX_IN_FLIGHT = 2;

const errorWithCode = (code, message) => Object.assign(Error(message), { code });
const positionOf = ({ x, y, z }) => [x, y, z];
const recenterKey = pos => pos.map(v => Math.floor(v / RECENTER_DISTANCE)).join(',');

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

export async function createGame(canvas, seedText, { wellEntry = false, onError = () => {}, onWake = () => {} } = {}) {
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
  let inFlight = 0, redrawPending = false, lastPose, bounceIndex = 0;
  const stats = {
    frames: 0, gpuMs: null, cpuMs: null, chunks: 0, bytes: 0,
    width: 0, height: 0, scale: 1, steps: 64, cascades: L, atlasMiB: 0,
  };

  let rejectStartup;
  const startupError = new Promise((_, reject) => { rejectStartup = reject; });
  const duringStartup = work => Promise.race([work, startupError]);

  function dispose() {
    if (disposed) return;
    disposed = true;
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
    const resource = device.createBuffer({ label, size: upload ? data.byteLength : data, usage });
    owned.push(resource);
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
    const atlasRows = Math.ceil(modules.length / ATLAS_COLUMNS);
    const atlasWidth = BRICK_SIZE * ATLAS_COLUMNS;
    const atlasHeight = BRICK_SIZE * atlasRows;
    if (Math.max(atlasWidth, atlasHeight, BRICK_SIZE) > device.limits.maxTextureDimension3D) {
      throw errorWithCode('unsupported', 'Module atlas exceeds the WebGPU 3D texture limit');
    }

    const pipes = Object.fromEntries(await duringStartup(Promise.all([
      ['bake', 'Distance bricks', bake],
      ['profile', 'Directional surface integrals', profile],
      ['reduce', 'Radiance hierarchy', reduce],
      ['bounce', 'Diffuse transport', bounce],
      ['primary', 'Primary SDF rays', primary, [RGBA16, RGBA16]],
      ['lighting', 'Half resolution light', lighting, [RGBA16]],
      ['resolve', 'Reproject and filter light', resolve, [RGBA16]],
      ['present', 'Display', present, [format]],
    ].map(async ([name, label, code, formats]) => [name, await createPipeline(device, label, code, formats)]))));

    const wave = waves(seed).flat();
    const uniforms = new Float32Array(WAVE_OFFSET + wave.length);
    const ui = new Uint32Array(uniforms.buffer);
    const si = new Int32Array(uniforms.buffer);
    uniforms.set(wave, WAVE_OFFSET);
    ui[TICK_OFFSET + 1] = seed;

    const scene = buffer('Scene', uniforms.byteLength, U.UNIFORM | U.COPY_DST);
    const prims = buffer('Primitives', primitiveBuffer, U.STORAGE | U.COPY_DST);
    const ranges = buffer('Primitive spans', Uint32Array.from(spans.flat()), U.STORAGE | U.COPY_DST);
    const bases = buffer('Orientation bases', Float32Array.from(ROT.flatMap(b => b.flatMap(v => [...v, 0]))), U.STORAGE | U.COPY_DST);
    const cells = buffer('Resident cells', PAGE_COUNT * PAGE_BYTES, U.STORAGE | U.COPY_DST);
    const tags = buffer('Resident page tags', PAGE_COUNT * PAGE_TAG_BYTES, U.STORAGE | U.COPY_DST);
    const nodes = buffer('Cascade nodes', D ** 3 * L * 16);
    const profiles = buffer('Surface profiles', modules.length * 6 * 4);
    const diffuse = [0, 1].map(i => buffer(`RGB bounce ${i}`, BOUNCE_LEVEL_BYTES * L, U.STORAGE | U.COPY_DST));
    const bvh = buffer('Primitive BVH', bvhBuffer, U.STORAGE | U.COPY_DST);
    const atlas = device.createTexture({
      label: 'Module brick atlas', size: [atlasWidth, atlasHeight, BRICK_SIZE], dimension: '3d',
      format: 'rgba8unorm', usage: T.STORAGE_BINDING | T.TEXTURE_BINDING,
    });
    owned.push(atlas);
    const farField = device.createTexture({
      label: 'Filterable distant radiance', size: [D, D, D * L], dimension: '3d',
      format: 'rgba8unorm', usage: T.STORAGE_BINDING | T.TEXTURE_BINDING,
    });
    owned.push(farField);
    stats.atlasMiB = atlasWidth * atlasHeight * BRICK_SIZE * 4 / 1048576;

    const asBuffer = buffer => ({ buffer });
    const resources = {
      0: asBuffer(scene), 1: asBuffer(prims), 2: asBuffer(ranges), 3: asBuffer(bases),
      4: asBuffer(cells), 5: asBuffer(tags), 6: asBuffer(nodes), 7: asBuffer(profiles),
      8: atlas.createView(), 9: device.createSampler({ minFilter: 'linear', magFilter: 'linear' }),
      18: asBuffer(bvh), 19: farField.createView(),
    };

    function bind(pass, slots, overrides = {}) {
      return device.createBindGroup({
        label: pass, layout: pipes[pass].getBindGroupLayout(0),
        entries: slots.map(binding => ({ binding, resource: overrides[binding] ?? resources[binding] })),
      });
    }

    const bakeGroup = bind('bake', [1, 2, 8]);
    const profileGroup = bind('profile', [7, 8]);
    const reduceGroups = Array.from({ length: L }, (_, level) => {
      const selector = buffer(`Cascade level ${level}`, new Uint32Array([level, 0, 0, 0]), U.UNIFORM | U.COPY_DST);
      return bind('reduce', [0, 3, 4, 5, 6, 7, 12, 19], { 12: asBuffer(selector) });
    });
    const bounceGroups = diffuse.map((input, i) => bind('bounce', [0, 6, 10, 11], {
      10: asBuffer(input), 11: asBuffer(diffuse[1 - i]),
    }));
    const primaryGroup = bind('primary', [0, 1, 2, 3, 4, 5, 9, 18, 19]);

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
    dispatch(atlasCommands, 'bake', bakeGroup, atlasWidth / WORKGROUP_SIZE, atlasHeight / WORKGROUP_SIZE, BRICK_SIZE / WORKGROUP_SIZE);
    dispatch(atlasCommands, 'profile', profileGroup, modules.length, 6);
    queue.submit([atlasCommands.finish()]);

    let sweepRequested = false;
    let nextLevel = L;
    let sweepPosition;
    pages = new Pages(seed, (p, chunk) => {
      if (disposed) return;
      try {
        const slot = pageSlot(p);
        queue.writeBuffer(cells, slot * PAGE_BYTES, chunk);
        queue.writeBuffer(tags, slot * PAGE_TAG_BYTES, new Int32Array([...p, 1]));
        sweepRequested = true;
      } catch (error) { fail(error); }
    }, wake, fail);

    const spawn = await duringStartup(pages.entry(wellEntry));
    const spawnPos = positionOf(spawn);
    const entry = spawnPos.map(v => Math.floor(v / (8 * CELL)));
    await duringStartup(Promise.all(Array.from({ length: 27 }, (_, i) =>
      pages.get(entry.map((c, k) => c + Math.floor(i / 3 ** k) % 3 - 1)))));

    // Seed every origin before the first frame; fresh bounce buffers are already zero.
    let requestedCenter = recenterKey(spawnPos);
    for (let level = 0; level < L; level++) si.set(originFor(spawnPos, level), ORIGIN_OFFSET + 4 * level);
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

    function resize() {
      const cssWidth = canvas.clientWidth;
      const cssHeight = canvas.clientHeight;
      const dpr = globalThis.devicePixelRatio || 1;
      const limit = device.limits.maxTextureDimension2D;
      // Preserve aspect ratio if a native-DPR dimension exceeds the device limit.
      const pixelRatio = Math.min(dpr, limit / Math.max(cssWidth, cssHeight, 1));
      const width = Math.max(1, Math.round(cssWidth * pixelRatio));
      const height = Math.max(1, Math.round(cssHeight * pixelRatio));
      stats.scale = pixelRatio / dpr;
      if (targets?.width === width && targets.height === height && canvas.width === width && canvas.height === height) return;

      targets?.textures.forEach(texture => texture.destroy());
      const textures = [];
      targets = { width, height, textures };
      canvas.width = width;
      canvas.height = height;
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
      const lightingGroups = geo.map(view => diffuse.map(light => bind('lighting', [0, 1, 2, 3, 4, 5, 6, 8, 9, 10, 13, 14, 18], {
        10: asBuffer(light), 13: view, 14: color,
      })));
      const resolveGroups = geo.map((view, i) => bind('resolve', [0, 13, 15, 16, 17], {
        13: view, 15: low, 16: hist[1 - i], 17: geo[1 - i],
      }));
      const presentGroups = geo.map((view, i) => bind('present', [0, 13, 14, 16], {
        13: view, 14: color, 16: hist[i],
      }));
      Object.assign(targets, { color, geo, low, hist, lightingGroups, resolveGroups, presentGroups });
      Object.assign(stats, { width, height });
      lastPose = null;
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
        for (const light of diffuse) encoder.clearBuffer(light, level * BOUNCE_LEVEL_BYTES, BOUNCE_LEVEL_BYTES);
      }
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

    function draw(pose, time) {
      const cpuStart = performance.now();
      if (paused || disposed) return;
      if (inFlight >= MAX_IN_FLIGHT) {
        redrawPending = true;
        return;
      }

      try {
        resize();
        const pos = positionOf(pose);
        pages.focus(pos);
        const cam = cameraFrame(pose);
        const prev = lastPose ?? { ...cam, pos };
        const frame = stats.frames;
        const { width, height, color, geo, low, hist, lightingGroups, resolveGroups, presentGroups } = targets;
        uniforms.set([
          ...pos, time, ...cam.right, 0, ...cam.top, 0, ...cam.forward, 0,
          ...prev.pos, 0, ...prev.right, 0, ...prev.top, 0, ...prev.forward, 0,
          width, height, .71, 0,
        ]);
        ui[TICK_OFFSET] = frame;
        ui[TICK_OFFSET + 2] = +!!lastPose;

        const encoder = device.createCommandEncoder();
        const stamp = timer?.begin(encoder, cpuStart);
        const level = takeNextLevel(pos);
        if (level !== -1) updateCascade(encoder, level);
        // A sliced reduce sweep must not trigger extra full-volume bounce passes.
        if (frame < 12 || frame % 4 === 0) {
          dispatch(encoder, 'bounce', bounceGroups[bounceIndex], CASCADE_GROUPS, CASCADE_GROUPS, CASCADE_GROUPS * L);
          bounceIndex = 1 - bounceIndex;
        }

        const k = frame & 1;
        render(encoder, 'primary', primaryGroup, [color, geo[k]]);
        render(encoder, 'lighting', lightingGroups[k][bounceIndex], [low]);
        render(encoder, 'resolve', resolveGroups[k], [hist[k]]);
        render(encoder, 'present', presentGroups[k], [context.getCurrentTexture().createView()], stamp);
        timer?.finish(encoder, stamp);
        queue.writeBuffer(scene, 0, uniforms);
        queue.submit([encoder.finish()]);
        stats.frames = frame + 1;
        lastPose = { ...cam, pos };
        timer?.read(stamp);

        // Bound queued camera poses; a stationary preview still needs to finish a sweep.
        inFlight++;
        queue.onSubmittedWorkDone().then(() => {
          inFlight--;
          const needsFrame = redrawPending || nextLevel < L || sweepRequested;
          redrawPending = false;
          if (needsFrame) wake();
        }, error => {
          inFlight--;
          fail(error);
        });
        stats.chunks = pages.cache.size;
        stats.bytes = stats.chunks * PAGE_BYTES;
        stats.gpuMs = timer?.samples.at(-1)?.ms ?? null;
        // Synchronous draw entry through submission and bookkeeping; never GPU wait time.
        stats.cpuMs = performance.now() - cpuStart;
      } catch (error) { fail(error); }
    }

    return {
      spawn, stats, draw, dispose,
      createPlayer(pose) { return new Traveller(pages, { ...spawn, ...pose }); },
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
