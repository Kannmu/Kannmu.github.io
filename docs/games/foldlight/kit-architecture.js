import { BOTTOM, TOP, SIDE_FACES, bounds, extrude, lathe, moulding, SURFACE } from './kit-mesh.js';

export { SURFACE };
export const INSTANCE_SHAPES = Object.freeze(['baluster', 'baluster-outline', 'iron-baluster', 'iron-baluster-outline', 'column', 'square-column', 'pilaster', 'lamp', 'sconce', 'pot', 'topiary']);

// Templates are centered in XZ and set on Y=0. Only non-structural ornaments may fade.
export function emitInstanceShape(mesh, id) {
  const material = mesh.material;
  switch (id) {
    case 'baluster':
      lathe(mesh, 0, 0, [[.44,0],[.5,.075],[.29,.24],[.47,.49],[.27,.77],[.45,1]], 6);
      break;
    case 'baluster-outline':
      moulding(mesh, 0, 0, .34, .34, [[.16,0],[.09,1]], 3);
      break;
    case 'iron-baluster-outline':
      mesh.material = SURFACE.IRON;
      mesh.box(-.38,0,-.38,.38,1,.38);
      break;
    case 'iron-baluster':
      mesh.material = SURFACE.IRON;
      moulding(mesh, 0, 0, .35, .35, [[.15,0],[-.06,.08],[-.06,.46],[.14,.50],[-.06,.54],[-.06,.92],[.15,1]], 3);
      break;
    case 'column': case 'square-column':
      lathe(mesh, 0, 0, [[.5,0],[.5,.034],[.45,.034],[.35,.067],[.30,.86],
        [.39,.914],[.46,.948],[.5,.948],[.5,1]], id === 'square-column' ? 4 : 8, { smooth: id === 'column' });
      break;
    case 'pilaster':
      moulding(mesh, 0, 0, .31, .31, [[.19,0],[.19,.065],[0,.09],[0,.86],[.18,.92],[.18,1]], 3);
      break;
    case 'lamp':
      mesh.material = SURFACE.IRON;
      moulding(mesh, 0, 0, .30, .30, [[.20,0],[.20,.043],[.13,.070],[-.18,.093],[-.18,.771],
        [.06,.790],[.06,.824]], 1);
      mesh.material = SURFACE.EMISSIVE;
      mesh.box(-.29,.824,-.29,.29,.94,.29, SIDE_FACES);
      mesh.material = SURFACE.IRON;
      moulding(mesh, 0, 0, .29, .29, [[0,.94],[.17,.94],[.17,.961],[-.22,1]], 2);
      break;
    case 'sconce':
      mesh.material = SURFACE.IRON;
      mesh.box(-.36,0,-.5,.36,.91,-.25);
      mesh.box(-.5,0,-.29,.5,.18,.5);
      mesh.material = SURFACE.EMISSIVE;
      mesh.box(-.32,.18,-.21,.32,.80,.36, SIDE_FACES);
      mesh.material = SURFACE.IRON;
      mesh.box(-.48,.8,-.25,.48,1,.48, SIDE_FACES | TOP);
      break;
    case 'pot':
      moulding(mesh, 0, 0, .36, .36, [[-.04,0],[-.04,.15],[.06,.82],[.14,.86],[.14,1],
        [-.015,1],[-.045,.76]], 1);
      mesh.material = SURFACE.FOLIAGE;
      mesh.box(-.324,.75,-.324,.324,.781,.324, TOP);
      break;
    case 'topiary':
      mesh.material = SURFACE.FOLIAGE;
      moulding(mesh, 0, 0, .37, .37, [[-.135,0],[.075,.20],[.13,.46],[.074,.89],[-.04,1]], 3);
      break;
  }
  mesh.material = material;
}

export function kitInstance(mesh, id, x, y, z, yaw, sx, sy, sz, tint = 1, fade = 0) {
    if (mesh.instance) {
    mesh.instance(id, x, y, z, yaw, sx, sy, sz, tint, undefined, fade);
    return;
  }
  const sin = Math.sin(yaw), cos = Math.cos(yaw);
  const transform = ([a, b, c]) => [x + a * sx * cos + c * sz * sin, y + b * sy, z - a * sx * sin + c * sz * cos];
  const direction = ([a, b, c]) => [a * cos + c * sin, b, -a * sin + c * cos];
  const adapter = Object.create(mesh);
  adapter.face = (points, normal, strip, ambient, indices) => {
    const material = mesh.material;
    mesh.material = adapter.material;
    mesh.face(points.map(transform), normal && direction(normal), strip, ambient, indices);
    mesh.material = material;
  };
  emitInstanceShape(adapter, id);
}

