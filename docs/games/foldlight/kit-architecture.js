import { BOTTOM, TOP, SIDE_FACES, bounds, extrude, lathe, moulding } from './kit-mesh.js';

export const STONE = 0, PAVING = 1, COPPER = 2, GLASS = 3, LEAF = 4, WATER = 5, WOOD = 6, GLOW = 7, SOIL = 8;
const PALETTES = [
  [[226,219,206],[186,180,167],[85,122,110],[40,58,65],[86,111,66],[46,123,136],[88,62,47],[244,177,89],[105,85,66]],
  [[210,215,215],[163,176,178],[81,121,117],[41,67,75],[66,108,76],[43,117,131],[78,64,57],[239,176,103],[95,81,69]],
  [[225,210,194],[182,166,149],[146,104,75],[47,60,67],[89,111,68],[51,125,133],[94,64,46],[247,170,84],[107,84,66]],
  [[234,229,217],[191,185,173],[79,112,110],[41,58,74],[74,105,73],[53,132,142],[86,64,54],[246,183,101],[101,82,66]],
];
export const shade = (color, k) => color.map(c => Math.min(255, Math.round(c * k)));
export const paletteOf = (style, variation) => (PALETTES[style] ?? PALETTES[0]).map((color, i) =>
  shade(color, i < 2 ? .955 + .09 * variation : .97 + .06 * variation));

export function frameBox(mesh, frame, u0, y0, v0, u1, y1, v1, surface, color, mask) {
  if (mask === undefined) {
    mesh.box(...bounds(frame(u0, y0, v0), frame(u1, y1, v1)), surface, color);
    return;
  }
  // The caller's side bits follow the local frame: front, right, back, left.
  const p = frame(0, 0, 0), q = frame(0, 0, 1);
  const d = q[0] < p[0] ? 1 : q[0] > p[0] ? 3 : q[2] < p[2] ? 2 : 0;
  const local = mask & SIDE_FACES;
  const sides = ((local << d) | (local >> (4 - d))) & SIDE_FACES;
  mesh.box(...bounds(frame(u0, y0, v0), frame(u1, y1, v1)), surface, color, sides | (mask & (TOP | BOTTOM)));
}

export function wallBox(mesh, frame, u0, y0, v0, u1, y1, v1, surface, color, { top = false, bottom = false, ends = 10 } = {}) {
  frameBox(mesh, frame, u0, y0, v0, u1, y1, v1, surface, color, 5 | ends | (top ? TOP : 0) | (bottom ? BOTTOM : 0));
}
export function frameObstacle(mesh, frame, u0, y0, v0, u1, y1, v1) {
  if (mesh.collision) mesh.obstruction(...bounds(frame(u0, y0, v0), frame(u1, y1, v1)));
}

export function lintelWall(mesh, frame, { a, b, center, base, top, spring, radius, v0, v1, colors, trim, topCap = true }) {
  const left = center - radius, right = center + radius, head = base + spring;
  const stone = colors[STONE];
  for (const [u0, y0, u1, ends] of [[a, base, left, 10], [right, base, b, 10], [left, head, right, 0]]) {
    wallBox(mesh, frame, u0, y0, v0, u1, top, v1, STONE, stone, { top: topCap, bottom: y0 === head, ends });
    frameObstacle(mesh, frame, u0, y0, v0, u1, top, v1);
  }
  if (!trim) return;
  belt(mesh, frame, left - .24, right + .24, head + .028, v1 - v0, v0, shade(stone, 1.08));
  if (mesh.detail) for (const u of [left - .16, right + .16]) pilaster(mesh, frame, u, base, head, v0, .13, stone);
}

const archPoint = (center, base, spring, rise, radius, t, pointed = 0, rim = 0) => {
  const arch = Math.sin(t * Math.PI) * (1 - pointed) + (1 - Math.abs(2 * t - 1)) * pointed;
  return [center - Math.cos(t * Math.PI) * (radius + rim), base + spring + arch * (rise + rim * .77)];
};

export function pilaster(mesh, frame, u, base, top, v, width, stone) {
  for (const [y, scale, h, lip] of [[base, 1.49, .19, .16], [base + .19, 1, top - base - .48, .098], [top - .29, 1.48, .29, .17]]) {
    frameBox(mesh, frame, u - width * scale, y, v - lip, u + width * scale, y + h, v + .025,
      STONE, shade(stone, scale === 1 ? 1.03 : 1.07));
  }
}

