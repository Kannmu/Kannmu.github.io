import { newFlight, step, won, TICK, END, HEIGHT, rings } from './flight.mjs';
import { gameStorage } from '../shared/game-storage.mjs';
import { Music } from './music.mjs';
import { Stage, souvenir, drawTrace } from './stage.mjs';
import { downloadFile } from '../../js/browser-utils.mjs';

const $ = id => document.getElementById(id);
const game = $('game'), canvas = $('scroll'), notes = new Music(), store = gameStorage('skyloom');
const stage = new Stage(canvas);
const sound = document.querySelector('[data-site-sound]');
const power = document.querySelector('.power'), progress = document.querySelector('.route div');
const echo = $('echo'), chart = echo.querySelector('canvas').getContext('2d');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const keys = new Set(), pointers = new Set();
let flight, state = 'title', lastFrame = 0, pending = 0, raf = 0, messageTime = 0;
let replayFrame = 0;
let best = Number(store.get('best', 0)) || 0;

function record() {
  for (const el of document.querySelectorAll('.best')) {
    el.hidden = !best;
    el.querySelector('b').textContent = best.toLocaleString();
  }
}
function soundOn() {
  return sound.getAttribute('aria-pressed') === 'true';
}
function hud() {
  $('score').textContent = flight.score.toLocaleString();
  $('hits').textContent = flight.hits;
  $('hits').parentElement.classList.toggle('reached',won(flight));
  power.classList.toggle('fire',flight.fire > 0);
  Array.from(power.children).forEach((el,i) => el.classList.toggle('full',i < (flight.fire || flight.charge)));
}
function chartFrame(elapsed = null) {
  if (state !== 'end' || echo.hidden) return;
  const style = getComputedStyle(echo);
  chart.clearRect(0,0,chart.canvas.width,chart.canvas.height);
  drawTrace(chart,flight,style.getPropertyValue('--text-primary').trim(),style.color,12,12,696,elapsed);
}
function showSong() {
  echo.hidden = state !== 'end' || !flight.hits || !soundOn() || !window.AudioContext;
  $('rule').hidden = !echo.hidden;
  chartFrame();
}
function stopSong() {
  cancelAnimationFrame(replayFrame);
  replayFrame = 0;
  notes.stop();
  echo.setAttribute('aria-pressed','false');
  chartFrame();
}
function replay() {
  const elapsed = notes.echo(flight,rings);
  if (elapsed === null) {
    replayFrame = 0;
    echo.setAttribute('aria-pressed','false');
  } else replayFrame = requestAnimationFrame(replay);
  chartFrame(elapsed);
}
echo.onclick = () => {
  if (replayFrame) return stopSong();
  notes.startEcho();
  echo.setAttribute('aria-pressed','true');
  replay();
};
window.addEventListener('themechange', () => chartFrame());

function show(mode) {
  state = game.dataset.state = mode;
  const playing = mode === 'play', paused = mode === 'pause';
  $('pause').hidden = $('hud').hidden = !playing;
  $('title').hidden = mode !== 'title';
  $('panel').hidden = mode === 'title' || playing;
  $('resume').hidden = !paused;
  $('save').hidden = mode !== 'end';
  showSong();
  $('error').hidden = true;
  $('retry').className = paused ? 'secondary' : 'primary';
  keys.clear(); pointers.clear();
  if (playing) {
    notes.enable(soundOn());
    canvas.focus({preventScroll:true});
    hud();
  } else if (mode === 'title') {
    flight = null;
    stopSong();
    $('start').focus({preventScroll:true});
  } else {
    if (paused) notes.enable(false);
    const h = $('status');
    h.textContent = h.dataset[paused ? 'pause' : won(flight) ? 'win' : 'lose'];
    $('total').textContent = flight.score.toLocaleString();
    $('count').textContent = `${flight.hits} / ${rings.length}`;
    $('precision').textContent = flight.perfect;
    $('chain').textContent = flight.longest;
    h.focus({preventScroll:true});
    $('panel').scrollTop = 0;
  }
  lastFrame = 0;
  requestFrame();
}
function start() {
  stopSong();
  flight = newFlight(); pending = 0;
  stage.reset(); notes.beat = -1;
  $('points').hidden = true;
  show('play');
  notes.pluck(3);
}
function finish() {
  if (flight.score > best) {
    best = flight.score;
    store.set('best', best);
    record();
  }
  show('end');
}
function feedback(event) {
  hud();
  const label = $('points');
  const word = !event.hit ? label.dataset.miss : event.ignite ? label.dataset.fire : event.perfect ? label.dataset.perfect : '';
  label.textContent = event.hit ? `${word} +${event.points}` : word;
  label.style.left = `${Math.max(28,stage.x / stage.width*100)}%`;
  label.style.top = `${Math.max(14,(event.ring.y-85)/HEIGHT*100)}%`;
  label.hidden = false;
  messageTime = flight.time;
  if (event.hit) stage.burst(event.ring.y,event.ignite);
  notes.ring(event,flight.next-1);
  if (flight.next === rings.length) notes.finish(won(flight));
}
function advance(dt) {
  pending += dt;
  while (pending >= TICK) {
    pending -= TICK;
    const event = step(flight, keys.size || pointers.size);
    stage.update(flight);
    if (event) feedback(event);
  }
  notes.accompany(flight,rings);
  progress.style.transform = `scaleX(${flight.time/END})`;
  $('prompt').hidden = flight.time > 4;
  const age = flight.time - messageTime;
  $('points').style.opacity = Math.min(1,Math.max(0,2-age*2.35));
  $('points').style.translate = `0 ${-Math.min(age,1)*24}px`;
}
function requestFrame() {
  if (!raf && !document.hidden) raf = requestAnimationFrame(frame);
}
function frame(now) {
  raf = 0;
  const dt = lastFrame ? Math.min((now-lastFrame)*.001,.1) : 0;
  lastFrame = now;
  if (state === 'play' || state === 'title' && !reduced.matches) {
    stage.time += dt;
    if (state === 'play') advance(dt);
    requestFrame();
  }
  stage.render(flight);
  if (state === 'play' && flight.time >= END) finish();
}

