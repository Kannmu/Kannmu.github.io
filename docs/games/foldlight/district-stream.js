import { BAND_HEIGHT, LEVEL, VISTA_FAR, WIDTH, bandAt, bandBase, coord } from './grid.js';

const SECTOR = WIDTH / 12, HEADING = Math.PI / 4;
const BODY_MARGIN = .32, VERTICAL_PREFETCH = 6.6;
const MIN_DETAIL_CAPACITY = 8; // Keep room for overlapping joins without retaining a full skyline.
const previewCount = coarse => coarse ? 39 : 51;
const capacities = coarse => {
  const memory = Number(globalThis.navigator?.deviceMemory) || 8;
  const tier = memory <= 2 ? 0 : memory <= 4 ? 1 : 2;
  const maxRange = coarse ? VISTA_FAR.coarse : VISTA_FAR.desktop;
  return {
    chunks: (coarse ? [28, 34, 40] : [32, 42, 52])[tier],
    detail: (coarse ? [7, 8, 9] : [7, 9, 11])[tier],
    vista: (coarse ? [68, 80, 94] : [88, 104, 126])[tier],
    far: Math.round(maxRange * [.79, .9, 1][tier]),
  };
};
const outlineRadius = coarse => WIDTH * (coarse ? 2.2 : 2.65);
const nearCount = coarse => coarse ? 5 : 7;
const lod = chunk => chunk?.detail ? 0 : chunk?.skyline ? 2 : 1;
const activeRange = ({ extended, cy, surfaceBand }, budget) =>
  extended && cy >= surfaceBand ? budget.far : 0;
const yieldToBrowser = () => globalThis.scheduler?.yield?.() ?? new Promise(resolve => setTimeout(resolve, 0));
const gapTo = (x, z, left, top) => Math.hypot(Math.max(0, left - x, x - left - WIDTH),
  Math.max(0, top - z, z - top - WIDTH));
const riseTo = (y, cy) => Math.max(0, bandBase(cy) - y, y - bandBase(cy) - BAND_HEIGHT);
const compareJobs = (a, b) => a.distance - b.distance || a.cz - b.cz || a.cx - b.cx || a.cy - b.cy;

function sampleFocus(x, z, { y, vx = 0, vy = 0, vz = 0, yaw = 0, topBand = 0, surfaceBand = topBand,
    falling = false, extended = false }) {
  const speed = Math.hypot(vx, vz);
  const lead = Math.min(WIDTH * .92, speed * 2.6);
  const sx = Math.floor(x / SECTOR), sz = Math.floor(z / SECTOR);
  const dx = lead > 0 ? Math.round((vx / speed) * lead / SECTOR) : 0;
  const dz = lead > 0 ? Math.round((vz / speed) * lead / SECTOR) : 0;
  const heading = Math.round(yaw / HEADING);
  const threeD = Number.isFinite(y), sy = threeD ? Math.floor(y / LEVEL) : 0;
  const dy = threeD ? Math.round(Math.max(-BAND_HEIGHT, Math.min(BAND_HEIGHT, vy * 2.6)) / LEVEL) : 0;
  const cy = threeD ? Math.min(topBand, bandAt(y + .0001)) : 0;
  const cx0 = Math.floor((x - BODY_MARGIN) / WIDTH), cx1 = Math.floor((x + BODY_MARGIN) / WIDTH);
  const cz0 = Math.floor((z - BODY_MARGIN) / WIDTH), cz1 = Math.floor((z + BODY_MARGIN) / WIDTH);
  // Collision reserve only spans the actual join. A falling body gets an
  // earlier candidate via its velocity, without requiring three bands at once.
  const cy0 = threeD ? Math.min(topBand, bandAt(y - VERTICAL_PREFETCH)) : cy;
  const cy1 = threeD ? Math.min(topBand, bandAt(y + VERTICAL_PREFETCH)) : cy;
  const landingBand = falling ? Math.min(topBand, bandAt(y + dy * LEVEL)) : cy;
  return { key: `${sx},${sz},${sy},${cy},${dx},${dz},${dy},${heading},${cx0},${cx1},${cz0},${cz1},${cy0},${cy1},${landingBand},${threeD},${topBand},${surfaceBand},${extended}`,
    x: (sx + .5) * SECTOR, y: threeD ? (sy + .5) * LEVEL : 0, z: (sz + .5) * SECTOR,
    dx: dx * SECTOR, dy: dy * LEVEL, dz: dz * SECTOR, yaw: heading * HEADING, cy, threeD, topBand, surfaceBand, extended,
    cx0, cx1, cz0, cz1, cy0, cy1, landingBand };
}

