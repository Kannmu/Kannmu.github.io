// A short band-limited contact impulse, synthesised only on a footfall.
const Audio = globalThis.AudioContext ?? globalThis.webkitAudioContext;
export const soundAvailable=!!Audio;
export class Soundscape {
  enable() {
    if(!Audio) return;
    try {
      this.ctx??=new Audio();
      this.ctx.resume().catch(()=>{});
    } catch { /* Sound is optional. */ }
  }
  pause() {this.ctx?.suspend().catch(()=>{});}
  close() {this.ctx?.close().catch(()=>{});}
  footstep(soft) {
    const ctx=this.ctx;
    if(ctx?.state!=='running') return;
    if(!this.noise) {
      this.noise=ctx.createBuffer(1,Math.ceil(.18*ctx.sampleRate),ctx.sampleRate);
      const data=this.noise.getChannelData(0);
      for(let i=0;i<data.length;i++) {
        const t=i/ctx.sampleRate;
        data[i]=(2*Math.random()-1)*(1-Math.exp(-650*t))*Math.exp(-36*t);
      }
    }
    const shot=ctx.createBufferSource(), filter=ctx.createBiquadFilter(), gain=ctx.createGain();
    shot.buffer=this.noise;filter.type='lowpass';filter.frequency.value=soft?340:570;
    shot.playbackRate.value=.9+Math.random()*.2;gain.gain.value=soft?.27:.51;
    shot.connect(filter).connect(gain).connect(ctx.destination);
    shot.start();
  }
}
