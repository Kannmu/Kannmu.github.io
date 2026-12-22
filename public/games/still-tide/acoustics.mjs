import { firstHit } from '../shared/ray-index.mjs';
import { diffuseTail } from '../shared/diffuse-tail.mjs';
import { mixUint32 } from '../shared/world-hash.mjs';
import { SPAN } from './basins.mjs';

const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const add=(a,b,t)=>a.map((v,i)=>v+t*b[i]);
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const length=v=>Math.hypot(...v);
const unit=v=>{ const r=length(v); return v.map(t=>t/r); };
const speed=343;

// A ray can leave this cell through an open arch, but not through water.
// Neighbours use their own local coordinate systems; points returned to
// the image-source solver are always relative to the listener's cell.
export function field(p,rooms){
  const ear=[p.x,p.y,p.z];
  function cast(from,d,limit=44){
    const water=d[1]<0 ? -from[1]/d[1] : Infinity;
    if(water>0) limit=Math.min(limit,water);
    let distance=0;
    while(distance<limit){
      const point=add(from,d,distance+.00001);
      const ix=Math.floor((point[0]+15)/SPAN), iz=Math.floor((point[2]+15)/SPAN);
      const room=rooms.get(`${p.ix+ix},${p.iz+iz}`);
      if(!room?.tree) return null;
      const origin=sub(point,[SPAN*ix,0,SPAN*iz]);
      const hit=firstHit(room.tree,origin,d,limit-distance);
      if(hit) return {...hit,distance:distance+hit.distance};
      const edge=i=>d[i]===0?Infinity:(Math.sign(d[i])*15-origin[i])/d[i];
      distance+=Math.min(edge(0),edge(2))+.00001;
    }
    return limit===water?{distance:water,normal:[0,1,0]}:null;
  }
  return {cast,ear};
}

// Measure mean free path and escape probability from the listening point.
// Eyring decay in two bands: vitreous tile, water and open air. Each
// feedback line takes its length from a different measured path quantile.
export function survey({cast,ear}){
  const planes=[], paths=[];
  let water=0;
  for(let i=0;i<96;i++){
    const y=(i+.5)/48-1, r=Math.sqrt(1-y*y), a=i*2.399963;
    const d=[r*Math.sin(a),y,r*Math.cos(a)];
    const hit=cast(ear,d);
    if(!hit) continue;
    const {normal:n,distance}=hit, at=add(ear,d,distance);
    if(Math.abs(at[1])<.001) water++;
    paths.push(distance);
    const h=dot(at,n);
    if(!planes.some(f=>Math.abs(f.h-h)<.03 && dot(n,f.n)>.999)) planes.push({n,h});
  }
  paths.sort((a,b)=>a-b);
  const escape=1-paths.length/96;
  const mean=paths.reduce((a,b)=>a+b,0)/Math.max(1,paths.length);
  const rt=loss=>Math.min(7.6,Math.max(.28,-6*Math.log(10)*mean/(speed*Math.log(Math.max(.01,(1-escape)*(1-loss))))));
  const times=Array.from({length:8},(_,i)=>{
    const path=paths[Math.floor((i+.5)*paths.length/8)]??1;
    return (.8+mean*.43+path*1.35)/speed+.00057*i;
  });
  return {planes,times,low:rt(.057-.03*water/96),high:rt(.098+.008*mean),escape};
}

// Only accept specular paths whose reflection point really lies on the
// finite wall and for which both legs are visible. No room-size presets.
export function reflections({cast,ear},planes,source){
  const rays=[];
  for(const {n,h} of planes){
    const height=dot(source,n)-h;
    if(height<=.025) continue;
    const image=add(source,n,-2*height), incident=sub(image,ear), distance=length(incident);
    const d=unit(incident), along=(h-dot(ear,n))/dot(d,n);
    if(along<=0 || along>=distance || distance>38) continue;
    const wall=cast(ear,d,along+.04);
    if(!wall || Math.abs(wall.distance-along)>.033 || dot(wall.normal,n)<.997) continue;
    const returnRay=sub(add(ear,d,along),source);
    if(cast(source,unit(returnRay),length(returnRay)-.018)) continue;
    rays.push({image,distance});
  }
  return rays.sort((a,b)=>a.distance-b.distance).slice(0,6);
}