function planJobs({ x, y, z, dx, dy, dz, yaw, cy, threeD, topBand, surfaceBand, cx0, cx1, cz0, cz1, cy0, cy1, landingBand },
    coarse, previous, range, capacity, profile) {
  const cx = Math.floor(x / WIDTH), cz = Math.floor(z / WIDTH);
  const maxGap = outlineRadius(coarse);
  const enter = WIDTH * (profile?.detailRadius ?? (coarse ? .43 : .56)), leave = enter + WIDTH * .27;
  const near = profile?.nearCount ?? nearCount(coarse);
  const forwardX = -Math.sin(yaw), forwardZ = -Math.cos(yaw);
  const jobs = [];
  let requiredCount = 0;
  const span = threeD ? 3 : 0;
  for (let iy = cy - span; iy <= Math.min(topBand, cy + span); iy++) {
    const vertical = riseTo(y, iy);
    // Only the sky-facing band needs a long horizon. Preserve nearby tunnels
    // and all body-overlapping chunks before spending memory on the vista.
    const reach = range && iy === surfaceBand ? range + SECTOR * 2 :
      range && iy > surfaceBand ? range :
      iy >= surfaceBand || iy === cy ? maxGap :
      WIDTH * (range && cy >= surfaceBand ? (y >= 0 ? .8 : 1.16) : coarse ? 1.37 : 1.72);
    if (vertical > reach * .57 && !(iy >= cy0 && iy <= cy1)) continue;
    const x0 = Math.floor((x - reach) / WIDTH), x1 = Math.floor((x + reach) / WIDTH);
    const z0 = Math.floor((z - reach) / WIDTH), z1 = Math.floor((z + reach) / WIDTH);
    for (let iz = z0; iz <= z1; iz++) for (let ix = x0; ix <= x1; ix++) {
      const left = ix * WIDTH, top = iz * WIDTH, key = coord(ix, iz, iy);
      const horizontal = gapTo(x, z, left, top);
      const gap = Math.hypot(horizontal, vertical * 1.7);
      const center = ix === cx && iz === cz && iy === cy;
      const required = iy >= cy0 && iy <= cy1 && ix >= cx0 && ix <= cx1 && iz >= cz0 && iz <= cz1;
      if (!required && gap > reach) continue;
      if (!required && !center && profile?.present && !profile.present(ix, iz, iy)) continue;
      const approach = Math.min(gap,
        Math.hypot(gapTo(x + dx * .5, z + dz * .5, left, top), riseTo(y + dy * .5, iy) * 1.7),
        Math.hypot(gapTo(x + dx, z + dz, left, top), riseTo(y + dy, iy) * 1.7));
      const soon = Math.hypot(gapTo(x + dx * .4, z + dz * .4, left, top), riseTo(y + dy * .4, iy) * 1.7);
      const u = left + WIDTH / 2 - x, v = top + WIDTH / 2 - z;
      const landing = ix === cx && iz === cz && iy !== cy &&
        (iy === landingBand || vertical < VERTICAL_PREFETCH || riseTo(y + dy * .45, iy) < 3.2);
      const urgent = required || center || landing || (iy === cy && Math.min(gap, soon) < WIDTH * .18);
      const distance = gap * .57 + approach * .43 + .06 * Math.hypot(u, v) - .08 * (u * forwardX + v * forwardZ) +
        Math.abs(iy - cy) * 7 - (landing ? WIDTH * .32 : 0);
      const retained = previous?.get(key)?.detail && gap < leave && (iy === cy || vertical < 13);
      const inDetailRange = required || center || landing || iy === cy && (gap < enter || approach < WIDTH * .28) || retained;
      const detailRank = (center ? -1e3 : required ? -500 : landing ? -WIDTH * 1.6 : urgent ? -WIDTH : 0) +
        gap * .45 + approach * .55 - (retained ? WIDTH * .25 : 0);
      requiredCount += Number(required);
      const skyline = Boolean(range && iy >= surfaceBand && gap > WIDTH * (previous?.get(key)?.skyline ? 1.94 : 2.26));
      jobs.push({ key, cx: ix, cz: iz, cy: iy, distance: center ? -1e3 : required ? -500 + distance : distance,
        urgent, inDetailRange, detailRank, detail: false, skyline });
    }
  }
  const detail = jobs.filter(job => job.inDetailRange).sort((a, b) => a.detailRank - b.detailRank || compareJobs(a, b));
  for (const job of detail.slice(0, Math.max(near, requiredCount))) {
    job.detail = true;
    job.skyline = false;
  }
  if (jobs.length > capacity) jobs.sort((a, b) => Number(b.detail) - Number(a.detail) || compareJobs(a, b)).length = capacity;
  return jobs.sort(compareJobs);
}

