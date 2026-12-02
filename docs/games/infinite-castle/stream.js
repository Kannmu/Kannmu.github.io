import { BAND_HEIGHT, WIDTH, LEVEL, bandAt, bandBase, coord } from '../foldlight/grid.js';
import { districtJobs } from '../foldlight/district-stream.js';

const postpone = () => globalThis.scheduler?.yield?.() ?? new Promise(resolve => setTimeout(resolve, 0));

export class PalaceStream {
  constructor(seed, land, coarse, wake, fail, release) {
    Object.assign(this, { seed, land, coarse, wake, fail });
    this.workerPath = `./district.worker.min.js${release}`;
    this.workers = [];
    this.wanted = new Map();
    this.active = new Set();
    this.ready = [];
    this.scheduled = true;
    this.preview = false;
    this.request = 0;
    this.focusKey = new Int32Array(14).fill(-2147483648);
    try {
      const count = coarse || (navigator.hardwareConcurrency || 2) < 4 ? 1 : 2;
      for (let n = 0; n < count; n++) {
        const worker = new Worker(new URL(this.workerPath, import.meta.url), { type: 'module' });
        const slot = { worker, job: null };
        this.workers.push(slot);
        worker.onmessage = ({ data }) => {
          const job = slot.job;
          if (!job || data?.id !== job.id) return;
          clearTimeout(slot.timer);
          slot.timer = 0;
          slot.job = null;
          this.receive(job, data);
        };
        worker.onerror = event => { event.preventDefault(); this.retire(slot); this.wake(); };
        worker.onmessageerror = () => { this.retire(slot); this.wake(); };
      }
    } catch { this.stopWorkers(); }
  }

  retire(slot) {
    if (!slot.worker) return;
    clearTimeout(slot.timer);
    slot.timer = 0;
    slot.worker.terminate();
    slot.worker = null;
    if (slot.job) this.active.delete(slot.job.key);
    slot.job = null;
    this.workers = this.workers.filter(item => item !== slot);
    this.scheduled = true;
  }

  stopWorkers() {
    while (this.workers.length) this.retire(this.workers[0]);
    this.scheduled = true;
  }

  setPreview(preview) {
    preview = Boolean(preview);
    if (preview === this.preview) return;
    this.preview = preview;
    this.focusKey.fill(-2147483648);
    this.scheduled = true;
  }

  focus({ x, y, z, yaw, pitch = 0, vx, vy, vz, fly, grounded }) {
    const falling = !fly && grounded === false && vy < 0;
    const look = Math.round(pitch * 4 / Math.PI);
    const next = [Math.floor(x / 6), Math.floor(y / LEVEL), Math.floor(z / 6), Math.round(yaw * 4 / Math.PI),
      Math.round((vx || 0) / 3), Math.round((vy || 0) / 2), Math.round((vz || 0) / 3),
      Math.floor((x - .32) / WIDTH), Math.floor((x + .32) / WIDTH), Math.floor((z - .32) / WIDTH),
      Math.floor((z + .32) / WIDTH), bandAt(y - (falling ? BAND_HEIGHT : 6.6)), bandAt(y + 6.6), look];
    let same = true;
    for (let i = 0; i < next.length; i++) if (next[i] !== this.focusKey[i]) { same = false; break; }
    if (same) return;
    this.focusKey.set(next);
    const motion = { y, yaw, vx, vy, vz, topBand: Infinity, falling };
    const limit = this.preview ? (this.coarse ? 8 : 12) : (this.coarse ? 32 : 46);
    const jobs = districtJobs(x, z, this.coarse, motion);
    if (look) {
      const tilt = look * Math.PI / 4, cosine = Math.cos(tilt);
      const fx = -Math.sin(yaw) * cosine, fy = Math.sin(tilt), fz = -Math.cos(yaw) * cosine;
      for (const job of jobs) {
        const dx = (job.cx + .5) * WIDTH - x, dy = bandBase(job.cy) + BAND_HEIGHT / 2 - y;
        const dz = (job.cz + .5) * WIDTH - z;
        const facing = (dx * fx + dy * fy + dz * fz) / Math.max(1, Math.hypot(dx, dy, dz));
        job.sightRank = job.distance - (job.detail ? 0 : 26 * facing);
      }
      // The visible stack has priority over other outlines, not over playable joins.
      jobs.sort((a, b) => Number(b.detail) - Number(a.detail) || a.sightRank - b.sightRank);
    }
    this.wanted = new Map(jobs.slice(0, limit).map(job => [job.key, job]));
    for (let i = this.ready.length - 1; i >= 0; i--) {
      const { job } = this.ready[i];
      if (this.relevant(job)) continue;
      this.active.delete(job.key);
      this.ready.splice(i, 1);
    }
    for (const slot of this.workers) if (slot.job && !this.relevant(slot.job)) this.cancel(slot);
    this.sweep = this.scheduled = true;
  }

