const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
export function controls(canvas,stick,handlers) {
  const keys=new Set(), touches=new Map(), knob=stick.firstElementChild;
  let active=false,lockSeen=false,jx=0,jz=0;
  const reset=()=>{keys.clear();touches.clear();jx=jz=0;stick.classList.remove('drag');knob.style.transform='';};
  const touchMode=()=>matchMedia('(pointer:coarse)').matches;
  const moveKeys=['KeyW','KeyA','KeyS','KeyD','ShiftLeft','ShiftRight','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'];
  document.addEventListener('keydown',e=>{
    if(!active || e.ctrlKey || e.altKey || e.metaKey)return;
    if(moveKeys.includes(e.code)){e.preventDefault();keys.add(e.code);return;}
    const action={Space:'jump',KeyE:'print',KeyF:'fold',KeyJ:'book',Escape:'pause',Tab:'pause'}[e.code];
    if(action){e.preventDefault();if(!e.repeat)handlers[action]();}
  });
  document.addEventListener('keyup',e=>keys.delete(e.code));
  document.addEventListener('pointerlockchange',()=>{
    if(document.pointerLockElement===canvas){lockSeen=true;if(!active)document.exitPointerLock();}
    else if(lockSeen){lockSeen=false;if(active)handlers.pause();}
  });
  document.addEventListener('mousemove',e=>{if(active&&document.pointerLockElement===canvas)handlers.look(e.movementX*.0021,e.movementY*.0021);});
  canvas.addEventListener('contextmenu',e=>{if(active)e.preventDefault();});
  canvas.addEventListener('pointerdown',e=>{
    if(!active)return;
    if(e.pointerType==='mouse' && e.button===2){e.preventDefault();handlers.fold();return;}
    if(e.button!==0)return;
    if(document.pointerLockElement===canvas){handlers.print();return;}
    const box=canvas.getBoundingClientRect();
    const mode=e.pointerType!=='mouse' && e.clientX-box.left<box.width*.45?'walk':'look';
    if([...touches.values()].some(s=>s.mode===mode))return;
    touches.set(e.pointerId,{mode,x:e.clientX,y:e.clientY});canvas.setPointerCapture(e.pointerId);
    if(mode==='walk'){stick.style.setProperty('--stick-x',`${e.clientX-box.left}px`);stick.style.setProperty('--stick-y',`${e.clientY-box.top}px`);stick.classList.add('drag');}
  });
  canvas.addEventListener('pointermove',e=>{
    const s=touches.get(e.pointerId);if(!active||!s)return;
    const dx=e.clientX-s.x,dy=e.clientY-s.y;
    if(s.mode==='walk'){const l=Math.max(32,Math.hypot(dx,dy));jx=dx/l;jz=-dy/l;knob.style.transform=`translate(${jx*26}px,${-jz*26}px)`;}
    else{const k=e.pointerType==='mouse'?.0033:.004;handlers.look(dx*k,dy*k);s.x=e.clientX;s.y=e.clientY;}
  });
  const end=e=>{if(touches.get(e.pointerId)?.mode==='walk'){jx=jz=0;stick.classList.remove('drag');knob.style.transform='';}touches.delete(e.pointerId);};
  ['pointerup','pointercancel','lostpointercapture'].forEach(type=>canvas.addEventListener(type,end));
  return {
    start(){active=true;canvas.focus();if(!touchMode()&&!document.pointerLockElement)try{canvas.requestPointerLock?.()?.catch?.(()=>{});}catch{/* Drag-to-look works without capture. */}},
    stop(){active=false;reset();if(document.pointerLockElement===canvas)document.exitPointerLock();},
    axes(){return {side:clamp(jx+keys.has('KeyD')-keys.has('KeyA'),-1,1),forward:clamp(jz+keys.has('KeyW')-keys.has('KeyS'),-1,1),turn:Number(keys.has('ArrowRight'))-keys.has('ArrowLeft'),tilt:Number(keys.has('ArrowUp'))-keys.has('ArrowDown'),run:keys.has('ShiftLeft')||keys.has('ShiftRight')||Math.abs(jz)>.94};}
  };
}