export function districtJobs(x, z, coarse, motion = {}) {
  const sample = sampleFocus(x, z, motion), budget = capacities(coarse);
  const range = activeRange(sample, budget);
  return planJobs(sample, coarse, undefined, range, range ? budget.vista - 1 : previewCount(coarse));
}

export class DistrictStream {
  constructor(seed, land, view, notify, fail, coarse, release = '', profile) {
    Object.assign(this, { seed, land, view, notify, fail, coarse, profile });
    this.pool = [];
    this.wanted = new Map();
    this.inFlight = new Map();
    this.ready = [];
    this.pins = [];
    this.request = 0;
    this.budget = capacities(coarse);
    this.detailCapacity = Math.max(MIN_DETAIL_CAPACITY, this.budget.detail + (profile?.detailExtra ?? 0));
    this.chunkCapacity = this.budget.chunks;
    const workers = coarse || (globalThis.navigator?.hardwareConcurrency ?? 4) < 4 ? 1 : 2;
    try {
      for (let i = 0; i < workers; i++) {
        const worker = new Worker(new URL(`./district.worker.min.js${release}`, import.meta.url), { type: 'module' });
        const slot = { worker, job: null };
        this.pool.push(slot);
        worker.onmessage = ({ data }) => this.receive(slot, data);
        worker.onmessageerror = () => { if (slot.worker) this.fallback(); };
        worker.onerror = event => { event.preventDefault(); if (slot.worker) this.fallback(); };
      }
    } catch {
      this.fallback();
    }
  }

  retire(slot) {
    slot.worker.terminate();
    slot.worker = null;
    if (slot.job) this.release(slot.job);
    slot.job = null;
  }

  fallback() {
    if (this.dead) return;
    for (const slot of this.pool) this.retire(slot);
    this.pool.length = 0;
    this.notify();
  }

  setPins(...keys) {
    const next = [...new Set(keys)].slice(0, 2);
    if (next.length === this.pins.length && next.every((key, i) => key === this.pins[i])) return;
    this.pins = next;
    this.focusKey = null;
  }

  focus(x, z, motion = {}) {
    if (this.dead) return;
    const sample = sampleFocus(x, z, this.profile ? { ...this.profile, ...motion } : motion);
    if (sample.key === this.focusKey) return;
    this.focusKey = sample.key;
    this.x = sample.x;
    this.y = sample.y;
    this.z = sample.z;
    this.center = coord(Math.floor(x / WIDTH), Math.floor(z / WIDTH), sample.cy);
    this.surfaceBand = sample.surfaceBand;
    const range = this.horizonRange = activeRange(sample, this.budget);
    this.chunkCapacity = range ? this.budget.vista : this.budget.chunks;
    const jobs = planJobs(sample, this.coarse, this.wanted, range,
      range ? this.chunkCapacity - 1 : previewCount(this.coarse), this.profile);
    this.wanted = new Map(jobs.map(job => [job.key, job]));
    for (const key of this.pins) {
      const existing = this.wanted.get(key);
      if (existing) { existing.detail = true; existing.skyline = false; continue; }
      const [cx, cz, cy = 0] = key.split(',').map(Number);
      this.wanted.set(key, { key, cx, cz, cy, distance: Infinity, detail: true });
    }
    // Two distant anchors can use more than the planner's one spare slot.
    for (let i = jobs.length - 1; i >= 0 && this.wanted.size > this.chunkCapacity; i--) {
      if (!jobs[i].detail) this.wanted.delete(jobs[i].key);
    }
    for (let i = this.ready.length - 1; i >= 0; i--) {
      const { job } = this.ready[i];
      if (this.relevant(job)) continue;
      this.release(job);
      this.ready.splice(i, 1);
    }
    for (const slot of this.pool) if (slot.job && !this.relevant(slot.job)) this.cancel(slot);
    // An imminent crossing can take a busy slot from optional skyline work.
    if (jobs.some(job => job.detail && job.urgent && !this.inFlight.has(job.key) && !this.land.chunks.get(job.key)?.detail)) {
      if (this.pool.every(slot => slot.job && !slot.job.cancelled)) {
        const slot = this.pool.find(({ job }) => !this.wanted.get(job.key)?.urgent);
        if (slot) this.cancel(slot);
      }
      if (this.local && !this.wanted.get(this.local.key)?.urgent) this.local.cancelled = true;
    }
    this.updateVista();
    this.notify();
  }

