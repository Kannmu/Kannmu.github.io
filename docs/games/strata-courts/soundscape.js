import { TILE, cellAt, cellBase, tileId } from './world-native-grid.js';
import { KIT_MODULES, KIT_WATER, V_CISTERN } from './kit-catalog.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const Audio = globalThis.AudioContext ?? globalThis.webkitAudioContext;
export const soundAvailable = Boolean(Audio);
const reach = 32, level = .55, pauseFade = .016;
const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const neg = a => a.map(n=>-n);

function headDirections(yaw=0, pitch=0) {
  const c=Math.cos(yaw), s=Math.sin(yaw), cp=Math.cos(pitch), sp=Math.sin(pitch);
  const front=[-s*cp,sp,-c*cp], right=[c,0,-s], up=[s*sp,cp,c*sp];
  const back=neg(front), left=neg(right);
  const diagonal=(a,b)=>a.map((n,i)=>(n+b[i])*Math.SQRT1_2);
  return [front,right,back,left,up,neg(up),diagonal(front,right),diagonal(back,right),diagonal(back,left),diagonal(front,left)];
}

// Enumerate only near, resident water bays. A candidate is not a sound source
// until the exact optical surface is confirmed in an unobstructed CPU ray.
function nearbyWater(land, x, y, z, right) {
  if (!land.word || !land.waterSurface) return null;
  const ix=cellAt(x), iy=cellAt(y), iz=cellAt(z), candidates=[];
  for(let j=iy-2;j<=iy;j++) for(let k=iz-2;k<=iz+2;k++) for(let i=ix-2;i<=ix+2;i++) {
    const w=land.word(i,j,k,true);
    if(w<=0 || !KIT_MODULES[tileId(w)]?.wetMask) continue;
    const cx=i*TILE, cz=k*TILE, sy=cellBase(j)+KIT_WATER;
    // Select a real point off the centreline even when standing in the pool.
    const wx=cx+(x<cx?-.8:.8), wz=cz+(z<cz?-.8:.8);
    if(land.waterSurface(wx,sy-.02,wz)===undefined) continue;
    const dx=wx-x, dy=sy-y, dz=wz-z, d=Math.hypot(dx,dy,dz);
    if(d>.01 && d<=12) candidates.push({dx,dy,dz,d});
  }
  candidates.sort((a,b)=>a.d-b.d);
  for(const {dx,dy,dz,d} of candidates.slice(0,6)) {
    const direction=[dx/d,dy/d,dz/d];
    const hit=land.raycast(x,y,z,...direction,d+.04,true,false,true);
    if(hit?.kind===7 && !hit.unknown) return {distance:hit.distance,pan:clamp(dot(direction,right),-1,1),direction};
  }
  return null;
}

const moduleOf = word => word>0 ? KIT_MODULES[tileId(word)] : undefined;
const moduleAt = (land,x,y,z) => moduleOf(land?.word?.(cellAt(x),cellAt(y),cellAt(z),true));
function footMaterial(pose) {
  const {land,x,footY,z}=pose;
  if(!land || !Number.isFinite(footY)) return;
  // Use the support word below the contact, not the head cell (often air on a bridge).
  const hit=land.raycast?.(x,footY+.025,z,0,-1,0,.065,true);
  return moduleOf(hit?.word) ?? moduleAt(land,x,footY+.001,z);
}

