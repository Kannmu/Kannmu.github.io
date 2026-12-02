import { BAND_LEVELS, LEVEL, SIZE, TILE, WIDTH } from './grid.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const enclosedKinds = new Set(['room', 'gallery', 'tower', 'core', 'atrium']);
const Audio = globalThis.AudioContext ?? globalThis.webkitAudioContext;
export const soundAvailable = Boolean(Audio);

function sampleAt(land, x, z, level) {
  const chunk = land.at(x, z, level * LEVEL), data = chunk?.environment;
  if (!data) return;
  const y = level - data.y0;
  if (y < 0 || y >= BAND_LEVELS) return;
  const xi = Math.floor((x - chunk.cx * WIDTH) / TILE), zi = Math.floor((z - chunk.cz * WIDTH) / TILE);
  return { chunk, data, i: (y * SIZE + zi) * SIZE + xi, local: zi * SIZE + xi };
}

export function sampleSoundscape(land, pose, water = true) {
  const { x, z, footY } = pose, level = Math.floor((footY + .025) / LEVEL);
  const here = sampleAt(land, x, z, level);
  if (!here) return;
  const cell = here.chunk.map.get(level)?.[here.local];
  const result = {
    sky: here.data.light[here.i] & 15, lamp: here.data.light[here.i] >>> 4,
    stone: here.data.material[here.i], enclosure: 0, water: 0, dx: 0, dz: 0,
  };
  if (enclosedKinds.has(cell?.kind)) {
    const p = cell.ports ?? 0;
    result.enclosure = 1 - ((p & 1) + ((p >>> 1) & 1) + ((p >>> 2) & 1) + ((p >>> 3) & 1)) * .13;
  } else if (cell?.form?.startsWith('offset')) result.enclosure = .56;
  if (!water) return result;
  const centerX = (Math.floor(x / TILE) + .5) * TILE, centerZ = (Math.floor(z / TILE) + .5) * TILE;
  for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) for (let dy = -1; dy <= 1; dy++) {
    const wx = centerX + dx * TILE, wz = centerZ + dz * TILE;
    const point = sampleAt(land, wx, wz, level + dy), kind = point?.data.water[point.i];
    if (!kind) continue;
    const dist = Math.hypot(wx - x, (dy * LEVEL) * 2.2, wz - z);
    const intensity = Math.max(0, 1 - dist / 20) ** 2 * (dy ? .42 : 1);
    const strength = intensity * (kind === 1 ? .9 : 1);
    if (strength <= result.water) continue;
    Object.assign(result, { water: strength, dx: wx - x, dz: wz - z });
  }
  return result;
}

// One generated noise buffer is shared by wind, water and one-shot footsteps.
function noise(ctx) {
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const band = buffer.getChannelData(0);
  let word = 0xc13fa9a9;
  for (let i = 0; i < band.length; i++) {
    word ^= word << 13; word ^= word >>> 17; word ^= word << 5;
    band[i] = (word >>> 0) / 0x80000000 - 1;
  }
  return buffer;
}

export class Soundscape {
  #build() {
    const ctx = this.ctx = new Audio(), buffer = this.noise = noise(ctx);
    const master = this.master = ctx.createGain();
    master.gain.value = .45;
    master.connect(ctx.destination);
    const wet = this.wet = ctx.createGain(), repeat = this.echo = ctx.createGain();
    const delay = ctx.createDelay(.30), damp = ctx.createBiquadFilter();
    delay.delayTime.value = .093;
    repeat.gain.value = .34;
    damp.type = 'lowpass'; damp.frequency.value = 1400;
    wet.connect(delay).connect(damp).connect(repeat).connect(delay);
    damp.connect(master);
    wet.gain.value = 0;
    const loop = (type, cutoff, pan) => {
      const source = ctx.createBufferSource(), tone = ctx.createBiquadFilter(), volume = ctx.createGain();
      source.buffer = buffer; source.loop = true;
      tone.type = type; tone.frequency.value = cutoff; tone.Q.value = .35;
      volume.gain.value = 0;
      source.connect(tone).connect(volume);
      if (pan && ctx.createStereoPanner) {
        this.pan = ctx.createStereoPanner();
        volume.connect(this.pan).connect(master);
      } else volume.connect(master);
      source.start(0, pan ? .64 : 0);
      return { tone, volume };
    };
    this.wind = loop('lowpass', 480, false);
    this.rapid = loop('bandpass', 1170, true);
  }

  enable() {
    if (!Audio || this.failed) return;
    try {
      if (!this.ctx) this.#build();
      if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
    } catch { this.failed = true; }
  }

  pause() {
    this.last = null;
    this.distance = 0;
    if (this.ctx && this.ctx.state !== 'closed') this.ctx.suspend().catch(() => {});
  }

  close() {
    this.last = null;
    if (this.ctx && this.ctx.state !== 'closed') this.ctx.close().catch(() => {});
    this.ctx = null;
  }

  update(pose, environment) {
    const { ctx } = this;
    if (!ctx || ctx.state !== 'running' || this.failed) return;
    const { sky = 0, enclosure = .25, water = 0, dx = 0, dz = 0, stone = 0 } = environment ?? {};
    const now = ctx.currentTime;
    if (now >= (this.nextMix ?? 0)) {
      this.nextMix = now + .09;
      const outdoor = sky / 15, interior = (1 - outdoor) * .54 + enclosure * .46;
      const pan = clamp((Math.cos(pose.yaw) * dx - Math.sin(pose.yaw) * dz) / Math.max(1, Math.hypot(dx, dz)), -1, 1);
      this.pan?.pan.setTargetAtTime(pan * .84, now, .14);
      this.wind.volume.gain.setTargetAtTime(.009 + .065 * outdoor ** 1.5, now, .22);
      this.wind.tone.frequency.setTargetAtTime(190 + 390 * outdoor, now, .23);
      this.rapid.volume.gain.setTargetAtTime(.175 * water, now, .16);
      this.rapid.tone.frequency.setTargetAtTime(920 + 420 * water, now, .18);
      this.wet.gain.setTargetAtTime(.04 + .36 * interior, now, .22);
      this.echo.gain.setTargetAtTime(.19 + .27 * interior, now, .22);
    }
    const moved = this.last ? Math.hypot(pose.x - this.last[0], pose.z - this.last[1]) : 0;
    this.last = [pose.x, pose.z];
    if (!pose.grounded || moved > 1.1) { this.distance = 0; return; }
    const stride = pose.crouched ? .58 : .75;
    this.distance = (this.distance ?? 0) + moved;
    if (this.distance < stride) return;
    this.distance %= stride;
    const shot = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
    const next = ((this.step ?? 0) + 1) % 17;
    this.step = next;
    shot.buffer = this.noise; shot.playbackRate.value = .88 + (next % 5) * .056;
    filter.type = 'bandpass'; filter.frequency.value = [720, 535, 960, 1250][stone] ?? 675; filter.Q.value = .66;
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(pose.crouched ? .095 : .21, now + .012);
    gain.gain.exponentialRampToValueAtTime(.001, now + .13);
    shot.connect(filter).connect(gain).connect(this.master);
    gain.connect(this.wet);
    shot.start(now, next * .079, .16);
    shot.onended = () => { filter.disconnect(); gain.disconnect(); };
  }
}
