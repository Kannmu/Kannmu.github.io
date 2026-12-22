import { mixUint32 } from '../shared/world-hash.mjs';
import { END, FINALE, HEIGHT, SURFACE, won } from './flight.mjs';

const tau = 2 * Math.PI, horizon = SURFACE;
const pick = i => mixUint32(i) / 4294967296;
function smooth(value) {
  const x = Math.min(1, Math.max(value, 0));
  return x*x*(3-2*x);
}
const wrap = (x, period) => ((x % period) + period) % period;

// Four inks on four independent rolls, painted once. The lighter broken facets
// on each cliff are cut from its actual contour rather than a repeating stamp.
const inks = ['#b68873','#826067','#365666','#122f3d'];
function pine(c, x, y, size, color, seed) {
  c.save(); c.translate(x, y); c.scale(size, size);
  c.fillStyle = c.strokeStyle = color;
  c.lineWidth = .075;
  const lean = pick(seed) * .6 - .3;
  c.beginPath(); c.moveTo(-.06,.1); c.lineTo(.05,.1); c.lineTo(lean,-1.02); c.fill();
  for (let k = 0; k < 5; k++) {
    const h = .35 + k * .16, dx = (k % 2 ? -1 : 1) * (1.1 - h) * .51;
    c.beginPath(); c.moveTo(lean * h, -.72 * h); c.lineTo(lean * h + dx, -h); c.stroke();
    const width = .28 - k * .025;
    for (let j = -2; j < 3; j++) {
      c.beginPath();
      c.ellipse(lean * h + dx + width * j * .52, -h + j*j*.012, width * (.55 + .3 * pick(seed + k * 5 + j)), .06 + .05 * pick(j + seed), -.2 * dx, 0, tau);
      c.fill();
    }
  }
  c.restore();
}

function temple(c, x, y, scale, color, tiers) {
  c.save(); c.translate(x, y + 3); c.scale(scale, scale);
  c.fillStyle = color;
  c.fillRect(-39,-5,78,12);
  c.fillRect(-31,-10,62,7);
  for (let i = 0; i < tiers; i++) {
    const w = 34 - i * 3.3, top = i === tiers - 1;
    c.translate(0,-20);
    c.fillStyle = color; c.fillRect(-w*.54,-5,w*1.08,23);
    c.fillStyle = '#ffb65f';
    for (let j = -2; j <= 2; j++) c.fillRect(j*w*.2 - 1.2, 5, 2.4, 7);
    c.beginPath(); c.moveTo(-w - 4,-10); c.quadraticCurveTo(-w,-4,-w*.82,-5);
    c.quadraticCurveTo(-w*.32,-7,0,top ? -32 : -18);
    c.quadraticCurveTo(w*.32,-7,w*.82,-5); c.quadraticCurveTo(w,-4,w+4,-10);
    c.lineTo(w - 2,0); c.quadraticCurveTo(0,6,-w+2,0); c.closePath();
    c.fillStyle = color; c.fill(); c.strokeStyle = '#ffd685a8'; c.lineWidth = 1.1; c.stroke();
    c.fillRect(-w,0,w*2,2);
    if (top) {
      c.fillRect(-1,-55,2,43);
      for (let j=0; j<5; j++) c.fillRect(-3,-34-j*3,6,1.3);
    }
  }
  c.restore();
}