// Fix leaks to the roof, not to the moving listener. A drip needs solid
// cover, clear air below it and a submerged floor. The same address gets
// the same impact points when it streams in again from the opposite side.
export function leaks({ix,iz,tree}) {
  const points=[];
  const seed=mixUint32(ix)^mixUint32(iz+731);
  for(let i=0;i<36;i++){
    const offset=k=>.15+.7*mixUint32(seed^k)/4294967296;
    const x=(i%6-3+offset(2*i))*SPAN/6, z=(Math.floor(i/6)-3+offset(2*i+1))*SPAN/6;
    const source=[x,.036,z];
    const roof=firstHit(tree,source,[0,1,0]);
    if(!roof || roof.distance<1.85 || !firstHit(tree,source,[0,-1,0],1.2)) continue;
    points.push(source);
  }
  return points;
}

// Small pressure impulses only. A detuned cluster of damped air bubbles
// follows a wet impact; dry steps have a second, much shorter toe contact.
function impulse(ctx,kind){
  const drop=kind==='drop', wet=kind!=='stone';
  const rate=ctx.sampleRate, count=Math.floor(rate*(drop?.32:.54));
  const audio=ctx.createBuffer(1,count,rate), samples=audio.getChannelData(0);
  let slow=0, grain=0;
  for(let i=0;i<count;i++){
    const t=i/rate, noise=Math.random()*2-1;
    slow+=.041*(noise-slow); grain+=.18*(noise-grain);
    const thud=Math.sin(6.283*t*(83+55*Math.exp(-32*t)))*Math.exp(-27*t);
    const tap=Math.max(0,t-.11);
    const toe=t>.11?Math.exp(-43*tap):0;
    samples[i]=(drop?.11:1)*Math.min(1,t*1200)*(
      .29*thud+slow*1.42*Math.exp(-16*t)+grain*(wet?.49*Math.exp(-7*t):.52*Math.exp(-75*t)+.21*toe));
  }
  if(wet) for(let j=0;j<(drop?4:56);j++){
    const start=Math.floor(rate*(j===0?0:Math.random()**1.5*(drop?.065:.33)));
    const hz=410+Math.random()**2*3400, decay=31+hz*.03;
    const gain=(drop?.26:.068)*Math.exp(-start/rate*5);
    for(let i=start;i<count && i-start<rate*6/decay;i++){
      const t=(i-start)/rate;
      samples[i]+=gain*Math.sin(6.283*hz*t*(1+t*2))*Math.exp(-decay*t)*Math.min(1,1200*t);
    }
  }
  return audio;
}

