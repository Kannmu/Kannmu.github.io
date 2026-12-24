import parts from './instruments.mjs';

// Positions on the same shallow plinth, front to back re-composed for a phone.
// Each entry is [pin X, pin Y, scale] in projected stage metres, in voice order.
const wide = {
  size: [6.48, 3.65], platform: [.08, .74, 6.32, 2.64],
  seats: [[0, 1.24, 1.04], [-1.19, 1.7, .93], [-.51, 2.85, 1.21],
    [-2.13, 2.32, .762], [2.21, 2.35, 1.1], [1.17, 1.62, .85], [.53, 2.89, 1.53]],
};
const tall = {
  size: [4.1, 6], platform: [.06, .82, 3.98, 4.93],
  seats: [[-.02, 1.38, 1.1], [-1.39, 2.02, 1.02], [-.44, 5.18, 1.38],
    [-.96, 3.45, .826], [1, 3.25, 1.2], [1.38, 1.91, .87], [.54, 5.17, 1.7]],
};

// A model take may start with just one instrument. Compose smaller lineups
// from their projected silhouettes, leaving room behind each front row.
function arrange(voices, portrait) {
  const full = portrait ? tall : wide;
  if (!voices || voices.size === parts.length) return full;
  const line = [1, 0, 5, 3, 2, 6, 4].filter(v => voices.has(v));
  const rows = [];
  const capacity = portrait ? 2 : 4;
  if (portrait && line.length % 2 && line.includes(0)) rows.push([line.splice(line.indexOf(0), 1)[0]]);
  while (line.length) rows.push(line.splice(0, Math.ceil(line.length/Math.ceil(line.length/capacity))));
  const seats = [...full.seats];
  const gap = portrait ? .18 : .28;
  const solo = voices.size === 1;
  let width = 0, y = solo ? .18 : .06;
  for (const row of rows) {
    const boxes = row.map(i => {
      const [l, t, w, h] = parts[i].bounds;
      const s = wide.seats[i][2];
      return { i, l, t, s, w: w*s, h: h*s };
    });
    const span = boxes.reduce((sum, box) => sum+box.w+gap, -gap);
    const height = Math.max(...boxes.map(box => box.h));
    let x = -span/2;
    for (const box of boxes) {
      const { i, l, t, w, s } = box;
      const arc = row.length > 2 ? .22 * Math.abs(x+w/2) : 0;
      seats[i] = [x-l*s, y+height-(box.h+t*s)+arc, s];
      x += w+gap;
    }
    width = Math.max(width, span);
    y += height + (row.length > 2 ? .22*span/2 : 0) + gap;
    if (!portrait && row !== rows.at(-1)) y -= .38;
  }
  const w = Math.max(portrait ? 1.15 : 2.3, width + (portrait ? .5 : solo ? .9 : 1.1));
  const h = y-gap + (solo ? .48 : .55);
  const top = rows.length > 1 ? .55 : Math.min(.94, h*.4);
  return { size: [w+.12, h+.15], platform: [.06, top, w, h-top], seats };
}
const strings = { 1: [28, 33, 38, 43], 2: [40, 45, 50, 55, 59, 64], 5: [36, 43, 50, 57] };
export const headFor = pitch => {
  if ([35, 36].includes(pitch)) return 'kick';
  if ([42, 44, 46].includes(pitch)) return 'hat';
  if ([41, 43].includes(pitch)) return 'floor';
  if ([45, 47].includes(pitch)) return 'low';
  if ([48, 50].includes(pitch)) return 'high';
  if ([49, 52, 55, 57].includes(pitch)) return 'crash';
  if ([51, 53, 59].includes(pitch)) return 'ride';
  return 'snare';
};

function oval(ctx, [center, horizontal, vertical], progress, intensity, tilt = 0) {
  const [x, y] = center;
  ctx.save();
  ctx.transform(horizontal[0]-x, horizontal[1]-y, vertical[0]-x, vertical[1]-y, x, y);
  ctx.globalAlpha *= intensity;
  if (tilt) {
    // A moving specular edge on struck brass, in the cymbal's own plane.
    ctx.save();
    ctx.scale(1, 1+tilt);
    ctx.beginPath();
    ctx.arc(0, 0, .978, 0, Math.PI*2);
    const reflection = ctx.createLinearGradient(-1, -.2, 1, .2);
    reflection.addColorStop(0, '#ffb35700');
    reflection.addColorStop(.5+tilt*2, '#fff8d9d9');
    reflection.addColorStop(1, '#ffb35700');
    ctx.fillStyle = reflection;
    ctx.fill();
    ctx.strokeStyle = '#fff2be';
    ctx.lineWidth = .037;
    ctx.stroke();
    ctx.restore();
  }
  ctx.beginPath();
  ctx.arc(0, 0, .14 + .82*progress, 0, Math.PI*2);
  ctx.fillStyle = 'rgba(243,113,55,.52)';
  ctx.fill();
  ctx.strokeStyle = '#ffe4b2';
  ctx.lineWidth = .074;
  ctx.stroke();
  ctx.restore();
}

