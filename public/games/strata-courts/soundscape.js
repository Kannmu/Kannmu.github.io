import { FACE, TILE, bandBase } from './world-native-grid.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const Audio = globalThis.AudioContext ?? globalThis.webkitAudioContext;
export const soundAvailable = Boolean(Audio);
const reach = 6 * TILE;

// Project onto actual wet patches in resident acceleration cells. The same
// solid ray that limits a step also filters a source behind masonry.
function waterSource(land, pose) {
  let best=reach*reach, source;
  for(const c of land.chunks.values()){
    if(!c.wetCells?.length)continue;
    const bx=bandBase(c.cx),by=bandBase(c.cy),bz=bandBase(c.cz);
    if(Math.hypot(Math.max(bx-pose.x,pose.x-bx-32,0),Math.max(bz-pose.z,pose.z-bz-32,0))>reach)continue;
    for(const n of c.wetCells){
      const h=4*n,first=c.heads[h+3]-1,count=Math.max(1,c.heads[h+2]);
      for(let op=first;op<first+count;op++){
        const a=op*8,p=c.rows;
        const ox=bx+4*(n&7),oy=by+4*(n>>6),oz=bz+4*(n>>3&7);
        const cx=ox+p[a],cz=oz+p[a+2],r=p[a+7];
        // The nearest point on a circular shore generally isn't the
        // nearest corner of its square acceleration footprint.
        const scale=r?r/Math.max(r,Math.hypot(pose.x-cx,pose.z-cz)):1;
        const x=clamp(cx+(pose.x-cx)*scale,Math.max(ox,cx-p[a+4]),Math.min(ox+4,cx+p[a+4]));
        const z=clamp(cz+(pose.z-cz)*scale,Math.max(oz,cz-p[a+6]),Math.min(oz+4,cz+p[a+6]));
        const y=oy+p[a+1]+p[a+5],dx=x-pose.x,dy=y-pose.y,dz=z-pose.z;
        const d=dx*dx+dy*dy+dz*dz;if(d>=best||r&&(x-cx)**2+(z-cz)**2>r*r+.0001)continue;
        // An abutment or a tongue of dry stone can occupy part of the
        // hydraulic plane. Do not place an emitter inside that solid.
        if(land.raycast(x,y+.012,z,0,-1,0,.014))continue;
        best=d;source={dx,dy,dz};
      }
    }
  }
  if(!source)return;
  const {dx,dy,dz}=source,d=Math.sqrt(best);
  const blocked=!!land.raycast(pose.x,pose.y,pose.z,dx,dy,dz,Math.max(0,d-.045),true);
  const c=Math.cos(pose.yaw),s=Math.sin(pose.yaw),forward=-s*dx-c*dz;
  const cp=Math.cos(pose.pitch),sp=Math.sin(pose.pitch);
  return {x:c*dx-s*dz,y:dy*cp-forward*sp,z:-(forward*cp+dy*sp),blocked,distance:d};
}
export function sampleSoundscape(land, pose) {
  const { x, y, z } = pose;
  if (!land.at(x,z,y)) return;
  const readings = FACE.map(([dx,dy,dz]) => land.raycast(x,y,z,dx,dy,dz,reach,true));
  const distances = readings.map(hit => clamp(hit?.distance ?? reach, 0, reach));
  // Mean free path 4V/S distinguishes a lofty but narrow passage from a
  // broad pool hall. A page boundary is not a measured wall or a sky opening.
  const [length, width, height] = [[0,2],[1,3],[4,5]].map(([a,b]) => distances[a]+distances[b]);
  const area = 2*(length*width + width*height + height*length);
  const path = area > 0 ? 4*length*width*height/area : 0;
  // A narrow oculus and an open terrace may both miss straight up.
  // Sample the spread of the aperture, not just the height of the room.
  let escape=0;
  for(let i=0;i<4;i++){
    const [dx,,dz]=FACE[i];
    if(!land.raycast(x,y,z,dx,1,dz,reach,true))escape++;
  }
  const openness = (readings.reduce((open,h)=>open+Number(!h),0)+2*escape)/14;
  const decay = clamp(.20 + path*.13, .24, 2.5);
  return { openness, decay, distances, water:waterSource(land,pose) };
}

const profiles = [
  { length: .35, onset: .009, tone: 3400, taps: [[.013,.32], [.026,-.20], [.041,.14]] },
  { length: 1.1, onset: .017, tone: 2600, taps: [[.023,.28], [.058,-.22], [.097,.14], [.153,-.08]] },
  { length: 2.2, onset: .025, tone: 1900, taps: [[.038,.23], [.083,-.18], [.137,.15], [.201,-.11]] },
];
const level = .55, pauseFade = .016;

function random(seed) {
  return () => {
    seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
    return (seed >>> 0) / 0x80000000 - 1;
  };
}

function noise(ctx) {
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const band = buffer.getChannelData(0), next = random(0xc13fa9a9);
  for (let i = 0; i < band.length; i++) band[i] = next();
  return buffer;
}

