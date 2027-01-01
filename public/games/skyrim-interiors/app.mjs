import {createPointerLock} from '../shared/navigation.js';
import {walkSurface} from './walk.mjs';
import {renderer,asset} from './renderer.mjs';

const $=id=>document.getElementById(id);
const canvas=$('world'),menu=$('menu'),enter=$('enter'),room=$('room');
const t=(en,zh)=>document.documentElement.lang==='zh-CN'?zh:en;
const status=text=>enter.querySelector('span').textContent=text;
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const value=id=>$(id).valueAsNumber/100;
const {sin,cos,atan,atan2,PI}=Math;
const rooms={
  WhiterunBanneredMare:{hub:[-3,2.55,5.6],radius:[13,4.4,10],yaw:.57,pitch:-.68,distance:35},
  WhiterunDragonsreach:{hub:[-6,3,-24],radius:[19,12,30],yaw:1.01,pitch:-.68,distance:78},
  BleakFallsBarrow02:{hub:[-96,9,10],radius:[30,20,34],yaw:1.17,pitch:-.61,distance:94}
};
const keys=new Set();
let gpu,world,walk=false,blend=0,request,drag,dirty=true,last=0;
let context,track;
function volume() {
  if(!track)return;
  const gain=track.gain.gain;
  const amount=document.hidden?0:value('music')*(menu.open ? .28 : 1);
  gain.setTargetAtTime(amount,context.currentTime,1.35);
}
function retire(){
  if(!track)return;
  const old=track;
  track=null;
  old.gain.gain.setTargetAtTime(0,context.currentTime,.85);
  setTimeout(()=>{
    old.audio.pause();
    old.audio.removeAttribute('src');
    old.audio.load();
    old.source.disconnect();
    old.gain.disconnect();
  },6200);
}
function play(){
  if(!value('music')||!window.AudioContext)return;
  context??=new AudioContext();
  context.resume().catch(()=>{});
  if(!track){
    const audio=new Audio(asset(room.value+'/music.ogg'));
    const source=context.createMediaElementSource(audio),gain=context.createGain();
    gain.gain.value=0;
    source.connect(gain).connect(context.destination);
    audio.loop=true;
    track={audio,source,gain};
    audio.onplaying=()=>{if(audio===track?.audio)volume();};
  }
  if(track.audio.paused)track.audio.play().catch(()=>{});
  else volume();
}
document.addEventListener('visibilitychange',volume);
$('music').oninput=()=>{if(track)volume();else if(world)play();};
function setup(meta,buffer) {
  const config=rooms[meta.source];
  const {yaw,pitch,distance}=config;
  const focus=[...config.hub];
  world={meta,buffer,config,...walkSurface(buffer,meta),orbit:{yaw,pitch,distance,focus},
    goal:{yaw,pitch,distance,focus:[...focus]},velocity:[0,0]};
  blend=walk?1:0;
  dirty=true;
}
const lock=createPointerLock(canvas,{
  canHold:()=>walk&&!menu.open,
  onChange:(held,deliberate)=>{if(!held&&!deliberate)pause();}
});
function pause() {
  drag=null;
  keys.clear();
  lock.release();
  if(!menu.open)menu.showModal();
  volume();
  enter.focus();
}
function resume() {
  if(!world || enter.disabled||!menu.open)return;
  menu.close();
  const {signal}=request;
  gpu.stream().catch(e=>{if(!signal.aborted)failDetail(e);});
  try{play();}catch(e){console.warn(e);}
  canvas.focus();
  if(walk)lock.request();
}
function mode(first) {
  if(first!==walk && world && (blend===0||blend===1)){
    const o=world.orbit;
    const delta=world.yaw-o.yaw;
    world.yaw=o.yaw+atan2(sin(delta),cos(delta));
  }
  walk=first;
  if(!walk)lock.release();
  else if(!menu.open)lock.request();
  $('orbit').setAttribute('aria-pressed',String(!first));
  $('walk').setAttribute('aria-pressed',String(first));
  dirty=true;
}
function error(e) {
  pause();
  request?.abort();
  retire();
  world=null;
  console.error(e);
  status(e.message==='WebGL2'?t('Requires WebGL 2 and support for textures up to at least 7168 pixels per side','需要 WebGL 2，支持的最大纹理边长至少为 7168 像素'):t('Retry','重试'));
  enter.disabled=e.message==='WebGL2';
  enter.onclick=()=>location.reload();
}
function failDetail(e){
  console.warn(e);
  $('retry').hidden=false;
}
async function load() {
  request?.abort();
  retire();
  gpu=world=null;
  const {signal}=request=new AbortController();
  enter.disabled=true;
  $('poster').hidden=room.selectedIndex!==0;
  $('retry').hidden=true;
  canvas.removeAttribute('data-quality');
  status(t('Loading…','加载中…'));
  try {
    const current=await renderer(canvas,room.value,signal,error);
    signal.throwIfAborted();
    gpu=current;
    setup(gpu.layout,gpu.buffer);
    render();
    while(!gpu.ready){
      await new Promise(requestAnimationFrame);
      signal.throwIfAborted();
    }
    render();
    $('poster').hidden=true;
    canvas.dataset.quality='preview';
    enter.disabled=false;
    enter.onclick=resume;
    if(menu.open && document.activeElement===menu.querySelector('a'))enter.focus();
    status(t('Explore','进入场景'));
  }catch(e){
    if(!signal.aborted)error(e);
  }
}
$('retry').onclick=load;
function input(dx,dy,pan=false) {
  if(!world||menu.open||(!dx&&!dy))return;
  const g=world.goal;
  if(walk){
    const s=.0022*value('sensitivity')*blend;
    world.yaw-=dx*s;
    world.pitch=clamp(world.pitch-dy*s,-1.54,1.54);
  } else if(pan) {
    const factor=g.distance/canvas.clientHeight*.7;
    const {right,up}=basis(g.yaw,g.pitch);
    g.focus=g.focus.map((f,i)=>{
      const c=world.config.hub[i],r=world.config.radius[i];
      return clamp(f+factor*(dy*up[i]-dx*right[i]),c-r*.85,c+r*.85);
    });
  } else {
    const s=.005*value('sensitivity')*(1-blend);
    g.yaw-=dx*s;
    g.pitch=clamp(g.pitch+dy*s,-1.565,1.52);
  }
  dirty=true;
}
canvas.oncontextmenu=e=>e.preventDefault();
canvas.onpointerdown=e=>{
  if(walk && e.pointerType==='mouse')lock.request();
  if(lock.active)return;
  canvas.setPointerCapture(e.pointerId);
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,pan:e.button!==0||e.shiftKey};
};
canvas.onpointermove=e=>{
  if(!lock.active && drag?.id===e.pointerId) {
    input(e.clientX-drag.x,e.clientY-drag.y,drag.pan);
    drag.x=e.clientX;
    drag.y=e.clientY;
  }
};
canvas.onlostpointercapture=()=>{drag=null;};
document.addEventListener('mousemove',e=>{
  if(lock.active && Math.abs(e.movementX)+Math.abs(e.movementY)<500)input(e.movementX,e.movementY);
});
canvas.onwheel=e=>{
  e.preventDefault();
  if(!world||walk||menu.open)return;
  const g=world.goal, d=world.config.distance;
  g.distance=clamp(g.distance*Math.exp(clamp(e.deltaY*(e.deltaMode ? .034 : .0012),-.45,.45)),.18*d,2.5*d);
  dirty=true;
};
window.addEventListener('keydown',e=>{
  if(e.repeat){if(!menu.open&&e.code==='Space')e.preventDefault();return;}
  if(e.code==='Escape'){
    e.preventDefault();
    if(menu.open)resume();else pause();
  } else if(!menu.open) {
    if(e.code==='KeyV')mode(!walk);
    if(e.code==='Space'&&walk&&blend===1){e.preventDefault();world.jump.launch();}
    keys.add(e.code);
  }
});
window.addEventListener('keyup',e=>keys.delete(e.code));
window.addEventListener('blur',()=>{if(world&&!menu.open)pause();});
window.addEventListener('resize',()=>{dirty=true;});
menu.oncancel=e=>{e.preventDefault();resume();};
menu.oninput=()=>{dirty=true;};
$('orbit').onclick=()=>mode(false);
$('walk').onclick=()=>mode(true);
$('reset').onclick=()=>{
  for(const slider of menu.querySelectorAll('input'))slider.value=slider.defaultValue;
  volume();
  if(world)setup(world.meta,world.buffer);
};

