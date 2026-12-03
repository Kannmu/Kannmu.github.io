const WINDOW_MS = 250;
const mean = values => values.reduce((sum, value) => sum + value, 0) / values.length;
const finite = value => Number.isFinite(value);

export class CastlePerformanceHud {
  constructor(details, labels, locale) {
    this.details = details;
    this.labels = labels;
    this.summary = details.querySelector('summary');
    this.readout = details.querySelector('code');
    this.integer = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });
    this.decimal = new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    this.percent = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 0 });
    this.frames = [];
  }
  reset() {
    this.frames.length = 0;
    this.lastPoll = this.lastSubmitted = this.lastFrame = this.lastWrite = this.stats = undefined;
  }
  record(now, stats) {
    const submitted = stats?.frames;
    const hasCounter = Number.isSafeInteger(submitted) && submitted >= 0;
    if (this.lastPoll !== undefined && (now - this.lastPoll > 500 ||
        hasCounter !== (this.lastSubmitted !== undefined) || submitted < this.lastSubmitted)) this.reset();
    this.lastPoll = now;
    this.stats = stats;
    // The animation callback can run while the previous GPU frame is still in flight.
    if (hasCounter) {
      if (submitted === this.lastSubmitted) return;
      this.lastSubmitted = submitted;
      if (submitted === 0) return;
    }
    if (this.lastFrame !== undefined && now > this.lastFrame) this.frames.push({ time: now, dt: now - this.lastFrame });
    this.lastFrame = now;
    while (this.frames.length > 1 && this.frames[0].time < now - WINDOW_MS) this.frames.shift();
    if (now - (this.lastWrite ?? -Infinity) < WINDOW_MS || !this.frames.length) return;
    this.lastWrite = now;
    this.refresh();
  }
  refresh() {
    if (!this.frames.length) return;
    const times = this.frames.map(item => item.dt);
    const frame = mean(times);
    const fps = this.integer.format(1000 / frame);
    const summary = `${fps} FPS`;
    if (this.summary.textContent !== summary) this.summary.textContent = summary;
    if (!this.details.open) return;

    const slow = times.sort((a, b) => b - a).slice(0, Math.ceil(times.length * .01));
    const low = this.integer.format(1000 / mean(slow));
    const number = value => finite(value) ? this.integer.format(value) : '—';
    const unit = (value, suffix) => finite(value) ? `${this.decimal.format(value)} ${suffix}` : '—';
    const t = this.labels;
    const { gpuMs, cpuMs, chunks, bytes, scale, width, height, steps, cascades, atlasMiB } = this.stats ?? {};
    const lines = [
      `FPS  ${fps} / ${low} (${t.low})`,
      `${t.frame}  ${unit(frame, 'ms')}`,
      `CPU  ${unit(cpuMs, 'ms')} / GPU ${unit(gpuMs, 'ms')}`,
      `${t.buffer}  ${number(width)} × ${number(height)}${finite(scale) ? ` @ ${this.percent.format(scale)}` : ''}`,
      `${t.chunks}  ${number(chunks)} / ${unit(bytes / 1048576, 'MiB')}`,
      `${t.steps}  ${number(steps)}`,
      `${t.cascades}  ${number(cascades)}`,
      `${t.atlas}  ${unit(atlasMiB, 'MiB')}`,
    ];
    const text = lines.join('\n');
    if (this.readout.textContent !== text) this.readout.textContent = text;
  }
}
