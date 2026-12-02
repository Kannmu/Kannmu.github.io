import * as T from '../../assets/vendor/three/three.module.js';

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
    this.localTest = typeof Worker === 'undefined' && typeof process !== 'undefined';
    try {
      if (typeof Worker !== 'undefined') {
        const url = new URL(WORKER_URL, import.meta.url);
        url.search = new URL(import.meta.url).search;
        this.worker = new Worker(url, { type: 'module' });
        this.worker.onmessage = ({ data }) => {
          if (data.id !== this.pending || this.disposed) return;
          this.pending = 0;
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
    this.dirty = false;
    this.table.needsUpdate = this.grid.needsUpdate = this.edges.needsUpdate = true;
    this.onUpdate?.();
  }

  invalidate() { this.dirty = true; }

  update(p, chunks, fixtures, anchorY = 0) {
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
