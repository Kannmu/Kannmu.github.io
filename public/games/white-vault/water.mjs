// One moving boundary layer per audible shore. Turbulence and individual
// wavelets retain their state across render quanta, even with a busy GPU.
class Shore extends AudioWorkletProcessor {
  constructor() {
    super();
    this.live = true;
    this.port.onmessage = () => { this.live = false; };
    this.swell = this.target = 0.4;
    this.next = this.froth = this.body = this.hiss = this.low = 0;
    this.foamDecay = Math.exp(-1 / (sampleRate * 0.073));
    this.drops = Array.from({ length: 12 }, () => ({ pressure: 0, velocity: 0, k: 0, decay: 0 }));
    this.index = 0;
  }
  process(inputs, outputs) {
    if (!this.live) return false;
    const channel = outputs[0][0];
    for (let i = 0; i < channel.length; i++) {
      if (--this.next <= 0) {
        this.next = sampleRate * (0.25 + Math.random() * 0.77);
        this.target = 0.16 + Math.random() ** 2;
      }
      this.swell += (this.target - this.swell) * (5 / sampleRate);
      if (Math.random() * sampleRate < 0.36) this.froth += 0.78;
      this.froth *= this.foamDecay;
      const energy = this.swell + this.froth;
      if (Math.random() * sampleRate < 24 + energy * 140) {
        // Short, independently damped air cavities. Smaller bubbles ring
        // higher and dissipate faster. No oscillator shared by the shores.
        const drop = this.drops[this.index++ % this.drops.length];
        const radius = 0.00082 + Math.random() ** 1.5 * 0.006;
        drop.k = 2 - 2 * Math.cos(2 * Math.PI * 3.26 / (radius * sampleRate));
        drop.decay = Math.exp(-2 / (sampleRate * (0.003 + 1.2 * radius)));
        drop.velocity = Math.sqrt(drop.k) * (Math.random() - 0.5) * (0.2 + energy);
        drop.pressure = 0;
      }
      let ripple = 0;
      for (let j = 0; j < this.drops.length; j++) {
        const d = this.drops[j];
        d.velocity = d.decay * d.velocity - d.k * d.pressure;
        d.pressure += d.velocity;
        ripple += d.pressure;
      }
      this.hiss += (Math.random() * 2 - 1 - this.hiss) * (11000 / sampleRate);
      this.body += (this.hiss - this.body) * (3700 / sampleRate);
      this.low += (this.body - this.low) * (650 / sampleRate);
      channel[i] = 0.038 * ((this.body - this.low) * (0.44 + energy) + 0.55 * ripple);
    }
    return true;
  }
}
registerProcessor('vault-shore', Shore);