export function frameBox(mesh, frame, u0, y0, v0, u1, y1, v1, mask) {
  if (mask === undefined) {
    mesh.box(...bounds(frame(u0, y0, v0), frame(u1, y1, v1)));
    return;
  }
  // The caller's side bits follow the local frame: front, right, back, left.
  const p = frame(0, 0, 0), q = frame(0, 0, 1), r = frame(1, 0, 0);
  const d = q[0] < p[0] ? 1 : q[0] > p[0] ? 3 : q[2] < p[2] ? 2 : 0;
  const reflected = (r[0] - p[0]) * (q[2] - p[2]) < (r[2] - p[2]) * (q[0] - p[0]);
  const local = reflected ? (mask & 5) | ((mask & 2) << 2) | ((mask & 8) >> 2) : mask & SIDE_FACES;
  const sides = ((local << d) | (local >> (4 - d))) & SIDE_FACES;
  mesh.box(...bounds(frame(u0, y0, v0), frame(u1, y1, v1)), sides | (mask & (TOP | BOTTOM)));
}

export function wallBox(mesh, frame, u0, y0, v0, u1, y1, v1, { top = false, bottom = false, ends = 10 } = {}) {
  frameBox(mesh, frame, u0, y0, v0, u1, y1, v1, 5 | ends | (top ? TOP : 0) | (bottom ? BOTTOM : 0));
}
export function frameObstacle(mesh, frame, u0, y0, v0, u1, y1, v1) {
  if (mesh.collision) mesh.obstruction(...bounds(frame(u0, y0, v0), frame(u1, y1, v1)));
}

export function lintelWall(mesh, frame, options) {
  const { center, base, spring, radius, v0, v1, trim } = options;
  const left = center - radius, right = center + radius, head = base + spring;
  // Reuse the web/jamb junctions rather than leaving a full-height end face behind the lintel.
  archWall(mesh, frame, { ...options, rise: 0, trim: false });
  if (!trim) return;
  belt(mesh, frame, left - .24, right + .24, head + .028, v1 - v0, v0);
  if (mesh.detail) for (const u of [left - .16, right + .16]) pilaster(mesh, frame, u, base, head, v0, .13);
}

const archPoint = (center, base, spring, rise, radius, t, pointed = 0, rim = 0) => {
  const arch = Math.sin(t * Math.PI) * (1 - pointed) + (1 - Math.abs(2 * t - 1)) * pointed;
  return [center - Math.cos(t * Math.PI) * (radius + rim), base + spring + arch * (rise + rim * .77)];
};

export function pilaster(mesh, frame, u, base, top, v, width) {
  const [x, , z] = frame(u, base, v - .070);
  const [a, , b] = frame(u + 1, base, v);
  const [c, , d] = frame(u, base, v);
  kitInstance(mesh, 'pilaster', x, base, z, Math.atan2(d - b, a - c), width * 2.98, top - base, .198, 1, 1);
}

// Extrude the whole weather edge; the ends remain visible at window jambs and free corners.
export function belt(mesh, frame, u0, u1, y, depth, v) {
  const profile = [[v - .13, y], [v - .13, y + .10], [v - .065, y + .15],
    [v + depth + .055, y + .15], [v + depth + .10, y + .10], [v + depth + .045, y - .025]];
  const shape = mesh.detail ? profile : [profile[0], [v + depth * .5, y + .15], profile[5]];
  extrude(mesh, (w, h, u) => frame(u, h, w), shape, u0, u1);
}

export function column(mesh, x, z, y, h, r, collision = false, family = 0) {
  const plinth = r * 1.42;
  kitInstance(mesh, family === 2 ? 'square-column' : 'column', x, y, z, 0, plinth * 2.16, h, plinth * 2.16);
  if (collision) mesh.obstruction(x - plinth, y, z - plinth, x + plinth, y + h, z + plinth);
}

function curveNormal(du, dy, along, sign = 1) {
  const scale = 127 * sign / Math.hypot(du, dy);
  return [Math.round(scale * dy * along[0]), Math.round(-scale * du), Math.round(scale * dy * along[2])];
}

