const WINDOW_MS = 250;
const ms = value => `${value.toFixed(1)} ms`;
const mib = bytes => (bytes / 1048576).toFixed(1);
const compact = value => value >= 1e6 ? `${(value / 1e6).toFixed(2)}M` : value >= 1e3 ? `${(value / 1e3).toFixed(1)}K` : String(Math.round(value));
const mean = (list, key) => list.reduce((sum, item) => sum + (item[key] ?? 0), 0) / Math.max(1, list.length);

export class CastlePerformanceHud {
  constructor(details, labels) {
    this.details = details;
    this.labels = labels;
    this.summary = details.querySelector('summary');
    this.readout = details.querySelector('code');
    this.frames = [];
  }
  reset() {
    this.frames.length = 0;
    this.lastFrame = this.lastWrite = 0;
  }
  record(now, cpuMs, view, stream) {
    if (this.lastFrame && now - this.lastFrame > 500) this.reset();
    const { stats } = view;
    if (this.lastFrame) this.frames.push({ ...stats, time: now, frame: now - this.lastFrame, cpuMs, installMs: stream.installMs });
    this.lastFrame = now;
    while (this.frames.length > 1 && this.frames[0].time < now - WINDOW_MS) this.frames.shift();
    if (now - (this.lastWrite ?? 0) < WINDOW_MS || !this.frames.length) return;
    this.lastWrite = now;
    const frame = mean(this.frames, 'frame');
    const fps = Math.round(1000 / frame);
    this.summary.textContent = `${fps} FPS`;
    if (!this.details.open) return;

    const slow = this.frames.map(item => item.frame).sort((a, b) => b - a).slice(0, Math.max(1, Math.ceil(this.frames.length * .01)));
    const low = Math.round(1000 * slow.length / slow.reduce((a, b) => a + b, 0));
    const gpu = view.timing?.samples.filter(item => item.time >= now - WINDOW_MS);
    const statsStream = stream.metrics();
    const heap = globalThis.performance.memory?.usedJSHeapSize;
    const { width, height } = view.canvas;
    const device = view.backend === 'webgpu' ? 'WebGPU' : 'WebGL2';
    const illumination = view.backend === 'webgpu' ? 'SDF-GI ½' : 'SDF / Voxel GI';
    const t = this.labels;
    const lines = [
      `FPS  ${fps} / ${low} (${t.low})`,
      `${t.frame}  ${ms(frame)} / JS ${ms(mean(this.frames, 'cpuMs'))}${gpu?.length ? ` / GPU ${ms(mean(gpu, 'ms'))}` : ''}`,
      '',
      `${t.backend}  ${device} / ${illumination}`,
      `${t.draws}  ${Math.round(mean(this.frames, 'calls'))} / ${compact(mean(this.frames, 'triangles'))} △`,
      `${t.instances}  ${compact(mean(this.frames, 'instances'))} / ${Math.round(mean(this.frames, 'lights'))}`,
      `${t.buffer}  ${width} × ${height} @ ${(view.pixelRatio ?? 1).toFixed(2)} / Tier ${view.tier}`,
      '',
      `${t.chunks}  ${statsStream.near} / ${statsStream.middle} / ${statsStream.far} / ${statsStream.vistas}`,
      `${t.stream}  ${statsStream.workers} ${t.workers} / ${statsStream.waiting} ${t.queue} / ${ms(mean(this.frames, 'installMs'))}`,
      `${t.memory}  ${mib(stream.residentBytes)} MiB / ${mib(stream.middleBytes)} of ${mib(stream.byteBudget)} MiB`,
      `${t.objects}  ${stats.geometries} / ${stats.textures}${heap != null ? ` / JS ${mib(heap)} MiB` : ''}`,
    ];
    this.readout.textContent = lines.join('\n');
  }
}