function drawKey(ctx, part, pitch, down) {
  // Octave-fold only the indicator beyond a physical keyboard, never the sound.
  const high = part.name === 'piano' ? 108 : 100;
  const low = part.name === 'piano' ? 21 : 28;
  while (pitch > high) pitch -= 12;
  while (pitch < low) pitch += 12;
  const shape = part.keys[pitch];
  ctx.beginPath();
  for (const [x, y] of shape) ctx.lineTo(x, y);
  ctx.closePath();
  ctx.fillStyle = '#36251e';
  ctx.fill();
  ctx.translate(0, .009*down);
  ctx.beginPath();
  for (const [x, y] of shape) ctx.lineTo(x, y);
  ctx.closePath();
  ctx.fillStyle = '#ea693b';
  ctx.strokeStyle = '#feae74';
  ctx.lineWidth = .003;
  ctx.fill();
  ctx.stroke();
}

function drawString(ctx, part, { voice, pitch }, age, intensity, used) {
  const tuning = strings[voice];
  let i = tuning.findLastIndex(key => pitch >= key);
  while (i > 0 && used.has(i)) i--;
  i = Math.max(0, i);
  used.add(i);
  const [[x, y], [u, v]] = part.lines[i];
  const length = Math.min(1, 2**((tuning[i]-pitch)/12));
  const stopX = x+(u-x)*length, stopY = y+(v-y)*length;
  const vibrato = Math.sin(age*62) * intensity * (voice === 5 ? .008 : .019*Math.exp(-age*3.6));
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo((stopX+x)/2+vibrato, (stopY+y)/2, stopX, stopY);
  ctx.lineWidth = voice === 2 ? .005 : .009;
  ctx.strokeStyle = '#ffe6ad';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(stopX, stopY, voice === 2 ? .012 : .021, 0, Math.PI*2);
  ctx.fillStyle = '#f17344';
  ctx.fill();
  ctx.lineWidth = .003;
  ctx.stroke();
  if (voice === 5 && used.size === 1) {
    // Bow travels across the sounding string; hair stays at the bridge.
    ctx.translate(x+.133*Math.sin(age*4), y-.092);
    ctx.rotate(.17);
    ctx.fillStyle = '#f2e7cb';
    ctx.fillRect(-.38, .011, .74, .008);
    ctx.fillStyle = '#713a20';
    ctx.fillRect(-.38, 0, .74, .009);
    ctx.fillStyle = '#262723';
    ctx.fillRect(.31, -.004, .06, .028);
  }
}

function paint(ctx, part, event, age, reduced, used) {
  const { pitch, velocity, duration, voice } = event;
  const elapsed = reduced ? .08 : age;
  const fade = Math.min(1, (Math.max(.09, duration)+.13-age)/.13);
  const strength = Math.min(1, .53 + velocity/160);
  ctx.save();
  ctx.globalAlpha = fade*strength;
  if (part.keys) {
    drawKey(ctx, part, pitch, Math.min(1, elapsed*55)*fade);
  } else if (part.heads) {
    const head = headFor(pitch);
    const phase = Math.min(1, elapsed*3.5);
    const cymbal = head === 'crash' || head === 'ride' || head === 'hat';
    const tilt = cymbal && !reduced ? .15*Math.sin(elapsed*80)*(1-phase) : 0;
    oval(ctx, part.heads[head], phase, Math.sqrt(1-phase), tilt);
  } else if (part.lines) {
    drawString(ctx, part, event, elapsed, strength, used);
  } else {
    // Approximate standard alto fingering, from the left index down to the
    // right ring finger. Written C sounds as E flat on the alto saxophone.
    const written = (pitch + 9) % 12;
    const fingering = ['2', '', '123456', '1234567', '12345', '1234', '1235',
      '123', '1238', '12', '124', '1'][written];
    for (const finger of fingering) {
      const i = [0, 10, 9, 8, 5, 4, 3, 1, 7][finger];
      const [x, y] = part.pads[i];
      ctx.beginPath();
      ctx.arc(x, y+.003, .009, 0, Math.PI*2);
      ctx.fillStyle = '#d85a2c';
      ctx.fill();
    }
    oval(ctx, part.bell, .65+.21*Math.sin(elapsed*8), .81);
  }
  ctx.restore();
}

