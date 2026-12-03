export class GpuFrameTiming {
  constructor(device) {
    this.device = device;
    this.samples = [];
    this.slots = Array.from({ length: 3 }, () => ({
      pending: false,
      queries: device.createQuerySet({ type: 'timestamp', count: 2 }),
      resolve: device.createBuffer({ size: 16, usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC }),
      read: device.createBuffer({ size: 16, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ }),
    }));
  }
  begin(encoder, now) {
    if (now < (this.next ?? 0)) return null;
    const slot = this.slots.find(item => !item.pending);
    if (!slot) return null;
    this.next = now + 34;
    slot.pending = true;
    slot.time = now;
    const pass = encoder.beginComputePass({ timestampWrites: { querySet: slot.queries, beginningOfPassWriteIndex: 0 } });
    pass.end();
    return slot;
  }
  finish(encoder, slot) {
    if (!slot) return;
    encoder.resolveQuerySet(slot.queries, 0, 2, slot.resolve, 0);
    encoder.copyBufferToBuffer(slot.resolve, 0, slot.read, 0, 16);
  }
  read(slot) {
    if (!slot) return;
    slot.read.mapAsync(GPUMapMode.READ).then(() => {
      if (this.disposed) return;
      const [start, end] = new BigUint64Array(slot.read.getMappedRange());
      slot.read.unmap();
      const ms = Number(end - start) / 1e6;
      if (ms > 0) this.samples.push({ time: slot.time, ms });
      if (this.samples.length > 16) this.samples.shift();
    }).catch(() => {}).finally(() => { slot.pending = false; });
  }
  dispose() {
    this.disposed = true;
    for (const slot of this.slots) for (const resource of [slot.queries, slot.resolve, slot.read]) resource.destroy();
  }
}

export class GLFrameTiming {
  static create(gl) {
    const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
    return ext ? new GLFrameTiming(gl, ext) : null;
  }
  constructor(gl, ext) {
    Object.assign(this, { gl, ext });
    this.samples = [];
    this.inFlight = [];
    this.next = 0;
  }
  begin(now) {
    const { gl, ext, inFlight } = this;
    if (inFlight.length && gl.getParameter(ext.GPU_DISJOINT_EXT)) {
      for (const query of inFlight) gl.deleteQuery(query.id);
      inFlight.length = this.samples.length = 0;
    }
    while (inFlight.length && gl.getQueryParameter(inFlight[0].id, gl.QUERY_RESULT_AVAILABLE)) {
      const { id, time } = inFlight.shift();
      const ms = gl.getQueryParameter(id, gl.QUERY_RESULT) / 1e6;
      if (ms > 0) this.samples.push({ time, ms });
      if (this.samples.length > 16) this.samples.shift();
      gl.deleteQuery(id);
    }
    if (now < this.next || inFlight.length >= 4) return false;
    const id = gl.createQuery();
    if (!id) return false;
    gl.beginQuery(ext.TIME_ELAPSED_EXT, id);
    inFlight.push({ id, time: now });
    this.next = now + 34;
    return true;
  }
  end(active) {
    if (active) this.gl.endQuery(this.ext.TIME_ELAPSED_EXT);
  }
  dispose() {
    for (const { id } of this.inFlight) this.gl.deleteQuery(id);
  }
}
