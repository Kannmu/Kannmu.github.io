import { Land, EYE, WIDTH, FORMS, formOf, makeSurface, coord } from './land.js';
import { Walker, spawn } from './walk.js';
import { Stream } from './stream.js';
import { controls } from './input.js';
import { survey,mark,drawMap } from './atlas.js';
import { seedName, readBook, writeBook, poseOf, collect, stamp, MAX_EDITS } from './notebook.js';

const $=id=>document.getElementById(id), stage=$('game'), canvas=$('city'), dialog=$('book');
const text=JSON.parse($('words').textContent), msg=text.status;
const seed=seedName(new URL(location.href).searchParams.get('seed')), book=readBook(seed);
const land=new Land(book.edits), enter=$('enter'), gate=$('gate'), actionText=enter.firstChild;
let view,stream,walker,state='entry',frame=0,last=0,uiAt=0,saveAt=0,noticeTimer,request=null,lastSquare='';
let skipped=false,entering=false,broken=false,accessWarned=false,hudDirty=true;
const emit=(s,inside=dialog.open)=>{
  clearTimeout(noticeTimer);const el=$(inside?'book-status':'message');el.textContent=s;
  noticeTimer=setTimeout(()=>{el.textContent='';},3200);
};
function persist() {
  if(walker)book.pose=poseOf(walker);
  book.edits=[...land.edits];
  if(!writeBook(seed,book) && !accessWarned){accessWarned=true;emit(msg.unavailable);}
}
function mode(next) {
  state=next;stage.dataset.state=state;const play=state==='play', loading=state==='loading';
  gate.hidden=play;$('field-seed').hidden=play;$('hud').hidden=!play;$('pause').hidden=!play;$('bearing').hidden=!play;
  stage.querySelector('.locale').hidden=play;
  enter.disabled=loading;gate.querySelector('[data-book]').disabled=loading;
  actionText.nodeValue=(broken?msg.retry:walker||book.pose?text.resume:text.enter)+' ';
  $('intro').textContent=loading?msg.loading:'';
}
function pause() {
  if(state!=='play' && state!=='loading')return;
  cancelAnimationFrame(frame);frame=0;input.stop();walker?.stop();if(walker)persist();
  mode(walker?'paused':'entry');enter.focus();
}
function fail(error,word=msg.failed) {
  console.error('Foldlight:',error);pause();broken=true;stream?.dispose();
  mode('error');canvas.hidden=true;$('cover').hidden=false;$('intro').textContent=word;enter.focus();
}
function schedule(){if(!frame && !document.hidden && !skipped && (state==='loading'||state==='play'))frame=requestAnimationFrame(tick);}
function settle() {
  const p=request?.pose;let dest=p;
  if(!p || !land.canStand(p.x,p.y-EYE,p.z)) dest=spawn(land,Math.floor((p?.x??0)/WIDTH),Math.floor((p?.z??0)/WIDTH));
  else {const f=land.floor(p.x,p.z,p.y-EYE+.35)??0;dest={...p,y:Math.max(f+EYE,p.y)};}
  walker=new Walker(land,dest);view.pose(walker);
  // Start looking at a printable surface, without moving a single stone.
  if(!p){const y=walker.yaw;let found=false;for(const pitch of [-.13,-.25,-.42,-.62]){
    for(const offset of [0,.21,-.21,.43,-.43]){walker.yaw=y+offset;walker.pitch=pitch;view.pose(walker);if(view.pick()){found=true;break;}}if(found)break;
  }}
  request=null;$('cover').hidden=true;canvas.hidden=false;mode('play');canvas.focus();
  view.pose(walker);updateHUD();last=performance.now();saveAt=last+7000;
}
function tick(now) {
  frame=0;if(!view||broken||document.hidden||skipped)return;
  const dt=Math.min(.12,Math.max(0,(now-last)/1000));last=now;
  try{
    if(state==='loading'){
      stream.pump();
      if(stream.land.chunks.size===stream.wanted.size)settle();
    }
    if(state==='play'){
      stream.focus(walker.x,walker.z);stream.pump();walker.update(dt,input.axes());view.pose(walker);
      if(view.draw()){view.adapt(dt);hudDirty=true;}
      if(hudDirty && now>=uiAt){updateHUD();uiAt=now+105;hudDirty=false;}
      if(now>=saveAt){persist();saveAt=now+7000;}
    }
  }catch(e){fail(e);return;}
  schedule();
}
async function begin(place) {
  if(broken){location.reload();return;}
  if(entering||state==='loading'||state==='play')return;
  if(dialog.open)dialog.close();
  const travel=place!==undefined || !walker || !!request;
  if(travel && (place!==undefined || !request))request={pose:place===null?null:(place||book.pose)};
  mode(travel?'loading':'play');canvas.hidden=false;
  // The click is still trusted here. Request capture before awaiting imports.
  input.start();
  if(!view){
    entering=true;
    try{
      const {View}=await import('./scene.js');
      if(state!=='loading')return;
      try{view=new View(canvas);}catch(e){fail(e,msg.unsupported);return;}
      view.light(book.sun);stream=new Stream(seed,land,view,e=>fail(e));
    }catch(e){fail(e);return;}finally{entering=false;}
  }
  if(travel){const p=request.pose;stream.focus(p?.x??WIDTH/2,p?.z??WIDTH/2,1);}
  last=performance.now();uiAt=0;schedule();
}
function updateHUD() {
  const cx=Math.floor(walker.x/WIDTH),cz=Math.floor(walker.z/WIDTH),square=coord(cx,cz);
  if(square!==lastSquare){survey(book,land,cx,cz);lastSquare=square;}
  const deg=((Math.round(-walker.yaw*180/Math.PI)%360)+360)%360;
  $('bearing-value').textContent=`${msg.dirs[Math.round(deg/45)%8]} ${String(deg).padStart(3,'0')}°`;
  const hit=view.pick(), form=hit && formOf(hit.mask);
  const label=form?text.forms[form]:'';
  if($('target-name').textContent!==label)$('target-name').textContent=label;
  $('reticle').classList.toggle('on',!!hit);
  $('aim-tools').hidden=!hit;
  $('fold').disabled=!(hit && land.corner(hit,walker));
  $('count').textContent=`${Object.keys(book.prints).length}/${FORMS.length}`;
}
function printHere() {
  if(state!=='play')return;
  const hit=view.pick();if(!hit){emit(msg.noTarget);return;}
  const fresh=collect(book,hit.mask,walker);if(fresh){persist();updateHUD();}
  if(fresh)view.trace(hit);emit(`${fresh?msg.saved:msg.seen}: ${text.forms[formOf(hit.mask)]}`);
}
function change(v,undoing=false) {
  const k=v.join(',');
  if(!land.edits.has(k) && land.edits.size>=MAX_EDITS){emit(msg.full);return;}
  const chunks=land.flip(v,walker);
  if(!chunks.length){emit(undoing?msg.noUndo:msg.noFold);return;}
  stream.version++;
  for(const c of chunks){view.install(c,makeSurface(c.masks));if(book.charts[coord(c.cx,c.cz)])survey(book,land,c.cx,c.cz,true);}
  if(undoing)book.history.pop();else{book.history.push(k);if(book.history.length>32)book.history.shift();}
  persist();updateHUD();view.draw();if(dialog.open)drawPlaces();$('undo').disabled=!book.history.length;emit(undoing?msg.undone:msg.folded);
}
function foldHere(){if(state!=='play')return;const hit=view.pick(),v=hit && land.corner(hit,walker);if(v){change(v);view.trace({...hit,mask:land.cell(hit.x,hit.y,hit.z)});}else emit(hit?msg.noFold:msg.noTarget);}