function ridge(layer) {
  const roll = document.createElement('canvas');
  const w = roll.width = 2240, h = roll.height = horizon;
  const c = roll.getContext('2d');
  const ink = inks[layer];
  let seed = 2610 + 827 * layer;
  const r = () => pick(seed++);
  const y = new Float32Array(w + 1);
  const peaks = [
    [255,170,235,156,292,139,203,270,182,290,223,105,281,140,233,193],
    [70,192,90,235,73,170,80,240,153,73,223,120,255,124,187,94],
    [75,52,98,139,65,136,68,110,184,110,80,141,56,112,79,138],
    [18,96,23,-12,-12,28,8,-75,-50,21,74,115,-20,-35,-38,0],
  ][layer];
  function split(a, b, rough) {
    if (b - a <= 1) return;
    const mid = (a + b) >> 1;
    y[mid] = (y[a] + y[b]) * .5 + (r() - .5) * rough;
    split(a, mid, rough * .69); split(mid, b, rough * .69);
  }
  for (let i=0; i<16; i++) {
    y[i*140] = h - peaks[i]; y[i*140+140] = h - peaks[(i+1)%16];
    split(i*140,i*140+140, [90,88,68,47][layer]);
  }
  c.fillStyle = ink; c.beginPath(); c.moveTo(0,h);
  for (let x=0; x<=w; x++) c.lineTo(x,y[x]);
  c.lineTo(w,h); c.fill();
  c.save(); c.clip();
  for (let i=0; i<1600; i++) {
    const x = Math.floor(r() * (w - 30)), base = y[x];
    const span = 3 + Math.floor(r() * 24), fall = (20 + r() * 90) * (1 - layer * .13);
    c.fillStyle = y[x + span] < base ? '#ffd9902b' : '#03153312';
    c.beginPath(); c.moveTo(x,base-3);
    for (let j=1; j<=span; j++) c.lineTo(x+j,y[x+j]-2);
    c.lineTo(x + span - fall * .38, base + fall * .57);
    c.lineTo(x + span * .37 - fall * .44, base + fall); c.closePath(); c.fill();
  }
  c.restore();
  if (layer >= 1) {
    for (let i=0; i<420; i++) {
      const x = 25 + Math.floor(r() * (w-50));
      if (layer === 3 && y[x] > h) continue;
      if (r() > .36) pine(c,x,y[x]+4, (5+r()**4*23) * [0,.48,1,1.95][layer], ink, seed);
    }
    if (layer === 1) temple(c,980,y[980],.59,ink,5);
    if (layer === 2) {
      temple(c,1120,y[1120],1.16,ink,5); temple(c,1063,y[1063],.65,ink,2);
      temple(c,1185,y[1185],.78,ink,2); temple(c,420,y[420],.8,ink,3);
      temple(c,1830,y[1830],.85,ink,4);
    }
  }
  if (layer === 3) {
    pine(c,146,y[146],83,ink,87); pine(c,1520,y[1520],79,ink,47);
  }
  const fog = c.createLinearGradient(0,h-205,0,h+7);
  fog.addColorStop(0,'#0000'); fog.addColorStop(1,`rgba(0,0,0,${[.95,.85,.58,.12][layer]})`);
  c.globalCompositeOperation = 'destination-out'; c.fillStyle = fog; c.fillRect(0,h-205,w,205);
  return roll;
}

function pigment(c) {
  const paper = document.createElement('canvas');
  paper.width = paper.height = 192;
  const g = paper.getContext('2d'), pixels = g.createImageData(192,192);
  for (let i = 0; i < pixels.data.length; i+=4) {
    pixels.data.fill(pick(i) < .5 ? 0 : 255, i, i+3);
    pixels.data[i+3] = 18 * pick(i+1);
  }
  g.putImageData(pixels,0,0);
  return c.createPattern(paper,'repeat');
}

function skyColor(day, dusk, dark, sunset, night) {
  const channels = day.map((a,i) => Math.round((a + (dusk[i] - a) * sunset) * (1-night) + dark[i] * night));
  return `rgb(${channels.join(',')})`;
}

export function glow(c, x, y, radius, color) {
  const g = c.createRadialGradient(x,y,0,x,y,radius);
  g.addColorStop(0,color); g.addColorStop(1,'#ffb34700');
  c.fillStyle = g; c.fillRect(x-radius,y-radius,radius*2,radius*2);
}

