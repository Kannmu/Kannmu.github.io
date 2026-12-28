// Small bounded-latency PCM output for microphone and other real-time streams.
export class AudioOutput {
  context = new AudioContext({ latencyHint: 'interactive' });
  next = 0;
  constructor(volume = 70) {
    this.gain = this.context.createGain();
    this.gain.connect(this.context.destination);
    this.volume(volume);
  }
  volume(value) {
    const param = this.gain.gain, now = this.context.currentTime;
    param.cancelScheduledValues(now);
    if (!value) param.setValueAtTime(0, now);
    else param.setTargetAtTime((value / 100) ** 2, now, 0.01);
  }
  play(samples, rate) {
    const ctx = this.context;
    if (ctx.state !== 'running') throw Error('AudioContext: ' + ctx.state);
    if (this.next > ctx.currentTime + 0.24) return;
    if (this.next < ctx.currentTime + 0.008) this.next = ctx.currentTime + 0.075;
    const source = ctx.createBufferSource();
    source.buffer = ctx.createBuffer(1, samples.length, Math.round(rate));
    source.buffer.copyToChannel(samples, 0);
    source.connect(this.gain);
    source.start(this.next);
    this.next += samples.length / rate;
  }
  close() {
    this.gain.disconnect();
    void this.context.close();
  }
}
