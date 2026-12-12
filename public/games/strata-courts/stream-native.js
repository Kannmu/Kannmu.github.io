import { WIDTH, coord, bandAt, bandBase, cellAt } from './world-native-grid.js';

// Every LOD shares the same 1 KiB tile field. Streaming priority is a property
// of the player, never a constraint on the generator or its chunk boundaries.
export class NativeStream {
  constructor({ seed, worker, workerURL, chunk }, land, view, notify, fail, coarse) {
    Object.assign(this, { seed, workerURL, land, view, notify, fail, coarse });
    this.inFlight = new Map();
    this.ready = [];
    this.readyHead = 0;
    this.workers = [];
    this.wanted = new Map();
    this.serial = 0;
    this.epoch = 0;
    this.localOnly = !worker;
    if (worker) this.attach(worker, chunk);
  }

  attach(worker, warm) {
    const slot = { worker, job: null, last:warm&&[warm.cx,warm.cy,warm.cz] };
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
    if (!data.error) slot.last=[job.cx,job.cy,job.cz];
    if (job.epoch === this.epoch && this.wanted.has(job.key)) {
      if (data.error) { this.inFlight.delete(job.key); this.fail(new Error(data.error)); return; }
      this.ready.push({ job, chunk: data.chunk });
    } else this.inFlight.delete(job.key);
    this.notify();
  }

  focus(x, z, { y = 0, eyeY = y, vx = 0, vy = 0, vz = 0, yaw, pitch = 0, extended = false } = {}) {
    const viewDir = Number.isFinite(yaw) ? [-Math.sin(yaw)*Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw)*Math.cos(pitch)] : [0,0,0];
    const signature = [x,y,z].map(cellAt).concat([vx,vy,vz].map(v => Math.round(v / 2)),
      viewDir.map(v=>Math.round(4*v)), extended).join(',');
    this.eye=[x,eyeY,z];
    if (signature === this.signature) {
      if(this.shellOrigin) this.publishVista();
      return;
    }
    this.signature = signature;
    const cx = bandAt(x), cy = bandAt(y), cz = bandAt(z);
    const cap = this.coarse ? 28 : 80;
    const budget = extended ? cap : (this.coarse ? 20 : 36);
    const near = extended ? cap - (this.coarse ? 6 : 18) : budget;
    const radius = this.coarse ? 3 : 4, jobs = [];
    const gap = d => Math.max(0, Math.abs(d) - WIDTH / 2);
    for (let dy=-radius; dy<=radius; dy++) for (let dz=-radius; dz<=radius; dz++) for (let dx=-radius; dx<=radius; dx++) {
      const ix=cx+dx, iy=cy+dy, iz=cz+dz;
      const u=bandBase(ix)+WIDTH/2-x, v=bandBase(iy)+WIDTH/2-y, w=bandBase(iz)+WIDTH/2-z;
      const distance=Math.hypot(gap(u),gap(v),gap(w));
      if (distance > radius*WIDTH) continue;
      const lead=Math.hypot(u-vx*1.8-viewDir[0]*WIDTH/2,v-vy*1.8-viewDir[1]*WIDTH/2,w-vz*1.8-viewDir[2]*WIDTH/2);
      const eyeDistance=Math.hypot(gap(u),gap(v+y-eyeY),gap(w));
      // Ground plans and their crypts occupy two vertical bands. Keep
      // the immediate 3-D neighbourhood for physics and solar transport;
      // spend the remaining slots on horizontal sightlines before empty sky.
      // The upper band contains only the crowns of exceptional vaults.
      // Keep nearby overhead transport ahead of distant skyline requests.
      const skyBand=iy!==0&&iy!==-1;
      const skyCost=skyBand?Math.min(70,2*Math.hypot(gap(u),gap(w))):0;
      const axial=extended&&!skyBand?Math.max(0,viewDir[0]*u+viewDir[2]*w):0;
      jobs.push({cx:ix,cy:iy,cz:iz,key:coord(ix,iz,iy),distance,eyeDistance,score:distance+.32*lead+skyCost-.31*axial});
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
    this.shells = jobs.sort((a,b)=>a.eyeDistance-b.eyeDistance);
    this.shellOrigin=this.eye;
    this.updateVista();
  }

  updateVista() {
    if (!this.shells || !this.view.setVista) return;
    const missing=this.shells.find(job=>!this.land.chunks.has(job.key));
    this.shellRadius=missing?.eyeDistance ?? WIDTH*3;
    this.publishVista();
  }

  publishVista() {
    if(!this.view.setVista||this.shellRadius===undefined)return;
    const [x,y,z]=this.shellOrigin, p=this.eye;
    const drift=Math.hypot(p[0]-x,p[1]-y,p[2]-z);
    // Distance to any missing closed box is 1-Lipschitz. Between full focus
    // updates shrink the certified sphere, even while still in the same cell.
    const r=Math.max(0,Math.floor((this.shellRadius-drift)/4)*4);
    if(r!==this.vistaRadius){this.vistaRadius=r;this.view.setVista(r);}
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
      // Neighboring districts share solved corners, edges and faces. Preserve
      // viewer priority; choose the warmest available worker for *this* job.
      let best=0,dist=Infinity;
      for(let i=0;i<idle.length;i++) if(idle[i].last){
        const [x,y,z]=idle[i].last, gap=Math.abs(job.cx-x)+Math.abs(job.cy-y)+Math.abs(job.cz-z);
        if(gap<dist){dist=gap;best=i;}
      }
      const [slot]=idle.splice(best,1);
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
      const { generateCooperatively } = await import(this.workerURL);
      const job = slot.job;
      const chunk = await generateCooperatively(job, () => !this.dead && !this.paused && this.wanted.has(job.key));
      if (chunk) this.receive(slot, { id: job.id, chunk });
      else this.inFlight.delete(job.key);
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