// The masonry web, reveal and collision are built from the same aperture.
// Projecting trim stays outside the opening.
export function archWall(mesh, frame, options) {
  const { a, b, center, base, top, spring, rise, radius, v0, v1, collide = true,
    trim = true, frontOnly = false, window = false, pointed = 0, topCap = true, bottomCap = false, ends = 10 } = options;
  // Use the same reveal, clearance and silhouette in both render levels.
  const steps = rise ? (window && pointed > .5 ? 4 : 8) : 1;
  const rim = .27;
  const openLeft = center - radius, openRight = center + radius;
  const shoulder = (t, extra = 0) => archPoint(center, base, spring, rise, radius, t, pointed, extra);
  const web = Array.from({ length: steps + 1 }, (_, i) => shoulder(i / steps));
  const [outside, , cross] = frame(0, 0, -1), [inside, , along] = frame(0, 0, 0);
  const front = [outside - inside, 0, cross - along];
  const back = [-front[0], 0, -front[2]];
  const [ux, , uz] = frame(1, 0, 0);
  const alongU = [ux - inside, 0, uz - along];
  const springY = base + spring;
  for (const [v, normal] of [[v0, front], [v1, back]]) {
    mesh.face([[a, base], [openLeft, base], [openLeft, springY], [openLeft, top], [a, top]].map(p => frame(...p, v)),
      normal, false, undefined, [0, 1, 2, 0, 2, 3, 0, 3, 4]);
    mesh.face([[b, base], [openRight, base], [openRight, springY], [openRight, top], [b, top]].map(p => frame(...p, v)),
      normal, false, undefined, [0, 1, 2, 0, 2, 3, 0, 3, 4]);
    mesh.face(web.flatMap(([u, y]) => [frame(u, y, v), frame(u, top, v)]), normal, true);
  }
  for (const [edge, sign, bit] of [[a, -1, 8], [b, 1, 2]]) {
    if (!(ends & bit)) continue;
    mesh.face([frame(edge, base, v0), frame(edge, base, v1), frame(edge, top, v1), frame(edge, top, v0)],
      [alongU[0] * sign, 0, alongU[2] * sign]);
  }
  if (topCap) {
    const nodes = [a, ...web.map(([u]) => u), b];
    mesh.face(nodes.flatMap(u => [frame(u, top, v0), frame(u, top, v1)]), [0, 1, 0], true);
  }
  if (bottomCap) for (const [u, w] of [[a, openLeft], [openRight, b]]) {
    mesh.face([frame(u, base, v0), frame(w, base, v0), frame(w, base, v1), frame(u, base, v1)], [0, -1, 0]);
  }
  if (collide) {
    frameObstacle(mesh, frame, a, base, v0, openLeft, top, v1);
    frameObstacle(mesh, frame, openRight, base, v0, b, top, v1);
  }
  // Reveal edges see the open courtyard; the inner plaster receives less sky.
  const jambAmbient = [255, 219, 219, 255], soffitAmbient = [255, 255, 219, 219];
  for (const [edge, sign] of [[openLeft, 1], [openRight, -1]]) {
    mesh.face([frame(edge, base, v0), frame(edge, base, v1), frame(edge, springY, v1), frame(edge, springY, v0)],
      [alongU[0] * sign, 0, alongU[2] * sign], false, jambAmbient);
  }
  const smooth = rise > 0 && pointed < .5;
  if (smooth) {
    const points = [], light = [], normals = [];
    for (let i = 0; i <= steps; i++) {
      const before = web[Math.max(0, i - 1)], after = web[Math.min(steps, i + 1)];
      const n = curveNormal(after[0] - before[0], after[1] - before[1], alongU);
      points.push(frame(...web[i], v0), frame(...web[i], v1));
      light.push(255, 219);
      normals.push(n, n);
    }
    mesh.face(points, [0, -1, 0], true, light, undefined, normals);
  }
  for (let i = 0; i < steps; i++) {
    const left = web[i], right = web[i + 1];
    if (!smooth) mesh.face([frame(...left, v0), frame(...right, v0), frame(...right, v1), frame(...left, v1)],
      [0, -1, 0], false, soffitAmbient);
    if (collide) {
      // Collision boxes follow each visible straight reveal segment. Narrow
      // vertical steps keep a low box from closing the top of the aperture.
      const count = Math.ceil(Math.abs(right[1] - left[1]) / .075) || 1;
      for (let j = 0; j < count; j++) {
        const a = j / count, b = (j + 1) / count;
        frameObstacle(mesh, frame, left[0] + (right[0] - left[0]) * a,
          left[1] + (right[1] - left[1]) * (right[1] > left[1] ? a : b), v0,
          left[0] + (right[0] - left[0]) * b, top, v1);
      }
    }
  }
  // One continuous projecting arch band. Segment joints share their vertices
  // instead of putting narrow grooves into the white surface.
  const band = mesh.detail && trim ? web.map((_, i) => [shoulder(i / steps, .014), shoulder(i / steps, rim)]) : null;
  if (band) for (const [v, normal, width] of frontOnly ? [[v0, front, .108]] : [[v0, front, .108], [v1, back, .04]]) {
    const offset = v === v0 ? v - width : v + width;
    mesh.face(band.flatMap(pair => pair.map(p => frame(...p, offset))), normal, true);
    for (let i = 0; i < steps; i++) for (const edge of [0, 1]) {
      const a = band[i][edge], b = band[i + 1][edge];
      mesh.face([frame(...a, v), frame(...b, v), frame(...b, offset), frame(...a, offset)],
        [0, edge ? 1 : -1, 0]);
    }
    for (const pair of [band[0], band.at(-1)]) {
      mesh.face([frame(...pair[0], v), frame(...pair[1], v), frame(...pair[1], offset), frame(...pair[0], offset)],
        [0, -1, 0]);
    }
  }
  if (!trim || window) return;
  const depth = v1 - v0;
  if (mesh.detail) {
    for (const u of [openLeft - .20, openRight + .20]) {
      frameBox(mesh, frame, u - .17, base, v0 - .12, u + .17, base + .22, v1 + .09);
      frameBox(mesh, frame, u - .112, base + .22, v0 - .055, u + .112, base + spring - .09, v1 + .055);
      belt(mesh, frame, u - .195, u + .195, base + spring - .115, depth, v0);
    }
  }
}