// Interfering wave envelopes modulate a filtered noise bed. Compute once,
// not on wake-ups of the drawing loop; the join is periodic at every scale.
function wash(ctx,grain){
  const samples=grain.getChannelData(0),buffer=ctx.createBuffer(1,samples.length*4,ctx.sampleRate);
  const water=buffer.getChannelData(0);
  let slow=0;
  for(let i=0;i<water.length;i++){
    const t=2*Math.PI*i/water.length,s=samples[i%samples.length];
    slow+=(s-slow)*.14;
    water[i]=(.52*s+1.2*slow)*(.79+.24*Math.sin(3*t)+.13*Math.sin(7*t+.7)+.09*Math.sin(13*t));
  }
  return buffer;
}

function impulse(ctx, { length, onset, tone, taps }, profile) {
  const rate = ctx.sampleRate, buffer = ctx.createBuffer(2, Math.round(rate * length), rate);
  const lowpass = 1 - Math.exp(-2 * Math.PI * tone / rate);
  const fadeIn = rate * .023, fadeOut = rate * .025;
  for (let channel = 0; channel < 2; channel++) {
    const band = buffer.getChannelData(channel), next = random(0x1f123bb5 ^ (profile * 2 + channel + 1) * 0x45d9f3b);
    const start = Math.round(rate * (onset + channel * .003));
    const falloff = Math.exp(-Math.log(1000) / (band.length - start));
    // Sparse wall reflections lead into diffuse, progressively damped stereo decay.
    let envelope = 1, low = 0, bass = 0;
    for (let i = start; i < band.length; i++) {
      low += (next() - low) * lowpass;
      bass += (low - bass) * .014;
      band[i] = (low - bass) * envelope * Math.min(1, (i - start) / fadeIn, (band.length - 1 - i) / fadeOut);
      envelope *= falloff;
    }
    let power = 0;
    for (const sample of band) power += sample * sample;
    const scale = .94 / Math.sqrt(power);
    for (let i = start; i < band.length; i++) band[i] *= scale;
    for (const [time, amount] of taps) {
      const at = Math.round(rate * (time + channel * .004));
      band[at] += amount;
    }
  }
  return buffer;
}

function sends(environment) {
  const openness = clamp(environment?.openness ?? 1, 0, 1);
  const decay = environment?.decay ?? .24;
  const total = .52 * (1 - openness) ** 1.5;
  const hall = clamp((decay - .52) / .63, 0, 1);
  const shaft = clamp((decay - 1.15) / .85, 0, 1);
  return [total * (1 - hall), total * hall * (1 - shaft), total * shaft];
}

export class Soundscape {
  #enabled = false;
  #pauseTimer = 0;
  #stopper;
  #mix;
  #noise;
  #wash;
  #impulses;
  #shots = new Map();
  #sends = sends();
  #step = 0;