function sun(c, x, y, radius, night, time) {
  glow(c,x,y,radius*2.7,'#ffdb87a8');
  glow(c,x,y,radius*1.42,'#fff5b4');
  c.save(); c.translate(x,y);
  c.fillStyle = skyColor([255,251,211],[255,240,170],[255,246,218],0,night);
  c.beginPath(); c.arc(0,0,radius,0,tau); c.fill();
  c.rotate(time * .012);
  c.strokeStyle = '#fff9cbaf';
  for (const a of [1.06,1.29,1.32]) {
    c.beginPath(); c.arc(0,0,radius*a,0,tau); c.lineWidth = a === 1.29 ? 1.5 : .85; c.stroke();
  }
  c.beginPath();
  for (let i=0; i<120; i++) {
    c.rotate(tau/120); c.moveTo(0,radius*1.32); c.lineTo(0,radius*(i%10 ? 1.35 : 1.47));
    if (i%10 === 0) {
      c.moveTo(0,radius*1.28-6); c.lineTo(3,radius*1.28); c.lineTo(0,radius*1.28+6); c.lineTo(-3,radius*1.28); c.lineTo(0,radius*1.28-6);
    }
  }
  c.stroke(); c.restore();
}

function clouds(c, w, time, night) {
  c.save();
  c.fillStyle = '#fff4d1';
  for (let i=1; i<=68; i++) {
    const x = wrap(pick(i)*2600 - time*(2+pick(i+10)*8),2600)-400;
    const y = 40 + pick(i+101)*458;
    if (x > w+220) continue;
    c.globalAlpha = (.12 + .38 * pick(i+345)) * (1 - night * .9);
    const l = 16 + pick(i+215) * 186;
    c.beginPath(); c.ellipse(x,y,l,1+pick(i+87)*1.5,-.025,0,tau); c.fill();
    if (i%3) continue;
    c.beginPath(); c.moveTo(x-l,y);
    c.bezierCurveTo(x-l*.15,y-4,x-l*.26,y-23,x,y-14);
    c.quadraticCurveTo(x+l*.17,y-49,x+l*.29,y-19);
    c.bezierCurveTo(x+l*.42,y-27,x+l*.41,y-5,x+l,y-5); c.closePath(); c.fill();
    c.fillRect(x+l*.4,y+6,l*.25,1.5);
  }
  c.restore();
}

function birds(c, w, time, night, narrow) {
  c.save(); c.lineCap = 'round'; c.strokeStyle = night > .6 ? '#ffd19b' : '#4c3941';
  for (let i=0; i<11; i++) {
    const x = wrap(w*.79 - i*26 + 19*time, w+200)-60;
    const y = (narrow ? 310 : 230) + i*11 + Math.sin(.7*time+i*.5)*19 + 58*pick(i+91);
    const s = 4+pick(i+6)*7;
    c.lineWidth = s*.2; c.beginPath();
    c.moveTo(x-s,y-s*.53*Math.sin(time*4+i)); c.quadraticCurveTo(x-s*.32,y-4,x,y+1);
    c.quadraticCurveTo(x+s*.36,y-4,x+s,y-s*.6*Math.sin(time*4+i)); c.stroke();
  }
  c.restore();
}

function lanterns(c, w, time, night) {
  c.save(); c.globalAlpha = night;
  for (let i=0; i<56; i++) {
    const x = wrap(w*pick(i+211) - time*12, w+60)-30;
    const y = wrap(780*pick(i+666) - time*(8+10*pick(i+6)),780)-80;
    const s = 1 + 8*pick(i+95)**4;
    glow(c,x,y,5*s,'#ff7b32ad');
    c.fillStyle = '#ff864a'; c.beginPath(); c.roundRect(x-.65*s,y-s,s*1.3,s*1.8,s*.35); c.fill();
    c.fillStyle = '#fff3b7'; c.fillRect(x-.46*s,y-.12*s,.92*s,.78*s);
  }
  c.restore();
}

