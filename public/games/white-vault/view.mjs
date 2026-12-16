import { image, print, transport, probes, nearCount, rays } from './shaders.mjs';

export async function renderer(canvas, fail) {
  const adapter = await navigator.gpu?.requestAdapter({ powerPreference: 'high-performance' });
  if (!adapter) throw Error('White Vault needs WebGPU in a secure context.');
  const gpu = await adapter.requestDevice();
  gpu.lost.then((info) => fail(Error(info.message)));
  gpu.onuncapturederror = (e) => fail(e.error);
  const surface = canvas.getContext('webgpu');
  const format = navigator.gpu.getPreferredCanvasFormat();
  surface.configure({ device: gpu, format, alphaMode: 'opaque' });
  const { STORAGE, UNIFORM, COPY_DST } = GPUBufferUsage;
  const buffer = (label, bytes, usage = STORAGE) => {
    const b = gpu.createBuffer({ label, size: bytes.byteLength ?? bytes, usage: usage | COPY_DST });
    if (bytes.byteLength) gpu.queue.writeBuffer(b, 0, bytes);
    return b;
  };
  const group = (pipeline, index, ...entries) =>
    gpu.createBindGroup({
      layout: pipeline.getBindGroupLayout(index),
      entries: entries.flatMap((v, binding) =>
        v ? [{ binding, resource: v instanceof GPUBuffer ? { buffer: v } : v }] : [],
      ),
    });
  const shader = (label, code) => gpu.createShaderModule({ label, code });
  const compute = (module, entryPoint) =>
    gpu.createComputePipelineAsync({ label: entryPoint, layout: 'auto', compute: { module, entryPoint } });
  const bake = shader('Limestone', transport),
    paper = shader('Silver', print);
  const [mark, connect, scatter, smooth, develop, adapt, display] = await Promise.all([
    compute(bake, 'mark'),
    compute(bake, 'connect'),
    compute(bake, 'scatter'),
    compute(bake, 'smoothFlux'),
    compute(shader('Vault', image), 'develop'),
    compute(paper, 'adapt'),
    gpu.createRenderPipelineAsync({
      layout: 'auto',
      vertex: { module: paper, entryPoint: 'vertex' },
      fragment: { module: paper, entryPoint: 'fragment', targets: [{ format }] },
    }),
  ]);
  const dirs = new Float32Array(rays * 4);
  for (let k = 0; k < rays; k++) {
    const y = (2 * k + 1) / rays - 1,
      r = Math.sqrt(1 - y * y),
      a = k * 2.39996323;
    dirs.set([Math.cos(a) * r, y, Math.sin(a) * r, 0], 4 * k);
  }
  const directions = buffer('Hemispheres', dirs, UNIFORM),
    edges = buffer('Light paths', nearCount * rays * 4);
  const batch = buffer('Range', 16, UNIFORM),
    bounds = buffer('Camera', 128, UNIFORM),
    exposure = buffer('Exposure', 4);
  const sampler = gpu.createSampler({ minFilter: 'linear', magFilter: 'linear' });
  function dispatch(encoder, pipeline, groups, x, y = 1) {
    const pass = encoder.beginComputePass();
    pass.setPipeline(pipeline);
    groups.forEach((g, i) => {
      if (g) pass.setBindGroup(i, g);
    });
    pass.dispatchWorkgroups(x, y);
    pass.end();
  }
  const submit = (encoder) => gpu.queue.submit([encoder.finish()]);
  let current,
    previous,
    film,
    render,
    measure,
    present,
    busy = 0,
    progress = 1;
  async function build(f) {
    const solids = buffer('Solids', f.packed),
      refs = buffer('Intervals', f.refs),
      radiance = buffer('Static radiance page', f.radiance);
    const a = buffer('Incident', probes * 32),
      b = buffer('Exitant', probes * 32);
    const scene = (p) => group(p, 0, solids, refs);
    const emit = [scene(connect), group(connect, 1, edges, a, null, directions, batch)];
    const bounce = (from, to) => [group(scatter, 0), group(scatter, 1, edges, from, to, directions, batch)];
    const forward = bounce(a, b),
      back = bounce(b, a);
    let encoder = gpu.createCommandEncoder();
    dispatch(encoder, mark, [scene(mark), group(mark, 1, null, null, a)], Math.ceil(probes / 64));
    // At most one bounded piece of the new solve per animation frame, and
    // no backlog on a slow adapter. The initial solve has no competing view.
    async function slice(start, first, end, pipeline, groups, x, y) {
      if (current) await new Promise(requestAnimationFrame);
      gpu.queue.writeBuffer(batch, 0, new Uint32Array([start, first, end, 0]));
      dispatch(encoder, pipeline, groups, x, y);
      submit(encoder);
      await gpu.queue.onSubmittedWorkDone();
      encoder = gpu.createCommandEncoder();
    }
    const stride = current ? 4096 : 24576;
    // No edge connects the two lattices. Reuse the larger graph's scratch
    // space for the smaller graph instead of keeping both on the device.
    for (const [first, end] of [
      [0, nearCount],
      [nearCount, probes],
    ]) {
      for (let start = first; start < end; start += stride) {
        await slice(start, first, end, connect, emit, Math.min(stride, end - start));
      }
      const chunk = current ? 98304 : end - first;
      for (let k = 0; k < 10; k++) {
        for (let start = first; start < end; start += chunk) {
          const stop = Math.min(start + chunk, end);
          await slice(start, first, stop, scatter, k % 2 ? back : forward, 4096, Math.ceil((stop - start) / 4096));
        }
      }
    }
    const filter = [scene(smooth), group(smooth, 1, null, a, b, null, batch)];
    const chunk = current ? 16384 : probes;
    for (let start = 0; start < probes; start += chunk) {
      await slice(start, 0, probes, smooth, filter, Math.ceil(Math.min(chunk, probes - start) / 64));
    }
    a.destroy();
    return { f, solids, refs, radiance, light: b, scene: scene(develop) };
  }
  function install(next) {
    previous?.light.destroy();
    if (current) {
      const { ox, oz } = current.f;
      previous = { ox, oz, light: current.light };
      current.solids.destroy();
      current.refs.destroy();
      current.radiance.destroy();
      progress = 0;
    }
    current = next;
    render = null;
  }
  function draw(player, time, dt, waterSignal = [0, 0, 0, 0]) {
    if (busy >= 2) return;
    const { ox, oz } = current.f;
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    const scale = Math.min(
      devicePixelRatio,
      Math.sqrt(1500000 / (w * h)),
      gpu.limits.maxTextureDimension2D / Math.max(w, h),
    );
    const width = Math.max(1, Math.round(w * scale)),
      height = Math.max(1, Math.round(h * scale));
    if (!film || width !== canvas.width || height !== canvas.height) {
      canvas.width = width;
      canvas.height = height;
      film?.destroy();
      film = gpu.createTexture({
        size: [width, height],
        format: 'rgba16float',
        usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING,
      });
      measure = group(adapt, 0, film.createView(), exposure, bounds);
      present = group(display, 0, film.createView(), null, bounds, sampler, exposure);
      render = null;
    }
    progress = Math.min(1, progress + dt * 1.35);
    if (previous && progress === 1) {
      previous.light.destroy();
      previous = null;
      render = null;
    }
    render ??= group(
      develop,
      1,
      current.light,
      bounds,
      film.createView(),
      previous?.light ?? current.light,
      current.radiance,
    );
    const anchor = previous ?? current.f;
    const { x, eye, z, yaw, pitch } = player;
    const c = Math.cos(yaw),
      s = Math.sin(yaw),
      l = Math.cos(pitch),
      t = Math.sin(pitch);
    const angle = Math.max(0.655, (0.586 * h) / w);
    gpu.queue.writeBuffer(
      bounds,
      0,
      new Float32Array([
        x - ox,
        eye,
        z - oz,
        time,
        c,
        0,
        s,
        (angle * w) / h,
        -s * t,
        l,
        c * t,
        angle,
        s * l,
        t,
        -c * l,
        dt,
        ox,
        oz,
        width,
        height,
        ox - anchor.ox,
        0,
        oz - anchor.oz,
        progress,
        waterSignal[0] - ox,
        waterSignal[1] - oz,
        waterSignal[2],
        waterSignal[3],
        current.f.radianceGain ?? 0.24,
        0,
        0,
        0,
      ]),
    );
    const encoder = gpu.createCommandEncoder();
    dispatch(encoder, develop, [current.scene, render], Math.ceil(width / 8), Math.ceil(height / 8));
    dispatch(encoder, adapt, [measure], 1);
    const pass = encoder.beginRenderPass({
      colorAttachments: [{ view: surface.getCurrentTexture().createView(), loadOp: 'clear', storeOp: 'store' }],
    });
    pass.setPipeline(display);
    pass.setBindGroup(0, present);
    pass.draw(3);
    pass.end();
    submit(encoder);
    busy++;
    gpu.queue.onSubmittedWorkDone().then(() => busy--);
  }
  return { build, install, draw };
}