// A single course with a square shadow joint and a slanted weather edge on each face.
export function belt(mesh, frame, u0, u1, y, depth, v, color) {
  const full = [[-.025, -.02], [-.035, -.09], [0, -.15], [.10, -.15], [.15, -.065], [.15, depth + .055], [.10, depth + .10], [.035, depth + .10], [-.02, depth + .045]];
  const a = mesh.detail ? full : [full[2], full[3], full[5], full[7]];
  for (let i = 0; i < a.length - 1; i++) {
    const [ha, va] = a[i], [hb, vb] = a[i + 1];
    mesh.face([frame(u1, y + ha, v + va), frame(u0, y + ha, v + va),
      frame(u0, y + hb, v + vb), frame(u1, y + hb, v + vb)], STONE, color);
  }
}

export function column(mesh, x, z, y, h, r, color, collision = false) {
  const plinth = r * 1.42;
  mesh.box(x - plinth, y, z - plinth, x + plinth, y + .13, z + plinth, STONE, shade(color, .85));
  if (mesh.detail) {
    lathe(mesh, x, z, [[r * 1.27,y + .13],[r * .99,y + .26],[r * .84,y + h - .40],
      [r * 1.05,y + h - .22],[r * 1.29,y + h - .15]], 8, STONE, color);
  } else {
    lathe(mesh, x, z, [[r,y + .12],[r * .84,y + h - .18]], 4, STONE, color);
  }
  mesh.box(x - plinth, y + h - .15, z - plinth, x + plinth, y + h, z + plinth, STONE, shade(color, 1.06));
  if (collision) mesh.obstruction(x - plinth, y, z - plinth, x + plinth, y + h, z + plinth);
}

// The arch's backing owns the actual opening. Cut stone follows the exact intrados, with
// shallow radial joints in the extra facade layer so seams never turn into collision holes.
export function archWall(mesh, frame, options) {
  const { a, b, center, base, top, spring, rise, radius, v0, v1, colors, collide = true,
    trim = true, frontOnly = false, window = false, pointed = 0, topCap = true } = options;
  const stone = colors[STONE], reveal = shade(stone, .81);
  // Both meshes use the same opening, including across a mixed-LOD boundary.
  const steps = window ? 4 : 6;
  const rim = window ? .133 : .27;
  const openLeft = center - radius, openRight = center + radius;
  const shoulder = (t, extra = 0) => archPoint(center, base, spring, rise, radius, t, pointed, extra);
  if (window) {
    // At a window the continuous sill, adjacent bays and ceiling cover the
    // pier ends. Keep the two faces and the aperture reveals, not hidden caps.
    const along0 = frame(0, 0, 0), along1 = frame(1, 0, 0);
    const uAxis = [along1[0] - along0[0], 0, along1[2] - along0[2]];
    for (const [u0, u1] of [[a, openLeft], [openRight, b]]) {
      for (const [v, normal] of [[v0, [uAxis[2], 0, -uAxis[0]]], [v1, [-uAxis[2], 0, uAxis[0]]]]) {
        mesh.face([frame(u0, base, v), frame(u1, base, v), frame(u1, top, v), frame(u0, top, v)], STONE, stone, normal);
      }
    }
  } else {
    wallBox(mesh, frame, a, base, v0, openLeft, top, v1, STONE, stone, { top: topCap, ends: 8 });
    wallBox(mesh, frame, openRight, base, v0, b, top, v1, STONE, stone, { top: topCap, ends: 2 });
  }
  if (collide) {
    frameObstacle(mesh, frame, a, base, v0, openLeft, top, v1);
    frameObstacle(mesh, frame, openRight, base, v0, b, top, v1);
  }
  const web = Array.from({ length: steps + 1 }, (_, i) => shoulder(i / steps));
  const [outside, , cross] = frame(0, 0, -1), [inside, , along] = frame(0, 0, 0);
  const front = [outside - inside, 0, cross - along];
  const back = [-front[0], 0, -front[2]];
  for (const [v, normal] of [[v0, front], [v1, back]]) {
    mesh.face(web.flatMap(([u, y]) => [frame(u, y, v), frame(u, top, v)]), STONE, stone, normal, true);
  }
  const springY = Math.min(web[0][1], web.at(-1)[1]);
  const p = frame(0, 0, 0), q = frame(1, 0, 0);
  const alongU = [q[0] - p[0], 0, q[2] - p[2]];
  for (const [edge, sign] of [[openLeft, 1], [openRight, -1]]) {
    mesh.face([frame(edge, base, v0), frame(edge, base, v1), frame(edge, springY, v1), frame(edge, springY, v0)],
      STONE, reveal, [alongU[0] * sign, 0, alongU[2] * sign]);
  }
  for (let i = 0; i < steps; i++) {
    const t = i / steps, u = (i + 1) / steps;
    const left = web[i], right = web[i + 1];
    mesh.face([frame(...left, v0), frame(...right, v0), frame(...right, v1), frame(...left, v1)], STONE, reveal, [0, -1, 0]);
    if (collide) frameObstacle(mesh, frame, left[0], Math.min(left[1], right[1]), v0, right[0], top, v1);
    if (!trim || !mesh.detail) continue;
    const gap = window ? .0033 : .0019;
    const l = i === 0 ? t : t + gap, r = i === steps - 1 ? u : u - gap;
    const band = [shoulder(l, .009), shoulder(r, .009), shoulder(r, rim), shoulder(l, rim)];
    const tint = shade(stone, 1.035 + ((i * 3) % 5) * .014);
    extrude(mesh, frame, band, v0 - (window ? .062 : .108), v0 + .012, STONE, tint, 1);
    if (!frontOnly) extrude(mesh, frame, band, v1 - .012, v1 + .04, STONE, shade(tint, .93), 2, 10);
  }
  if (!trim || window) return;
  const depth = v1 - v0;
  if (mesh.detail) {
    for (const u of [openLeft - .13, openRight + .13]) {
      frameBox(mesh, frame, u - .17, base, v0 - .12, u + .17, base + .22, v1 + .09, STONE, shade(stone, .92));
      frameBox(mesh, frame, u - .112, base + .22, v0 - .055, u + .112, base + spring - .09, v1 + .055, STONE, shade(stone, 1.065));
      belt(mesh, frame, u - .195, u + .195, base + spring - .115, depth, v0, shade(stone, 1.07));
    }
  }
}