  updateVista() {
    const range = this.horizonRange;
    if (!range) { this.view?.setVista?.(0); return; }
    const { x, z, surfaceBand } = this;
    const reach = range + SECTOR;
    let nearest = reach;
    for (let iz = Math.floor((z - reach) / WIDTH); iz <= Math.floor((z + reach) / WIDTH); iz++) {
      for (let ix = Math.floor((x - reach) / WIDTH); ix <= Math.floor((x + reach) / WIDTH); ix++) {
        if (this.land.chunks.has(coord(ix, iz, surfaceBand))) continue;
        nearest = Math.min(nearest, gapTo(x, z, ix * WIDTH, iz * WIDTH));
      }
    }
    // Leave room for movement within the focus sector. Coarsen changes while
    // filling rings so a single distant publication doesn't animate the haze.
    const shown = nearest >= reach ? range : Math.floor((nearest - SECTOR) / 12) * 12;
    this.view?.setVista?.(Math.max(0, shown));
  }

  cancel(slot) {
    if (slot.job.cancelled) return;
    slot.job.cancelled = true;
    try { slot.worker.postMessage({ cancel: slot.job.id }); }
    catch { this.fallback(); }
  }

  relevant(job) {
    const wanted = this.wanted.get(job.key);
    return !job.cancelled && wanted && (lod(job) === lod(wanted) ||
      (lod(job) > lod(wanted) && !wanted.urgent && !this.land.chunks.has(job.key)));
  }

  release(job) {
    if (this.inFlight.get(job.key) === job) this.inFlight.delete(job.key);
  }

  receive(slot, { id, error, cancelled, result }) {
    const job = slot.job;
    if (this.dead || !job || id !== job.id) return;
    slot.job = null;
    if (!this.relevant(job) || cancelled || error) {
      this.release(job);
      if (error && this.relevant(job)) this.fail(new Error(error));
    } else {
      this.ready.push({ job, result });
    }
    this.notify();
  }

  occupiedDetail() {
    let count = 0;
    for (const chunk of this.land.chunks.values()) if (chunk.detail) count++;
    for (const job of this.inFlight.values()) if (job.detail && !job.cancelled) count++;
    return count;
  }

  priority(job, atCapacity) {
    const wanted = this.wanted.get(job.key), chunk = this.land.chunks.get(job.key);
    if (job.key === this.center && job.detail) return -1e3;
    if (job.detail && wanted.urgent) return wanted.distance - WIDTH;
    if (!job.detail && chunk) return atCapacity ? wanted.distance - WIDTH * .78 : wanted.distance + WIDTH * .8;
    return wanted.distance + (job.detail && chunk ? WIDTH * .18 : 0);
  }

  take() {
    const atCapacity = this.occupiedDetail() >= this.detailCapacity;
    let best, priority = Infinity;
    for (const [key, job] of this.wanted) {
      const chunk = this.land.chunks.get(key);
      if (this.inFlight.has(key) || (chunk && lod(chunk) === lod(job)) || (atCapacity && job.detail)) continue;
      const score = this.priority(job, atCapacity);
      if (!best || score < priority) { best = job; priority = score; }
    }
    if (best) {
      best = { ...best, id: ++this.request };
      this.inFlight.set(best.key, best);
    }
    return best;
  }

