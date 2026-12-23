import { navigation } from '../shared/navigation.js';
import { gameStorage } from '../shared/game-storage.mjs';
import { plan, origin, offset, construct } from './basin.mjs';
import { approach, walk, footing } from './footing.mjs';
import { optics } from './optics.mjs';
import { acoustics } from './sound.mjs';

const canvas=document.querySelector('#understill'), storage=gameStorage('understill');
const {sin,cos,hypot,min,max,exp,PI}=Math;
const defaults={address:origin,pos:[-2.18,1.05,11.67],yaw:.067,pitch:-.086};
const saved=storage.get('walk');
function valid(arr){return Array.isArray(arr)&&arr.length===3&&arr.every(x=>Number.isFinite(x)&&Math.abs(x)<1e10);}
const validSave=valid(saved?.address)&&saved.address.every(Number.isSafeInteger)&&valid(saved.pos)
  &&Number.isFinite(saved.yaw)&&Number.isFinite(saved.pitch);
let {address,pos,yaw,pitch}=validSave?saved:defaults;
const cache=new Map(), rings=new Float32Array(24);
let ring=0, clock=0,room,device,sound,context,worker,paused=false;
let lastTime,step=0,phase=0,velocity=[0,0],height=pos[1],fallSpeed=0,view=1.61,side=1,variation=1;
let lastClap=-1,lastTap=-1,clapPending=false;
let saveTime=0,rendering=false,queued=false,changed=false;
function ripple(x,z){
  rings.set([x,z,clock],ring);
  ring=(ring+3)%24;
}
function persist(){
  if(room?.gpu && changed){
    storage.set('walk',{address:room.plan.address,pos,yaw,pitch});changed=false;
  }
}
function silence(){
  if(context?.state==='running')context.suspend().catch(()=>{});
  velocity=[0,0];persist();
}
function resume(){
  paused=false;
  input.enable(true);
  if(!context && window.AudioContext) {
    context=new AudioContext({latencyHint:'interactive'});
    sound=acoustics(context,ripple);
  }
  if(context?.state==='suspended')context.resume().catch(()=>{});
  canvas.focus({preventScroll:true});wake();
}
function look(dx,dy){
  yaw=(yaw+dx)%(2*PI);
  pitch=min(1.48,max(-1.48,pitch-dy));changed=true;
}
const stick=document.createElement('span');
stick.append(document.createElement('i'));
const input=navigation(canvas,stick,{},{
  look,wake,cancel:silence,
  pause(){paused=true;silence();},
});
canvas.addEventListener('pointerdown',resume,{capture:true});
canvas.addEventListener('click',e=>{
  if(e.pointerType!=='touch'){input.capture();return;}
  if(e.clientX<innerWidth*.46)return;
  if(clock-lastTap<.34)clapPending=true;
  lastTap=clock;
});
document.addEventListener('keydown',e=>{
  if(!e.altKey&&!e.ctrlKey&&!e.metaKey && /^(Key[WASDIJKLC]|Arrow\w+|Space|Enter)$/.test(e.code))resume();
},{capture:true});
document.addEventListener('visibilitychange',()=>{
  if(document.hidden)silence();else wake();
});
window.addEventListener('pagehide',silence);
window.addEventListener('pageshow',()=>{wake();});
window.addEventListener('focus',wake);
canvas.addEventListener('webglcontextlost',event=>{
  event.preventDefault();persist();rendering=false;device=null;silence();
});
canvas.addEventListener('webglcontextrestored',()=>location.reload());

function queue(p) {
  if(cache.has(p.id))return cache.get(p.id);
  const model=construct(p), item={plan:p,model,ground:footing(model.quads)};
  cache.set(p.id,item);
  worker.postMessage({room:p,faces:model.quads.filter(q=>!q.detail)});
  return item;
}
function adjacent(port) {
  const next=cache.get(port.dst);
  return next?.gpu?{room:next,shift:offset(room.plan,port.side,next.plan)}:null;
}
function nextBake(){
  if(queued||[...cache.values()].some(item=>!item.gpu))return;
  const [x,,z]=pos,p=room.plan;
  const ports=p.ports.filter(q=>!cache.has(q.dst));
  if(!ports.length)return;
  const current=approach(p,x,z);
  const cost=g=>current.dist===0 && g===current.port?-100:hypot(g.join[0]-x,g.join[2]-z)-10*cos(yaw-g.side*PI/2);
  ports.sort((a,b)=>cost(a)-cost(b));
  queued=true;
  const prepare=()=>{
    queued=false;
    if(room.plan===p)queue(plan(ports[0].other));
    else nextBake();
  };
  if(window.requestIdleCallback)requestIdleCallback(prepare,{timeout:170});else setTimeout(prepare,30);
}

function crossed({room:target,shift}) {
  sound?.rebase(shift);
  height-=shift[1];rings.fill(0);
  for(const [id,entry] of cache) {
    if(entry!==target && !target.plan.ports.some(g=>g.dst===id)){
      entry.gpu?.drop();cache.delete(id);
    }
  }
}

