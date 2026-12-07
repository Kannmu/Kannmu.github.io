// Local camera axes: +vx right, +vz forward. Pointer displacement is a relative
// angle; keep it separate from per-second keyboard rates until the simulation tick.
export function controls({canvas,enabled,step,active,openInspector}) {
 const keys=new Set(), fingers=new Map(), codes=new Set(['KeyW','KeyA','KeyS','KeyD','ArrowLeft','ArrowRight','ArrowUp','ArrowDown']);
 let raf=0,last=0,dx=0,dy=0,mouse=null,tx=0,tz=0;
 function clear(release=false) {
   keys.clear(); fingers.clear(); dx=dy=tx=tz=0; mouse=null; last=0;
   if(raf) cancelAnimationFrame(raf); raf=0;
   if(release && document.pointerLockElement===canvas) document.exitPointerLock();
 }
 function wake(){if(!raf && enabled() && !document.hidden) raf=requestAnimationFrame(tick)}
 function tick(now){
   raf=0; if(!enabled())return clear();
   const dt=Math.min(.1,(now-(last||now-1000/60))/1000);
   // Drive to display cadence at 60 Hz. A slower renderer naturally receives
   // fewer, longer integrations; a 120/144 Hz screen does not double the budget.
   if(dt<.0145) return wake();
   last=now;
   const right=Number(keys.has('KeyD'))-Number(keys.has('KeyA'))+tx;
   const forward=Number(keys.has('KeyW'))-Number(keys.has('KeyS'))+tz;
   const magnitude=Math.max(1,Math.hypot(right,forward));
   const turn=Number(keys.has('ArrowRight'))-Number(keys.has('ArrowLeft'));
   const pitch=Number(keys.has('ArrowUp'))-Number(keys.has('ArrowDown'));
   const yawRate=Math.max(-300,Math.min(300,dx*.14/dt+turn*92));
   const pitchRate=Math.max(-200,Math.min(200,-dy*.14/dt+pitch*72)); dx=dy=0;
   if(right || forward || yawRate || pitchRate){ active(); step({type:'VELOCITY',vx:3*right/magnitude,vz:3*forward/magnitude,vyaw:yawRate,vpitch:pitchRate,dt}); }
   if(keys.size||tx||tz) wake(); else last=0;
 }
 function onKey(e){
   if(e.altKey||e.ctrlKey||e.metaKey||!enabled() || !(document.activeElement===canvas||document.activeElement===document.body))return;
   if(e.code==='KeyI'){e.preventDefault();openInspector();return}
   if(!codes.has(e.code))return;
   e.preventDefault();keys.add(e.code);wake();
 }
 document.addEventListener('keydown',onKey);document.addEventListener('keyup',e=>keys.delete(e.code));
 canvas.addEventListener('blur',()=>clear()); window.addEventListener('blur',()=>clear(true));
 document.addEventListener('visibilitychange',()=>{if(document.hidden)clear(true)});
 document.addEventListener('pointerlockchange',()=>{const locked=document.pointerLockElement===canvas; document.getElementById('crosshair').hidden=!locked; if(!locked)clear();});
 canvas.addEventListener('pointerdown',e=>{
   if(!enabled()||e.button!==0)return; canvas.focus({preventScroll:true});active();
   if(e.pointerType==='touch'||e.pointerType==='pen'){
     fingers.set(e.pointerId,{x:e.clientX,y:e.clientY,lastX:e.clientX,lastY:e.clientY,walk:e.clientX<innerWidth*.5}); canvas.setPointerCapture(e.pointerId); return;
   }
   mouse=e.pointerId;
   // The drag path is live even if lock is blocked by browser permissions.
   if(document.pointerLockElement!==canvas){
     canvas.setPointerCapture(e.pointerId);
     try {canvas.requestPointerLock?.()?.catch(()=>{});}catch { /* drag fallback */ }
   }
 });
 document.addEventListener('pointermove',e=>{
   if(!enabled())return;
   const finger=fingers.get(e.pointerId);
   if(finger){
     if(finger.walk){tx=Math.max(-1,Math.min(1,(e.clientX-finger.x)/50));tz=Math.max(-1,Math.min(1,(finger.y-e.clientY)/50))}
     else {dx+=(e.clientX-finger.lastX)*1.8;dy+=(e.clientY-finger.lastY)*1.8}
     finger.lastX=e.clientX;finger.lastY=e.clientY;wake();
   }else if(document.pointerLockElement===canvas || (mouse===e.pointerId && e.buttons===1)){dx+=e.movementX;dy+=e.movementY;wake()}
 });
 function lift(e){if(fingers.get(e.pointerId)?.walk)tx=tz=0;fingers.delete(e.pointerId);if(mouse===e.pointerId)mouse=null;}
 for(const evt of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(evt,lift);
 return {clear};
}
