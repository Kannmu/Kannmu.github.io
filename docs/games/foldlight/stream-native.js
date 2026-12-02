import { WIDTH, BAND_HEIGHT, coord, bandAt } from './world-native-grid.js';

// Every LOD shares the same 1 KiB tile field. Streaming priority is a property
// of the player, never a constraint on the generator or its chunk boundaries.
export class NativeStream {
  constructor({ seed, worker, workerURL, chunk }, land, view, notify, fail, coarse) {
    Object.assign(this, { seed, workerURL, land, view, notify, fail, coarse });
    const { cx = 0, cy = 0, cz = 0 } = chunk ?? {};
    this.home = { key: coord(cx, cz, cy), cx, cy, cz, detail: true };
    this.inFlight = new Map();
    this.ready = [];
    this.workers = [];
    this.wanted = new Map();
    this.serial = 0;
    this.epoch = 0;
    this.localOnly = !worker;
    if (worker) this.attach(worker);
  }

  attach(worker) {
    const slot = { worker, job: null };
    this.workers.push(slot);
    worker.onmessage = ({ data }) => this.receive(slot, data);
    worker.onerror = event => { event.preventDefault(); this.retire(slot); };
    worker.onmessageerror = () => this.retire(slot);
  }

  retire(slot) {
    slot.worker.terminate();
    if (slot.job) this.inFlight.delete(slot.job.key);
    this.workers = this.workers.filter(s => s !== slot);
    this.localOnly = !this.workers.length;
    this.notify();
  }

  receive(slot, data) {
    const job = slot.job;
    if (this.dead || !job || data.id !== job.id) return;
    slot.job = null;
    if (job.epoch === this.epoch && this.wanted.has(job.key)) {
      if (data.error) { this.inFlight.delete(job.key); this.fail(new Error(data.error)); return; }
      this.ready.push({ job, chunk: data.chunk });
    } else this.inFlight.delete(job.key);
    this.notify();
  }

  focus(x, z, { y = 0, yaw = 0, vx = 0, vz = 0, vy = 0, extended = false } = {}) {
    const cx = Math.floor(x / WIDTH), cz = Math.floor(z / WIDTH), cy = bandAt(y + .0001);
    const heading = Math.round(yaw * 4 / Math.PI), step = WIDTH / 4;
    const signature = [Math.floor(x / step), Math.floor(y / step), Math.floor(z / step),
      Math.sign(vx), Math.sign(vy), Math.sign(vz), heading, extended].join(',');
    if (signature === this.signature) return;
    this.signature = signature;
    this.focusPoint = { x, z, cy };
    const radius = extended ? (this.coarse ? 5 : 6) : 3;
    const max = extended ? (this.coarse ? 85 : 145) : (this.coarse ? 32 : 52);
    const cos = Math.cos(heading * Math.PI / 4), sin = Math.sin(heading * Math.PI / 4);
    const jobs = [];
    for (let dy = -2; dy <= 2; dy++) for (let dz = -radius; dz <= radius; dz++) for (let dx = -radius; dx <= radius; dx++) {
      const ix = cx + dx, iy = cy + dy, iz = cz + dz;
      const u = (ix + .5) * WIDTH - x, v = (iz + .5) * WIDTH - z, h = (iy + .5) * BAND_HEIGHT - y;
      const gap = Math.hypot(Math.max(0, Math.abs(u) - WIDTH / 2), Math.max(0, Math.abs(v) - WIDTH / 2),
        Math.max(0, Math.abs(h) - BAND_HEIGHT / 2) * 1.5);
      if (gap > radius * WIDTH) continue;
      const key = coord(ix, iz, iy), detail = gap < WIDTH * .78;
      const lead = Math.hypot(u - vx * 1.8, v - vz * 1.8, (h - vy * .6) * 1.6);
      const score = gap + .25 * lead + (u * sin + v * cos) * .19 + (detail ? -WIDTH : 0);
      jobs.push({ key, cx: ix, cy: iy, cz: iz, score, detail });
    }
    jobs.sort((a, b) => a.score - b.score);
    this.wanted = new Map(jobs.slice(0, max).map(job => [job.key, job]));
    // Reserve the floor of the horizon separately from the player's 3D shell.
    // Far cells need neither collision nor a CPU floor plan. These are still
    // the same WFC IDs, so looking down a street never switches to a proxy city.
    if (extended) for (const job of jobs) {
      if (job.cy !== cy || this.wanted.has(job.key)) continue;
      job.skyline = true;
      this.wanted.set(job.key, job);
    }
    this.wanted.set(this.home.key, this.home);
    this.updateVista();
    this.notify();
  }

