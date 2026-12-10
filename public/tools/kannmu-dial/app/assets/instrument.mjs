import { TAU, clamp } from './core.mjs';
import { TEETH } from './physics.mjs';

// Only the physical face changes finish. Controls and surfaces use the site palette.
export const finishes = {
  chalk: { face: ['#e9e8df', '#dbe4d8', '#e3e6d9', '#f1eee4'], ink: '#253128', quiet: '#46554b', rim: ['#697669', '#303e34'], marks: '#c1cbbd', line: '#87968a', hub: ['#738171', '#303d33'], accent: '#35543e' },
  slate: { face: ['#e0e7e8', '#cedfdc', '#d9e4e1', '#e7edeb'], ink: '#223738', quiet: '#3c5758', rim: ['#718487', '#344b4d'], marks: '#c0d2d1', line: '#81999a', hub: ['#6f8789', '#2d4246'], accent: '#255a58' },
  graphite: { face: ['#3d4840', '#47554a', '#39473e', '#4b554a'], ink: '#f0f3eb', quiet: '#d7e2d5', rim: ['#58665b', '#1d2720'], marks: '#b4c5b4', line: '#748378', hub: ['#68776b', '#242f27'], accent: '#b8d8b9' },
};

export function face(canvas, pointer) {
  const ctx = canvas.getContext('2d');
  let size = 0, arcs = [], skin = 'chalk', selected = -1, editing = false;
  let needsPaint = true, angle = 0, shownAngle, shownPawl;
  const centre = 320;
  const rim = 298, inner = 263;
  function circle(radius, fill) {
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, TAU);
    ctx.fillStyle = fill;
    ctx.fill();
  }
  function line(x1, y1, x2, y2, color, width) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }

  function labelLines(name, twoLines) {
    const width = 158;
    if (ctx.measureText(name).width <= width) return [name];
    const trim = text => {
      const letters = Array.from(text);
      while (letters.length && ctx.measureText(letters.join('') + '…').width > width) letters.pop();
      return letters.join('') + '…';
    };
    if (!twoLines) return [trim(name)];
    const words = name.split(' ');
    for (let split = words.length - 1; split > 0; split--) {
      const first = words.slice(0, split).join(' '), second = words.slice(split).join(' ');
      if (ctx.measureText(first).width <= width) return [first, ctx.measureText(second).width > width ? trim(second) : second];
    }
    return [trim(name)];
  }

  function drawFace() {
    const p = finishes[skin], scale = size / (centre * 2);
    ctx.setTransform(scale, 0, 0, scale, size / 2, size / 2);
    ctx.clearRect(-centre, -centre, 2 * centre, 2 * centre);
    const metal = ctx.createLinearGradient(-rim, -rim, rim, rim);
    metal.addColorStop(0, p.rim[0]);
    metal.addColorStop(1, p.rim[1]);
    circle(rim, metal);
    circle(271, p.marks);
    circle(268, p.rim[1]);
    circle(inner, p.face[0]);

    ctx.save();
    ctx.rotate(-Math.PI / 2);
    for (let i = 0; i < TEETH; i++) {
      const a = i * TAU / TEETH, x = Math.cos(a), y = Math.sin(a);
      const major = i % 5 === 0;
      line(x * (major ? 274 : 280), y * (major ? 274 : 280), x * 290, y * 290, p.marks, major ? 3.4 : 2);
    }
    arcs.forEach((arc, index) => {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, inner, arc.start, arc.end);
      ctx.closePath();
      ctx.fillStyle = p.face[index % p.face.length];
      ctx.fill();
    });
    arcs.forEach((arc, index) => {
      const span = arc.end - arc.start, x = Math.cos(arc.start), y = Math.sin(arc.start);
      if (arcs.length > 1) line(x * 64, y * 64, x * inner, y * inner, p.line, 1.3);
      if (editing) {
        ctx.save(); ctx.translate(x * (inner - 12), y * (inner - 12)); circle(7, p.ink); circle(3, p.face[0]); ctx.restore();
      } else if (index === selected) {
        const inset = Math.min(.014, span / 5);
        ctx.beginPath();
        ctx.arc(0, 0, inner - 6, arc.start + inset, arc.end - inset);
        ctx.strokeStyle = p.accent;
        ctx.lineWidth = 7;
        ctx.stroke();
      }
      if (span < .074) return; // Ultra-thin wedges are identified by the roster.
      const font = clamp(15 + span * 8, 16, 22);
      const number = String(index + 1).padStart(2, '0'), wide = span >= .23;
      let mid = arc.mid;
      if (arcs.length === 1) mid = -angle + Math.PI / 2;
      const flip = Math.sin(mid + angle) < 0;
      ctx.save();
      ctx.rotate(mid);
      ctx.translate(170, 0);
      if (flip) ctx.rotate(Math.PI);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (wide) {
        ctx.font = `650 ${font}px system-ui, sans-serif`;
        ctx.fillStyle = p.ink;
        const lines = labelLines(arc.n, span >= .52);
        lines.forEach((text, i) => ctx.fillText(text, 0, (i - (lines.length - 1) / 2) * (font + 3)));
      }
      ctx.fillStyle = p.quiet;
      ctx.font = '600 14px ui-monospace, monospace';
      ctx.fillText(number, wide ? (flip ? -82 : 82) : 0, wide ? -16 : 0);
      ctx.restore();
    });
    ctx.restore();

    circle(67, p.rim[1]);
    const cap = ctx.createRadialGradient(-16, -19, 3, 0, 0, 63);
    cap.addColorStop(0, p.hub[0]);
    cap.addColorStop(1, p.hub[1]);
    circle(63, cap);
    for (let i = 0; i < 32; i++) {
      const a = i * TAU / 32, x = Math.cos(a), y = Math.sin(a);
      line(x * 51, y * 51, x * 57, y * 57, p.marks, 1.5);
    }
    circle(26, p.hub[1]);
    circle(21, cap);
    line(-8, 0, 8, 0, p.marks, 2);
  }

  function update(nextArcs, finish) {
    arcs = nextArcs;
    skin = finish;
    needsPaint = true;
  }
  function resize() {
    const side = Math.round(canvas.clientWidth * (canvas.ownerDocument.defaultView.devicePixelRatio || 1));
    if (side === size) return;
    size = side;
    canvas.width = canvas.height = side;
    needsPaint = true;
  }
  function draw(rotation, pawl, adjusting, result) {
    if (rotation !== shownAngle) canvas.style.transform = `rotate(${rotation}rad)`;
    if (pawl !== shownPawl) pointer.style.transform = `rotate(${pawl}rad)`;
    shownAngle = rotation;
    shownPawl = pawl;
    if (adjusting !== editing || result !== selected) needsPaint = true;
    angle = rotation;
    selected = result;
    editing = adjusting;
    if (ctx && size && needsPaint) { drawFace(); needsPaint = false; }
  }
  return { update, draw, resize };
}