function lake(c, w, time, x, night) {
  const scale = c.canvas.height / HEIGHT;
  c.fillStyle = '#2c4958'; c.fillRect(0,horizon,w,HEIGHT-horizon);
  // Reflect the just-painted sky and cliffs. Shallow strips break up the image
  // near shore, wider ripples open up in the foreground.
  c.save(); c.globalAlpha = .69;
  for (let j=0; j<HEIGHT-horizon; j+=3) {
    const shift = (2+j*.092)*Math.sin(j*240+time*2.1);
    c.drawImage(c.canvas,0,(horizon-6-j*1.55)*scale,c.canvas.width,5*scale,shift-15,horizon+j,w+30,3.8);
  }
  c.restore();
  const g = c.createLinearGradient(0,horizon,0,HEIGHT);
  g.addColorStop(0,'#ffc17728'); g.addColorStop(1,'#09243bc9'); c.fillStyle = g; c.fillRect(0,horizon,w,HEIGHT-horizon);
  c.fillStyle = '#fff0be';
  for (let i = 0; i < 180; i++) {
    const y = pick(i + 226) * 124;
    const dx = (pick(i+1177)-.5) * (i<76 ? w*2 : 90+y*1.25);
    c.globalAlpha = (i<76 ? .26 : .69) * (.66+.34*Math.cos(i+time*3)) * (1-.4*night);
    c.fillRect(x+dx+Math.sin(time+i)*9,horizon+y,7+pick(i+373)*46,1+pick(i+471)*1.4);
  }
  c.globalAlpha = 1;
}

export function landscape(c) {
  const rolls = inks.map((_,i) => ridge(i)), grain = pigment(c);
  return (w, time, flight, narrow) => {
    const t = flight?.time || 0;
    const dawn = flight && won(flight) ? smooth((t-END+FINALE)/FINALE) : 0;
    const dusk = smooth((t-11)/13) * (1-dawn), night = smooth((t-27)/12) * (1-dawn);
    const sky = c.createLinearGradient(0,0,0,horizon);
    sky.addColorStop(0,skyColor([105,164,169],[74,79,117],[10,19,51],dusk,night));
    sky.addColorStop(.31,skyColor([255,226,176],[241,123,100],[37,62,112],dusk,night));
    sky.addColorStop(.62,skyColor([255,188,121],[255,133,66],[97,103,159],dusk,night));
    sky.addColorStop(1,skyColor([255,230,179],[255,192,139],[219,140,144],dusk,night));
    c.fillStyle = sky; c.fillRect(0,0,w,horizon+1);
    if (night) {
      c.fillStyle = '#fffbd4';
      for (let i=0; i<240; i++) {
        c.globalAlpha = night*(.65+.35*Math.cos(time*2+i));
        c.fillRect(pick(i*3)*w,pick(i*3+1)*490,1+pick(i)*1.8,1+pick(i)*1.5);
      }
      c.globalAlpha = 1;
    }
    const x = w * ((narrow ? .77 : .76) - .105 * dusk);
    const y = (narrow ? 362 : 254) + 171*dusk - 208*night;
    sun(c,x,y,Math.min(w*.157,115)*(1-.32*night),night,time);
    clouds(c,w,time,night);
    birds(c,w,time,night,narrow);
    for (let i = 0; i < 4; i++) {
      const layer = rolls[i];
      const shift = [560,420,1120,146][i] - w*[.98,.65,narrow ? .94 : .90,.04][i] + t*[12,34,73,169][i];
      c.globalAlpha = [.38,.5,.94,1][i];
      for (let dx = -wrap(shift,layer.width); dx < w; dx += layer.width) c.drawImage(layer,dx,0);
      c.globalAlpha = 1;
      if (night) {
        const shade = c.createLinearGradient(0,310,0,horizon);
        shade.addColorStop(0,'#14255500'); shade.addColorStop(1,`rgba(9,24,66,${night*.27})`);
        c.fillStyle = shade; c.fillRect(0,310,w,horizon-310);
      }
    }
    if (night) lanterns(c,w,time,night);
    lake(c,w,time,x,night);
    c.fillStyle = grain; c.fillRect(0,0,w,HEIGHT);
  };
}
