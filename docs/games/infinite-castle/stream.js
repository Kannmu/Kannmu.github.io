import { BAND_HEIGHT, WIDTH, LEVEL, bandAt, bandBase, coord } from './legacy/grid.js';
import { districtJobs } from './legacy/district-jobs.js';
import { seedHash } from './legacy/world-grid.js';
import { playableJobs, vistaJobs } from './vista-plan.js';
const affinityHash = key => {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  return h >>> 0;
};

export class PalaceStream {
  constructor(seed, land, coarse, wake, fail, release) {
    Object.assign(this, { seed, land, coarse, wake, fail });
    this.workerPath = `./district.worker.min.js${release}`;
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
    this.warmup = { ready: false };
    this.entryWaiters = new Map();
    this.entryRequest = 0;
    this.request = 0;
    this.focusKey = new Float64Array(14).fill(NaN);
    try {
      const hardware = Number(globalThis.navigator?.hardwareConcurrency) || 2;
      const count = Math.max(1, Math.min(coarse ? 2 : 4, hardware - 1));
      for (let n = 0; n < count; n++) {
        const worker = new Worker(new URL(this.workerPath, import.meta.url), { type: 'module' });
        const slot = { worker, job: null, index: n };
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

  reindexWorkers() {
    this.workers.sort((a, b) => a.index - b.index);
    this.workers.forEach((slot, index) => { slot.index = index; });
    this.vistaQueueMap = null;
  }

  retire(slot) {
    if (!slot.worker) return;
    clearTimeout(slot.timer);
    slot.timer = 0;
    slot.worker.terminate();
    slot.worker = null;
    if (slot.job?.type === 'entry') {
      this.entryWaiters.get(slot.job.id)?.reject(new Error('Entry worker stopped'));
      this.entryWaiters.delete(slot.job.id);
    }
    if (slot.job?.vistaBatch) for (const job of slot.job.vistaBatch) this.vistaActive.delete(job.key);
    else if (slot.job) this.active.delete(slot.job.key);
    slot.job = null;
    this.workers = this.workers.filter(item => item !== slot);
    this.reindexWorkers();
    this.scheduled = true;
  }

  stopWorkers() {
    while (this.workers.length) this.retire(this.workers[0]);
    this.scheduled = true;
  }

  dispatchEntry() {
    if (!this.entryJob || this.dead) return false;
    const slot = this.workers.find(item => !item.job);
    if (!slot) return false;
    const job = this.entryJob;
    this.entryJob = null;
    slot.job = job;
    slot.timer = setTimeout(() => {
      if (slot.job?.id !== job.id) return;
      this.retire(slot);
      const waiter = this.entryWaiters.get(job.id);
      this.entryWaiters.delete(job.id);
      waiter?.reject(new Error('Entry worker timeout'));
      this.wake();
    }, 30000);
    try { slot.worker.postMessage(job); return true; }
    catch (error) {
      this.retire(slot);
      this.entryWaiters.get(job.id)?.reject(error);
      this.entryWaiters.delete(job.id);
      return false;
    }
  }

  entryPoint(well = false) {
    if (this.dead) return Promise.reject(new Error('Stream disposed'));
    if (!this.workers.length) return Promise.reject(new Error('District workers unavailable'));
    const id = ++this.entryRequest;
    return new Promise((resolve, reject) => {
      this.entryWaiters.set(id, { resolve, reject });
      this.entryJob = { type: 'entry', id, seed: this.seed, well };
      this.scheduled = true;
      this.dispatchEntry();
      this.wake();
    });
  }

  get entryReady() {
    return Boolean(this.warmup.ready);
  }

  updateWarmupReady() {
    this.warmup.ready = !!this.entryKeys?.length && this.entryKeys.every(key => this.land.chunks.get(key)?.detail);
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
    const tier = this.view?.tier ?? 0;
    const next = [Math.floor(x / 12), Math.floor(y / (2 * LEVEL)), Math.floor(z / 12), Number(falling),
      Math.round((vx || 0) / 3), Math.round((vy || 0) / 2), Math.round((vz || 0) / 3),
      Math.floor((x - .32) / WIDTH), Math.floor((x + .32) / WIDTH), Math.floor((z - .32) / WIDTH),
      Math.floor((z + .32) / WIDTH), bandAt(y - (falling ? BAND_HEIGHT : 2.1)), bandAt(y + 2.1), tier];
    let unchanged = true;
    for (let i = 0; i < next.length; i++) if (next[i] !== this.focusKey[i]) { unchanged = false; break; }
    const heading = this.heading;
    const turned = !heading || Math.abs(Math.atan2(Math.sin(yaw - heading.yaw), Math.cos(yaw - heading.yaw))) >= Math.PI / 3 ||
      Math.abs(pitch - heading.pitch) >= Math.PI / 4;
    if (unchanged) {
      if (turned) this.heading = { yaw, pitch };
      // Rotation alone cannot evict a chunk or replace a vista wave.
      return;
    }
    if (turned) this.heading = { yaw, pitch };
    this.focusKey.set(next);
    const facing = this.heading;
    const motion = { y, yaw: facing.yaw, vx, vy, vz, topBand: Infinity, falling };
    const limit = Math.floor((this.coarse ? 26 : 40) * (1 - .11 * tier));
    const jobs = districtJobs(x, z, this.coarse, motion, this.wanted);
    const entry = [];
    for (const job of jobs) {
      job.lod = job.detail ? 0 : job.skyline ? 2 : 1;
      job.proxy = false;
      job.entry = job.cx >= next[7] && job.cx <= next[8] && job.cz >= next[9] && job.cz <= next[10] &&
        job.cy >= bandAt(y - 2.1) && job.cy <= bandAt(y + 2.1);
      if (job.entry) entry.push(job.key);
    }
    this.entryKeys = entry;
    const playable = playableJobs(jobs, { x, y, z, ...facing }, limit, this.wanted, this.coarse);
    this.wanted = new Map(playable.map(job => [job.key, job]));
    for (const key of this.deferred.keys()) if (!this.wanted.has(key)) this.deferred.delete(key);
    const last = this.vistaFocus;
    if (!last || Math.hypot(x - last.x, z - last.z) >= 54 || Math.abs(y - last.y) >= 42) {
      const retain = last && Math.hypot(x-last.x, y-last.y, z-last.z) < 180;
      this.vistaFocus = { x, y, z };
      const vista = vistaJobs({ x, y, z, ...facing });
      this.vistaWanted = new Map(vista.map(job => [job.key, job]));
      if (retain) for (const job of this.proxies.values()) {
        if (this.vistaWanted.has(job.key)) continue;
        const h = job.step / 2;
        const distance = Math.hypot(...[job.worldX-x, job.worldY-y, job.worldZ-z].map(v => Math.max(0, Math.abs(v)-h)));
        if (distance <= (job.lod === 2 ? 710 : 1670)) this.vistaWanted.set(job.key, job);
      }
      for (const key of this.vistaReady.keys()) if (!this.vistaWanted.has(key)) this.vistaReady.delete(key);
      this.retiringVista = [...this.proxies.keys()].filter(key => !this.vistaWanted.has(key));
    }
    for (let i = this.ready.length - 1; i >= 0; i--) {
      const { job } = this.ready[i];
      if (this.relevant(job)) continue;
      this.active.delete(job.key);
      this.ready.splice(i, 1);
    }
    for (const slot of this.workers) if (slot.job && slot.job.type !== 'entry' && !slot.job.vistaBatch && !this.relevant(slot.job)) this.cancel(slot);
    if (this.workers.length && this.workers.every(slot => slot.job) && jobs.some(job => job.detail && job.urgent &&
      !this.active.has(job.key) && !this.land.chunks.get(job.key)?.detail)) {
      const slot = this.workers.find(slot => slot.job.type !== 'entry' && !slot.job.vistaBatch && !slot.job.detail && !slot.job.cancelled);
      if (slot) this.cancel(slot);
    }
    this.updateWarmupReady();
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
    return wanted.detail === job.detail || job.detail && this.land.chunks.get(job.key)?.detail;
  }

  take(allowVista = false, workerIndex = -1) {
    const workerCount = Math.max(1, this.workers.length);
    const candidates = [...this.wanted.values()].filter(job =>
      workerIndex < 0 || affinityHash(job.key) % workerCount === workerIndex);
    for (const job of candidates) {
      const known = this.land.chunks.get(job.key);
      if (this.active.has(job.key) || !job.detail && this.middleBytes + (this.deferred.get(job.key) ?? 1) > this.byteBudget) continue;
      if (known && (known.detail === job.detail || known.detail && job.distance < WIDTH + 24)) continue;
      if (!job.detail && allowVista) {
        const batch = this.takeVista(workerIndex);
        if (batch) return batch;
        allowVista = false;
      }
      this.active.add(job.key);
      return { ...job, id: ++this.request, seed: this.seed };
    }
    return this.takeVista(workerIndex);
  }

  takeVista(workerIndex = -1) {
    const capacity = Math.min(8, 24 - this.vistaReady.size - this.vistaActive.size);
    if (!this.view || capacity <= 0) return;
    const workerCount = Math.max(1, this.workers.length);
    if (this.vistaQueueMap !== this.vistaWanted || this.vistaQueues?.length !== workerCount) {
      this.vistaQueueMap = this.vistaWanted;
      this.vistaQueues = Array.from({length:workerCount}, () => ({jobs:[], cursor:0}));
      for (const job of this.vistaWanted.values()) this.vistaQueues[affinityHash(job.key) % workerCount].jobs.push(job);
    }
    const vistaBatch = [];
    for (const queue of workerIndex<0 ? this.vistaQueues : [this.vistaQueues[workerIndex]]) {
      while (queue.cursor < queue.jobs.length && vistaBatch.length < capacity) {
        const job = queue.jobs[queue.cursor++];
        if (this.proxies.has(job.key) || this.vistaReady.has(job.key) || this.vistaActive.has(job.key)) continue;
        this.vistaActive.add(job.key);
        vistaBatch.push({ ...job, seed: this.seedWord });
      }
      if (vistaBatch.length >= capacity) break;
    }
    if (vistaBatch.length) return { id: ++this.request, vistaBatch };
  }

  receive(job, packet) {
    if (this.dead) return;
    if (job.type === 'entry') {
      const waiter = this.entryWaiters.get(job.id);
      this.entryWaiters.delete(job.id);
      if (waiter) packet.error ? waiter.reject(new Error(packet.error)) : waiter.resolve(packet.entry);
      this.scheduled = Boolean(this.entryJob);
      this.wake();
      return;
    }
    if (job.vistaBatch) {
      if (job.cancelled || packet.cancelled) this.vistaQueueMap = null;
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
    } else {
      const rank = item => (item.detail ? -10000 : 0) + item.distance;
      const at = this.ready.findIndex(item => rank(item.job) > rank(job));
      this.ready.splice(at < 0 ? this.ready.length : at, 0, { job, ...packet });
    }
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
    this.vistaQueueMap = null;
  }

  metrics() {
    const count = [0, 0, 0];
    for (const chunk of this.land.chunks.values()) count[chunk.lod ?? +!chunk.detail]++;
    let waiting = 0;
    for (const job of this.wanted.values()) if (!this.active.has(job.key) && this.land.chunks.get(job.key)?.detail !== job.detail) waiting++;
    waiting += Math.max(0, this.vistaWanted.size - this.proxies.size - this.vistaReady.size - this.vistaActive.size);
    return { near: count[0], middle: count[1], far: count[2], vistas: this.proxies.size,
      workers: this.workers.filter(slot => slot.job).length, waiting };
  }

  pump() {
    this.installMs = 0;
    if (this.dead || this.paused) return false;
    if (!this.scheduled && !this.ready.length && !this.view?.vista?.pending) {
      if (this.preview && !this.entryReady) this.updateWarmupReady();
      return false;
    }
    this.scheduled = false;
    const installStarted = performance.now();
    const deadline = installStarted + 2.5;
    if (this.view?.vista?.advance) this.view.vista.advance(deadline);
    while (this.view && this.ready.length && performance.now() < deadline) {
      const { job, chunk, geometry } = this.ready.shift();
      this.active.delete(job.key);
      if (this.relevant(job)) {
        const previous = this.land.chunks.get(job.key);
        chunk.lod = job.lod;
        const buffers = new Set([...Object.values(chunk), ...Object.values(geometry)]
          .filter(ArrayBuffer.isView).map(a => a.buffer));
        chunk.streamBytes = [...buffers].reduce((sum,b) => sum+b.byteLength, 0);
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
    this.installMs = performance.now() - installStarted;
    let occupied = this.workers.filter(slot => slot.job).length;
    if (this.dispatchEntry()) occupied++;
    for (const slot of this.workers) {
      const packageLimit = this.view ? this.workers.length : Math.min(2,this.workers.length);
      if (slot.job || occupied + this.ready.length >= packageLimit) continue;
      const job = this.take(!this.workers.some(slot => slot.job?.vistaBatch), slot.index);
      if (!job) continue;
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
    if (!this.workers.length && typeof window !== 'undefined') throw new Error('All district workers stopped');
    this.updateWarmupReady();
    this.scheduled = Boolean(this.sweep || this.ready.length || this.vistaReady.size || this.view?.vista?.pending || this.view && this.retiringVista?.length);
    return this.scheduled;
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
    for (const { reject } of this.entryWaiters.values()) reject(new Error('Stream disposed'));
    this.entryWaiters.clear();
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
