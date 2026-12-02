import { BAND_HEIGHT, WIDTH, LEVEL, bandAt, bandBase, coord } from '../foldlight/grid.js';
import { districtJobs } from '../foldlight/district-stream.js';
import { seedHash } from '../foldlight/world-grid.js';
import { playableJobs, vistaJobs } from './vista-plan.js';
import { buildVistaPacket } from './vista-proxy.js';

const postpone = () => globalThis.scheduler?.yield?.() ?? new Promise(resolve => setTimeout(resolve, 0));

export class PalaceStream {
  constructor(seed, land, coarse, wake, fail, release) {
    Object.assign(this, { seed, land, coarse, wake, fail });
    this.workerPath = `./district.worker.min.js${release}`;
    this.rayScene = Boolean(!coarse && globalThis.isSecureContext && globalThis.navigator?.gpu);
    this.workers = [];
    this.wanted = new Map();
    this.vistaWanted = new Map();
    this.seedWord = seedHash(seed);
    this.residentBytes = 0;
    this.middleBytes = 0;
    this.deferred = new Map();
    const memory = Number(globalThis.navigator?.deviceMemory) || 8;
    this.byteBudget = 1024 ** 2 * (coarse || memory <= 4 ? 40 : 72);
    this.proxies = new Map();
    this.vistaReady = new Map();
    this.vistaActive = new Set();
    this.active = new Set();
    this.ready = [];
    this.scheduled = true;
    this.preview = false;
    this.request = 0;
    this.focusKey = new Float64Array(15).fill(NaN);
    try {
      const hardware = Number(globalThis.navigator?.hardwareConcurrency) || 2;
      const count = Math.max(1, Math.min(coarse ? 2 : 4, hardware - 1));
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
    if (slot.job?.vistaBatch) for (const job of slot.job.vistaBatch) this.vistaActive.delete(job.key);
    else if (slot.job) this.active.delete(slot.job.key);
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
    this.focusKey.fill(NaN);
    this.scheduled = true;
  }

  focus({ x, y, z, yaw = 0, pitch = 0, vx, vy, vz, fly, grounded }) {
    const falling = !fly && grounded === false && vy < 0;
    const look = Math.round(pitch * 4 / Math.PI);
    const tier = this.view?.tier ?? 0;
    const next = [Math.floor(x / 6), Math.floor(y / LEVEL), Math.floor(z / 6), Math.round(yaw * 8 / Math.PI),
      Math.round((vx || 0) / 3), Math.round((vy || 0) / 2), Math.round((vz || 0) / 3),
      Math.floor((x - .32) / WIDTH), Math.floor((x + .32) / WIDTH), Math.floor((z - .32) / WIDTH),
      Math.floor((z + .32) / WIDTH), bandAt(y - (falling ? BAND_HEIGHT : 6.6)), bandAt(y + 6.6), look, tier];
    let same = true;
    for (let i = 0; i < next.length; i++) if (next[i] !== this.focusKey[i]) { same = false; break; }
    if (same) return;
    this.focusKey.set(next);
    const motion = { y, yaw, vx, vy, vz, topBand: Infinity, falling };
    const limit = this.preview ? (this.coarse ? 8 : 12) : Math.floor((this.coarse ? 26 : 40) * (1 - .11 * tier));
    const jobs = districtJobs(x, z, this.coarse, motion);
    for (const job of jobs) {
      job.lod = job.detail ? 0 : job.skyline ? 2 : 1;
      job.proxy = false;
    }
    if (look) {
      const tilt = look * Math.PI / 4, cosine = Math.cos(tilt);
      const fx = -Math.sin(yaw) * cosine, fy = Math.sin(tilt), fz = -Math.cos(yaw) * cosine;
      for (const job of jobs) {
        const dx = (job.cx + .5) * WIDTH - x, dy = bandBase(job.cy) + BAND_HEIGHT / 2 - y;
        const dz = (job.cz + .5) * WIDTH - z;
        const facing = (dx * fx + dy * fy + dz * fz) / Math.max(1, Math.hypot(dx, dy, dz));
        job.sightRank = job.distance - (job.detail ? 0 : 26 * facing);
      }
      jobs.sort((a, b) => a.lod - b.lod || a.sightRank - b.sightRank);
    } else jobs.sort((a, b) => a.lod - b.lod || a.distance - b.distance);
    const playable = this.preview ? jobs.slice(0, limit) : playableJobs(jobs, { x,y,z,yaw,pitch }, limit, this.wanted, this.coarse);
    this.wanted = new Map(playable.map(job => [job.key, job]));
    for (const key of this.deferred.keys()) if (!this.wanted.has(key)) this.deferred.delete(key);
    const vistaKey = [Math.floor(x / 20), Math.floor(y / 16), Math.floor(z / 20), next[3], look, tier, this.preview].join('/');
    if (vistaKey !== this.vistaKey) {
      this.vistaKey = vistaKey;
      const vista = this.preview ? [] : vistaJobs({ x, y, z, yaw, pitch }, this.coarse, this.vistaWanted, tier);
      this.vistaWanted = new Map(vista.map(job => [job.key, job]));
      for (const key of this.vistaReady.keys()) if (!this.vistaWanted.has(key)) this.vistaReady.delete(key);
      this.retiringVista = [...this.proxies.keys()].filter(key => !this.vistaWanted.has(key));
    }
    for (let i = this.ready.length - 1; i >= 0; i--) {
      const { job } = this.ready[i];
      if (this.relevant(job)) continue;
      this.active.delete(job.key);
      this.ready.splice(i, 1);
    }
    for (const slot of this.workers) if (slot.job && !this.relevant(slot.job)) this.cancel(slot);
    if (this.workers.length && this.workers.every(slot => slot.job) && jobs.some(job => job.detail && job.urgent &&
      !this.active.has(job.key) && !this.land.chunks.get(job.key)?.detail)) {
      const slot = this.workers.find(slot => !slot.job.detail && !slot.job.cancelled);
      if (slot) this.cancel(slot);
    }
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
    if (job.vistaBatch) return job.vistaBatch.some(item => this.vistaWanted.has(item.key));
    const wanted = this.wanted.get(job.key);
    if (!wanted) return false;
    return wanted.detail === job.detail;
  }

  take(allowVista = false) {
    for (const job of this.wanted.values()) {
      const known = this.land.chunks.get(job.key);
      if (this.active.has(job.key) || !job.detail && this.middleBytes + (this.deferred.get(job.key) ?? 1) > this.byteBudget) continue;
      if (known?.detail === job.detail) continue;
      if (!job.detail && allowVista) {
        const batch = this.takeVista();
        if (batch) return batch;
        allowVista = false;
      }
      this.active.add(job.key);
      return { ...job, id: ++this.request, seed: this.seed, rayScene: job.detail && this.rayScene };
    }
    return this.takeVista();
  }

  takeVista() {
    const capacity = Math.min(8,24-this.vistaReady.size-this.vistaActive.size);
    if (!this.view || capacity <= 0) return;
    const vistaBatch = [];
    for (const job of this.vistaWanted.values()) {
      if (this.proxies.has(job.key) || this.vistaReady.has(job.key) || this.vistaActive.has(job.key)) continue;
      this.vistaActive.add(job.key);
      vistaBatch.push({ ...job, seed: this.seedWord });
      if (vistaBatch.length === capacity) break;
    }
    if (vistaBatch.length) return { id: ++this.request, vistaBatch };
  }

  receive(job, packet) {
    if (this.dead) return;
    if (job.vistaBatch) {
      job.vistaBatch.forEach((item, i) => {
        this.vistaActive.delete(item.key);
        if (!job.cancelled && !this.paused && this.vistaWanted.has(item.key) && packet.vistaPackets?.[i]) {
          item.packet = packet.vistaPackets[i];
          this.vistaReady.set(item.key, item);
        }
      });
      if (packet.error && !job.cancelled) this.fail(new Error(packet.error));
    } else if (!this.relevant(job) || packet.cancelled) this.active.delete(job.key);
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
    this.vistaReady.clear();
  }

  pump() {
    if (this.dead || this.paused || (!this.scheduled && !this.ready.length)) return false;
    this.scheduled = false;
    const deadline = performance.now() + 2.5;
    while (this.view && this.ready.length && performance.now() < deadline) {
      this.ready.sort((a, b) => Number(b.job.detail) - Number(a.job.detail) || a.job.distance - b.job.distance);
      const { job, chunk, geometry } = this.ready.shift();
      this.active.delete(job.key);
      if (this.relevant(job)) {
        const previous = this.land.chunks.get(job.key);
        chunk.lod = job.lod;
        chunk.streamBytes = [...Object.values(chunk), ...Object.values(geometry)].reduce((bytes, attr) =>
          bytes + (ArrayBuffer.isView(attr) ? attr.byteLength : 0), 0);
        if (!chunk.detail && this.middleBytes + chunk.streamBytes > this.byteBudget) {
          this.deferred.set(job.key,chunk.streamBytes);
          if (previous?.detail) this.remove(job.key);
          continue;
        }
        this.deferred.delete(job.key);
        this.residentBytes += chunk.streamBytes - (previous?.streamBytes ?? 0);
        this.middleBytes += (chunk.detail ? 0 : chunk.streamBytes) - (previous?.detail ? 0 : previous?.streamBytes ?? 0);
        this.view.install(chunk, geometry, previous);
        this.land.install(chunk);
      }
    }
    if (this.sweep) {
      this.sweep = false;
      for (const key of this.land.chunks.keys()) if (!this.wanted.has(key)) {
        if (performance.now() >= deadline) { this.sweep = true; break; }
        this.remove(key);
      }
    }
    if (this.view) {
      while (this.retiringVista?.length && performance.now() < deadline) {
        const key = this.retiringVista.pop();
        this.view.dropProxy(key);
        this.proxies.delete(key);
      }
      while (this.vistaReady.size && performance.now() < deadline) {
        const job = this.vistaReady.values().next().value;
        this.vistaReady.delete(job.key);
        this.view.installProxy(job);
        this.proxies.set(job.key, job);
      }
    }
    let occupied = this.workers.filter(slot => slot.job).length;
    for (const slot of this.workers) {
      const packageLimit = this.view ? this.workers.length : Math.min(2,this.workers.length);
      if (slot.job || occupied + this.ready.length >= packageLimit) continue;
      const job = this.take(!this.workers.some(slot => slot.job?.vistaBatch));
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
      const job = this.take(this.request % 3 === 0);
      if (job) void this.runLocal(job);
    }
    this.scheduled = Boolean(this.sweep || this.ready.length || this.vistaReady.size || this.view && this.retiringVista?.length);
    return this.scheduled;
  }

  async runLocal(job) {
    this.local = true;
    try {
      if (job.vistaBatch) {
        const vistaPackets = [];
        for (const item of job.vistaBatch) {
          await postpone();
          if (this.dead || this.paused || !this.relevant(job)) break;
          vistaPackets.push(buildVistaPacket(item));
        }
        this.receive(job, { vistaPackets });
        return;
      }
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
    if (chunk) {
      this.residentBytes -= chunk.streamBytes ?? 0;
      if (!chunk.detail) this.middleBytes -= chunk.streamBytes ?? 0;
      this.view?.drop(chunk);
      this.land.drop(key);
    }
  }

  dispose() {
    this.dead = true;
    this.stopWorkers();
    this.ready.length = 0;
    this.active.clear();
    this.vistaReady.clear();
    this.vistaActive.clear();
    for (const key of this.proxies.keys()) this.view?.dropProxy(key);
    this.proxies.clear();
    for (const key of this.land.chunks.keys()) this.remove(key);
  }
}

export const districtAt = ({ x, y, z }) => coord(Math.floor(x / WIDTH), Math.floor(z / WIDTH), bandAt(y));