export function acoustics(ring){
  let ctx, bus, tail, site, last, tailAt, nextDrop=0, samples;
  const arrivals = new Map();
  const activate=()=>{
    if(!window.AudioContext) return;
    if(!ctx){
      ctx=new AudioContext({latencyHint:'interactive'});
      // A low ear can receive the direct splash and its water image in
      // phase. Reserve headroom *before* shaping. Keep quiet reflections
      // linear; round only exceptional peaks, without pumping the tail.
      bus=ctx.createGain(); bus.gain.value=.2;
      const peaks=ctx.createWaveShaper();
      peaks.curve=Float32Array.from({length:4097},(_,i)=>{
        const v=i/1024-2;
        return Math.abs(v)<=.6 ? v : Math.sign(v)*(.6+.32*Math.tanh((Math.abs(v)-.6)/.32));
      });
      bus.connect(peaks).connect(ctx.destination);
      samples=Object.fromEntries(['drop','stone','splash'].map(k=>[k,Array.from({length:5},()=>impulse(ctx,k))]));
      nextDrop=ctx.currentTime+1.6;
    }
    if(ctx.state!=='running') ctx.resume().catch(()=>{});
  };
  document.addEventListener('visibilitychange',()=>{
    if(!ctx) return;
    if(document.hidden) ctx.suspend(); else ctx.resume().catch(()=>{});
  });
  function measure(p,space){
    const key=[p.ix*SPAN+p.x,p.y,p.iz*SPAN+p.z];
    // The BVH planes are in local metres. Even a small step across a
    // threshold invalidates them; the late field has a longer memory.
    if(last && last.ix===p.ix && last.iz===p.iz && length(sub(key,last.key))<1.6) return;
    const measured=survey(space);
    if(!tailAt || Math.abs(measured.low-tailAt.low)>.34 || length(sub(key,tailAt.key))>5){
      const old=tail, decay=tailAt?.low;
      tailAt={key,low:measured.low};
      tail=diffuseTail(ctx,measured.times,measured.low,measured.high);
      tail.output.connect(bus);
      if(old) setTimeout(()=>old.dispose(),(decay+1)*1000);
    }
    last={key,ix:p.ix,iz:p.iz}; site=measured;
  }
  function emit(p,space,where,kind,gain){
    measure(p,space);
    const {ear,cast}=space, now=ctx.currentTime+.012;
    const sound=samples[kind][Math.floor(Math.random()*5)];
    const rate=.9+Math.random()*.2;
    const vector=sub(where,ear), distance=length(vector);
    const block=cast(ear,unit(vector),distance-.022);
    // Listener at the origin: panner coordinates are relative, in metres.
    // Delays and gains are evaluated independently for each arrival.
    function arrival(point,d,level,hz,diffuse=false){
      const src=ctx.createBufferSource(), gainNode=ctx.createGain();
      src.buffer=sound; src.playbackRate.value=rate;
      gainNode.gain.value=gain*level/Math.max(1,d);
      const filter=ctx.createBiquadFilter(); filter.frequency.value=hz;
      src.connect(filter).connect(gainNode);
      let out;
      if(diffuse) gainNode.connect(tail.input);
      else {
        out=ctx.createPanner(); out.panningModel='HRTF'; out.rolloffFactor=0;
        const [x,y,z]=sub(point,ear);
        out.positionX.value=x; out.positionY.value=y; out.positionZ.value=z;
        gainNode.connect(out).connect(bus);
        arrivals.set(out,[point[0]+p.ix*SPAN,point[1],point[2]+p.iz*SPAN]);
      }
      src.start(now+d/speed);
      src.onended=()=>{ src.disconnect(); filter.disconnect(); gainNode.disconnect(); arrivals.delete(out); out?.disconnect(); };
    }
    arrival(where,distance,block?.12:1,block?660:13500);
    for(const {image,distance:d} of reflections(space,site.planes,where)) arrival(image,d,.83,Math.max(1850,10100-260*d));
    // The diffuse field falls off more slowly, but cannot arrive before
    // the direct wave. Its additional path is supplied by the delay lines.
    arrival(where,distance,.67*(1-site.escape)*Math.sqrt(Math.max(1,distance)),5300,true);
  }
  let side=1;
  function step(p,rooms,running){
    const wet=p.ground<0, y=Math.max(0,p.ground)+.037;
    side=-side;
    const x=p.x+side*.119*Math.cos(p.yaw), z=p.z+side*.119*Math.sin(p.yaw);
    const depth=Math.min(1,-p.ground);
    if(wet) ring(x+p.ix*SPAN,z+p.iz*SPAN,(running?.24:.16)+depth*.09);
    if(ctx?.state!=='running') return;
    emit(p,field(p,rooms),[x,y,z],wet?'splash':'stone',(wet?.53+depth*.21:.51)*(running?1.18:1));
  }
  function listen(p,rooms){
    if(ctx?.state!=='running') return;
    const ear=ctx.listener, time=ctx.currentTime;
    const c=Math.cos(p.yaw),s=Math.sin(p.yaw),a=Math.cos(p.pitch),b=Math.sin(p.pitch);
    if(ear.forwardX){
      const values=[s*a,b,-c*a,-s*b,a,c*b];
      [ear.forwardX,ear.forwardY,ear.forwardZ,ear.upX,ear.upY,ear.upZ].forEach((v,i)=>v.setTargetAtTime(values[i],time,.018));
    } else ear.setOrientation(s*a,b,-c*a,-s*b,a,c*b);
    // A pressure pulse stays where it was emitted as the listener moves.
    for (const [node, [x,y,z]] of arrivals) {
      node.positionX.setTargetAtTime(x-p.ix*SPAN-p.x,time,.018);
      node.positionY.setTargetAtTime(y-p.y,time,.018);
      node.positionZ.setTargetAtTime(z-p.iz*SPAN-p.z,time,.018);
    }
    if(time<nextDrop) return;
    nextDrop=time+3.8+Math.random()**2*11;
    const space=field(p,rooms);
    const nearby=[];
    for(let i=-1;i<=1;i++) for(let j=-1;j<=1;j++){
      const room=rooms.get(`${p.ix+i},${p.iz+j}`);
      if(!room?.tree) continue;
      room.leaks??=leaks(room);
      for(const [x,y,z] of room.leaks){
        const source=[x+i*SPAN,y,z+j*SPAN];
        if(length(sub(source,space.ear))<13) nearby.push(source);
      }
    }
    if(!nearby.length) return;
    const source=nearby[Math.floor(Math.random()*nearby.length)];
    ring(source[0]+p.ix*SPAN,source[2]+p.iz*SPAN,.092);
    emit(p,space,source,'drop',.98);
  }
  return {activate,step,listen};
}
