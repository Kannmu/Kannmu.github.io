import { rayIndex, firstHit } from '../shared/ray-index.mjs';
import { decayField, imagePaths } from '../shared/room-response.mjs';
import { diffuseTail } from '../shared/diffuse-tail.mjs';

const {cos,sin,PI,exp,min,max,hypot}=Math;
const length=(a,b)=>hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
const clamp=(x,l,h)=>max(l,min(x,h));
const rnd=Math.random;
const origin=[0,0,0];
export function boundaries({plan:{w,d,water},model},neighbor) {
  const mesh=[];
  for(const {v,detail} of model.quads){
    if(detail)continue;
    mesh.push(...v[0],...v[1],...v[2],...v[2],...v[3],...v[0]);
  }
  if(water>0)mesh.push(-w,water,d,w,water,d,w,water,-d,-w,water,d,w,water,-d,-w,water,-d);
  if(neighbor){
    const {room,shift}=neighbor;
    for(const {v,detail} of room.model.quads) {
      if(detail)continue;
      for(const i of [0,1,2,2,3,0])mesh.push(v[i][0]+shift[0],v[i][1]+shift[1],v[i][2]+shift[2]);
    }
  }
  return rayIndex(mesh);
}
export function measure(room,eye) {
  const water=room.plan.water;
  const absorption=([,y],n)=>Math.abs(y-water)<.003?[.022,.052]:
    n[1]<-.88?[.145,.27]:[.068,.145];
  const field=decayField(room.index,eye,{absorption,count:84,order:7});
  const delays=Array.from({length:12},(_,i)=>{
    const t=field.paths[Math.floor(field.paths.length*(.16+.72*i/11))] || .02;
    return clamp(t,.006,.094)+.000381*i;
  });
  return {delays,low:clamp(field.low,.34,7.8),high:clamp(field.high,.21,4.1),escape:field.escape};
}

// Build every contact at the output sample rate. Each entrained air bubble
// has its own radius and Minnaert frequency, shortening as it collapses.
export function contact(ctx,wet,force,drop=false) {
  const sr=ctx.sampleRate,b=ctx.createBuffer(1,Math.floor(sr*.92),sr);
  const a=b.getChannelData(0), spread=.7+.6*rnd();
  function mode(t0,f,tau,amp,chirp=0) {
    const k=Math.round(sr*t0),end=min(a.length,k+Math.ceil(sr*tau*7));
    for(let i=k;i<end;i++) {
      const t=(i-k)/sr;
      a[i]+=amp*sin(2*PI*f*t*(1+chirp*t))*exp(-t/tau)*(1-exp(-t*3400));
    }
  }
  function friction(start,attack,tau,hz,amp) {
    const k=Math.round(sr*start),rate=1-exp(-2*PI*hz/sr);
    let p=0,bass=0;
    for(let i=k;i<a.length;i++){
      const t=(i-k)/sr;
      p+=rate*(rnd()*2-1-p);
      bass+=.013*(p-bass);
      a[i]+=(p-bass)*amp*(1-exp(-t/attack))*exp(-t/tau);
    }
  }
  if(!drop){
    const shift=.95+.1*rnd();
    // Heel compression, then the softer roll onto the forefoot.
    for(const [t0,g] of [[.008,.46],[.067+.04*rnd(),.31]]){
      const gain=g*force*(1-.92*wet);
      mode(t0,87*shift,.041,gain,-1.05);
      mode(t0,162*shift,.024,gain*.45,-.58);
      mode(t0,351*shift,.013,gain*.14);
      friction(t0,.001,.031,1250,gain*2.7);
      friction(t0,.003,.054,5100,gain*.26);
    }
    friction(.12,.028,.074,2200,.15*(1-wet)*force);
  }
  if(wet>0||drop) {
    const weight=drop?.65:force*wet;
    const count=drop?4+6*rnd():61+weight*89;
    friction(0,.004,drop?.012:.147,drop?5600:990,weight*.54);
    if(!drop){
      friction(.072+.064*rnd(),.046,.142,3800,weight*.35);
      friction(.023,.04,.153,330,weight*2.2);
      for(let j=0;j<7;j++){
        const t=.14*rnd();
        mode(t,76+138*rnd(),.026+.045*rnd(),.075*weight,1.26*rnd());
        friction(t+.085,.012,.125,440+1200*rnd(),weight*.38);
      }
    }
    for(let i=0;i<count;i++){
      const gap=rnd()**2;
      const radius=drop?(i===0?3.7*spread:.56+rnd()*1.45):(1.14+12.4*rnd()**2)*(1-.31*gap);
      const f=3260/radius;
      const g=weight*(drop?(i===0?.58:.1):.039)*(.46+rnd()*.54);
      mode((drop?.09:.38+.14*rnd())*gap,f,.006+.017*rnd(),g,(drop?1.24:.24)+rnd()*.91);
    }
  }
  return b;
}