function drawPlaces(){
  const p=walker||book.pose;drawMap($('map'),book,p,text.areas);
  $('map-total').textContent=Object.keys(book.charts).length;
  $('mark').disabled=!p||book.marks.length>=48;
  $('place-name').placeholder=p?`${Math.round(p.x)}, ${Math.round(p.z)}`:'';
  const list=$('places-list');list.replaceChildren();
  book.marks.forEach((m,i)=>{
    const li=document.createElement('li'),go=document.createElement('button'),del=document.createElement('button');
    go.type=del.type='button';go.textContent=m.name;go.setAttribute('aria-label',`${msg.return}: ${m.name}`);go.addEventListener('click',()=>begin(m.pose));
    del.textContent='×';del.setAttribute('aria-label',`${text.remove}: ${m.name}`);del.addEventListener('click',()=>{book.marks.splice(i,1);persist();drawPlaces();$('place-name').focus();});
    li.append(go,del);list.append(li);
  });
}
function drawBook() {
  drawPlaces();
  const list=$('stamps');list.replaceChildren();
  for(const f of FORMS){
    const found=book.prints[f],li=document.createElement('li'),b=document.createElement('button');
    b.type='button';b.className='stamp'+(found?' found':'');b.disabled=!found;
    b.setAttribute('aria-label',`${text.forms[f]}: ${found?msg.return:msg.missing}`);
    b.append(stamp(f,found),document.createTextNode(text.forms[f]));
    if(found){const act=document.createElement('span');act.className='return';act.textContent=msg.return;b.append(act);b.addEventListener('click',()=>begin(found.pose));}
    li.append(b);list.append(li);
  }
  $('book-count').textContent=`${Object.keys(book.prints).length} / ${FORMS.length}`;
  $('home').disabled=!walker&&!book.pose;$('undo').disabled=!walker||!book.history.length;
  $('sunlight').querySelector(`[value="${book.sun}"]`).checked=true;
}
function openBook(){pause();$('message').textContent='';$('book-status').textContent='';drawBook();if(!dialog.open)dialog.showModal();}
const input=controls(canvas,$('stick'),{jump:()=>walker?.jump(),look:(x,y)=>{if(state==='play')walker.moveLook(x,y);},print:printHere,fold:foldHere,pause,book:openBook});
enter.addEventListener('click',()=>begin());document.querySelectorAll('[data-book]').forEach(b=>b.addEventListener('click',openBook));
$('pause').addEventListener('click',pause);$('print').addEventListener('click',printHere);$('fold').addEventListener('click',foldHere);$('jump').addEventListener('pointerdown',e=>{e.preventDefault();walker?.jump();});
dialog.addEventListener('close',()=>{if(state==='paused'||state==='entry')enter.focus();});
$('home').addEventListener('click',()=>begin(null));$('undo').addEventListener('click',()=>{if(book.history.length)change(book.history.at(-1).split(',').map(Number),true);});
$('mark-form').addEventListener('submit',e=>{e.preventDefault();if(mark(book,$('place-name').value,walker||book.pose)){persist();$('place-name').value='';drawPlaces();}});
$('sunlight').addEventListener('change',e=>{book.sun=e.target.value;if(view){view.light(book.sun);view.draw();}persist();});
$('seed-form').addEventListener('submit',e=>{e.preventDefault();persist();const u=new URL(location.href);u.searchParams.set('seed',seedName($('seed').value));location.assign(u);});
$('share').addEventListener('click',async()=>{const u=new URL(location.href);u.hash='';u.search='';u.searchParams.set('seed',seed);
  try{await navigator.clipboard.writeText(u.href);emit(msg.copied);}catch{const el=$('share-fallback');el.hidden=false;el.querySelector('input').value=u.href;el.querySelector('input').select();}
});
function visibility(){if(document.hidden)pause();}
document.addEventListener('visibilitychange',visibility);window.addEventListener('blur',()=>{if(state==='play')pause();});
stage.addEventListener('contentvisibilityautostatechange',e=>{skipped=e.skipped;if(skipped)pause();});
if(!('oncontentvisibilityautostatechange' in stage) && 'IntersectionObserver' in window)new IntersectionObserver(([e])=>{skipped=!e.isIntersecting;if(skipped)pause();}).observe(stage);
new ResizeObserver(()=>{if(view&&!broken){view.resize();if(state==='paused')view.draw();}}).observe(stage);
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();fail(new Error('WebGL context lost'),msg.lost);});
window.addEventListener('pagehide',e=>{pause();if(!e.persisted){stream?.dispose();view?.dispose();}});
$('field-seed').textContent=seed;$('book-seed').textContent=seed;$('seed').value=seed;
$('manual').href+=location.search;mode('entry');