  cancel(slot) {
    const job = slot.job;
    if (!job || job.cancelled) return;
    job.cancelled = true;
    try { slot.worker.postMessage({ cancel: job.id }); }
    catch { this.stopWorkers(); }
  }

  relevant(job) {
    if (job.cancelled) return false;
    const wanted = this.wanted.get(job.key);
    if (!wanted) return false;
    return wanted.detail === job.detail || job.detail && wanted.distance < WIDTH * .88;
  }

  take() {
    for (const job of this.wanted.values()) {
      if (this.active.has(job.key)) continue;
      const known = this.land.chunks.get(job.key);
      // Do not immediately swap a nearby detailed mesh back to its outline.
      if (known && (known.detail === job.detail || !job.detail && job.distance < WIDTH * .88)) continue;
      this.active.add(job.key);
      return { ...job, id: ++this.request, seed: this.seed };
    }
  }

  receive(job, packet) {
    if (this.dead) return;
    if (!this.relevant(job)) this.active.delete(job.key);
    else if (packet.error) {
      this.active.delete(job.key);
      this.fail(new Error(packet.error));
    } else this.ready.push({ job, ...packet });
    this.scheduled = true;
    this.wake();
  }

  setPaused(paused) {
    if (this.paused === paused) return;
    this.paused = paused;
    if (!paused) { this.scheduled = true; return; }
    for (const slot of this.workers) this.cancel(slot);
    for (const { job } of this.ready) this.active.delete(job.key);
    this.ready.length = 0;
  }

  pump() {
    if (this.dead || this.paused || (!this.scheduled && !this.ready.length)) return false;
    this.scheduled = false;
    while (this.view && this.ready.length) {
      const { job, chunk, geometry } = this.ready.shift();
      this.active.delete(job.key);
      if (!this.relevant(job)) continue;
      this.remove(job.key);
      this.view.install(chunk, geometry);
      this.land.install(chunk);
      break;
    }
    if (this.sweep) {
      this.sweep = false;
      for (const key of this.land.chunks.keys()) if (!this.wanted.has(key)) this.remove(key);
    }
    let occupied = this.workers.filter(slot => slot.job).length;
    for (const slot of this.workers) {
      if (slot.job || this.ready.length + occupied >= 2) continue;
      const job = this.take();
      if (!job) break;
      slot.job = job;
      slot.timer = setTimeout(() => {
        if (slot.job?.id !== job.id) return;
        this.retire(slot);
        this.wake();
      }, 30000);
      try {
        slot.worker.postMessage(job);
        occupied++;
      } catch { this.retire(slot); break; }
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
      const { buildDistrict } = await import(this.workerPath);
      const steps = buildDistrict(job);
      await postpone();
      let budget = performance.now() + 4;
      while (!this.dead && !this.paused && this.relevant(job)) {
        const step = steps.next();
        if (step.done) { this.receive(job, { id: job.id, ...step.value }); return; }
        if (performance.now() > budget) { await postpone(); budget = performance.now() + 4; }
      }
      this.active.delete(job.key);
    } catch (error) {
      this.receive(job, { error: String(error) });
    } finally {
      this.local = false;
      this.scheduled = true;
      if (!this.dead) this.wake();
    }
  }

  remove(key) {
    const chunk = this.land.chunks.get(key);
    if (chunk) { this.view?.drop(chunk); this.land.drop(key); }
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