export function sampleSoundscape(land, pose) {
  const x=pose.cameraX??pose.x, y=pose.cameraY??pose.y, z=pose.cameraZ??pose.z;
  if (!land.at(x,z,y)) return;
  const dirs=headDirections(pose.yaw,pose.pitch), right=dirs[1];
  const rays=dirs.map(direction=>{
    const hit=land.raycast(x,y,z,...direction,reach,true);
    const status=hit?.unknown?'unknown':hit?'wall':'clear';
    return {direction,status,distance:status==='unknown'?null:hit?clamp(hit.distance,0,reach):reach};
  });
  const known=rays.filter(r=>r.status!=='unknown');
  const openness=known.length ? known.filter(r=>r.status==='clear').length/known.length : null;
  // 4V/S for three paired spans; with partial coverage use only measured
  // axes. A clear path is a 32 m lower bound, NOT a declaration of open sky.
  const distances=rays.slice(0,6).map(r=>r.distance), spans=[];
  for(const [a,b] of [[0,2],[1,3],[4,5]]) if(distances[a]!==null && distances[b]!==null) spans.push(distances[a]+distances[b]);
  const path=spans.length ? 2*spans.length/(3*spans.reduce((sum,n)=>sum+1/Math.max(.01,n),0)) :
    known.length ? 4/3*known.reduce((sum,r)=>sum+r.distance,0)/known.length : null;
  const taps=rays.filter(r=>r.status==='wall').sort((a,b)=>a.distance-b.distance).slice(0,6).map(({distance,direction})=>({
    distance,delay:clamp(2*distance/343,.004,.16),gain:.32/Math.max(1,distance*distance),pan:clamp(dot(direction,right),-1,1)
  }));
  // Preserve the bounded legacy decay diagnostic and its six primary spans;
  // audible IR lengths/weights below are separate and use all ten readings.
  const cistern=moduleAt(land,x,y,z)?.volume===V_CISTERN ||
    (Number.isFinite(pose.footY) && moduleAt(land,pose.x,pose.footY+.001,pose.z)?.volume===V_CISTERN);
  return {rays,distances,path,openness,coverage:known.length/rays.length,taps,decay:clamp(.20+(path??0)*.13,.24,2.5),
    cistern,wading:pose.waterY!==undefined,water:nearbyWater(land,x,y,z,right)};
}

export const impulseLengths = Object.freeze([.45,1.35,2.65,4.2]);
export function roomMix(e) {
  const rooms=[0,0,0,0], air=e?.openness??0, coverage=e?.openness==null?0:e.coverage??1;
  const nearby=e?.water?clamp(1-e.water.distance/14,0,1):0, liquid=e?.wading?1:nearby;
  const pool=e?.wading||e?.cistern?1:0, wet=Math.max(pool,nearby);
  // One measured floor under nine unloaded rays is not a full indoor room.
  const path=e?.path??0, enclosed=1-air;
  const position=clamp(Math.log2(1+path/2)*.82 + wet*.9,0,3);
  const lo=Math.floor(position), hi=Math.min(3,lo+1), mix=position-lo;
  const total=.55*enclosed*coverage*(.85+.15*wet)*(1-.24*pool);
  rooms[lo]+=total*Math.cos(mix*Math.PI/2); rooms[hi]+=total*Math.sin(mix*Math.PI/2);
  // Direct evidence of a cistern/wading bypasses small path estimates. Even
  // a shallow, enclosed pool should not be mistaken for a short dry corridor.
  rooms[3]=Math.hypot(rooms[3],pool*(.23+.16*enclosed*coverage)+.10*nearby*enclosed*coverage);
  return {rooms,sheen:2.8*wet,beds:[Math.sqrt(enclosed*coverage*(1-liquid*.65)),Math.sqrt(air*coverage*(1-liquid*.65)),Math.sqrt(liquid*.65)]};
}

function random(seed) {
  return () => {seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return (seed>>>0)/0x100000000;};
}
function noise(ctx) {
  const buffer=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*4.7),ctx.sampleRate), data=buffer.getChannelData(0), next=random(0xc13fa9a9);
  for(let i=0;i<data.length;i++) data[i]=2*next()-1;
  return buffer;
}
function impulse(ctx,i) {
  const length=impulseLengths[i], rate=ctx.sampleRate, buffer=ctx.createBuffer(2,Math.round(rate*length),rate);
  const lowpass=1-Math.exp(-2*Math.PI*[3100,2650,2150,1850][i]/rate);
  for(let ch=0;ch<2;ch++) {
    const data=buffer.getChannelData(ch), next=random(0x1f123bb5 ^ (i*2+ch+1)*0x45d9f3b);
    const start=Math.round(rate*(.017+i*.004+ch*.002)), fall=Math.exp(-Math.log(1000)/(data.length-start));
    let amp=1,low=0,bass=0,power=0;
    for(let n=start;n<data.length;n++) {
      low+=((2*next()-1)-low)*lowpass; bass+=(low-bass)*.013;
      const sample=(low-bass)*amp*Math.min(1,(n-start)/(rate*.019),(data.length-1-n)/(rate*.024));
      data[n]=sample; power+=sample*sample; amp*=fall;
    }
    const scale=.9/Math.sqrt(power);
    for(let n=start;n<data.length;n++) data[n]*=scale;
  }
  return buffer;
}