// [bay count, half-width, sill, spring, rise, pointedness]. Both LODs keep these apertures.
const WINDOWS = [
  [2, .78, 1.03, 1.14, .63, 0], [3, .46, .97, 1.06, .94, .72],
  [2, .97, 1.13, 1.52, 0, 0], [2, .65, .93, 1.37, .68, .18],
];

export function windowWall(mesh, frame, a, b, y, top, v0, v1, style, colors, variation, open = false) {
  const stone = colors[STONE];
  const [count, radius, sill, spring, rise, pointed] = WINDOWS[style] ?? WINDOWS[0];
  const low = y + sill, high = low + spring, depth = v1 - v0, bay = (b - a) / count;
  wallBox(mesh, frame, a, y, v0, b, low, v1, STONE, shade(stone, .978));
  for (let i = 0; i < count; i++) {
    const start = a + i * bay, end = start + bay;
    const u = (start + end) / 2, l = u - radius, r = u + radius;
    const recessed = v0 + depth * .78;
    if (rise) {
      archWall(mesh, frame, { a: start, b: end, center: u, base: low, top, spring, rise, radius, v0, v1,
        colors, collide: false, trim: style !== 1, pointed, window: true, frontOnly: true });
    } else {
      wallBox(mesh, frame, start, low, v0, l, top, v1, STONE, stone, { ends: 2 | (i === 0 ? 8 : 0) });
      wallBox(mesh, frame, r, low, v0, end, top, v1, STONE, stone, { ends: 8 | (i === count - 1 ? 2 : 0) });
      wallBox(mesh, frame, l, high, v0, r, top, v1, STONE, stone, { bottom: true, ends: 0 });
      frameBox(mesh, frame, l - .16, high, v0 - .105, r + .16, high + .15, v0 + .025, STONE, shade(stone, 1.06));
    }
    const isOpen = open || (variation + i * .37) % 1 < .23;
    if (!isOpen) {
      const profile = [[l, low], [r, low]];
      if (rise) {
        const n = 4;
        for (let j = n; j >= 0; j--) profile.push(archPoint(u, low, spring, rise, radius, j / n, pointed));
      } else profile.push([r, high], [l, high]);
      // Glazing can never be reached. Two inset faces are enough; the reveals hide the edge.
      extrude(mesh, frame, profile, recessed - .01, recessed + .012, GLASS, colors[GLASS], 3, 511);
    }
    if (mesh.detail) belt(mesh, frame, l - .16, r + .16, low - .14, depth, v0, shade(stone, 1.09));
    mesh.face([frame(l, low, v0), frame(r, low, v0), frame(r, low, v1), frame(l, low, v1)],
      STONE, shade(stone, .978), [0, 1, 0]);
    if (mesh.detail && style !== 1 && !isOpen) {
      const frameTint = shade(colors[WOOD], .75);
      frameBox(mesh, frame, u - .032, low, recessed - .071, u + .032, high + rise,
        recessed + .066, WOOD, frameTint);
      frameBox(mesh, frame, l, high - .09, recessed - .055, r, high - .05, recessed + .05, WOOD, frameTint);
    }
  }
  // Sills and glazing are impassable; openings provide sightlines, not new routes.
  frameObstacle(mesh, frame, a, y, v0, b, top, v1);
}

