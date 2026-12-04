import { WIDTH, coord, bandAt } from './world-native-grid.js';

// Every LOD shares the same 1 KiB tile field. Streaming priority is a property
// of the player, never a constraint on the generator or its chunk boundaries.
export class NativeStream {
  constructor({ seed, worker, workerURL }, land, view, notify, fail, coarse) {
    Object.assign(this, { seed, workerURL, land, view, notify, fail, coarse });
    this.inFlight = new Map();
    this.ready = [];
    this.readyHead = 0;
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

  focus(x, z, { y = 0, vx = 0, vy = 0, vz = 0, extended = false } = {}) {
    const step = WIDTH / 8;
    const signature = [x,y,z].map(v => Math.floor(v / step)).concat(
      [vx,vy,vz].map(v => Math.round(v / 2)), extended).join(',');
    if (signature === this.signature) return;
    this.signature = signature;
    const cx = Math.floor(x / WIDTH), cy = bandAt(y), cz = Math.floor(z / WIDTH);
    const cap = this.coarse ? 28 : 80;
    const budget = extended ? cap : (this.coarse ? 20 : 36);
    const near = extended ? cap - (this.coarse ? 6 : 18) : budget;
    const radius = this.coarse ? 3 : 4, jobs = [];
    const gap = d => Math.max(0, Math.abs(d) - WIDTH / 2);
    for (let dy=-radius; dy<=radius; dy++) for (let dz=-radius; dz<=radius; dz++) for (let dx=-radius; dx<=radius; dx++) {
      const ix=cx+dx, iy=cy+dy, iz=cz+dz;
      const u=(ix+.5)*WIDTH-x, v=(iy+.5)*WIDTH-y, w=(iz+.5)*WIDTH-z;
      const distance=Math.hypot(gap(u),gap(v),gap(w));
      if (distance > radius*WIDTH) continue;
      const lead=Math.hypot(u-vx*1.8,v-vy*1.8,w-vz*1.8);
      jobs.push({cx:ix,cy:iy,cz:iz,key:coord(ix,iz,iy),distance,score:distance+.32*lead});
    }
    jobs.sort((a,b)=>a.score-b.score);
    const resident=jobs.slice(0,near);
    for (const job of resident) job.detail=job.distance<WIDTH*.78;
    if (extended) {
      const far=jobs.slice(near), selected=new Set();
      // Give each octahedral sector one slot before filling the extra slots.
      // No horizon sector depends on yaw or an absolute floor index.
      const sectors=new Set();
      for (const job of far) {
        const v=[job.cx-cx,job.cy-cy,job.cz-cz];
        const m=Math.max(...v.map(Math.abs));
        const side=v.findIndex(n=>Math.abs(n)===m)*2+Number(v.find(n=>Math.abs(n)===m)>0);
        if (sectors.has(side)) continue;
        selected.add(job);sectors.add(side);
        if (sectors.size===6) break;
      }
      for (const job of far) {
        if (selected.size>=budget-near) break;
        selected.add(job);
      }
      for(const job of selected){job.skyline=true;job.detail=false;resident.push(job);}
    }
    this.wanted=new Map(resident.map(job=>[job.key,job]));
    this.pendingReconcile = this.reconcile();
    // Certify concentric spheres around the sampled position. Every chunk
    // touching a sphere must be resident, including chunks above and below.
    this.shells = jobs.sort((a,b)=>a.distance-b.distance);
    const origin=coord(cx,cz,cy);
    if (origin !== this.vistaOrigin) this.vistaRadius=0;
    this.vistaOrigin=origin;
    this.updateVista();
  }

  updateVista() {
    if (!this.shells || !this.view.setVista) return;
    const missing=this.shells.find(job=>!this.land.chunks.has(job.key));
    const certified=Math.floor((missing?.distance ?? WIDTH*3)/4)*4;
    this.vistaRadius=Math.max(this.vistaRadius,certified,12);
    this.view.setVista(this.vistaRadius);
  }

  setPaused(value) {
    if (this.paused === value) return;
    this.paused = value;
    if (!value) this.notify();
  }

  setDiagnostics(enabled) {
    this.diagnostics = Boolean(enabled);
  }

  install(chunk) {
    this.view.install(this.land.install(chunk));
  }

  // Rebuild this iterator on a focus change. A partial slice then resumes
  // against the newest wanted set instead of applying obsolete residency work.
  *reconcile() {
    for (const [key, chunk] of this.land.chunks) {
      if (!this.wanted.has(key)) {
        this.view.drop(chunk);
        this.land.drop(key);
        yield;
      }
    }
    // Detail upgrades keep using the exact same cells, without another job.
    for (const [key, wanted] of this.wanted) {
      const chunk = this.land.chunks.get(key);
      if (!chunk) continue;
      const skylineChanged = Boolean(chunk.skyline) !== Boolean(wanted.skyline);
      const detailChanged = wanted.detail && !chunk.detail;
      if (!skylineChanged && !detailChanged) continue;
      if (skylineChanged) {
        this.view.drop(chunk);
        chunk.skyline = Boolean(wanted.skyline);
        this.view.install(chunk);
      }
      if (detailChanged) {
        chunk.detail = true;
        this.land.install(chunk);
      }
      yield;
    }
  }

  pump() {
    if (this.dead || this.paused) return;
    const deadline = performance.now() + 2;
    let changed = false;
    // Retire outdated residents before installing their replacements.
    while (this.pendingReconcile) {
      if (this.pendingReconcile.next().done) this.pendingReconcile = null;
      else {
        changed = true;
        if (performance.now() >= deadline) break;
      }
    }
    while (!this.pendingReconcile && this.readyHead < this.ready.length) {
      const { job, chunk } = this.ready[this.readyHead++];
      this.inFlight.delete(job.key);
      const wanted = this.wanted.get(job.key);
      if (!wanted) continue;
      chunk.detail = wanted.detail;
      chunk.skyline = wanted.skyline === true;
      this.install(chunk);
      changed = true;
      if (performance.now() >= deadline) break;
    }
    if (changed) this.updateVista();
    if (this.readyHead === this.ready.length) {
      this.ready.length = 0;
      this.readyHead = 0;
    }
    if (!this.localOnly && !this.expanded && this.wanted.size) {
      this.expanded = true;
      if (!this.coarse && navigator.hardwareConcurrency >= 4) {
        try { this.attach(new Worker(this.workerURL, { type: 'module', name: 'Strata Courts horizon' })); } catch { /* Use the warm worker. */ }
      }
    }
    const idle = this.localOnly ? (this.local ? [] : [{}]) : this.workers.filter(slot => !slot.job);
    for (const job of this.wanted.values()) {
      if (!idle.length || this.ready.length > 3) break;
      if (this.land.chunks.has(job.key) || this.inFlight.has(job.key)) continue;
      const slot = idle.shift();
      slot.job = { ...job, seed: this.seed, id: ++this.serial, epoch: this.epoch };
      if (this.diagnostics) slot.job.debug = true;
      this.inFlight.set(job.key, slot.job);
      if (!slot.worker) this.runLocal(slot);
      else try { slot.worker.postMessage(slot.job); } catch { this.retire(slot); }
    }
    if (this.readyHead < this.ready.length || this.pendingReconcile) this.notify();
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
    this.readyHead = 0;
  }
}