export function stage(host, labels, back) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const plinth = document.createElement('div');
  plinth.className = 'ir-plinth';
  host.append(plinth);
  let selected = -1;
  let frozen, voiceCount;
  const players = labels.map((label, voice) => {
    const part = parts[voice];
    const button = document.createElement('button');
    button.className = 'ir-player';
    button.type = 'button';
    button.setAttribute('aria-label', label);
    const image = new Image();
    image.alt = '';
    image.draggable = false;
    const canvas = document.createElement('canvas');
    const [x, y, w, h] = part.frame;
    const [left, top, width, height] = part.bounds;
    for (const el of [canvas, image]) {
      el.style.cssText = `left:${(x-left)/width*100}%;top:${(y-top)/height*100}%;width:${w/width*100}%;height:${h/height*100}%`;
    }
    button.append(image, canvas);
    button.onclick = () => focus(selected === voice ? -1 : voice);
    host.append(button);
    return { button, image, canvas, ctx: canvas.getContext('2d'), part, active: false };
  });

  function focus(index) {
    const previous = selected;
    selected = index;
    host.classList.toggle('ir-solo', selected !== -1);
    back.hidden = selected === -1;
    layout();
    if (previous >= 0 && selected === -1) players[previous].button.focus({ preventScroll: true });
  }
  back.onclick = () => focus(-1);
  host.onclick = e => {
    if (selected !== -1 && e.target === host) focus(-1);
  };

  function layout() {
    const width = host.clientWidth, height = host.clientHeight;
    if (!width || !height) return;
    const { size, seats, platform } = arrange(frozen?.voices, width < height);
    const scale = Math.min(width/size[0], height/size[1]);
    const dx = (width-scale*size[0])/2, dy = (height-scale*size[1])/2;
    const [a, b, w, h] = platform;
    plinth.style.cssText = `left:${dx+a*scale}px;top:${dy+b*scale}px;width:${w*scale}px;height:${h*scale}px;--lip:${Math.min(scale*.104,height*.029)}px`;
    players.forEach(({ button, canvas, part }, i) => {
      if (!frozen?.voices.has(i)) {
        button.hidden = true;
        canvas.width = canvas.height = 0;
        return;
      }
      button.hidden = false;
      const [x, y, s] = seats[i];
      const [l, t, bw, bh] = part.bounds;
      const enlarged = selected === i;
      const k = enlarged ? .94*Math.min(width/bw, height/bh) : scale*s;
      const left = enlarged ? (width-bw*k)/2 : width/2+x*scale+l*k;
      const top = enlarged ? (height-bh*k)/2 : dy+y*scale+t*k;
      button.style.width = `${bw*100}px`;
      button.style.height = `${bh*100}px`;
      button.style.transform = `translate(${left}px, ${top}px) scale(${k/100})`;
      button.style.zIndex = enlarged ? 99 : Math.round(y*10);
      button.setAttribute('aria-pressed', String(enlarged));
      button.inert = selected >= 0 && !enlarged;
      const density = Math.min(1800/Math.max(...part.frame.slice(2)), k*Math.min(devicePixelRatio*1.5, 3));
      canvas.width = Math.ceil(part.frame[2]*density);
      canvas.height = Math.ceil(part.frame[3]*density);
    });
    if (frozen) frame(frozen);
  }
  new ResizeObserver(layout).observe(host);
  layout();

  function frame(performance) {
    const { now, events, voices } = performance;
    // Voice membership only grows within a take. A new take has a new Set.
    const changed = frozen?.voices !== voices || voiceCount !== voices.size;
    frozen = performance;
    voiceCount = voices.size;
    if (selected !== -1 && !voices.has(selected)) return focus(-1);
    if (changed) return layout();
    players.forEach((p, i) => {
      const { button, ctx, canvas, part } = p;
      if (button.hidden || button.inert) return;
      const notes = events.filter(e => e.voice === i && e.at <= now &&
        now-e.at < (i === 0 ? .27 : Math.max(.09, e.duration)+.13));
      if (!notes.length && !p.active) return;
      p.active = notes.length > 0;
      const [x, y, w, h] = part.frame;
      ctx.setTransform(canvas.width/w, 0, 0, canvas.height/h, -x*canvas.width/w, -y*canvas.height/h);
      ctx.clearRect(x, y, w, h);
      const used = new Set();
      for (const note of notes) paint(ctx, part, note, now-note.at, reduced.matches, used);
    });
  }
  return {
    frame,
    load(voice) {
      const player = players[voice];
      const { image, part } = player;
      if (!player.loading) {
        image.src = new URL(part.name+'.webp'+new URL(import.meta.url).search, import.meta.url);
        player.loading = image.decode().catch(error => {
          player.loading = undefined;
          throw error;
        });
      }
      return player.loading;
    },
    exit: () => { if (selected < 0) return false; focus(-1); return true; },
  };
}
