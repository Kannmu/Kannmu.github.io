import { depthPanorama } from '../shared/depth-panorama.mjs';
import { gameStorage } from '../shared/game-storage.mjs';
import { navigation } from '../shared/navigation.js';
import { connections, facing, places, rad, wrap } from './routes.mjs';

const el = id => document.getElementById(id);
const canvas = el('island'), menu = el('menu'), hud = el('hud'), enter = el('enter');
const journal = el('journal'), log = el('log'), markers = el('markers');
const zh = document.documentElement.lang === 'zh-CN';
const t = (en,cn) => zh ? cn : en;
const name = key => places[key][zh ? 1 : 0];
const saved = gameStorage('tidekeep');
const history = saved.get('places',[]);
const visited = new Set((Array.isArray(history) ? history : []).filter(k => Object.hasOwn(places,k)));
const last = [...visited].at(-1);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const version = new URL(import.meta.url).search;
const asset = file => new URL(file+version,import.meta.url);
const clamp = (x,a,b) => Math.min(b,Math.max(a,x));
const small = matchMedia('(max-width: 650px), (pointer: coarse)').matches;
let survey, graph, renderer, key, yaw, pitch, fov, active = false, lost = false;
let task, transition, frame = 0, stamp = 0, held = 0, offset = [0,0,0], notices, look = 0;
let pins = [], quiet = false, release = false;
const cache = new Map();

function menuText() {
  enter.disabled = false;
  enter.querySelector('span').textContent = key || last ? t('Resume','继续探索') : t('Set sail','启航');
  log.hidden = !visited.size;
  log.querySelector('span').textContent = t('Journal','足迹')+'  '+visited.size+'/'+Object.keys(places).length;
  if (key || last) el('intro').textContent = name(key || last);
}
function message(text,timeout=0) {
  clearTimeout(notices);
  el('status').hidden = !text;
  el('status').textContent = text;
  if (timeout) notices = setTimeout(() => message(''),timeout);
}