function basis(yaw,pitch) {
  const u=sin(yaw),v=cos(yaw),s=sin(pitch),c=cos(pitch);
  return {front:[-u*c,s,-v*c],right:[v,0,-u],up:[u*s,c,v*s]};
}
function update(dt) {
  const w=world;
  const next=clamp(blend+(walk?1:-1)*dt/1.65,0,1);
  if(blend!==next){blend=next;dirty=true;}
  const follow=(x,y,rate)=>{
    if(Math.abs(x-y)<.00001)return y;
    dirty=true;
    return x+(y-x)*(1-Math.exp(-rate*dt));
  };
  const {orbit:o,goal:g,velocity,foot}=w;
  for(const k of ['yaw','pitch','distance'])o[k]=follow(o[k],g[k],15);
  o.focus=o.focus.map((x,i)=>follow(x,g.focus[i],15));
  if(menu.open||blend<1){velocity.fill(0);return;}
  const axis=(a,b)=>Number(keys.has(a))-Number(keys.has(b));
  input(axis('ArrowRight','ArrowLeft')*dt*750,axis('ArrowDown','ArrowUp')*dt*750);
  const f=axis('KeyW','KeyS'),s=axis('KeyD','KeyA');
  const speed=2.4*value('speed')/Math.max(1,Math.hypot(f,s));
  velocity[0]=follow(velocity[0],(s*cos(w.yaw)-f*sin(w.yaw))*speed,16);
  velocity[1]=follow(velocity[1],(-s*sin(w.yaw)-f*cos(w.yaw))*speed,16);
  if(velocity[0]||velocity[1]) {
    w.surface.move(foot,velocity[0]*dt,velocity[1]*dt);
    dirty=true;
  }
  if(w.jump.advance(dt))dirty=true;
}
function render() {
  const {meta,config,orbit:o,foot,yaw,pitch}=world;
  const ratio=Math.min(devicePixelRatio,Math.sqrt(2073600/(innerWidth*innerHeight)),4096/Math.max(innerWidth,innerHeight));
  const width=Math.max(1,Math.round(innerWidth*ratio)),height=Math.max(1,Math.round(innerHeight*ratio));
  if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
  const k=blend*blend*(3-2*blend);
  const lerp=(a,b)=>a+(b-a)*k;
  const angle=yaw-o.yaw;
  const {front,right,up}=basis(o.yaw+k*angle,lerp(o.pitch,pitch));
  const eye=[foot.x,world.jump.y+meta.eyeHeight,foot.z];
  const aspect=width/height;
  const distance=o.distance*Math.max(1,1.4/aspect);
  const travel=distance*(1-k);
  // Move the pivot ahead of the dolly so that a remote floor lands in frame.
  const approach=1-(1-k)**2;
  const position=eye.map((x,i)=>o.focus[i]+(x-o.focus[i])*approach-front[i]*travel);
  const hfov=lerp(2*atan(.365*aspect),meta.spawnHFov*PI/180);
  gpu.draw({eye:position,matrix:[...right,...up,...front],hfov,orbit:1-k,travel,
    ...config,opening:.76-.64*value('opening'),softness:value('softness'),brightness:value('exposure')});
  if(gpu.detailed&&canvas.dataset.quality!=='detail')canvas.dataset.quality='detail';
  dirty=false;
}
function frame(now) {
  requestAnimationFrame(frame);
  const dt=Math.min(.05,(now-last)*.001);
  last=now;
  if(!world)return;
  update(dt);
  if(dirty||!gpu.stable)render();
}
menu.close();
menu.showModal();
room.onchange=load;
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();error(Error('Context lost'));});
requestAnimationFrame(frame);
load();
