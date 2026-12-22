import { HEIGHT, SURFACE, TICK, FINALE, rings, position, won } from './flight.mjs';
import { landscape, glow } from './scroll.mjs';
import { dragon, flightPose, titlePose } from './dragon.mjs';

const tau = Math.PI * 2;
function diamond(c, x, y, size, color) {
  c.fillStyle = color; c.beginPath(); c.moveTo(x, y-size); c.lineTo(x+.58*size,y);
  c.lineTo(x,y+size); c.lineTo(x-.58*size,y); c.fill();
}
function ring(c, x, y, r, time, fire, narrow) {
  c.save(); c.translate(x,y);
  c.scale(narrow ? .58 : .82, 1);
  c.lineCap = 'round';
  glow(c,0,0,r*1.35,'#ffc13866');
  const arc = (radius,color,width,from=0,to=tau) => {
    c.beginPath(); c.arc(0,0,radius,from,to); c.strokeStyle = color; c.lineWidth = width; c.stroke();
  };
  if (fire) {
    arc(r+16,'#ffe85e4a',32);
    arc(r+32,'#fffad3',1.8);
  }
  arc(r,'#b34a16',9); arc(r,'#ffb62e',6); arc(r,'#fffac7',3.3);
  arc(r*.36,'#d16d20bc',2.8); arc(r*.36,'#fffede',1.5);
  for (const sign of [-1,1]) {
    diamond(c,0,sign*r,18,'#8e3219'); diamond(c,0,sign*r,14,'#ffc542'); diamond(c,0,sign*r,8,'#ffffe4');
  }
  diamond(c,0,0,15,'#d95219'); diamond(c,0,0,11,'#fffdb9');
  c.rotate(time*2);
  for (let i=0; i<4; i++) {
    c.rotate(tau/4); arc(r+8,'#fffec7',2,0,1.14); arc(r-8,'#ffea9d',1.5,.4,1.57);
    diamond(c,0,r+8,6,'#fffadb');
  }
  c.restore();
}

function course(c, w, flight, head, speed, narrow) {
  let previous;
  const start = Math.max(0,flight.next-1);
  for (let i=start; i<rings.length; i++) {
    const gate = rings[i];
    const x = head + (gate.time - flight.time) * speed;
    const y = position(gate,flight.time);
    if (previous) {
      for (let j=1; j<12; j++) {
        const u = j/12, dx = previous.x + (x-previous.x)*u;
        if (dx <= head || dx > w) continue;
        const dy = previous.y + (y-previous.y)*u*u*(3-2*u);
        diamond(c,dx,dy,4.7,'#a6492ca6'); diamond(c,dx,dy,3.7,'#fff6b8');
      }
    }
    if (i>=flight.next && x<w+160) {
      ring(c,x,y,gate.radius,flight.time,flight.fire>i-flight.next,narrow);
    }
    if (x>w+160) break;
    previous = { x,y };
  }
}