// Centre frequencies stay within the material band; phase, force and noise
// window vary independently. The comparatively quiet dust is -18 dB in level.
export function stepVoice(pose,wetness,step,next=Math.random) {
  const wet=pose.waterY!==undefined?1:clamp(Number(wetness)||0,0,1), weight=(pose.crouched?.60:1)*(.92+.16*next());
  const side=step%2===0?-.08:.08, layers=[], material=footMaterial(pose);
  const suspended=material?.flight || material?.section==='bridge' || material?.bridgeLanding;
  const layer=(name,lo,hi,amount,attack,decay,delay=0)=>{
    if(!amount) return;
    const bass=suspended && (name==='heel'||name==='roll') ? .91 : 1;
    const center=Math.sqrt(lo*hi)*(.92+.16*next())*bass;
    layers.push({name,lo,hi,center,q:center/(hi-lo),amount:amount*weight,attack,decay,delay,rate:.94+.12*next(),offset:3.7*next()});
  };
  const heel=.19*(1-.45*wet);
  layer('heel',95,190,heel,.009,.110);
  layer('roll',320,680,.12*(1-.50*wet),.018,.135,.026+(next()-.5)*.006);
  layer('dust',1050,1650,heel*10**(-18/20)*(1-wet),.006,.065,.037);
  layer('push',160,480,.16*wet,.035,.260);
  layer('slap',850,2100,.095*wet,.012,.142,.024);
  return {pan:side,layers};
}

// Unit-variance calibration compensates the bandwidth of white noise passed
// through the native bandpass (white input variance 1/3, ENBW = pi*f/(2Q)).
const bandGain=(rate,f,q)=>Math.sqrt(3*rate*q/(Math.PI*f));
const tune=(param,value,time,smooth=.10)=>{param.setTargetAtTime(value,time,smooth);};

export class Soundscape {
  #enabled=false; #mix; #stopper; #pauseTimer; #warmTimer; #dripTimer;
  #noise; #impulses=[]; #shots=new Map(); #environment; #step=0;
  #next=random((Math.random()*0xffffffff)>>>0 || 1);

