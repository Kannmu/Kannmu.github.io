import { WIDTH, LEVEL, bandAt, coord } from '../foldlight/grid.js';
import { districtJobs } from '../foldlight/district-stream.js';

const workerURL = new URL('./district.js', import.meta.url);
const postpone = () => globalThis.scheduler?.yield?.() ?? new Promise(resolve => setTimeout(resolve, 0));

export class PalaceStream {
  constructor(seed, land, view, coarse, wake, fail) {
    Object.assign(this, { seed, land, view, coarse, wake, fail });
    this.workers = [];
    this.wanted = new Map();
    this.active = new Set();
    this.ready = [];
    try {
      const count = coarse || (navigator.hardwareConcurrency || 2) < 4 ? 1 : 2;
      for (let n = 0; n < count; n++) {
        const worker = new Worker(workerURL, { type: 'module' });
        const slot = { worker, job: null };
        this.workers.push(slot);
        worker.onmessage = ({ data }) => {
          const job = slot.job;
          slot.job = null;
          if (job) this.receive(job, data);
        };
        worker.onerror = event => { event.preventDefault(); this.stopWorkers(); this.wake(); };
        worker.onmessageerror = () => { this.stopWorkers(); this.wake(); };
      }
    } catch { this.stopWorkers(); }
  }

  stopWorkers() {
    for (const { worker, job } of this.workers.splice(0)) {
      worker.terminate();
      if (job) this.active.delete(job.key);
    }
  }

  focus({ x, y, z, yaw, vx, vy, vz, fly, grounded }) {
    const falling = !fly && grounded === false && vy < 0;
    const next = [Math.floor(x / 6), Math.floor(y / LEVEL), Math.floor(z / 6), Math.floor(x / WIDTH),
      bandAt(y), Math.floor(z / WIDTH), Math.round(yaw * 2), Math.round((vx || 0) / 4),
      Math.round((vy || 0) / 4), Math.round((vz || 0) / 4), falling].join();
    if (this.focusKey === next) return;
    this.focusKey = next;
    const motion = { y, yaw, vx, vy, vz, topBand: Infinity, falling };
    const jobs = districtJobs(x, z, this.coarse, motion).slice(0, this.coarse ? 32 : 46);
    this.wanted = new Map(jobs.map(job => [job.key, job]));
  }

  take() {
    for (const job of this.wanted.values()) {
      if (this.active.has(job.key)) continue;
      const known = this.land.chunks.get(job.key);
      // Do not immediately swap a nearby detailed mesh back to its outline.
      if (known && (known.detail === job.detail || !job.detail && job.distance < WIDTH * .88)) continue;
      this.active.add(job.key);
      return { ...job, seed: this.seed };
    }
  }

  receive(job, packet) {
    if (this.dead) return;
    if (!this.wanted.has(job.key)) this.active.delete(job.key);
    else if (packet.error) {
      this.active.delete(job.key);
      this.fail(new Error(packet.error));
    } else this.ready.push({ job, ...packet });
    this.wake();
  }

  pump() {
    if (this.dead || this.paused) return false;
    while (this.ready.length) {
      const { job, chunk, geometry } = this.ready.shift();
      this.active.delete(job.key);
      if (!this.wanted.has(job.key)) continue;
      this.remove(job.key);
      this.view.install(chunk, geometry);
      this.land.install(chunk);
      break;
    }
    for (const [key] of this.land.chunks) if (!this.wanted.has(key)) this.remove(key);
    for (const slot of this.workers) {
      if (slot.job || this.ready.length >= 2) continue;
      const job = this.take();
      if (!job) break;
      slot.job = job;
      try { slot.worker.postMessage(job); } catch { this.stopWorkers(); break; }
    }
    if (!this.workers.length && !this.local && !this.ready.length) {
      const job = this.take();
      if (job) void this.runLocal(job);
    }
    return this.ready.length > 0;
  }

  async runLocal(job) {
    this.local = true;
    try {
      const { buildDistrict } = await import('./district.js');
      const steps = buildDistrict(job);
      await postpone();
      let budget = performance.now() + 4;
      while (!this.dead && !this.paused && this.wanted.has(job.key)) {
        const step = steps.next();
        if (step.done) { this.receive(job, step.value); return; }
        if (performance.now() > budget) { await postpone(); budget = performance.now() + 4; }
      }
      this.active.delete(job.key);
    } catch (error) {
      this.receive(job, { error: String(error) });
    } finally {
      this.local = false;
      if (!this.dead) this.wake();
    }
  }

  remove(key) {
    const chunk = this.land.chunks.get(key);
    if (chunk) { this.view.drop(chunk); this.land.drop(key); }
  }

  dispose() {
    this.dead = true;
    this.stopWorkers();
    this.ready.length = 0;
    this.active.clear();
    for (const key of this.land.chunks.keys()) this.remove(key);
  }
}

export const districtAt = ({ x, y, z }) => coord(Math.floor(x / WIDTH), Math.floor(z / WIDTH), bandAt(y));
