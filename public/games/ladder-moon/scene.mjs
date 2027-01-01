import { GOAL } from './rules.mjs';

// A compressed route, reserving the last third of the picture for the long flight beyond orbit.
const position = metres => .67 * Math.log1p(metres) / Math.log1p(GOAL) + .33 * metres / GOAL;
const tau = Math.PI * 2;
const cream = '#fff6db', ink = '#182848', gold = '#ffbd52', red = '#ff5938';

export function scene(canvas) {
  const ctx = canvas.getContext('2d');
  const backdrop = document.createElement('canvas');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let w, h, x, floor, summit, scale, state, dirty = true;
  let g = ctx;
  function path(d, fill, stroke, weight = 1) {
    const shape = new Path2D(d);
    if (fill) { g.fillStyle = fill; g.fill(shape); }
    if (stroke) { g.lineWidth = weight; g.strokeStyle = stroke; g.stroke(shape); }
  }
  function circle(cx, cy, r, color) {
    g.beginPath(); g.arc(cx, cy, r, 0, tau); g.fillStyle = color; g.fill();
  }
  function box(a, b, width, height, radius, color) {
    g.beginPath(); g.roundRect(a, b, width, height, radius); g.fillStyle = color; g.fill();
  }
  function gradient(brush, stops) {
    for (const [at, color] of stops) brush.addColorStop(at, color);
    return brush;
  }
  function at(cx, cy, size, draw) {
    g.save(); g.translate(cx, cy); g.scale(size, size); draw(); g.restore();
  }
  function star(cx, cy, size, color) {
    at(cx, cy, size, () => path('M0 -7 Q.7 -1 5 0 Q.7 1 0 7 Q-.7 1 -5 0 Q-.7 -1 0 -7', color));
  }
  function moon() {
    circle(0, 0, 115, gradient(g.createRadialGradient(0, 0, 31, 0, 0, 115), [[0, '#ffefb144'], [.4, '#fae5ff12'], [1, '#fff0']]));
    circle(0, 0, 39, '#eab875');
    circle(-2, -2, 37, gradient(g.createLinearGradient(-18, -33, 12, 38), [[0, '#fffef2'], [1, '#ffdc91']]));
    for (const [a, b, r] of [[-21, 8, 8], [-12, 19, 3], [14, -15, 6], [25, 4, 3], [-7, -25, 4], [8, 17, 7], [5, -8, 2]]) {
      circle(a, b + 1.4, r, '#fff4bd'); circle(a, b, r, '#efbc714d');
    }
  }
  function earth() {
    const radius = Math.max(.83 * w, w * w / (7 * (h - floor)));
    const cy = floor + radius;
    for (const [extra, color] of [[20, '#fff5c522'], [11, '#fff4cc66'], [5, '#d7ffffaa'], [2, '#fff']]) circle(x, cy, radius + extra, color);
    circle(x, cy, radius, gradient(g.createLinearGradient(0, floor, 0, h), [[0, '#70dbef'], [.32, '#308bc3'], [1, '#163169']]));
    g.save(); g.clip();
    g.translate(x, floor); g.scale(w / 600, (h - floor) / 108);
    path('M-325 1L-42 -6 -37 6 -85 11 -91 18 -137 19 -159 30 -135 32 -130 42 -178 46 -201 62 -234 71 -228 80 -296 89Z M-108 50L-64 44 -56 32 -9 36 4 41 -18 50 -11 60 -34 64 -46 82 -82 94 -88 74 -119 65Z M66 0L260 5 339 99 235 77 192 82 173 98 151 92 141 66 124 59 122 42 100 33 91 40 77 34 83 21 55 18Z', '#256f8b');
    path('M-230 40L-201 33 -186 37 -160 26 -101 12 -52 10 -41 -4 -194 0Z M-100 49L-74 48 -54 34 -13 36 -1 43 -33 46 -58 62Z M82 15L124 28 150 56 160 45 183 49 216 39 166 4 79 1Z', '#63bfab');
    path('M-280 82Q-148 6 -44 24Q-134 19 -280 82 M-116 92Q-48 54 41 61Q-41 64 -116 92 M10 13Q154 21 258 72Q155 28 10 13 M42 47Q99 36 182 74Q90 42 42 47', '#d2f3ffb5');
    g.restore();
  }
  function cloud() {
    path('M-90 7L-42 2Q-31 -12 -15 -9C-8 -38 28 -34 31 -15Q55 -16 57 0L105 7Z', '#fff6dc');
    path('M-81 7L-20 1Q-9 -14 10 -8Q26 -3 38 -3L100 7Z', '#ffd6aa');
  }
  function satellite() {
    g.rotate(.38);
    path('M-45 0H44M-5 -3V-17M3 2V14', null, cream, 1.8);
    for (const a of [-39, 13]) {
      box(a, -8, 26, 16, 1.5, '#97bde0');
      for (let j = 0; j < 4; j++) for (const b of [-7, 1]) box(a + 1 + j * 6.2, b, 5, 6, .5, '#324f96');
    }
    box(-9, -6, 18, 12, 3, cream); box(-4, -7, 8, 14, 1, gold);
    path('M-13 -16Q-5 0 3 -16Z', '#ffecce'); circle(-5, -19, 1.5, red);
  }
  function sky() {
    g.fillStyle = gradient(g.createLinearGradient(0, 0, 0, h), [[0, '#0f173a'], [.29, '#24386f'], [.51, '#396cc1'], [.68, '#89c3e3'], [.765, '#ffcb99'], [.84, '#fff1c1'], [1, '#4264a1']]);
    g.fillRect(0, 0, w, h);
    let seed = 92;
    const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    for (let i = 0; i < w * h / 1200; i++) {
      const a = random() * w, b = random() * .65 * h;
      g.globalAlpha = (.2 + .8 * random()) * (1 - b / h);
      if (i % 23) circle(a, b, random() * 1.05 + .25, '#ecfaff');
      else star(a, b, random() * .8 + .25, cream);
    }
    g.globalAlpha = 1;
    at(w * .25, h * .31, scale, () => {
      path('M-7 3L100 -47 1 1Z', '#c4e6ff80'); star(0, 0, .8, '#fff');
    });
    at(w * .81, h * .36, scale * .86, satellite);
    at(w * .22, h * .55, scale * .85, () => {
      g.rotate(-.16);
      path('M-180 1L-19 -1 -19 0Z M-142 5L-19 2 -19 3Z', '#ffffff8a');
      path('M-21 -2L-29 -11H-24L-16 -3H-4L-15 -19H-9L7 -3L20 -3Q32 0 20 3H7L-10 19H-15L-4 3H-17L-24 10H-29Z', '#fff');
    });
    at(.02 * w, .71 * h, w / 480, cloud);
    at(.8 * w, .65 * h, w / 730, cloud);
    at(.3 * w, .735 * h, w / 1050, cloud);
    at(.994 * w, .74 * h, w / 570, cloud);
    earth();
    g.setLineDash([2, 7]); path(`M${x} ${floor}V${summit}`, null, '#fff9df96', 2); g.setLineDash([]);
    at(x, summit, scale, moon);
  }
  function climber() {
    // Boots, oxygen pack, suit, scarf and a mirrored visor.
    box(-14, -21, 13, 16, 4, '#ff8b38');
    box(-9, -11, 7, 11, 2, ink); box(2, -11, 7, 11, 2, ink);
    box(-10, -6, 8, 5, 1, cream); box(2, -6, 8, 5, 1, cream);
    box(-9, -24, 18, 16, 5, cream); box(-9, -13, 18, 3, 1, '#5681a7');
    path('M-5 -22C-20 -29 -23 -17 -41 -26L-34 -19 -42 -17C-24 -9 -20 -21 -7 -16Z', red);
    box(-10, -24, 20, 6, 3, red);
    circle(-1, -33, 14.5, '#aac6dc'); circle(-2, -34, 13.5, cream);
    box(-9, -43, 22, 18, 9, ink); box(-6, -41, 17, 10, 5, '#365381');
    path('M-5 -36Q-3 -41 4 -39', null, '#c6e7ff', 2);
    circle(-13, -31, 3.5, '#ff963f'); circle(10, -16, 4, cream);
  }
  function upperDeck(tier) {
    // Permanent extensions appear in order as crews arrive. Draw in platform-local coordinates.
    if (tier === 0) {
      path('M-16 -2V-24H-11V-2M-16 0L-19 10M13 0L16 10', null, '#704639', 4);
      path('M-14 -23V0H14', null, gold, 3);
    }
    if (tier >= 6) {
      path('M-17 20L-45 1H45L17 20M-43 1V26q0 10 6 3', null, ink, 3);
      path('M-48 1H48', null, cream, 3);
      circle(-44, 1, 3, red); circle(44, 1, 3, red);
    }
    if (tier >= 7) {
      g.beginPath(); g.ellipse(0, 40, 54, 9, -.15, 0, tau);
      g.lineWidth = 3; g.strokeStyle = gold; g.stroke();
      circle(46, 38, 4, cream);
    }
    if (tier >= 8) {
      for (const sign of [-1, 1]) {
        g.save(); g.scale(sign, 1);
        path('M17 69L65 49L52 85L17 92Z', '#679df0', '#baf5ff', 2);
        path('M17 69L52 85M65 49L17 92', null, '#baf5ff');
        if (tier === 9) {
          path('M45 2Q46 83 21 148M33 2V-16L45 2', null, '#ffdb91', 2.5);
          path('M28 34H45M17 101H37M17 119H31', null, cream, 2);
        }
        g.restore();
      }
    }
  }
  function tower(top, tier) {
    const half = scale * (tier < 2 ? 10 : 14);
    const a = x - half, b = x + half, step = 14 * scale;
    const color = tier >= 5 ? '#b7fbff' : '#ffcc66';
    if (tier >= 4) {
      box(a, top, half * 2, floor - top, 2, '#204775');
      for (let y = top + 5; y < floor - 5; y += step / 1.6) {
        box(a + 4, y, half / 2, 3, 1, color); box(b - 4 - half / 2, y, half / 2, 3, 1, '#79addd');
      }
    } else {
      for (let y = top; y < floor; y += step) {
        const end = Math.min(floor, y + step);
        const d = `M${a} ${y}H${b}` + (tier >= 2 ? `L${a} ${end}M${a} ${y}L${b} ${end}` : '');
        path(d, null, '#6d4247', 4); path(d, null, color, 2);
      }
    }
    for (const edge of [a, b]) {
      box(edge - 3, top, 6, floor - top + 2, 2, '#23385b');
      box(edge - 1.7, top, 3.4, floor - top, 2, color);
    }
    if (tier === 3) {
      path(`M${a} ${top}l${half} -25 44 25H${x - 36}`, null, gold, 3);
      box(x + 40, top, 1, 25, 0, ink); box(x + 37, top + 25, 8, 6, 1, gold);
    }
    if (tier >= 5) {
      for (let y = floor - 22; y > top + 14; y -= 56) {
        box(a - 5, y, 2 * half + 10, 6, 2, '#19305c'); box(a - 5, y, 2 * half + 10, 2, 1, '#7efffb');
      }
    }
    at(x, top, scale, () => upperDeck(tier));
    box(a - 6, top - 1, half * 2 + 12, 6, 2, ink); box(a - 6, top - 3, half * 2 + 12, 4, 2, color);
  }
  function draw() {
    if (!w || !state) return;
    if (dirty) {
      g = backdrop.getContext('2d'); g.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
      sky(); g = ctx; dirty = false;
    }
    g.drawImage(backdrop, 0, 0, w, h);
    const landed = state.height === GOAL;
    // Leave room for the helmet until the very last approach, then step onto the disc.
    const approach = Math.max(0, (state.height / GOAL - .94) / .06);
    const y = floor - (floor - summit - 85 * scale) * position(state.height) - approach * 75 * scale;
    const tier = state.levels.findLastIndex(n => n > 0);
    if (state.height) tower(y, tier);
    if (tier >= 0 && !reduced.matches && !landed && floor - y > 45) {
      // A tiny freight car makes even a slow automatic climb visible between landmarks.
      const travel = (state.elapsed / (state.burn ? 1.5 : 6)) % 1;
      at(x + (tier < 2 ? 10 : 14) * scale, floor - 10 - travel * (floor - y - 22), scale, () => {
        box(-6, -7, 12, 14, 3, ink); box(-4, -5, 8, 10, 2, red); box(-3, -4, 6, 4, 1, cream);
      });
    }
    if (landed) at(x, y, scale, () => {
      path('M18 0V-56', null, ink, 2); path('M19 -56L54 -52 19 -40Z', red);
      for (let i = 0; i < 10; i++) star(72 * Math.cos(i * tau / 10), 57 * Math.sin(i * tau / 10) - 7, 1, gold);
    });
    if (state.burn > 0 && !landed) {
      for (let i = 0; i < 24; i++) {
        const t = (i / 24 + (reduced.matches ? 0 : state.burn)) % 1;
        star(x + (i % 2 ? 1 : -1) * (28 + (i * 13 % 47)) * scale, y - 100 + t * 160, .8 * Math.sin(t * Math.PI), '#fff4ab');
      }
    }
    at(x, y - 2, scale, climber);
  }
  new ResizeObserver(() => {
    w = canvas.clientWidth; h = canvas.clientHeight;
    if (!w || !h) return;
    const density = Math.min(2, devicePixelRatio);
    canvas.width = backdrop.width = Math.round(w * density);
    canvas.height = backdrop.height = Math.round(h * density);
    ctx.scale(canvas.width / w, canvas.height / h);
    x = w / 2; scale = Math.min(1.35, w / 380, h / 445); floor = .8 * h; summit = .145 * h;
    dirty = true; draw();
  }).observe(canvas);
  return next => {
    const changed = !state || state.height !== next.height || state.levels !== next.levels || state.burn !== next.burn;
    state = next;
    if (changed) draw();
  };
}