// [bay count, half-width, sill, spring, rise, pointedness].
const WINDOWS = [
  [2, .78, 1.13, 1.14, .63, 0], [3, .46, 1.13, 1.06, .94, .72],
  [2, .97, 1.17, 1.43, 0, 0], [2, .65, 1.13, 1.37, .68, .18],
];

export function windowWall(mesh, frame, a, b, y, top, v0, v1, style,
  { topCap = false, bottomCap = false, ends = 10 } = {}) {
  const [count, radius, sill, spring, rise, pointed] = WINDOWS[style] ?? WINDOWS[0];
  const low = y + sill, high = low + spring, depth = v1 - v0, bay = (b - a) / count;
  // The continuous stone sill is the guard. Above it only the real jambs and
  // crown collide, so the aperture is equally open to sight and physics.
  wallBox(mesh, frame, a, y, v0, b, low, v1, { bottom: bottomCap, ends });
  frameObstacle(mesh, frame, a, y, v0, b, low, v1);
  for (let i = 0; i < count; i++) {
    const start = a + i * bay, end = start + bay;
    const u = (start + end) / 2, l = u - radius, r = u + radius;
    archWall(mesh, frame, { a: start, b: end, center: u, base: low, top, spring, rise, radius, v0, v1,
      trim: false, pointed, window: true, topCap,
      ends: (i === 0 ? ends & 8 : 0) | (i === count - 1 ? ends & 2 : 0) });
    if (!rise && mesh.detail) frameBox(mesh, frame, l - .16, high, v0 - .105, r + .16, high + .15, v0 + .025,
      11 | TOP | BOTTOM);
    if (mesh.detail) belt(mesh, frame, l - .16, r + .16, low - .16, depth, v0);
    mesh.face([frame(l, low, v0), frame(r, low, v0), frame(r, low, v1), frame(l, low, v1)], [0, 1, 0]);
  }
}

