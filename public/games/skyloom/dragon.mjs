// Vermilion, gold leaf and dark lacquer. Paths are in local brush coordinates,
// with the eye at (0,0). Each plate follows the tangent of the silk spine.
const ink = '#491b26', gold = '#ffc451', light = '#fff6bf', scarlet = '#ec3923', rust = '#9b1d1b';
const paths = new Map();
function brush(c, d, fill, stroke = ink, width = 1.5) {
  if (!paths.has(d)) paths.set(d, new Path2D(d));
  const path = paths.get(d);
  if (fill) { c.fillStyle = fill; c.fill(path); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = width; c.stroke(path); }
}

function face(c, time, fire) {
  const p = (...args) => brush(c, ...args);
  const red = fire ? gold : scarlet;
  const lift = Math.sin(time * 4);
  c.save();
  c.translate(-6, -7);
  c.rotate(.12);
  p('M-16 -4 Q-34 -21 -33 -46 Q-30 -37 -26 -35 L-19 -58 Q-19 -26 -6 -15 Z', gold);
  c.restore();
  // Swept mane and two branches of deer antler.
  c.save();
  c.rotate(lift * .055);
  p('M-6 -20 C-29 -22 -39 -37 -67 -28 Q-58 -27 -50 -17 C-73 -28 -83 -5 -113 -21 Q-93 2 -65 -3 Q-81 9 -106 6 Q-92 24 -61 14 Q-69 27 -92 36 Q-59 39 -44 26 Q-49 42 -66 47 Q-30 47 -16 20 Z', red);
  p('M-18 -14 Q-54 -24 -62 -15 Q-47 -14 -42 -10 Q-72 0 -89 -12 Q-70 5 -51 1 Q-70 14 -84 12 Q-61 24 -35 10 Q-45 26 -68 32 Q-39 33 -13 14 Z', '#ff8332', null);
  p('M-18 -12 Q-32 -11 -37 -20 Q-39 -14 -37 -9 Q-61 -15 -73 -7 Q-47 -10 -40 -3 Q-54 9 -70 9 Q-50 13 -35 6 Q-39 18 -52 23 Q-21 22 -12 7 Z', gold, null);
  c.restore();
  p('M-10 -10 Q-37 -25 -47 -36 Q-56 -42 -80 -41 Q-71 -48 -59 -47 Q-73 -57 -74 -66 Q-54 -47 -38 -44 Q-47 -59 -41 -71 Q-39 -51 -22 -35 Q-29 -48 -24 -53 Q-19 -32 -3 -20 Z', gold);
  p('M-12 -17 Q-49 -42 -56 -48 L-39 -41 L-40 -51 Q-33 -34 -13 -24 Z', light, null);
  p('M-23 -7 Q-37 -24 -56 -21 Q-34 2 -22 3 Z', red);
  p('M-24 -6 L-47 -17 Q-33 -6 -24 -6', rust, null);
  // Jaw, teeth, shadow under the brow, folded cheek.
  p('M-28 7 C-15 -12 12 3 21 14 L47 15 Q42 29 24 30 L11 29 Q-2 44 -28 40 Q-14 35 -13 29 Q-22 35 -38 29 Q-25 23 -28 7Z', gold);
  p('M-21 7 L0 2 L30 11 L47 12 Q41 23 25 25 C7 25 2 14 -9 24 Q-4 18 -21 19Z', ink);
  p('M11 18 Q24 18 31 23 L22 24Z', '#ff7250', null);
  p('M31 12 L34 21 L40 12 M18 10 L21 17 L25 12 M39 22 L41 15 L44 20', light, ink, .85);
  p('M-22 -15 Q-10 -26 0 -19 Q10 -16 14 -5 L28 -2 C33 -15 44 -13 49 -6 Q57 0 49 9 Q43 16 24 13 C3 10 5 20 -3 25 Q-21 30 -32 18 L-24 13 Q-33 11 -41 0 L-23 2 Q-29 -7 -22 -15 Z', red, ink, 2);
  p('M-23 -10 Q-26 -21 -7 -17 L10 -6 Q-13 -6 -23 -10 M-19 8 Q-18 17 -8 19 Q7 9 20 9 Q2 7 -8 13Z', '#fc892d', null);
  p('M-25 6 Q-14 6 -10 12 L-8 9 L-1 13 Q-9 13 -11 18 Z M-24 17 Q-13 22 -5 19 Q-11 24 -17 23 Z', rust, null);
  p('M-14 -7 Q-2 -10 10 -1 Q10 7 0 7 Q-9 8 -14 -7Z', ink);
  p('M-10 -5 Q-1 -5 7 0 Q1 11 -10 -5Z', light, null);
  p('M0 -3 Q6 0 2 4 Q-1 5 -2 -1Z', ink, null);
  p('M-1 -2 L1 -2 L1 0 L-1 0Z', 'white', null);
  p('M-26 -9 Q-24 -26 -34 -32 Q-17 -32 -10 -20 Q9 -21 13 -6 Q21 -8 20 -15 Q27 -6 14 -1 Q9 0 -6 -9 Q-18 -16 -26 -9Z', gold);
  p('M-22 -17 Q-21 -23 -28 -28 Q-18 -26 -14 -19 Q3 -20 11 -7 Q-5 -19 -22 -17Z', light, null);
  p('M18 8 Q29 6 33 -5 Q38 -13 47 -7 Q42 -7 41 -1 Q47 -4 52 1 L50 8 Q37 15 18 8Z', gold, ink, 1);
  p('M39 2 Q42 -5 47 0 Q46 4 39 2Z', ink, null);
  p('M-2 27 Q14 39 -2 48 Q18 44 24 29 L16 27 Q8 38 6 25Z', red);
  p('M-6 28 Q1 44 -18 50 Q10 48 13 27 Q3 36 -6 28Z', gold, ink, 1);
  // Two long, independently fluttering barbels.
  for (const sign of [-1, 1]) {
    c.save(); c.translate(36, 8); c.scale(1, sign); c.rotate(.14 * sign * lift);
    const silk = 'M0 0 C37 10 26 38 -9 51 S-53 53 -78 70 Q-92 81 -110 74';
    p(silk, null, rust, 2.8); p(silk, null, light, 1.35);
    c.restore();
  }
}