function wake() {
  if (active && !frame) frame = requestAnimationFrame(tick);
}
function rotate(dx,dy) {
  if (transition || !key) return;
  yaw = wrap(yaw+dx);
  pitch = clamp(pitch-dy,-1.52,1.52);
  if (!reduced.matches) look = clamp(look+dx*.25,-.042,.042);
  wake();
}
const nav = navigation(canvas,el('stick'),{},{
  look:rotate, wake, pause, map:showJournal, menu:() => { if (!journal.open) begin(); },
  cancel:() => { if (active && (document.hidden || !document.hasFocus())) pause(); },
});
function resize() {
  const aspect = innerWidth/innerHeight;
  fov = clamp(2*Math.atan(.88/aspect),.88,1.64);
  const ratio = Math.min(devicePixelRatio,2304/Math.max(innerWidth,innerHeight));
  canvas.width = Math.round(innerWidth*ratio);
  canvas.height = Math.round(innerHeight*ratio);
  if (key) render();
}
function fragment(file) {
  return fetch(asset(file)).then(r => {
    if (!r.ok) throw Error(file);
    return r.blob();
  });
}
function files(k) {
  if (!cache.has(k)) {
    const pending = Promise.all([fragment(k+'.webp'),fragment(k+'.png')]);
    cache.set(k,pending);
    pending.catch(() => cache.delete(k));
    if (cache.size>5) cache.delete(cache.keys().next().value);
  }
  return cache.get(k);
}
async function decode(k) {
  const [rgb,z] = await files(k);
  const width = Math.min(renderer.limit,small ? 4096 : 5120);
  const options = width<5120 ? {resizeWidth:width,resizeHeight:width/2,resizeQuality:'high'} : {};
  const photo = await createImageBitmap(rgb,options);
  try {
    const depth = await createImageBitmap(z,{colorSpaceConversion:'none'});
    return { photo,depth,close(){ photo.close(); depth.close(); } };
  } catch (error) { photo.close(); throw error; }
}
function remember(k) {
  visited.delete(k);
  visited.add(k);
  saved.set('places',[...visited]);
}
function arrive(k,images) {
  try { renderer.upload(images.photo,images.depth); }
  finally { images.close(); }
  key = k;
  yaw = survey[key][3]*rad;
  pitch = survey[key][4]*rad;
  offset = [0,0,0];
  look = 0;
  held = 0;
  remember(k);
  el('where').textContent = name(k);
  markers.hidden = false;
  markers.replaceChildren();
  pins = graph[k].map(edge => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'pin';
    button.dataset.to = edge.to;
    const span = document.createElement('span');
    span.textContent = name(edge.to);
    button.append(span);
    button.addEventListener('click',() => travel(edge));
    markers.append(button);
    return { button,...edge };
  });
  if (!navigator.connection?.saveData) {
    const next = facing(graph[key],yaw);
    if (next) files(next.to).catch(() => {});
  }
}
async function begin(k = key || last || 'skiff') {
  if (task || active) return;
  if (lost) { location.reload(); return; }
  if (journal.open) journal.close();
  const ticket = task = {};
  enter.disabled = true;
  log.disabled = true;
  enter.querySelector('span').textContent = t('Loading…','正在载入…');
  try {
    if (!renderer) renderer = depthPanorama(canvas);
    if (!graph) {
      const res = await fetch(asset('survey.json'));
      if (!res.ok) throw Error('Survey');
      survey = await res.json();
      graph = connections(survey);
    }
    if (k!==key) {
      const images = await decode(k);
      if (task!==ticket) { images.close(); return; }
      arrive(k,images);
    }
    resize();
    menu.hidden = true;
    el('backdrop').hidden = true;
    hud.hidden = false;
    active = true;
    release = false;
    nav.menu(false);
    nav.enable(true);
    canvas.focus({preventScroll:true});
    stamp = performance.now();
    message('');
    wake();
  } catch (error) {
    console.error(error);
    cache.delete(k);
    el('intro').textContent = !renderer ? t('Enable WebGL 2 and reload to explore.','请启用 WebGL 2 并重新载入。')
      : t('Could not load this view. Try again.','未能载入画面，请重试。');
    enter.disabled = false;
    enter.querySelector('span').textContent = t('Retry','重试');
  } finally {
    log.disabled = false;
    if (task===ticket) task = undefined;
  }
}
function pause() {
  if (!active) return;
  active = false;
  task = undefined;
  transition?.images?.close();
  transition = undefined;
  held = look = 0;
  offset = [0,0,0];
  nav.enable(false);
  nav.menu(true);
  message('');
  hud.hidden = true;
  markers.hidden = false;
  menu.hidden = false;
  menuText();
  enter.focus({preventScroll:true});
  if (!lost) render();
}
function showJournal() {
  if (!visited.size || (!active && task)) return;
  pause();
  el('stops').replaceChildren(...[...visited].reverse().map(k => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = name(k);
    if (k===(key || last)) b.setAttribute('aria-current','true');
    b.onclick = () => begin(k);
    return b;
  }));
  journal.showModal();
}
async function travel(edge) {
  if (!active || task || transition || !edge) return;
  const ticket = task = {};
  canvas.focus({preventScroll:true});
  el('turn').hidden = true;
  markers.hidden = true;
  const slow = setTimeout(() => { if (ticket===task) message(t('Approaching ','前往')+name(edge.to)+'…'); },220);
  try {
    const images = await decode(edge.to);
    if (ticket!==task) { images.close(); return; }
    message('');
    if (reduced.matches) {
      arrive(edge.to,images);
      markers.hidden = false;
    } else {
      transition = { ...edge,images,time:performance.now(),start:offset.slice() };
    }
  } catch (error) {
    if (ticket!==task) return;
    console.error(error);
    cache.delete(edge.to);
    message(t('View unavailable. Try again.','未能载入，请重试。'),2800);
    markers.hidden = false;
  } finally {
    clearTimeout(slow);
    if (ticket===task) task = undefined;
    wake();
  }
}
function drawPins() {
  if (quiet || transition || task) return;
  const focal = innerHeight/(2*Math.tan(fov/2)), placed = [];
  for (const {button,heading,slope} of pins) {
    const delta = heading-yaw;
    const high = clamp(slope,-.28,.28)-.145;
    const depth = Math.cos(delta)*Math.cos(pitch)+high*Math.sin(pitch);
    const x = innerWidth/2+focal*Math.sin(delta)/depth;
    let y = innerHeight/2-focal*(high*Math.cos(pitch)-Math.cos(delta)*Math.sin(pitch))/depth;
    const margin = innerWidth<650 ? innerWidth*.48 : 36;
    button.hidden = depth<.06 || x < -margin || x>innerWidth+margin || y<0 || y>innerHeight+30;
    if (button.hidden) continue;
    const half = button.offsetWidth/2+10;
    const px = clamp(x,half,innerWidth-half);
    y = clamp(y,108,innerHeight-52);
    for (const p of placed) if (Math.abs(px-p.x)<120 && Math.abs(y-p.y)<66) y += y>innerHeight*.62 ? -74 : 74;
    y = clamp(y,98,innerHeight-45);
    placed.push({x:px,y});
    button.style.left = px+'px';
    button.style.top = y+'px';
  }
  el('turn').hidden = placed.length>0;
}
function render(gain=1) {
  if (!key || lost) return;
  renderer.draw(yaw,pitch,fov,offset,gain);
  el('needle').style.transform = 'rotate('+(-yaw-.79)+'rad)';
  drawPins();
}
function tick(time) {
  frame = 0;
  if (!active) return;
  const dt = clamp((time-stamp)/1000,.001,.08);
  stamp = time;
  const axes = nav.axes();
  const strength = Math.hypot(axes.forward,axes.side);
  if (strength<.24) release = false;
  if (transition) {
    const tr = transition, f = clamp((time-tr.time)/660,0,1);
    const direction = [Math.sin(tr.heading),Math.cos(tr.heading),clamp(tr.slope,-.25,.25)];
    if (f>=.5 && tr.images) {
      try { arrive(tr.to,tr.images); }
      catch { transition = undefined; pause(); message(t('Reload to restore the view.','请重新载入以恢复画面。')); return; }
      tr.images = null;
    }
    offset = direction.map((v,i) => f<.5 ? tr.start[i]+v*.16*f*f*4 : -v*.19*(1-f)**2*4);
    if (f===1) { transition = undefined; markers.hidden = false; }
    render(1-Math.sin(Math.PI*f)**4);
    wake();
    return;
  }
  if (axes.turn || axes.tilt) rotate(axes.turn*dt*1.65,-axes.tilt*dt*1.35);
  const heading = yaw + Math.atan2(axes.side,axes.forward);
  if (strength>.28 && !task && !release) {
    held += dt*strength;
    if (held>.085 || strength>=1) {
      const route = facing(graph[key],heading);
      if (route) {
        release = true;
        travel(route);
      }
    }
  } else held = 0;
  if (axes.jump) travel(facing(graph[key],yaw));
  const distance = reduced.matches ? 0 : Math.min(.082,strength*.075);
  const target = [Math.sin(heading)*distance+Math.cos(yaw)*look, Math.cos(heading)*distance-Math.sin(yaw)*look,
    axes.crouch ? -.135 : 0];
  look *= Math.exp(-dt*8);
  offset = offset.map((v,i) => v+(target[i]-v)*(1-Math.exp(-dt*14)));
  render();
  if (strength || Math.abs(look)>.0005 || offset.some((v,i) => Math.abs(v-target[i])>.0005)) wake();
}
el('turn').onclick = () => {
  const next = graph[key].reduce((a,b) => Math.abs(wrap(a.heading-yaw)) < Math.abs(wrap(b.heading-yaw)) ? a : b);
  yaw = next.heading;
  pitch = 0;
  canvas.focus();
  wake();
};
function toggleMarkers() {
  quiet = !quiet;
  hud.classList.toggle('quiet',quiet);
  el('hide').setAttribute('aria-pressed',String(quiet));
  el('hide').setAttribute('aria-label',quiet ? t('Show route markers','显示路标') : t('Hide route markers','隐藏路标'));
  wake();
}
el('hide').onclick = () => { toggleMarkers(); canvas.focus(); };
el('pause').onclick = pause;
el('close').onclick = () => journal.close();
log.onclick = showJournal;
enter.onclick = () => begin();
window.addEventListener('keydown',event => {
  if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
  if (!active && !journal.open && event.code==='Enter' && document.activeElement===document.body) begin();
  if (active && event.code==='KeyH') toggleMarkers();
  if (active && event.code==='Escape' && !event.defaultPrevented) pause();
});
canvas.addEventListener('webglcontextlost',e => {
  e.preventDefault();
  lost = true;
  pause();
  enter.disabled = false;
  enter.querySelector('span').textContent = t('Reload','重新载入');
});
window.addEventListener('resize',resize);
menuText();
nav.menu(true);
