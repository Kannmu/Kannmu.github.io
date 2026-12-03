import * as T from '../../assets/vendor/three/three.module.js';

import { BAND_HEIGHT, WIDTH } from './legacy/grid.js';
import { NX, NY, NZ, CELL, LIMIT, EMPTY, buildClusters } from './cluster-grid.js';

const WORKER_URL = './cluster-lights.worker.min.js';

function sourceHash(source) {
  let h = 2166136261;
  for (let i = 0; i < source.length; i++) {
    h ^= Math.fround(source[i] * 64) | 0;
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export class CastleLights {
  constructor({ onUpdate, onFailure } = {}) {
    this.onUpdate = onUpdate;
    this.onFailure = onFailure;
    this.dirty = true;
    this.ids = new Uint16Array(NX * NY * NZ * 4).fill(EMPTY);
    this.edgeBytes = new Uint8Array(this.ids.length);
    this.data = new Float32Array(LIMIT * 4);
    this.grid = new T.Data3DTexture(this.ids, NX, NY, NZ);
    this.grid.format = T.RGBAIntegerFormat;
    this.grid.internalFormat = 'RGBA16UI';
    this.grid.type = T.UnsignedShortType;
    this.grid.minFilter = this.grid.magFilter = T.NearestFilter;
    this.edges = new T.Data3DTexture(this.edgeBytes, NX, NY, NZ);
    this.edges.format = T.RGBAIntegerFormat;
    this.edges.internalFormat = 'RGBA8UI';
    this.edges.minFilter = this.edges.magFilter = T.NearestFilter;
    this.table = new T.DataTexture(this.data, LIMIT, 1, T.RGBAFormat, T.FloatType);
    this.origin = new T.Vector3();
    this.uniforms = { uCluster: { value: this.grid }, uClusterEdges: { value: this.edges },
      uClusterOrigin: { value: this.origin }, uLamps: { value: this.table } };
    // The first draw can precede the worker reply. Upload typed empty grids:
    // a default float texture is not valid for a usampler3D on SwiftShader.
    this.grid.needsUpdate = true;
    this.edges.needsUpdate = true;
    this.table.needsUpdate = true;
    this.worker = null;
    this.pending = 0;
    this.request = 0;
    this.lastHash = 0;
    this.lastCell = '';
    this.lastSource = null;
    this.version = 0;
    this.pages = new Map();
    this.changedPages = new Map();
    this.localTest = typeof Worker === 'undefined' && typeof process !== 'undefined';
    try {
      if (typeof Worker !== 'undefined') {
        const url = new URL(WORKER_URL, import.meta.url);
        url.search = new URL(import.meta.url).search;
        this.worker = new Worker(url, { type: 'module' });
        this.worker.onmessage = ({ data }) => {
          if (data.id !== this.pending || this.disposed) return;
          this.pending = 0;
          const received = this.sentAnchor;
          if (data.anchor && received && this.anchor !== received) {
            // The previous grid stays valid in the new local frame until the worker catches up.
            const delta = received.map((v,k) => (v-this.anchor[k])*(k===1?BAND_HEIGHT:WIDTH));
            for (let k=0;k<3;k++) data.origin[k] += delta[k];
            for (let i=0;i<data.count*4;i+=4) for (let k=0;k<3;k++) data.data[i+k] += delta[k];
          }
          this.apply(data);
        };
        this.worker.onerror = event => { event.preventDefault(); this.worker?.terminate(); this.worker = null; this.pending = 0; };
      }
    } catch { this.worker = null; }
  }

  apply(result) {
    if (result?.error) {
      this.onFailure?.(new Error(result.error));
      return;
    }
    this.ids = result.ids;
    this.edgeBytes = result.edges;
    this.data = result.data;
    this.grid.image.data = this.ids;
    this.edges.image.data = this.edgeBytes;
    this.table.image.data = this.data;
    this.origin.fromArray(result.origin);
    this.count = result.count;
    this.version++;
    this.table.needsUpdate = this.grid.needsUpdate = this.edges.needsUpdate = true;
    this.onUpdate?.();
  }

  invalidate() { this.dirty = true; }

  install(chunk, lamps) {
    if (!lamps?.length) return;
    const { cx, cy = 0, cz } = chunk, key = `${cx}/${cy}/${cz}`;
    const page = { key, at: [cx, cy, cz], lamps };
    this.pages.set(chunk, page);
    this.changedPages.set(key, page);
    this.invalidate();
  }

  drop(chunk) {
    const page = this.pages.get(chunk);
    if (!page) return;
    this.pages.delete(chunk);
    this.changedPages.set(page.key, { key: page.key });
    this.invalidate();
  }

  rebase(x, y, z) {
    const previous = this.anchor;
    this.anchor = [x, y, z];
    if (!previous) return;
    const dx = (previous[0] - x) * WIDTH, dy = (previous[1] - y) * BAND_HEIGHT, dz = (previous[2] - z) * WIDTH;
    this.origin.x += dx;
    this.origin.y += dy;
    this.origin.z += dz;
    for (let i = 0; i < (this.count ?? 0) * 4; i += 4) {
      this.data[i] += dx;
      this.data[i + 1] += dy;
      this.data[i + 2] += dz;
    }
    this.table.needsUpdate = true;
    this.version++;
    this.invalidate();
  }

  updateResident(p, fixtures, anchorY) {
    const anchor = this.anchor;
    const cell = `${Math.floor(p.x/CELL)+anchor[0]*(WIDTH/CELL)},${Math.floor((p.y+anchorY)/CELL)},${Math.floor(p.z/CELL)+anchor[2]*(WIDTH/CELL)}`;
    if (!this.dirty && cell === this.lastCell) return;
    if (this.pending || !this.worker) return;
    const values = [];
    fixtures.lights((x,y,z,power) => { if (power > 0) values.push(x,y,z,power); });
    const hash = sourceHash(values);
    if (hash === this.lastHash && cell === this.lastCell && !this.changedPages.size && this.sentAnchor === anchor) {
      this.dirty = false;
      return;
    }
    const source = new Float32Array(values);
    const pages = [...this.changedPages.values()].map(page => page.lamps ? { ...page, lamps: page.lamps.slice() } : page);
    this.lastCell = cell;
    this.lastHash = hash;
    this.sentAnchor = anchor;
    this.dirty = false;
    this.pending = ++this.request;
    try {
      this.worker.postMessage({ id: this.pending, source, x:p.x, y:p.y, z:p.z, anchorY, anchor, pages },
        [source.buffer, ...pages.flatMap(page => page.lamps ? [page.lamps.buffer] : [])]);
      this.changedPages.clear();
    } catch (error) {
      this.pending = 0;
      this.onFailure?.(error);
    }
  }

  update(p, chunks, fixtures, anchorY = 0) {
    if (this.anchor && !this.localTest) return this.updateResident(p, fixtures, anchorY);
    const cell = `${Math.floor(p.x / CELL)},${Math.floor((p.y + anchorY) / CELL)},${Math.floor(p.z / CELL)}`;
    if (!this.dirty && cell === this.lastCell) return;
    let packed = this.lastSource;
    if (this.dirty || !packed) {
      const source = [];
      const offer = (x, y, z, power) => { if (power > 0) source.push(x, y, z, power); };
      for (const { view } of chunks) {
        if (view.minD > 115 ** 2) continue;
        const a = view.lamps, v = view.pos;
        for (let i = 0; i < a.length; i += 4) offer(a[i] + v.x, a[i + 1] + v.y, a[i + 2] + v.z, a[i + 3]);
      }
      fixtures.lights(offer);
      packed = new Float32Array(source);
      const hash = sourceHash(packed);
      if (hash === this.lastHash && cell === this.lastCell) {
        this.dirty = false;
        return;
      }
      this.lastSource = packed;
      this.lastHash = hash;
    }
    if (cell === this.lastCell && !this.dirty) return;
    this.lastCell = cell;
    this.dirty = false;
    const id = ++this.request;
    if (this.localTest) {
      this.apply(buildClusters({ source: packed, ...p, anchorY }));
      return;
    }
    if (!this.worker) {
      this.onFailure?.(new Error('Light cluster worker unavailable'));
      this.dirty = true;
      return;
    }
    this.pending = id;
    try {
      this.worker.postMessage({ id, source: packed, ...p, anchorY }, [packed.buffer]);
      this.lastSource = null;
    } catch (error) {
      this.pending = 0;
      this.onFailure?.(error instanceof Error ? error : new Error(String(error)));
      this.worker = null;
    }
  }

  dispose() { this.disposed = true; this.worker?.terminate(); this.worker = null; this.table.dispose(); this.grid.dispose(); this.edges.dispose(); }
}

export { buildClusters };