export function barrel(mesh, frame, center, spring, radius, rise, v0, v1) {
  const n = mesh.detail ? 10 : 5;
  const shell = .048;
  const [ox, , oz] = frame(0, 0, v0), [ix, , iz] = frame(0, 0, v0 + 1);
  const front = [ox - ix, 0, oz - iz], rear = [-front[0], 0, -front[2]];
  const [ux, , uz] = frame(1, 0, v0), right = [ux - ox, 0, uz - oz];
  for (let i = 0; i < n; i++) {
    const a = i * Math.PI / n, b = (i + 1) * Math.PI / n;
    const [x0, y0, x1, y1] = [center - Math.cos(a) * radius, spring + Math.sin(a) * rise,
      center - Math.cos(b) * radius, spring + Math.sin(b) * rise];
    const normal = (t, sign) => curveNormal(radius * Math.sin(t), rise * Math.cos(t), right, sign);
    const under0 = normal(a, 1), under1 = normal(b, 1);
    const over0 = normal(a, -1), over1 = normal(b, -1);
    mesh.face([frame(x0, y0, v0), frame(x1, y1, v0), frame(x1, y1, v1), frame(x0, y0, v1)],
      [0, -1, 0], false, undefined, undefined, [under0, under1, under1, under0]);
    mesh.face([frame(x0, y0 + shell, v0), frame(x1, y1 + shell, v0),
      frame(x1, y1 + shell, v1), frame(x0, y0 + shell, v1)], [0, 1, 0], false, undefined, undefined, [over0, over1, over1, over0]);
    for (const [v, normal] of [[v0, front], [v1, rear]]) {
      mesh.face([frame(x0, y0, v), frame(x1, y1, v), frame(x1, y1 + shell, v), frame(x0, y0 + shell, v)], normal);
    }
    if (mesh.detail) {
      for (const v of [v0 + .14, (v0 + v1) * .5 - .11, v1 - .25]) {
        mesh.face([frame(x0, y0 - .085, v), frame(x1, y1 - .085, v), frame(x1, y1 - .085, v + .21), frame(x0, y0 - .085, v + .21)],
          [0, -1, 0], false, undefined, undefined, [under0, under1, under1, under0]);
        mesh.face([frame(x1, y1, v), frame(x1, y1 - .085, v), frame(x0, y0 - .085, v), frame(x0, y0, v)]);
        mesh.face([frame(x0, y0, v + .21), frame(x0, y0 - .085, v + .21), frame(x1, y1 - .085, v + .21), frame(x1, y1, v + .21)]);
      }
    }
  }
  for (const [u, sign] of [[center - radius, -1], [center + radius, 1]]) {
    mesh.face([frame(u, spring, v0), frame(u, spring + shell, v0),
      frame(u, spring + shell, v1), frame(u, spring, v1)], [sign * right[0], 0, sign * right[2]]);
  }
}

export function dome(mesh, x, y, z, radius, height, hero = false) {
  const n = mesh.detail ? (hero ? 24 : 16) : 8;
  const skirt = radius * .98;
  lathe(mesh, x, z, [[radius * 1.04,y],[radius * 1.04,y + .14],[skirt,y + .26],
    [skirt,y + .52],[radius * 1.03,y + .57],[radius * 1.04,y + .68]], n, { caps: 1 });
  const rings = mesh.detail ? 7 : 4;
  const profile = [];
  for (let i = 0; i <= rings; i++) {
    const angle = i * Math.PI * .5 / rings;
    profile.push([i === rings ? 0 : radius * Math.cos(angle) * (1 + .12 * Math.sin(angle)),
      y + .64 + height * Math.sin(angle)]);
  }
  lathe(mesh, x, z, profile, n, { smooth: true });
  pavilion(mesh, x, y + height + .58, z, hero ? .66 : .47, hero ? 1.22 : .73, true);
}

export function pavilion(mesh, x, y, z, half, height, lantern = false, posts = true) {
  const r = half * .82, h = height * .6;
  if (posts) {
    for (const [dx, dz] of [[-r,-r],[r,-r],[r,r],[-r,r]]) {
      if (lantern) mesh.box(x + dx - .063, y, z + dz - .063, x + dx + .063, y + h, z + dz + .063);
      else column(mesh, x + dx, z + dz, y, h, .23, true);
    }
  }
  const eave = posts ? y + h : y + .15;
  if (lantern) {
    mesh.box(x - half * .55, y + .04, z - half * .55, x + half * .55, eave - .025, z + half * .55);
  }
  moulding(mesh, x, z, half, half, [[-.09,eave - .10],[.10,eave - .03],[.14,eave + .08],[.03,eave + .14]],
    3);
  const roofRise = posts ? height - h : height;
  const topInset = -half * .78;
  moulding(mesh, x, z, half, half, [[.07,eave + .124],[topInset,eave + roofRise]], 2);
  if (mesh.detail && !lantern) {
    for (const [dx, dz] of [[-1,-1],[1,-1],[1,1],[-1,1]]) {
      const a = [x + dx * (half + .09), eave + .129, z + dz * (half + .09)];
      const b = [x + dx * half * .22, eave + roofRise + .034, z + dz * half * .22];
      mesh.face([a, [a[0] - dx * .065,a[1] - .005,a[2]], [b[0] - dx * .05,b[1],b[2]], b],
        [0, 1, 0]);
      mesh.face([a, b, [b[0],b[1],b[2] - dz * .05], [a[0],a[1] - .005,a[2] - dz * .065]],
        [0, 1, 0]);
    }
  }
  const peak = eave + roofRise;
  lathe(mesh, x, z, [[.12,peak],[.14,peak + .12],[.065,peak + .28],[0,peak + .39]], 6);
}