let exposure=.53,quality=min(1.5,devicePixelRatio),average=17,measured=0;
function scale(time) {
  const cap=min(devicePixelRatio,1.75,Math.sqrt(2950000/(innerWidth*innerHeight)));
  average+=(min(.12,time)*1000-average)*.072;
  if(++measured>(average>45?15:85)){
    measured=0;
    if(average>24)quality*=average>45?.73:.88;
    else if(average<17.45)quality*=1.08;
  }
  quality=min(cap,max(.53,quality));
}
function wake(){
  if(device&&room?.gpu&&!rendering&&!document.hidden) {
    rendering=true;lastTime=performance.now();requestAnimationFrame(frame);
  }
}
function frame(now) {
  if(!device||document.hidden){rendering=false;return;}
  const elapsed=max(0,(now-lastTime)*.001);
  const dt=min(.08,elapsed);lastTime=now;clock+=dt;
  scale(elapsed);
  input.flushLook();
  const axes=input.axes();
  if(axes.turn||axes.tilt)look(axes.turn*dt*1.84,-axes.tilt*dt*1.51);
  const {forward,side:strafe,run,crouch}=axes;
  const dir=min(1,1/hypot(forward,strafe));
  const wading=room.plan.water>pos[1]+.05;
  const pace=dir*(crouch?.94:run?4.25:2.15)*(wading?.73:1);
  const blend=1-exp(-dt*13);
  velocity[0]+=((sin(yaw)*forward+cos(yaw)*strafe)*pace-velocity[0])*blend;
  velocity[1]+=((-cos(yaw)*forward+sin(yaw)*strafe)*pace-velocity[1])*blend;
  const start=[...pos],old=room;
  const airborne=fallSpeed>0;
  if(hypot(...velocity)>.002){
    const motion=airborne?.36*dt:dt;
    room=walk(room,pos,motion*velocity[0],motion*velocity[1],adjacent,crossed);
    changed=true;
  }
  if(old!==room)nextBake();
  const distance=old===room?hypot(pos[0]-start[0],pos[2]-start[2]):0;
  const {port,dist}=approach(room.plan,pos[0],pos[2]);
  const neighbor=dist<3.6?adjacent(port):null;
  const stride=(run?1.25:crouch?.58:wading?.83:.91)*variation;
  let landing=0;
  if(!airborne){step+=distance/stride;phase+=distance*PI/stride;}
  if(airborne || height-pos[1]>.38){
    height-=dt*(fallSpeed+4.905*dt);
    fallSpeed+=9.81*dt;
    if(height<=pos[1]){
      height=pos[1];landing=fallSpeed;fallSpeed=0;
    }
  } else height+=(pos[1]-height)*(1-exp(-dt*16));
  view+=((crouch?1.16:1.61)-view)*(1-exp(-dt*10));
  const intensity=min(1,distance/max(.001,dt)/2);
  const drift=.024*intensity*sin(phase);
  const eye=[pos[0]+drift*cos(yaw),height+view-.026*intensity*cos(2*phase),pos[2]+drift*sin(yaw)];
  if(axes.jump)clapPending=true;
  if(sound && context.state==='running'){
    sound.update(room,eye,yaw,pitch,neighbor);
    if(clapPending && clock-lastClap>.56){sound.clap(yaw);lastClap=clock;}
    clapPending=false;
  }
  const fall=landing>1;
  if(!fallSpeed&&(step>=1||fall)){
    step%=1;side*=-1;variation=.91+.18*Math.random();
    const x=pos[0]+side*.12*cos(yaw),z=pos[2]+side*.12*sin(yaw);
    if(room.plan.water>pos[1])ripple(x,z);
    if(sound && context.state==='running')sound.step(x,pos[1],z,(run?1.18:crouch?.48:.86)*(fall?min(1.7,1+landing*.07):1),fall);
  }
  const adaptation=(.51+.32*room.plan.moon+.57*room.plan.moon**4)+.41*max(0,1-dist/3.6);
  exposure+=(adaptation-exposure)*(1-exp(-dt*1.31));
  device.render(room,neighbor,eye,yaw,pitch,clock,rings,quality,exposure);
  if(clock-saveTime>4){persist();saveTime=clock;}
  if(paused){rendering=false;return;}
  requestAnimationFrame(frame);
}

function unavailable(error) {
  console.error(error);
  if(!room?.gpu){
    canvas.hidden=true;input.enable(false);worker?.terminate();
  }
}
function start() {
  device=optics(canvas);
  worker=new Worker(new URL('./transport.mjs'+new URL(import.meta.url).search,import.meta.url),{type:'module'});
  worker.onmessage=({data:{id,result}})=>{
    const entry=cache.get(id);if(!entry)return;
    if(!device)return;
    entry.gpu=device.upload(entry,result);
    const where=approach(room.plan,pos[0],pos[2]);
    if(room.gpu && (where.dist!==0 || adjacent(where.port))){
      canvas.classList.add('ready');wake();
    }
    nextBake();
  };
  worker.onerror=event=>unavailable(event.message);
  room=queue(plan(address));
  if(room.ground(pos[0],pos[2],pos[1],1.76,pos)===undefined) {
    ({address,pos,yaw,pitch}=defaults);height=pos[1];room=queue(plan(address));
  }
  input.enable(true);
  canvas.focus({preventScroll:true});
}
try { start(); } catch(error) { unavailable(error); }