export class Stage {
  constructor(canvas) {
    this.c = canvas.getContext('2d',{alpha:false});
    this.paint = landscape(this.c);
    this.time = 0;
    this.reset();
    this.resize();
  }
  reset() {
    this.trail = Array(150).fill(390);
    this.particles = [];
    this.ripple = null;
  }
  resize() {
    const {canvas} = this.c;
    if (!canvas.clientWidth || !canvas.clientHeight) return false;
    const ratio = Math.min(devicePixelRatio, 2, 1600/canvas.clientHeight, 2480/canvas.clientWidth);
    const width = Math.round(canvas.clientWidth*ratio), height = Math.round(canvas.clientHeight*ratio);
    if (this.width && canvas.width === width && canvas.height === height) return false;
    canvas.width = width; canvas.height = height;
    const scale = canvas.height / HEIGHT;
    this.c.setTransform(scale,0,0,scale,0,0);
    this.width = canvas.width / scale;
    this.narrow = canvas.clientWidth <= canvas.clientHeight;
    this.x = this.width * (this.narrow ? .28 : .27);
    this.speed = this.width * .295;
    this.size = Math.min(.82, this.width / 903);
    return true;
  }
  spark(x,y,speedX,speedY,color,size,life) {
    this.particles.push({ x, y, vx:speedX, vy:speedY, color, size, life, start:life });
  }
  burst(y, ignite) {
    this.ripple = { y, ignite, age:0 };
    const count = ignite ? 115 : 52;
    for (let i=0; i<count; i++) {
      const a = i * 2.4, speed = 80+Math.random() * (ignite ? 500 : 240);
      this.spark(this.x+Math.sin(a)*45,y+Math.cos(a)*62,Math.sin(a)*speed-80,Math.cos(a)*speed,
        ['#fffdbd','#ffbf27','#fffef4'][i%3],3+Math.random()*7,.34+Math.random()*.62);
    }
  }
  update(flight) {
    if (this.ripple) this.ripple.age += TICK;
    this.trail.pop(); this.trail.unshift(flight.y);
    const a = this.trail[22];
    if (a > SURFACE - 28) {
      this.spark(this.x-76*this.size,SURFACE,-120-Math.random()*250,-50-Math.random()*180,'#dafcff',Math.random()*5+2,.36);
    }
    if (flight.fire) {
      this.spark(this.x-15,flight.y,-100-Math.random()*290,(Math.random()-.5)*250,'#fff5b4',Math.random()*7+3,.65);
    }
    for (const p of this.particles) {
      p.life -= TICK; p.x += p.vx*TICK; p.y += p.vy*TICK; p.vy += TICK*300;
    }
    this.particles = this.particles.filter(p => p.life > 0);
  }
  render(flight) {
    const {c, width:w, time, narrow} = this;
    this.paint(w,time,flight,narrow);
    if (flight) {
      course(c,w,flight,this.x,this.speed,narrow);
      const finale = Math.max(0,(flight.time-rings.at(-1).time)/FINALE);
      const x = this.x + (w*.77-this.x)*finale;
      const size = this.size * (1 - finale**3 * .55);
      const blazing = flight.fire || (finale && won(flight));
      if (blazing) glow(c,x,flight.y,141,'#ffec66eb');
      dragon(c,flightPose(this.trail,x,size,time),size,time,blazing,false);
      if (this.ripple && this.ripple.age < .6) {
        const {y,ignite,age} = this.ripple;
        c.save(); c.globalAlpha = 1 - age/.6;
        c.translate(this.x - age*this.speed, y);
        c.scale(narrow ? .58 : .82,1);
        c.strokeStyle = '#fffcc3'; c.lineWidth = ignite ? 8 : 4;
        c.beginPath(); c.arc(0,0,77 + age*174,0,tau); c.stroke(); c.restore();
      }
      for (const p of this.particles) {
        diamond(c,p.x,p.y,p.size*p.life/p.start,p.color);
      }
    } else {
      dragon(c,titlePose(w,time,narrow),Math.min(w/(narrow ? 563 : 707),2.1),time,false,true);
    }
    // Wind-blown flecks pass in front of both the scroll and the rider.
    for (let i=0; i<65; i++) {
      const x = ((i*781 - time*(12+i+(flight ? 97 : 0))) % w + w) % w;
      const y = (i*117 + time*(4+i*.12) + Math.sin(i+time)*17) % HEIGHT;
      c.save(); c.translate(x,y); c.rotate(time*.95+i*2);
      diamond(c,0,0,2+i%6,i%4 ? '#fff2b6b0' : '#f14923a6'); c.restore();
    }
  }
}

// A fresh print, not a viewport capture: the line is sampled from this run at
// 20 Hz. Hollow, filled and diamond marks record its misses, hits and perfects.
export function souvenir(flight, name, score, caught) {
  const canvas = document.createElement('canvas');
  canvas.width = 1920; canvas.height = 1080;
  const c = canvas.getContext('2d',{alpha:false}), scale = canvas.height / HEIGHT;
  c.scale(scale,scale);
  const w = canvas.width / scale, bright = won(flight);
  landscape(c)(w,3,bright ? null : flight,false);
  dragon(c,titlePose(w,3,false),2,3,bright,true);
  const ink = bright ? '#18333c' : '#fff3d4';
  const accent = bright ? '#ad3319' : '#ffbd47';
  c.strokeStyle = '#ffefc2b0'; c.lineWidth = 2;
  c.strokeRect(21,21,w-42,HEIGHT-42);
  c.fillStyle = ink; c.font = '110px Georgia, "Songti SC", SimSun, serif';
  c.fillText(name,105,205);
  c.font = '500 24px system-ui, sans-serif';
  c.fillText(`${score}  ${flight.score}      ${caught}  ${flight.hits} / ${rings.length}`,109,267);
  drawTrace(c,flight,ink,accent,111,285,505);
  return canvas;
}

export function drawTrace(c, flight, ink, accent, left = 12, top = 12, width = 696, elapsed = null) {
  c.strokeStyle = ink; c.lineWidth = 1.4; c.globalAlpha = .72;
  const height = y => top + y*.149;
  c.beginPath();
  flight.trace.forEach((y,i) => c.lineTo(left+i*width/(flight.trace.length-1),height(y)));
  c.stroke(); c.globalAlpha = 1;
  flight.marks.forEach((mark,i) => {
    const x = left + width * rings[i].time / rings.at(-1).time, y = height(mark.y);
    if (mark.perfect) diamond(c,x,y,9,accent);
    else {
      c.beginPath(); c.arc(x,y,mark.hit ? 4 : 2.5,0,tau);
      c.fillStyle = accent;
      if (mark.hit) c.fill(); else c.stroke();
    }
  });
  if (elapsed !== null) {
    const u = Math.min(1,elapsed / rings.at(-1).time);
    const x = left + u * width, y = height(flight.trace[Math.round(u*(flight.trace.length-1))]);
    c.fillStyle = accent;
    c.fillRect(x-1,top,2,120);
    diamond(c,x,y,17,accent);
  }
}