  #buildMix(ctx) {
    const master = ctx.createGain(), direct = ctx.createGain();
    master.gain.value = level;
    direct.connect(master).connect(ctx.destination);
    this.#noise ??= noise(ctx);
    this.#impulses ??= profiles.map((profile, i) => impulse(ctx, profile, i));
    const rooms = this.#impulses.map((buffer, i) => {
      const send = ctx.createGain(), convolution = ctx.createConvolver();
      convolution.normalize = false;
      convolution.buffer = buffer;
      send.gain.value = this.#sends[i];
      direct.connect(send).connect(convolution).connect(master);
      return send.gain;
    });
    const flow=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain(),pan=ctx.createPanner();
    flow.buffer=this.#wash??=wash(ctx,this.#noise);flow.loop=true;flow.playbackRate.value=.73;
    filter.type='lowpass';filter.Q.value=.42;gain.gain.value=0;
    pan.panningModel='HRTF';pan.distanceModel='inverse';pan.refDistance=2.4;pan.maxDistance=reach;
    flow.connect(filter).connect(gain).connect(pan).connect(direct);flow.start();
    return this.#mix = { master, direct, rooms, flow, filter, gain, pan };
  }

  #dropMix() {
    clearTimeout(this.#pauseTimer);
    this.#pauseTimer = 0;
    if (this.#stopper) {
      this.#stopper.onended = null;
      this.#stopper.disconnect();
      this.#stopper = null;
    }
    if (!this.#mix) return;
    // Discard the old convolution graph, not just its input, so it cannot resume a tail.
    this.#mix.flow.stop();
    for(const node of [this.#mix.flow,this.#mix.filter,this.#mix.gain,this.#mix.pan])node.disconnect();
    this.#mix.master.disconnect();
    this.#mix.direct.disconnect();
    this.#mix = null;
    for (const [shot, release] of this.#shots) {
      shot.stop();
      release();
    }
  }

  enable() {
    if (!Audio || this.failed) return;
    try {
      const ctx = this.ctx ??= new Audio();
      const restart = !this.#enabled;
      if (restart) this.#dropMix();
      this.#enabled = true;
      // A suspend request may still be queued even when ctx.state says "running".
      if (restart || ctx.state !== 'running') ctx.resume().catch(() => {});
    } catch { this.failed = true; }
  }

  pause() {
    if (!this.#enabled) return;
    this.#enabled = false;
    const { ctx } = this, mix = this.#mix;
    if (!ctx || ctx.state === 'closed') return;
    const finish = () => {
      if (this.#enabled || this.ctx !== ctx || this.#mix !== mix) return;
      this.#dropMix();
      ctx.suspend().catch(() => {});
    };
    if (ctx.state !== 'running' || !mix) { finish(); return; }

    const now = ctx.currentTime, end = now + pauseFade;
    const { master } = mix;
    master.gain.setValueAtTime(level, now);
    master.gain.linearRampToValueAtTime(0, end);
    // Finish on the audio clock even if a hidden tab throttles JS timers.
    this.#pauseTimer = setTimeout(finish, 60);
    const stopper = this.#stopper = ctx.createConstantSource();
    stopper.offset.value = 0;
    stopper.connect(master);
    stopper.onended = finish;
    stopper.start(now);
    stopper.stop(end);
  }

  close() {
    this.#enabled = false;
    this.#dropMix();
    const { ctx } = this;
    this.ctx = this.#noise = this.#wash = this.#impulses = null;
    this.#sends = sends();
    if (ctx && ctx.state !== 'closed') ctx.close().catch(() => {});
  }

  update(environment) {
    const next = sends(environment);
    const { ctx } = this;
    if(this.#enabled&&ctx?.state==='running'&&!this.#mix)this.#buildMix(ctx);
    const rooms=this.#mix?.rooms;
    if (this.#enabled && rooms) {
      const {gain,filter,pan}=this.#mix,w=environment?.water,t=ctx.currentTime;
      gain.gain.setTargetAtTime(w?(w.blocked?.045:.19)*clamp(1-w.distance/reach,0,1):0,t,.16);
      if(w){filter.frequency.setTargetAtTime(w.blocked?520:3300,t,.15);
        for(const [param,v] of [[pan.positionX,w.x],[pan.positionY,w.y],[pan.positionZ,w.z]])param.setTargetAtTime(v,t,.085);}
      for (let i = 0; i < rooms.length; i++) {
        if (next[i] !== this.#sends[i]) rooms[i].setTargetAtTime(next[i], ctx.currentTime, .085);
      }
    }
    this.#sends = next;
  }

  footstep(pose, wetness = 0) {
    const { ctx } = this;
    if (!this.#enabled || !ctx || ctx.state !== 'running' || this.failed) return;
    const { direct } = this.#mix ?? this.#buildMix(ctx);
    const now = ctx.currentTime, step = this.#step = (this.#step + 1) % 17;
    const weight = pose.crouched ? .53 : 1;
    const wet = Number.isFinite(wetness) ? clamp(wetness, 0, 1) : 0;
    const play = (frequency, q, amount, attack, decay, offset, delay = 0) => {
      const amplitude = amount * weight;
      if (amplitude < .003) return;
      const shot = ctx.createBufferSource(), tone = ctx.createBiquadFilter(), volume = ctx.createGain();
      const start = now + delay;
      shot.buffer = this.#noise;
      shot.playbackRate.value = .89 + (step % 5) * .053;
      tone.type = 'bandpass';
      tone.frequency.value = frequency;
      tone.Q.value = q;
      volume.gain.setValueAtTime(0, start);
      volume.gain.linearRampToValueAtTime(amplitude, start + attack);
      volume.gain.exponentialRampToValueAtTime(.0003, start + decay);
      const pan=ctx.createStereoPanner();
      pan.pan.value=(this.#step%2 ? -.13 : .13)*weight;
      shot.connect(tone).connect(volume).connect(pan).connect(direct);
      const release = () => {
        this.#shots.delete(shot);
        shot.onended = null;
        shot.disconnect();
        tone.disconnect();
        volume.disconnect();
        pan.disconnect();
      };
      this.#shots.set(shot, release);
      shot.onended = release;
      shot.start(start, step * .079 + offset);
      shot.stop(start + decay + .012);
    };
    if (pose.waterY !== undefined) {
      const depth=clamp((pose.waterY-pose.footY)/.85,0,1);
      play(610-260*depth, .82, .14+.15*depth, .017, .14+.09*depth, 0);
      play(2700-600*depth, .63, .18+.12*depth, .011, .18+.09*depth, .19, .018);
      play(3450, .90, .10, .016, .21, .29, .046);
    } else {
      play(210 + 22*(step%3) - wet * 30, .62, .46 - wet * .10, .012, .11 + wet * .02, 0);
      play(970+90*(step%4), .56, .19 * (1 - wet), .014, .115, .13,.032);
      play(2580, .67, .21 * wet, .009, .15, .24, .011);
    }
  }
}