export function barrel(mesh, frame, center, spring, radius, rise, v0, v1, colors) {
  const n = mesh.detail ? 10 : 5;
  const stone = colors[STONE];
  for (let i = 0; i < n; i++) {
    const a = i * Math.PI / n, b = (i + 1) * Math.PI / n;
    const [x0, y0, x1, y1] = [center - Math.cos(a) * radius, spring + Math.sin(a) * rise,
      center - Math.cos(b) * radius, spring + Math.sin(b) * rise];
    mesh.face([frame(x0, y0, v0), frame(x1, y1, v0), frame(x1, y1, v1), frame(x0, y0, v1)],
      STONE, shade(stone, .65 + .10 * Math.sin(a) + (i % 2) * .025));
    if (mesh.detail) {
      for (const v of [v0 + .14, (v0 + v1) * .5 - .11, v1 - .25]) {
        mesh.face([frame(x0, y0 - .085, v), frame(x1, y1 - .085, v), frame(x1, y1 - .085, v + .21), frame(x0, y0 - .085, v + .21)],
          STONE, shade(stone, .82));
        mesh.face([frame(x1, y1, v), frame(x1, y1 - .085, v), frame(x0, y0 - .085, v), frame(x0, y0, v)],
          STONE, shade(stone, .74));
        mesh.face([frame(x0, y0, v + .21), frame(x0, y0 - .085, v + .21), frame(x1, y1 - .085, v + .21), frame(x1, y1, v + .21)],
          STONE, shade(stone, .74));
      }
    }
  }
}

export function dome(mesh, x, y, z, radius, height, colors, hero = false) {
  const stone = colors[STONE], copper = colors[COPPER];
  const n = mesh.detail ? (hero ? 24 : 16) : 8;
  const skirt = radius * .98;
  lathe(mesh, x, z, [[radius * 1.04,y],[radius * 1.04,y + .14],[skirt,y + .26],
    [skirt,y + .52],[radius * 1.03,y + .57],[radius * 1.04,y + .68]], n, STONE, shade(stone, 1.03), { caps: 1 });
  const rings = mesh.detail ? 7 : 4;
  const profile = [];
  for (let i = 0; i <= rings; i++) {
    const angle = i * Math.PI * .5 / rings;
    profile.push([i === rings ? 0 : radius * Math.cos(angle) * (1 + .12 * Math.sin(angle)),
      y + .64 + height * Math.sin(angle)]);
  }
  lathe(mesh, x, z, profile, n, COPPER, copper, {
    sideColor: (i, j) => shade(copper, .91 + ((i * 7 + j * 5) % 7) * .022 + (hero && i % 3 === 0 ? .10 : 0)),
  });
  pavilion(mesh, x, y + height + .58, z, hero ? .66 : .47, hero ? 1.22 : .73, colors, true);
}

export function pavilion(mesh, x, y, z, half, height, colors, lantern = false, posts = true) {
  const stone = colors[STONE];
  const r = half * .82, h = height * .6;
  if (posts) {
    for (const [dx, dz] of [[-r,-r],[r,-r],[r,r],[-r,r]]) {
      if (lantern) mesh.box(x + dx - .063, y, z + dz - .063, x + dx + .063, y + h, z + dz + .063, STONE, stone);
      else column(mesh, x + dx, z + dz, y, h, .23, shade(stone, 1.04), true);
    }
  }
  const eave = posts ? y + h : y + .15;
  if (lantern) {
    mesh.box(x - half * .55, y + .04, z - half * .55, x + half * .55, eave - .025, z + half * .55, GLOW, colors[GLOW]);
  }
  moulding(mesh, x, z, half, half, [[-.09,eave - .10],[.10,eave - .03],[.14,eave + .08],[.03,eave + .14]],
    STONE, shade(stone, 1.055), 3);
  const roofRise = posts ? height - h : height;
  const topInset = -half * .78;
  moulding(mesh, x, z, half, half, [[.07,eave + .124],[topInset,eave + roofRise]], COPPER, colors[COPPER], 2);
  if (mesh.detail && !lantern) {
    for (const [dx, dz] of [[-1,-1],[1,-1],[1,1],[-1,1]]) {
      const a = [x + dx * (half + .09), eave + .129, z + dz * (half + .09)];
      const b = [x + dx * half * .22, eave + roofRise + .034, z + dz * half * .22];
      mesh.face([a, [a[0] - dx * .065,a[1] - .005,a[2]], [b[0] - dx * .05,b[1],b[2]], b],
        COPPER, shade(colors[COPPER], 1.23), [0, 1, 0]);
      mesh.face([a, b, [b[0],b[1],b[2] - dz * .05], [a[0],a[1] - .005,a[2] - dz * .065]],
        COPPER, shade(colors[COPPER], 1.23), [0, 1, 0]);
    }
  }
  const peak = eave + roofRise;
  lathe(mesh, x, z, [[.12,peak],[.14,peak + .12],[.065,peak + .28],[0,peak + .39]], 6, COPPER, shade(colors[COPPER], 1.28));
}
