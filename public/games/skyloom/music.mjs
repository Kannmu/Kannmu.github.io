// Pentatonic score in D. The solo line only sounds for rings the player catches.
const strings = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21];
const melody = [2,3,5,4,3,2,4,5,6,5,3,4, 2,3,5,7,6,4,3,5,4,2,3,5, 4,6,7,5,3,4,6,7,5,4,6,8];
const hz = note => 293.665 * 2 ** (note / 12);

export class Music {
  stop() {
    this.context?.close().catch(() => {});
    this.on = false;
    this.bus = this.context = null;
  }

  enable(on) {
    if (!on) {
      this.context?.suspend().catch(() => {});
      this.on = false;
      return;
    }
    try {
      if (!this.context) {
        const c = this.context = new AudioContext();
        this.bus = c.createGain();
        this.bus.gain.value = .55;
        const delay = c.createDelay(), repeat = c.createGain();
        delay.delayTime.value = .31;
        repeat.gain.value = .23;
        this.bus.connect(c.destination);
        this.bus.connect(delay).connect(repeat).connect(delay);
        repeat.connect(c.destination);
      }
      this.on = true;
      const current = this.context;
      current.resume().catch(() => { if (this.context === current) this.on = false; });
    } catch { this.on = false; }
  }

  tone(frequency, volume, length, offset = 0, attack = .008) {
    if (!this.on) return;
    const c = this.context, t = c.currentTime + offset;
    const wave = c.createOscillator(), envelope = c.createGain();
    wave.frequency.value = frequency;
    envelope.gain.setValueAtTime(0, t);
    envelope.gain.linearRampToValueAtTime(volume, t + attack);
    envelope.gain.exponentialRampToValueAtTime(.0001, t + length);
    wave.connect(envelope).connect(this.bus);
    wave.start(t);
    wave.stop(t + length);
  }

  pluck(index, offset = 0) {
    const f = hz(strings[index]);
    this.tone(f, .24, 2.8, offset);
    this.tone(f * 2.004, .085, 1.5, offset);
    this.tone(f * 3.01, .048, .43, offset);
    this.tone(f * 5.03, .025, .24, offset);
  }

  accompany(flight, rings) {
    const i = flight.next, next = rings[i];
    if (!next) return;
    const previous = rings[i - 1]?.time || 0;
    const pulse = Math.floor((flight.time - previous) / (next.time - previous) * 2);
    const beat = 2 * i + pulse;
    if (beat === this.beat) return;
    this.beat = beat;
    const root = [0, -5, -3, -8, -5, 0][Math.floor(i / 2) % 6];
    if (beat % 4 === 0) {
      this.tone(hz(root - 24), .21, 5.8, 0, .28);
      this.tone(hz(root - 17), .12, 5.2, .22, .39);
      this.tone(hz(root - 12) * 1.003, .095, 4.7, .23, .6);
    }
    this.tone(hz(strings[[0,2,3,1,2,4,3,2][beat % 8]] - 12), .09, 2.4, 0, .03);
  }

  // Play the same solo and grace notes on the result screen, at six times
  // the flight tempo. Keep missed beats silent and follow the audio clock.
  echo(flight, rings) {
    if (!this.on) return null;
    const elapsed = (this.context.currentTime - this.startTime) * 6;
    while (this.cursor < rings.length && rings[this.cursor].time <= elapsed + .36) {
      const i = this.cursor++, mark = flight.marks[i];
      if (!mark.hit) continue;
      const offset = Math.max(0, (rings[i].time - elapsed) / 6);
      this.pluck(melody[i], offset);
      if (mark.perfect) this.pluck(melody[i] + 1, offset + .07);
    }
    return elapsed > rings.at(-1).time + 3 ? null : elapsed;
  }

  startEcho() {
    this.stop();
    this.enable(true);
    this.startTime = this.context?.currentTime;
    this.cursor = 0;
  }

  ring(event, index) {
    if (!event.hit) return;
    this.pluck(melody[index]);
    if (event.perfect) this.pluck(melody[index] + 1, .12);
    if (event.ignite) [4,5,7,8,9].forEach((n, i) => this.pluck(n, .22 + i * .085));
  }

  finish(success) {
    (success ? [0,2,3,5,7,8,5] : [4,3,1,0]).forEach((n, i) => this.pluck(n, .17 * i));
  }
}