function foot(c, back) {
  c.save();
  c.scale(back ? -.8 : 1, .95);
  brush(c, 'M-14 0 Q-24 19 -4 26 L-12 41 Q-4 55 14 42 L11 37 L3 36 Q23 19 3 10 L7 0 Z', scarlet);
  brush(c, 'M-11 4 Q-22 8 -32 0 Q-29 12 -22 14 L-32 16 Q-22 28 -7 20 Z M-7 32 Q-19 34 -19 25 Q-19 42 -11 42 Z', gold);
  brush(c, 'M4 39 Q20 31 22 42 Q15 38 14 44 Q18 50 12 55 Q14 48 6 48 Q6 56 1 57 L-2 47 Z', light, ink, 1.1);
  c.restore();
}

// A cubic title pose, changing breathing and crest position without re-laying out text.
export function titlePose(w, time, narrow) {
  const breath = Math.sin(time * 1.35);
  const points = narrow
    ? [[.62,450],[.32,493],[.61,686],[.26,607],[.06,562],[-.04,663],[-.15,678]]
    : [[.68,355],[.55,401],[.68,694],[.437,592],[.28,525],[.24,475],[.105,601],[-.02,726],[-.08,624],[-.22,638]];
  const spine = [];
  for (let i = 0; i <= 108; i++) {
    const k = i / 108 * (points.length - 1) / 3;
    const j = Math.min(points.length - 4, Math.floor(k) * 3);
    const t = k - j / 3, u = 1 - t;
    const mix = axis => u**3 * points[j][axis] + 3*u*u*t * points[j+1][axis] + 3*u*t*t * points[j+2][axis] + t**3 * points[j+3][axis];
    spine.push({ x: mix(0) * w + breath * w * .007, y: mix(1) + (narrow ? 6 : 10) * Math.sin(time * 1.5 - i * .12) });
  }
  return spine;
}