  updateVista() {
    if (!this.focusPoint || !this.view.setVista) return;
    const { x, z, cy } = this.focusPoint, cx = Math.floor(x / WIDTH), cz = Math.floor(z / WIDTH);
    let reach = 6 * WIDTH;
    // Measure coverage, not the distance to the farthest isolated chunk.
    for (let dz = -6; dz <= 6; dz++) for (let dx = -6; dx <= 6; dx++) {
      const ix = cx + dx, iz = cz + dz;
      if (this.land.chunks.has(coord(ix, iz, cy))) continue;
      reach = Math.min(reach, Math.hypot(Math.max(0, ix * WIDTH - x, x - (ix + 1) * WIDTH),
        Math.max(0, iz * WIDTH - z, z - (iz + 1) * WIDTH)));
    }
    this.view.setVista(Math.max(12, reach));
  }

  setPaused(value) {
    if (this.paused === value) return;
    this.paused = value;
    if (!value) this.notify();
  }

  install(chunk) {
    this.view.install(this.land.install(chunk));
  }

  pump() {
    if (this.dead || this.paused) return;
    const start = performance.now();
    let changed = false;
    while (this.ready.length) {
      const { job, chunk } = this.ready.shift();
      this.inFlight.delete(job.key);
      const wanted = this.wanted.get(job.key);
      if (!wanted) continue;
      chunk.detail = wanted.detail;
      chunk.skyline = wanted.skyline === true;
      this.install(chunk);
      changed = true;
      if (performance.now() - start > 2) break;
    }
    for (const [key, chunk] of this.land.chunks) {
      if (!this.wanted.has(key)) { this.view.drop(chunk); this.land.drop(key); changed = true; }
    }
    if (changed) this.updateVista();
    // No resubmission or new WFC solution on a detail upgrade; collision comes
    // from the exact cells which were already on the GPU at outline distance.
    for (const [key, wanted] of this.wanted) {
      const chunk = this.land.chunks.get(key);
      if (chunk && wanted.detail && !chunk.detail) {
        this.land.install({ ...chunk, detail: true });
      }
    }
    if (!this.localOnly && !this.expanded && this.wanted.size) {
      this.expanded = true;
      if (!this.coarse && navigator.hardwareConcurrency >= 4) {
        try { this.attach(new Worker(this.workerURL, { type: 'module', name: 'Foldlight horizon' })); } catch { /* Use the warm worker. */ }
      }
    }
    const idle = this.localOnly ? (this.local ? [] : [{}]) : this.workers.filter(slot => !slot.job);
    for (const job of this.wanted.values()) {
      if (!idle.length || this.ready.length > 3) break;
      if (this.land.chunks.has(job.key) || this.inFlight.has(job.key)) continue;
      const slot = idle.shift();
      slot.job = { ...job, seed: this.seed, id: ++this.serial, epoch: this.epoch };
      this.inFlight.set(job.key, slot.job);
      if (!slot.worker) this.runLocal(slot);
      else try { slot.worker.postMessage(slot.job); } catch { this.retire(slot); }
    }
    if (this.ready.length) this.notify();
  }

  async runLocal(slot) {
    this.local = true;
    try {
      const { generate } = await import(this.workerURL);
      if (globalThis.scheduler?.yield) await scheduler.yield();
      else await new Promise(done => setTimeout(done, 0));
      const job = slot.job;
      if (this.dead || this.paused || !this.wanted.has(job.key)) this.inFlight.delete(job.key);
      else this.receive(slot, { id: job.id, chunk: generate(job) });
    } catch (error) { if (!this.dead) this.fail(error); }
    finally { this.local = false; if (!this.dead) this.notify(); }
  }

  dispose() {
    this.dead = true;
    this.epoch++;
    for (const { worker } of this.workers) worker.terminate();
    this.inFlight.clear();
    this.ready.length = 0;
  }
}