  #buildMix(ctx) {
    const master=ctx.createGain(), direct=ctx.createGain(), scatter=ctx.createBiquadFilter();
    master.gain.value=level; direct.connect(master).connect(ctx.destination);
    const sheen=ctx.createBiquadFilter();sheen.type='highshelf';sheen.frequency.value=1450;sheen.gain.value=0;sheen.connect(master);
    scatter.type='lowpass'; scatter.frequency.value=2200; scatter.Q.value=Math.SQRT1_2;
    // Reflection azimuth belongs to the reflector, not the emitting foot.
    scatter.channelCountMode='explicit'; scatter.channelCount=1; direct.connect(scatter);
    this.#noise??=noise(ctx);
    const taps=Array.from({length:6},()=>{
      const delay=ctx.createDelay(.161),gain=ctx.createGain(),pan=ctx.createStereoPanner(); gain.gain.value=0;
      scatter.connect(delay).connect(gain).connect(pan).connect(sheen);
      return {delay:delay.delayTime,gain:gain.gain,pan:pan.pan};
    });
    const rooms=impulseLengths.map(()=>{const send=ctx.createGain(), ir=ctx.createConvolver();
      ir.normalize=false;send.gain.value=0;direct.connect(send).connect(ir).connect(sheen);return {ir,gain:send.gain};});
    const dripSend=ctx.createGain();dripSend.gain.value=.48;dripSend.connect(rooms[3].ir);
    const loops=[];
    const beds=[[Math.sqrt(45*140),Math.sqrt(45*140)/95,.11],[280,.57,.073],[114,1.42,.16]].map(([f,q,hz],i)=>{
      const src=ctx.createBufferSource(), tone=ctx.createBiquadFilter(), gain=ctx.createGain(), swirl=ctx.createGain(), pan=ctx.createStereoPanner();
      src.buffer=this.#noise; src.loop=true; tone.type='bandpass';tone.frequency.value=f;tone.Q.value=q;gain.gain.value=0;
      const lfo=ctx.createOscillator(),depth=ctx.createGain(); lfo.frequency.value=hz;depth.gain.value=.18;
      lfo.connect(depth).connect(swirl.gain); src.connect(tone).connect(swirl).connect(gain).connect(pan).connect(master);
      src.start(0,.39+i*1.17);lfo.start();loops.push(src,lfo);
      // .080 RMS -> ~-30 dBFS per centred output channel after master/pan.
      return {gain:gain.gain,pan:pan.pan,scale:.080*bandGain(ctx.sampleRate,f,q)};
    });
    const mix=this.#mix={master,direct,rooms,taps,beds,loops,sheen:sheen.gain,dripSend};
    // One procedural IR per task, after the gesture. Reuse buffers on resume,
    // never a live convolver, whose delay history must be discarded on pause.
    const warm=i=>{if(this.#mix!==mix || !this.#enabled) return;
      rooms[i].ir.buffer=this.#impulses[i]??=impulse(ctx,i);
      if(i+1<rooms.length) this.#warmTimer=setTimeout(()=>warm(i+1),0);
    };
    this.#warmTimer=setTimeout(()=>warm(0),0);
    this.update(this.#environment);
    return mix;
  }

  #dropMix() {
    clearTimeout(this.#warmTimer);clearTimeout(this.#dripTimer);this.#dripTimer=0;
    clearTimeout(this.#pauseTimer);
    if(this.#stopper){this.#stopper.onended=null;this.#stopper.disconnect();this.#stopper=null;}
    if(!this.#mix) return;
    this.#mix.master.disconnect();this.#mix.direct.disconnect();
    for(const src of this.#mix.loops){src.stop();src.disconnect();}
    this.#mix=null;
    for(const [shot,release] of this.#shots){shot.stop();release();}
  }

  get active() { return this.#enabled && !this.failed; }

  enable() {
    if(!Audio || this.failed) return;
    try {
      const ctx=this.ctx??=new Audio(), restart=!this.#enabled;
      if(restart) this.#dropMix();
      this.#enabled=true;
      if(restart || ctx.state!=='running') ctx.resume().then(()=>{
        if(this.#enabled && this.ctx===ctx && ctx.state==='running' && !this.#mix) this.#buildMix(ctx);
      }).catch(()=>{});
    } catch {this.failed=true;}
  }
  pause() {
    if(!this.#enabled) return;
    this.#enabled=false; this.#environment=undefined;
    clearTimeout(this.#dripTimer);this.#dripTimer=0;clearTimeout(this.#warmTimer);
    const {ctx}=this,mix=this.#mix;
    if(!ctx || ctx.state==='closed') return;
    const finish=()=>{
      if(this.#enabled || this.ctx!==ctx || this.#mix!==mix) return;
      this.#dropMix();ctx.suspend().catch(()=>{});
    };
    if(ctx.state!=='running' || !mix){finish();return;}
    const now=ctx.currentTime,end=now+pauseFade;
    mix.master.gain.setValueAtTime(level,now);mix.master.gain.linearRampToValueAtTime(0,end);
    this.#pauseTimer=setTimeout(finish,60);
    const stopper=this.#stopper=ctx.createConstantSource();stopper.offset.value=0;stopper.connect(mix.master);
    stopper.onended=finish;stopper.start(now);stopper.stop(end);
  }
  close() {
    this.#enabled=false; this.#dropMix();
    const {ctx}=this;this.ctx=this.#noise=this.#environment=null;this.#impulses=[];
    if(ctx && ctx.state!=='closed') ctx.close().catch(()=>{});
  }

  #drips() {
    if(!this.#environment?.water){clearTimeout(this.#dripTimer);this.#dripTimer=0;return;}
    if(this.#dripTimer) return;
    this.#dripTimer=setTimeout(()=>{
      this.#dripTimer=0;
      if(!this.#enabled || !this.#mix || !this.#environment?.water) return;
      const {distance,pan}=this.#environment.water;
      if(this.ctx.state==='running') this.#play({name:'drip',center:1250+550*this.#next(),q:3.4,amount:.06/(1+.08*distance),attack:.005,decay:.15,delay:0,rate:1,offset:2*this.#next()},pan);
      this.#drips();
    },(8+10*this.#next())*1000);
  }

  update(environment) {
    if(!this.#enabled) return;
    this.#environment=environment;
    const mix=this.#mix;if(!mix) return;
    const now=this.ctx.currentTime,{rooms,beds,sheen}=roomMix(environment);
    tune(mix.sheen,sheen,now,.22);
    mix.rooms.forEach((room,i)=>tune(room.gain,rooms[i],now,.19));
    mix.beds.forEach((bed,i)=>tune(bed.gain,beds[i]*bed.scale,now,.45));
    tune(mix.beds[2].pan,environment?.water?.pan??0,now,.18);
    mix.taps.forEach((tap,i)=>{
      const target=environment?.taps?.[i];
      tune(tap.gain,target?.gain??0,now,.055);
      if(target){tune(tap.delay,target.delay,now,.045);tune(tap.pan,target.pan,now,.06);}
    });
    this.#drips();
  }

  #play(layer,panValue) {
    const heel=layer.name==='heel',ctx=this.ctx,src=heel?ctx.createOscillator():ctx.createBufferSource();
    const tone=ctx.createBiquadFilter(),gain=ctx.createGain(),pan=ctx.createStereoPanner();
    const {center,q,amount,delay,attack,decay,rate,offset}=layer, start=ctx.currentTime+delay, peak=start+attack,end=peak+decay;
    if(heel){
      // A loaded heel rings down in pitch as well as amplitude. Low-pass the
      // triangle's harmonics rather than treating this impact as more grit.
      src.type='triangle';src.frequency.setValueAtTime(Math.min(layer.hi,center*1.14),start);
      src.frequency.exponentialRampToValueAtTime(Math.max(layer.lo,center*.83),end);
      tone.type='lowpass';tone.frequency.value=layer.hi;tone.Q.value=Math.SQRT1_2;
    } else {
      src.buffer=this.#noise;src.playbackRate.value=rate;tone.type='bandpass';tone.frequency.value=center;tone.Q.value=q;
    }
    pan.pan.value=panValue;const amplitude=amount*(heel?Math.sqrt(3):bandGain(ctx.sampleRate,center,q));
    gain.gain.setValueAtTime(0,start);gain.gain.linearRampToValueAtTime(amplitude,peak);
    gain.gain.exponentialRampToValueAtTime(amplitude*.001,end);gain.gain.linearRampToValueAtTime(0,end+.003);
    src.connect(tone).connect(gain).connect(pan).connect(this.#mix.direct);
    if(layer.name==='drip') pan.connect(this.#mix.dripSend);
    const release=()=>{this.#shots.delete(src);src.onended=null;src.disconnect();tone.disconnect();gain.disconnect();pan.disconnect();};
    this.#shots.set(src,release);src.onended=release;
    if(heel) src.start(start);else src.start(start,offset);
    src.stop(end+.004);
  }
  footstep(pose,wetness=0) {
    const {ctx}=this;if(!this.#enabled || !ctx || ctx.state!=='running' || this.failed) return;
    if(!this.#mix) this.#buildMix(ctx);
    const voice=stepVoice(pose,wetness,this.#step++,this.#next);
    for(const layer of voice.layers) this.#play(layer,voice.pan);
  }
}