// Palm impact: fingers, trapped air and the short resonance of the cup
// between the hands. Its dry portion ends before most distant returns.
function clap(ctx) {
  const b=ctx.createBuffer(1,Math.floor(.12*ctx.sampleRate),ctx.sampleRate);
  const a=b.getChannelData(0),f=710+320*rnd();
  for(let j=0;j<5;j++){
    const offset=Math.round(ctx.sampleRate*(j*.0025+rnd()*.002));
    const tau=.003+.007*rnd();
    let x=0,y=0;
    for(let i=offset;i<a.length;i++){
      const t=(i-offset)/ctx.sampleRate;
      x+=.65*(2*rnd()-1-x);y+=.105*(x-y);
      a[i]+=exp(-t/tau)*((x-y)*1.3+.23*sin(2*PI*f*t));
    }
  }
  for(let i=0;i<a.length;i++)a[i]=Math.tanh(a[i]*1.78);
  return b;
}

export function acoustics(ctx,onDrop) {
  const connect=(node,dst)=>{node.connect(dst);return node;};
  function gain(value,dst) {
    const g=connect(ctx.createGain(),dst);g.gain.value=value;return g;
  }
  function filter(type,f,dst){
    const f0=connect(ctx.createBiquadFilter(),dst);
    f0.type=type;f0.frequency.value=f;f0.Q.value=.62;
    return f0;
  }
  const master=gain(.81,ctx.destination), headroom=connect(ctx.createWaveShaper(),master);
  // Unity slope through quiet passages. Reserve a soft knee for coincidence
  // of a clap with several very early specular returns in a corner.
  headroom.curve=Float32Array.from({length:2049},(_,i)=>{
    const x=(i-1024)/1024;
    return Math.abs(x)<.68?x:Math.sign(x)*(.68+.32*Math.tanh((Math.abs(x)-.68)/.32));
  });
  const mix=filter('highpass',34,headroom);
  const send=ctx.createGain(),returns=gain(.43,mix);
  const listener=ctx.listener;
  const smooth=(param,v,t=.045)=>param.setTargetAtTime(v,ctx.currentTime,t);
  function place(node,point){
    if(!node.positionX){node.setPosition(...point);return;}
    for(let i=0;i<3;i++)node['position'+'XYZ'[i]].value=point[i];
  }
  function sourcePan(point,dst){
    const pan=connect(ctx.createPanner(),dst);
    pan.panningModel='HRTF';
    pan.rolloffFactor=0;
    place(pan,point);
    return pan;
  }
  // Diffuse flow of air through the shafts. The nearest opening carries
  // a separate, localizable band, muffled when the wall blocks the path.
  const wind=ctx.createBuffer(1,ctx.sampleRate*11,ctx.sampleRate);
  const samples=wind.getChannelData(0);
  let u=0,v=0;
  for(let i=0;i<samples.length;i++){
    u+=.021*(2*rnd()-1-u);
    v+=.002*(u-v);
    samples[i]=(u-v)*(.77+.22*sin(8*PI*i/samples.length));
  }
  const air=ctx.createBufferSource();
  air.loop=true;air.buffer=wind;
  const vent=sourcePan(origin,mix),flow=gain(.024,vent),duct=filter('lowpass',700,flow);
  const hush=gain(.025,mix);
  air.connect(duct);air.connect(filter('lowpass',245,hush));air.start();
  vent.connect(send);hush.connect(send);
  let bed,lastRoom,anchor,field,eye,room,nextDrop=1,nextProbe=0;
  const live=new Set(),tails=[];
  function tune() {
    field=measure(room,eye);
    const {low,high,delays,escape}=field;
    smooth(hush.gain,.014+escape*.058,.46);
    // Transfer energy to a newly measured network without stretching a
    // delay line that still holds a return from the previous chamber.
    if(bed && Math.abs(Math.log(low/bed.low))<.24 &&
       Math.abs(delays[6]-bed.middle)<.006 && bed.id===room.plan.id)return;
    const prev=bed,now=ctx.currentTime;
    const network=diffuseTail(ctx,delays,low,high);
    const input=gain(0,network.input);
    const output=gain(0,returns);
    send.connect(input);network.output.connect(output);
    smooth(input.gain,.47,.12);
    smooth(output.gain,clamp(Math.sqrt(delays[6]*45/low),.27,.91),.2);
    bed={network,input,output,low,id:room.plan.id,middle:delays[6]};
    if(prev){
      smooth(prev.input.gain,0,.115);smooth(prev.output.gain,0,.83);
      tails.push({...prev,end:now+min(prev.low,3.8)});
    }
  }
  function emit(point,buffer,level) {
    const time=ctx.currentTime;
    const src=ctx.createBufferSource();src.buffer=buffer;
    const path=point.map((v,i)=>v-eye[i]), distance=hypot(...path);
    const blocked=firstHit(room.index,eye,path.map(x=>x/distance),distance-.018);
    function tap(p,t,f,g){
      const pan=sourcePan(p,mix);
      const loss=filter('lowpass',f,gain(g*level,pan));
      const delay=connect(ctx.createDelay(.3),loss);
      delay.delayTime.value=t/343;
      src.connect(delay);
      live.add({p,pan,end:time+1.23});
    }
    tap(point,distance,blocked?760:14900/(1+.029*distance),
      (blocked?.13:1)/(.52+distance));
    const paths=imagePaths(room.index,point,eye,{count:58});
    for(const {point:p,distance:t} of paths.slice(0,9)){
      const wet=Math.abs(p[1]-room.plan.water)<.002;
      tap(p,t,(wet?12400:8600)/(1+.053*t),.78/(.52+t));
    }
    const feed=gain(level*.56/(1+.13*distance),send);
    src.connect(feed);
    src.start();
  }
  return {
    rebase(delta){
      for(const src of live) {
        src.p=src.p.map((a,i)=>a-delta[i]);
        place(src.pan,src.p);
      }
    },
    update(next,at,yaw,pitch,neighbor){
      room=next;eye=at;
      const t=ctx.currentTime;
      place(listener,eye);
      const f=[sin(yaw)*cos(pitch),sin(pitch),-cos(yaw)*cos(pitch)];
      const up=[-sin(yaw)*sin(pitch),cos(pitch),cos(yaw)*sin(pitch)];
      if(!listener.forwardX)listener.setOrientation(...f,...up);
      else for(let i=0;i<3;i++){
        listener['forward'+'XYZ'[i]].value=f[i];listener['up'+'XYZ'[i]].value=up[i];
      }
      while(tails.length && tails[0].end<t){
        const {network,input,output}=tails.shift();
        send.disconnect(input);input.disconnect();output.disconnect();network.dispose();
      }
      for(const s of live)if(t>s.end){s.pan.disconnect();live.delete(s);}
      if(lastRoom!==room || (t>nextProbe && length(eye,anchor)>.85)){
        if(!room.index || room.link!==neighbor?.room.plan.id) {
          room.index=boundaries(room,neighbor);room.link=neighbor?.room.plan.id;
        }
        anchor=eye;lastRoom=room;nextProbe=t+.27;tune();
        const point=room.model.beads.reduce((a,b)=>length(a,eye)<length(b,eye)?a:b);
        const d=length(point,eye);
        const hit=firstHit(room.index,eye,point.map((x,i)=>(x-eye[i])/d),d-.01);
        smooth(duct.frequency,hit?290:1890,.36);
        smooth(flow.gain,.164/(2+d),.26);place(vent,point);
      }
      if(t>nextDrop){
        nextDrop=t+2.7+rnd()*7.8;
        const {water,w,d}=room.plan;
        if(water<=0)return;
        for(let i=0;i<8;i++){
          const x=(rnd()-.5)*w*1.7,z=(rnd()-.5)*d*1.7;
          if(room.ground(x,z,water+.2)!==0)continue;
          emit([x,water+.035,z],contact(ctx,1,1,true),.52);
          onDrop(x,z);break;
        }
      }
    },
    clap(yaw){
      const p=[eye[0]+sin(yaw)*.31,eye[1]-.42,eye[2]-cos(yaw)*.31];
      emit(p,clap(ctx),.71);
    },
    step(x,y,z,force,landing){
      const wet=clamp((room.plan.water-y)*5,0,1);
      const p=[x,max(room.plan.water,y)+.082,z];
      emit(p,contact(ctx,wet,force),landing?.88:.51);
      return wet;
    }
  };
}