$('save').onclick = async () => {
  const result = flight;
  $('save').disabled = true;
  $('error').hidden = true;
  try {
    const picture = souvenir(result, $('name').textContent.trim(), $('total').previousElementSibling.textContent,
      $('count').previousElementSibling.textContent);
    const image = await new Promise(resolve => picture.toBlob(resolve));
    if (!image) throw new Error('Empty picture');
    downloadFile(image, `Skyloom-${result.score}.png`);
  } catch {
    if (flight === result) $('error').hidden = false;
  } finally { $('save').disabled = false; }
};
$('start').onclick = $('retry').onclick = start;
$('pause').onclick = () => show('pause');
$('resume').onclick = () => show('play');
$('quit').onclick = () => show('title');
window.addEventListener('uisoundchange', () => {
  if (state === 'end') {
    if (!soundOn()) stopSong();
    showSong();
  } else if (state === 'play') notes.enable(soundOn());
  if (state === 'play') { notes.pluck(2); canvas.focus({preventScroll:true}); }
});
canvas.addEventListener('pointerdown', e => {
  if (state !== 'play' || e.button !== 0) return;
  e.preventDefault(); canvas.setPointerCapture(e.pointerId);
  pointers.add(e.pointerId);
});
for (const event of ['pointerup','pointercancel','lostpointercapture']) {
  canvas.addEventListener(event,e => pointers.delete(e.pointerId));
}
canvas.oncontextmenu = e => e.preventDefault();
window.addEventListener('keydown', e => {
  if (e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.code === 'Escape' || e.code === 'KeyP') {
    if (!e.repeat) {
      if (state === 'play') show('pause');
      else if (state === 'pause') show('play');
      else if (state === 'end') show('title');
    }
    return;
  }
  if (e.target.closest('button,a')) return;
  if (e.code === 'Enter' && !e.repeat) {
    if (state === 'title' || state === 'end') start();
    else if (state === 'pause') show('play');
  }
  if (['Space','ArrowUp','KeyW'].includes(e.code)) {
    e.preventDefault();
    if (state === 'title' && !e.repeat) start();
    if (state === 'play') keys.add(e.code);
  }
});
window.addEventListener('keyup', e => keys.delete(e.code));
function interrupt() {
  if (state === 'play') show('pause');
  else if (state === 'end') stopSong();
}
window.addEventListener('blur',interrupt);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) interrupt();
  else { lastFrame = 0; requestFrame(); }
});
// Resizing a canvas clears its bitmap. Repaint within the observer's own
// paint cycle, including on paused screens with no animation loop.
new ResizeObserver(() => {
  if (stage.resize()) stage.render(flight);
}).observe(canvas);
reduced.addEventListener('change',requestFrame);
record();
stage.render(null);
$('start').disabled = false;
if (!reduced.matches) requestFrame();