export function flightPose(trail, x, scale, time) {
  const spine = [];
  let length = 0;
  for (let i = 0; i < trail.length && length < 480 * scale; i++) {
    const y = trail[i] + Math.sin(time * 8 - i * .09) * Math.min(i * .6, 21) * scale;
    if (i) length += Math.hypot(scale * 3.5, y - spine[i-1].y);
    spine.push({ x: x - i * 3.5 * scale, y });
  }
  return spine;
}

export function dragon(c, spine, scale, time, fire, title) {
  const n = spine.length - 1;
  const red = fire ? '#ffb01f' : scarlet;
  const rim = fire ? '#fffab3' : '#f89228';
  for (let i = 0; i <= n; i++) {
    const a = spine[Math.max(0, i - 5)], b = spine[Math.min(n, i + 5)];
    const angle = Math.atan2(a.y - b.y, a.x - b.x);
    const r = scale * (19 + Math.sin(i / n * Math.PI) * 3 - 18 * (i / n)**2);
    Object.assign(spine[i], { angle, dx: -Math.sin(angle) * r, dy: Math.cos(angle) * r });
  }
  c.save();
  c.lineJoin = c.lineCap = 'round';
  function place(i, size) {
    const v = spine[i];
    c.save(); c.translate(v.x, v.y); c.rotate(v.angle); c.scale(size, size);
  }
  function band(top, bottom, color) {
    c.fillStyle = color; c.beginPath();
    for (const v of spine) c.lineTo(v.x + top * v.dx, v.y + top * v.dy);
    for (let j = n; j >= 0; j--) {
      const v = spine[j]; c.lineTo(v.x + bottom * v.dx, v.y + bottom * v.dy);
    }
    c.closePath(); c.fill();
  }
  if (fire) band(-1.6, 1.55, '#fff1ab73');
  place(n, scale);
  brush(c, 'M9 0 Q-12 -28 -35 -16 Q-25 -14 -23 -10 C-47 -18 -54 8 -85 0 Q-70 15 -47 13 Q-54 22 -62 20 Q-31 31 -21 17 Q-18 24 -26 27 Q-4 25 9 0Z', red);
  brush(c, 'M8 0 Q-13 -14 -25 -8 L-17 -4 Q-41 -9 -58 8 Q-31 -1 -26 6 L-39 14 Q-12 13 8 0Z', light, null);
  c.restore();
  for (let i = n - 1; i > 0; i -= title ? 2 : 4) {
    const v = spine[i];
    place(i, Math.hypot(v.dx, v.dy) / 19);
    c.rotate(.16 * Math.sin(i * .23 - time * 5));
    brush(c, 'M10 -12 Q-7 -16 -21 -38 Q-23 -28 -20 -24 L-31 -29 Q-26 -16 -15 -11Z', red, rust, 1.1);
    brush(c, 'M3 -14 L-19 -32 L-15 -21 L-23 -25 L-13 -14Z', rim, null);
    c.restore();
  }
  band(-1.05, 1.06, ink);
  band(-.98, .97, gold);
  band(.6, .76, light);
  band(-.9, .52, fire ? '#ff8019' : rust);
  band(-.9, .22, red);
  band(-.73, -.53, fire ? light : '#ff7031');
  for (let i = n - 2; i > 0; i -= title ? 2 : 3) {
    const v = spine[i];
    place(i, Math.hypot(v.dx, v.dy) / 19);
    brush(c, 'M-4 -16 Q-16 -10 -4 -5 Q-16 0 -4 5 L-1 9 M1 -14 Q-8 -6 1 -1 Q-6 3 3 7 M3 10 L0 18', null, '#80222aa6', 1);
    if (i % 3 === 0 || !title) brush(c, 'M0 -10 L6 -6 L-3 -4 L-7 -6Z', rim, null);
    c.restore();
  }
  for (const fraction of [.60, .24]) {
    place(Math.floor(n * fraction), scale); foot(c, fraction > .5); c.restore();
  }
  place(0, scale);
  if (!title) c.rotate(-spine[0].angle * .49);
  face(c, time, fire);
  c.restore(); c.restore();
}
