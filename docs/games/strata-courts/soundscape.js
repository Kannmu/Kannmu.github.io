import { FACE, TILE } from './world-native-grid.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const Audio = globalThis.AudioContext ?? globalThis.webkitAudioContext;
export const soundAvailable = Boolean(Audio);
const reach = 6 * TILE;

export function sampleSoundscape(land, pose) {
  const { x, y, z } = pose;
  if (!land.at(x,z,y)) return;
  const distances=FACE.map(([dx,dy,dz])=>land.raycast(x,y,z,dx,dy,dz,reach,true)?.distance??reach);
  const volume=(distances[0]+distances[2])*(distances[1]+distances[3])*(distances[4]+distances[5]);
  const openness=distances.filter(d=>d>=reach-.01).length/6;
  const range=clamp(Math.cbrt(volume),2,35);
  const decay=clamp(.24+(range-2)*.077,.24,2.5);
  return { openness, decay, distances, wind: openness ? .021*openness**1.5 : 0 };
}

// One generated noise buffer is shared by wind and one-shot footsteps.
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
    const wet = this.wet = ctx.createGain();
    wet.gain.value = .25;
    this.taps = Array.from({length:6}, (_, i) => {
      const delay=ctx.createDelay(.4), feedback=ctx.createGain(), blend=ctx.createGain(), tone=ctx.createBiquadFilter();
      delay.delayTime.value=.026+i*.011;
      feedback.gain.value=.2;
      blend.gain.value=.23-i*.019;
      tone.type='lowpass';tone.frequency.value=1800;
      wet.connect(delay).connect(tone).connect(feedback).connect(delay);
      tone.connect(blend).connect(master);
      return {delay,feedback};
    });
    const source=ctx.createBufferSource(), tone=ctx.createBiquadFilter(), volume=ctx.createGain();
    source.buffer=buffer;source.loop=true;
    tone.type='lowpass';tone.frequency.value=300;
    volume.gain.value=0;
    source.connect(tone).connect(volume).connect(master);
    source.start();
    this.wind={tone,volume};
  }

  enable() {
    if (!Audio || this.failed) return;
    try {
      if (!this.ctx) this.#build();
      if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
    } catch { this.failed = true; }
  }

  pause() {
    if (this.ctx && this.ctx.state !== 'closed') this.ctx.suspend().catch(() => {});
  }

  close() {
    if (this.ctx && this.ctx.state !== 'closed') this.ctx.close().catch(() => {});
    this.ctx = null;
  }

  update(environment) {
    const { ctx } = this;
    if (!ctx || ctx.state !== 'running' || this.failed) return;
    const now=ctx.currentTime;
    if(now<(this.nextMix??0)) return;
    this.nextMix=now+.10;
    const {openness=0,wind=0,decay=.25,distances=[]}=environment??{};
    this.wind.volume.gain.setTargetAtTime(wind,now,.16);
    this.wind.tone.frequency.setTargetAtTime(190+300*openness,now,.2);
    this.wet.gain.setTargetAtTime(.32-.21*openness,now,.2);
    for (const [i,{delay,feedback}] of this.taps.entries()) {
      const length=.022+(distances[i]??1)*2/343+i*.007;
      delay.delayTime.setTargetAtTime(length,now,.22);
      feedback.gain.setTargetAtTime(10**(-3*length/decay),now,.22);
    }
  }

  footstep(pose, wetness) {
    const { ctx }=this;
    if(!ctx || ctx.state!=='running' || this.failed) return;
    const now=ctx.currentTime, next=this.step=((this.step??0)+1)%17;
    const play=(frequency, amplitude, decay, offset)=>{
      if(amplitude<.005) return;
      const shot=ctx.createBufferSource(), filter=ctx.createBiquadFilter(), gain=ctx.createGain();
      shot.buffer=this.noise;
      shot.playbackRate.value=.88+(next%5)*.056;
      filter.type='bandpass';filter.frequency.value=frequency;filter.Q.value=.74;
      gain.gain.setValueAtTime(0,now);
      gain.gain.linearRampToValueAtTime(amplitude,now+.011);
      gain.gain.exponentialRampToValueAtTime(.001,now+decay);
      shot.connect(filter).connect(gain).connect(this.master);
      gain.connect(this.wet);
      shot.start(now,next*.079+offset,decay+.02);
      shot.onended=()=>{filter.disconnect();gain.disconnect();};
    };
    const level=pose.crouched?.53:1;
    play(654,level*(.18-.09*wetness),.112,0);
    play(2160,level*.18*wetness,.21,.23);
  }
}
