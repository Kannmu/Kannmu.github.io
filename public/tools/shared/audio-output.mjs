// A pull-based playback clock absorbs USB packet bursts and the small drift
// between the capture and output devices without scheduling separate sources.
export class AudioOutput {
  context = new AudioContext({ latencyHint: 'interactive' });

  constructor(volume = 70) {
    this.gain = this.context.createGain();
    this.volume(volume);
    this.gain.connect(this.context.destination);
  }

  async start(rate) {
    const ctx = this.context;
    await Promise.all([ctx.resume(), ctx.audioWorklet.addModule(import.meta.url)]);
    if (ctx.state === 'closed') return;
    this.node = new AudioWorkletNode(ctx, 'pcm-monitor', {
      numberOfInputs: 0,
      outputChannelCount: [1],
      processorOptions: { rate },
    });
    this.node.connect(this.gain);
  }

  volume(value) {
    const param = this.gain.gain, now = this.context.currentTime;
    param.cancelScheduledValues(now);
    if (!value) param.setValueAtTime(0, now);
    else param.setTargetAtTime((value / 100) ** 2, now, 0.01);
  }

  play(samples) {
    if (this.context.state !== 'running') throw Error('AudioContext: ' + this.context.state);
    this.node.port.postMessage(samples, [samples.buffer]);
  }

  close() {
    this.node?.port.close();
    this.node?.disconnect();
    this.gain.disconnect();
    void this.context.close();
  }
}

if (typeof AudioWorkletProcessor !== 'undefined') {
  class PcmMonitor extends AudioWorkletProcessor {
    constructor({ processorOptions: { rate } }) {
      super();
      this.samples = new Float32Array(2 ** Math.ceil(Math.log2(rate * 0.16)));
      this.mask = this.samples.length - 1;
      this.rate = rate;
      this.step = rate / sampleRate;
      this.target = Math.ceil(rate * 0.022);
      this.maximum = Math.ceil(rate * 0.06);
      this.read = this.write = 0;
      this.started = false;
      this.fade = this.previous = this.drift = 0;
      this.port.onmessage = ({ data }) => {
        for (const sample of data) this.samples[this.write++ & this.mask] = sample;
        if (this.write - this.read > this.maximum) {
          this.read = this.write - this.target;
          this.fade = 0;
        }
      };
    }

    process(_inputs, [[out]]) {
      const buffered = this.write - this.read;
      if (!this.started && buffered >= this.target) {
        this.started = true;
        this.fade = 0;
      }
      const correction = Math.max(-0.008, Math.min(0.008, (buffered - this.target) / (2 * this.rate)));
      this.drift += 0.016 * (correction - this.drift);
      const step = this.step * (1 + this.drift);
      for (let i = 0; i < out.length; i++) {
        if (this.started && this.read + 1 < this.write) {
          const index = Math.floor(this.read), fraction = this.read - index;
          const a = this.samples[index & this.mask], b = this.samples[(index + 1) & this.mask];
          this.fade = Math.min(1, this.fade + 1 / 96);
          this.previous = (a + fraction * (b - a)) * this.fade;
          this.read += step;
        } else {
          this.started = false;
          this.previous *= 0.93;
        }
        out[i] = this.previous;
      }
      return true;
    }
  }
  registerProcessor('pcm-monitor', PcmMonitor);
}