  eviction(force) {
    let key, farthest = force ? -Infinity : WIDTH * .34;
    for (const [id, chunk] of this.land.chunks) {
      if (this.wanted.has(id)) continue;
      const dy = riseTo(this.y, chunk.cy ?? 0) * 1.7;
      const radius = this.horizonRange && chunk.cy >= this.surfaceBand ? this.horizonRange + SECTOR * 2 : outlineRadius(this.coarse);
      const excess = Math.hypot(gapTo(this.x, this.z, chunk.cx * WIDTH, chunk.cz * WIDTH), dy) - radius;
      if (excess > farthest) { key = id; farthest = excess; }
    }
    return key;
  }

  setPaused(paused) {
    if (this.paused === paused) return;
    this.paused = paused;
    if (paused) {
      for (const slot of this.pool) if (slot.job && !slot.job.cancelled) this.cancel(slot);
      if (this.local) this.local.cancelled = true;
    } else {
      this.notify();
    }
  }

  pump() {
    if (this.dead || this.paused || globalThis.document?.hidden) return;
    if (!this.view) {
      // The first worker loads while the WebGL module is being fetched, but
      // only the starting district may allocate geometry before the first paint.
      if (this.pool[0] && !this.inFlight.size) this.dispatch(this.pool[0], this.take());
      return;
    }
    const atCapacity = this.occupiedDetail() >= this.detailCapacity;
    const full = this.land.chunks.size >= this.chunkCapacity;
    // One scene mutation per paint: a complete replacement or a distant eviction.
    this.ready.sort((a, b) => this.priority(a.job, atCapacity) - this.priority(b.job, atCapacity));
    const next = this.ready[0];
    const evict = this.eviction(full);
    if (next && (!full || this.land.chunks.has(next.job.key))) {
      const { job, result } = this.ready.shift();
      this.release(job);
      const previous = this.land.chunks.get(job.key);
      this.view.install(result.chunk, result.geometry);
      this.land.install(result.chunk);
      if (previous) this.view.drop(previous);
      else if (result.chunk.cy === this.surfaceBand && this.horizonRange) this.updateVista();
    } else if (evict !== undefined) {
      const chunk = this.land.chunks.get(evict);
      this.view.drop(chunk);
      this.land.drop(evict);
      if (chunk.cy === this.surfaceBand && this.horizonRange) this.updateVista();
    }
    for (const slot of this.pool) {
      if (slot.job) continue;
      if (this.inFlight.size >= this.pool.length + 1) break;
      const job = this.take();
      if (!job) break;
      this.dispatch(slot, job);
    }
    if (!this.pool.length && !this.local && !this.ready.length) {
      const job = this.take();
      if (job) this.runLocal(job);
    }
    if (this.ready.length || (evict !== undefined && this.land.chunks.size > this.chunkCapacity) ||
      this.eviction(false) !== undefined) this.notify();
  }

  dispatch(slot, job) {
    if (!job) return;
    slot.job = job;
    try { slot.worker.postMessage({ id: job.id, seed: this.seed, cx: job.cx, cz: job.cz, cy: job.cy,
      detail: job.detail, skyline: job.skyline }); }
    catch { this.fallback(); }
  }

  async runLocal(job) {
    this.local = job;
    try {
      const { generateSteps } = await import('./district-mesh.js');
      const steps = generateSteps({ ...job, seed: this.seed });
      // Clock budget rather than a fixed batch count: dense modules take longer.
      const slice = this.coarse ? 2 : 3;
      await yieldToBrowser();
      let deadline = performance.now() + slice;
      while (!this.dead && !this.paused && !globalThis.document?.hidden && this.relevant(job)) {
        const step = steps.next();
        if (step.done) { this.receive({ job }, { id: job.id, result: step.value }); return; }
        if (performance.now() >= deadline) {
          await yieldToBrowser();
          deadline = performance.now() + slice;
        }
      }
    } catch (error) {
      if (!this.dead && this.relevant(job)) this.fail(error);
    } finally {
      if (!this.ready.some(entry => entry.job === job)) this.release(job);
      this.local = false;
      if (!this.dead) this.notify();
    }
  }

  dispose() {
    if (this.dead) return;
    this.dead = true;
    for (const slot of this.pool) this.retire(slot);
    this.pool.length = this.ready.length = 0;
    this.inFlight.clear();
    this.wanted.clear();
    for (const [key, chunk] of this.land.chunks) {
      this.view?.drop(chunk);
      this.land.drop(key);
    }
  }
}
