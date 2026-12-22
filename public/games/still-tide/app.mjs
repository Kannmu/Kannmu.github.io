import { navigation } from '../shared/navigation.js';
import { SPAN } from './basins.mjs';
import { walker, walk, look } from './walk.mjs';
import { acoustics } from './acoustics.mjs';
import { lens } from './lens.mjs';

const canvas=document.getElementById('tide');
const fallback=canvas.firstElementChild;
function unavailable(error){
  console.error(error);
  if(!canvas.isConnected) return;
  fallback.inert=false;
  canvas.replaceWith(fallback);
}
fallback.inert=true;
try { start(); } catch(error) { unavailable(error); }

function start(){
  const player=walker(), rooms=new Map();
  const scene=lens(canvas);
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const filename=new URL('./kiln.mjs',import.meta.url);
  filename.search=new URL(import.meta.url).search;
  const oven=new Worker(filename,{type:'module'});
  oven.onerror=unavailable;
  const sound=acoustics(scene.ring);
  let pending, lastCell, entering=true;

  // Geometry generation and both light passes stay off the frame thread.
  // A moving neighbourhood, not a retained map of the route. Queue by
  // distance to room bounds so a player arriving at an arch never needs
  // to wait for unrelated far rooms to finish. Only one bake in flight.
  function request(){
    if(pending) return;
    const {ix,iz,x,z}=player;
    let nearest=Infinity;
    for(let i=-2;i<=2;i++) for(let j=-2;j<=2;j++){
      const key=`${ix+i},${iz+j}`;
      if(rooms.has(key)) continue;
      const dx=Math.abs(i*SPAN-x),dz=Math.abs(j*SPAN-z);
      const range=Math.hypot(Math.max(0,dx-15),Math.max(0,dz-15));
      // Finish the view through the first arch before lifting the fade.
      const priority=entering && key==='0,-1' ? 1 : range+Math.hypot(dx,dz)*.05;
      if(range>51 || priority>=nearest) continue;
      nearest=priority; pending={ix:ix+i,iz:iz+j};
    }
    if(pending) oven.postMessage(pending);
  }
  oven.onmessage=({data})=>{
    if(data.error){
      oven.terminate();
      unavailable(new Error(data.error));
      return;
    }
    const group=data.map(cell=>cell.room);
    for(const cell of data){
      const {room,tree}=cell;
      room.tree=tree;
      rooms.set(`${room.ix},${room.iz}`,room);
      scene.install(room,cell,group);
    }
    if(rooms.has('0,-1')) entering=false;
    pending=null;
    request();
  };
  function refresh(){
    const {ix,iz,x,z}=player;
    const cell=`${ix},${iz},${Math.floor(x/3)},${Math.floor(z/3)}`;
    if(cell===lastCell) return;
    lastCell=cell;
    function far(room){
      const dx=Math.abs((ix-room.ix)*SPAN+x), dz=Math.abs((iz-room.iz)*SPAN+z);
      return Math.hypot(Math.max(0,dx-15),Math.max(0,dz-15))>56;
    }
    for(const room of rooms.values()){
      if(room.group?.every(far)) for(const part of room.group){
        scene.remove(part); rooms.delete(`${part.ix},${part.iz}`);
      }
    }
    request();
  }
  refresh();

  // The shared input adapter also handles pointer lock denial, touch and
  // controllers. Never mount its optional joystick artwork on the page.
  const stick=document.createElement('span');
  stick.append(document.createElement('span'));
  const input=navigation(canvas,stick,{}, {
    look:(dx,dy)=>look(player,dx,dy),
    pause:()=>input.enable(true),
    wake:()=>{},
  });
  input.enable(true);
  canvas.focus({preventScroll:true});
  canvas.addEventListener('pointerdown',event=>{
    sound.activate();
    if(event.button===0 && event.pointerType==='mouse') input.capture();
  });
  canvas.addEventListener('pointerup',sound.activate);
  canvas.addEventListener('keydown',event=>{ if(!event.repeat) sound.activate(); });
  canvas.addEventListener('contextmenu',event=>event.preventDefault());
  canvas.addEventListener('webglcontextrestored',()=>{
    for(const room of rooms.values()) { room.map?.dispose(); room.map=null; }
  });
  const step=(p,run)=>sound.step(p,rooms,run);
  let previous;
  function frame(now){
    if(!canvas.isConnected) return;
    requestAnimationFrame(frame);
    const dt=Math.max(.001, Math.min(.09,previous?(now-previous)/1000:1/60));
    previous=now;
    if(entering || document.hidden || !rooms.get(`${player.ix},${player.iz}`)?.mesh) return;
    input.flushLook();
    walk(player,rooms,input.axes(),dt,step,!reduced.matches);
    refresh();
    sound.listen(player,rooms);
    scene.render(player,rooms,dt);
  }
  requestAnimationFrame(frame);
}
