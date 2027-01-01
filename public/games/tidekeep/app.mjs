import { navigation } from '../shared/navigation.js';
import { gameStorage } from '../shared/game-storage.mjs';
import { layeredFloor } from '../shared/layered-floor.mjs';
import { view } from './view.mjs';

const el=id=>document.getElementById(id);
const canvas=el('island'), menu=el('menu'), hud=el('hud'), enter=el('enter');
const caption=enter.querySelector('span');
const zh=document.documentElement.lang==='zh-CN';
const t=(en,cn)=>zh?cn:en;
const storage=gameStorage('tidekeep');
const version=new URL(import.meta.url).search;
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const foot=[.22,-97.25,6];
let yaw=0, pitch=.21, eye=7.64, active=false, pending=false;
let floor, draw, frame=0, stamp=0, writes=0;
const stored=storage.get('walk');
if(stored)caption.textContent=t('Continue','继续探索');

async function asset(name) {
  const response=await fetch(new URL(name+version,import.meta.url));
  if(!response.ok) throw Error(name+' '+response.status);
  if(name.endsWith('.json'))return response.json();
  if(name.endsWith('.bin')){
    const body=response.body.pipeThrough(new DecompressionStream('gzip'));
    return new Response(body).arrayBuffer();
  }
  return createImageBitmap(await response.blob(),{colorSpaceConversion:'none'});
}
async function load() {
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:true,powerPreference:'high-performance'});
  if(!gl || gl.getParameter(gl.MAX_TEXTURE_SIZE)<4096) throw Error('WebGL 2');
  const names=['island.json','island.bin','ground.bin','irradiance.webp',...Array.from({length:5},(_,i)=>'surface'+i+'.webp')];
  let complete=0;
  const [scene,mesh,ground,atlas,...layers]=await Promise.all(names.map(async name=>{
    const result=await asset(name);
    caption.textContent=t('Loading','载入中')+' '+(++complete)+' / '+names.length;
    return result;
  }));
  floor=layeredFloor(ground);
  draw=view(canvas,gl,scene,new Uint8Array(mesh),atlas,layers);
  if(Array.isArray(stored)&&stored.length===5&&stored.every(Number.isFinite)){
    const z=floor.sample(...stored);
    if(z!==undefined){
      foot.splice(0,3,stored[0],stored[1],z);
      yaw=stored[3];
      pitch=clamp(stored[4],-1.51,1.51);
      eye=z+1.64;
    }
  }
}

function rotate(dx,dy) {
  yaw=(yaw+dx)%(2*Math.PI);
  pitch=clamp(pitch-dy,-1.51,1.51);
  wake();
}
function save() {
  if(draw)storage.set('walk',[...foot,yaw,pitch]);
}
function wake() {
  if(active&&!frame)frame=requestAnimationFrame(tick);
}
function resize() {
  const ratio=Math.min(devicePixelRatio,1920/Math.max(innerWidth,innerHeight));
  canvas.width=Math.round(innerWidth*ratio);
  canvas.height=Math.round(innerHeight*ratio);
  wake();
}
function tick(now) {
  frame=0;
  if(!active)return;
  const dt=stamp?clamp((now-stamp)/1000,0,.1):1/60;
  stamp=now;
  nav.flushLook();
  const {side,forward,turn,tilt,run,crouch}=nav.axes();
  if(turn||tilt)rotate(turn*dt*1.87,-tilt*dt*1.48);
  const stride=dt*(crouch?1.85:run?6.25:3.32)/Math.max(1,Math.hypot(side,forward));
  if(side||forward){
    const s=Math.sin(yaw), c=Math.cos(yaw);
    floor.move(foot,(s*forward+c*side)*stride,(c*forward-s*side)*stride);
  }
  const [x,y,z]=foot;
  const target=z+(crouch?1.21:1.64);
  eye+=(target-eye)*(1-Math.exp(-dt*15));
  const exposure=1.04+1.68*clamp((y-6)/9,0,1)*clamp((125-y)/7,0,1);
  draw([x,y,eye],yaw,pitch,exposure);
  if(now-writes>1800){save();writes=now;}
  if(side||forward||turn||tilt||Math.abs(target-eye)>.0005)wake();
  if(!frame) stamp=0;
}
const nav=navigation(canvas,el('stick'),{sprint:el('sprint')},{
  look:rotate,wake,pause,menu:()=>begin(false),
  touch:()=>{el('sprint').hidden=false;},
  cancel:()=>{if(active&&(document.hidden||!document.hasFocus()))pause();},
});
function pause() {
  if(!active)return;
  active=false;
  nav.enable(false);
  nav.menu(true);
  save();
  hud.hidden=true;
  menu.hidden=false;
  caption.textContent=t('Continue','继续探索');
  enter.focus({preventScroll:true});
}
async function begin(lock) {
  if(pending||active)return;
  pending=true;
  enter.disabled=true;
  el('status').hidden=true;
  try {
    if(!draw) {
      caption.textContent=t('Loading island','正在载入岛屿');
      await load();
    }
    menu.hidden=true;
    hud.hidden=false;
    el('backdrop').hidden=true;
    active=true;
    stamp=0;
    nav.menu(false);
    nav.enable(true);
    canvas.focus({preventScroll:true});
    resize();
    if(lock)nav.capture();
  } catch(error){
    console.error(error);
    caption.textContent=t('Retry','重试');
    el('status').hidden=false;
    el('status').textContent=t('Could not load the island. Check your connection and make sure your browser supports WebGL 2 with 4096 pixel textures, WebP, and DecompressionStream.','无法载入岛屿。请检查网络连接，确认浏览器支持 WebGL 2 和 4096 像素纹理，以及 WebP 和 DecompressionStream。');
  } finally {
    enter.disabled=false;
    pending=false;
  }
}
enter.addEventListener('click',ev=>begin(ev.pointerType!=='touch'));
canvas.addEventListener('click',ev=>{if(active&&ev.pointerType==='mouse')nav.capture();});
el('pause').addEventListener('click',pause);
window.addEventListener('resize',resize);
window.addEventListener('pagehide',save);
canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();pause();});
canvas.addEventListener('webglcontextrestored',()=>location.reload());
nav.menu(true);
enter.focus({preventScroll:true});
