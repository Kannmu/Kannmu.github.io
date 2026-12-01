import { DIRECTIONS, LEVEL, TILE } from '../foldlight/grid.js';
import { MeshWriter, TOP, BOTTOM, stairSolid } from '../foldlight/kit-mesh.js';
import { DECK_BY_NAME, KEEP_BY_NAME } from './palace-catalog.js';

// The palette index travels with the packed mesh; window mullions and grain are
// shaded in world units so near and distant versions share the same facade.
export const S = { beam: 0, board: 1, lacquer: 2, roof: 3, paper: 4, dimPaper: 5, flame: 6, brass: 7,
  stone: 8, tatami: 9, lattice: 10 };
const SIDE_FACES = 15;
const UP = [0, 1, 0];
const opposite = d => (d + 2) & 3;
const OPEN = (cell, d) => (cell.ports & (1 << d)) !== 0;
const GAP = 1.52;

export class PalaceMesh extends MeshWriter {
  constructor(detail, size) {
    super(detail, detail, size, true);
    this.materials = new Uint8Array(this.positions.length / 3);
    this.fixtures = [];
  }
  tag(start, material, shade) {
    if (this.materials.length < this.vertices) {
      const previous = this.materials;
      this.materials = new Uint8Array(this.positions.length / 3);
      this.materials.set(previous);
    }
    this.materials.fill(material * 8 + shade, start, this.vertices);
  }
  block(x0, y0, z0, x1, y1, z1, material, shade = 4, mask = 63) {
    const first = this.vertices;
    super.box(x0, y0, z0, x1, y1, z1, mask);
    this.tag(first, material, shade);
  }
  quad(points, material, shade, outward, triangles) {
    const first = this.vertices;
    super.face(points, outward, false, this.ambientBase, triangles);
    this.tag(first, material, shade);
  }
}

const frame = (cx, cz, hx, hz, d) => {
  if (d === 0) return (u, y, v) => [cx + u, y, cz - hz + v];
  if (d === 1) return (u, y, v) => [cx + hx - v, y, cz + u];
  if (d === 2) return (u, y, v) => [cx - u, y, cz + hz - v];
  return (u, y, v) => [cx - hx + v, y, cz - u];
};

function area(a, b) {
  return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.min(a[2], b[2]),
    Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.max(a[2], b[2])];
}

function beam(mesh, view, u0, y0, v0, u1, y1, v1, surface, shade, solid = false, mask = 63) {
  const box = area(view(u0, y0, v0), view(u1, y1, v1));
  mesh.block(...box, surface, shade, mask);
  if (solid) mesh.obstruction(...box);
}

function plank(mesh, x0, z0, x1, z1, y, shade, depth = .24) {
  mesh.block(x0, y - depth, z0, x1, y, z1, S.beam, shade, 63 ^ TOP);
  mesh.block(x0, y - depth, z0, x1, y, z1, S.board, shade, TOP);
  mesh.obstruction(x0, y - depth, z0, x1, y, z1);
  mesh.floor(x0, z0, x1, z1, y);
}

function lantern(mesh, x, y, z, size = 1, shade = 5, hanging = false) {
  const r = .15 * size, h = .46 * size;
  mesh.lamps.push(x, y + h * .53, z, size);
  if (!mesh.detail) return;
  mesh.block(x - r, y, z - r, x + r, y + h, z + r, S.flame, shade, SIDE_FACES);
  for (const [yy, cap] of [[y - .045 * size, BOTTOM], [y + h, TOP]]) {
    mesh.block(x - r * 1.27, yy, z - r * 1.27, x + r * 1.27, yy + .056 * size, z + r * 1.27, S.beam, 5, SIDE_FACES | cap);
  }
  if (size >= 1) {
    const w = .022 * size;
    for (const i of [-1, 1]) for (const j of [-1, 1]) {
      const cx = x + i * r, cz = z + j * r;
      const outerSides = (i < 0 ? 8 : 2) | (j < 0 ? 1 : 4);
      mesh.block(cx - w, y, cz - w, cx + w, y + h, cz + w, S.beam, 5, outerSides);
    }
  }
  const rod = hanging ? y + h : y - .20 * size;
  mesh.block(x - .03, rod, z - .03, x + .03, rod + .22 * size, z + .03, S.brass, 4, SIDE_FACES);
}

function rails(mesh, view, a, b, y, shade) {
  if (b - a < .22) return;
  const r = .055, h = .96, v = .08;
  beam(mesh, view, a, y + h, v - r, b, y + h + .103, v + r, S.lacquer, shade);
  if (mesh.detail) {
    beam(mesh, view, a, y + .389, v - .038, b, y + .468, v + .038, S.beam, shade);
    mesh.obstruction(...area(view(a, y, v - r), view(b, y + h + .1, v + r)));
  }
  const length = b - a;
  if (!mesh.detail && length < 2.8) {
    const u = (a + b) * .5;
    beam(mesh, view, u - .071, y, v - .070, u + .071, y + h, v + .070, S.lacquer, shade, false, SIDE_FACES);
  } else {
    const steps = mesh.detail ? Math.ceil(length / 1.65) : 1;
    for (let i = 0; i <= steps; i++) {
      const u = a + .055 + (length - .11) * i / steps;
      const w = i === 0 || i === steps ? .071 : .041;
      beam(mesh, view, u - w, y, v - w, u + w, y + h + .09, v + w, S.lacquer, shade);
    }
  }
}

function screens(mesh, view, a, b, y, h, shade, lit) {
  const d = .19;
  if (b - a < .16) return;
  beam(mesh, view, a, y, 0, b, y + .27, d, S.lacquer, shade);
  beam(mesh, view, a, y + h - .18, 0, b, y + h, d, S.beam, shade);
  // Use two faces for the paper; screen shadows, mullions and fibers are shader details.
  const material = lit ? S.paper : S.dimPaper;
  for (const [v, flip] of mesh.detail ? [[.06, false], [.12, true]] : [[.12, true]]) {
    const face = [view(a, y + .24, v), view(b, y + .24, v), view(b, y + h - .14, v), view(a, y + h - .14, v)];
    mesh.quad(flip ? face.reverse() : face, material, shade);
  }
  if (mesh.detail) {
    const bays = Math.ceil((b - a) / 2.1);
    for (let i = 1; i < bays; i++) {
      const u = a + (b - a) * i / bays;
      beam(mesh, view, u - .034, y, -.015, u + .048, y + h, .215, S.beam, shade);
    }
  }
  mesh.obstruction(...area(view(a, y, .01), view(b, y + h, d)));
}

function roof(mesh, cx, cz, hx, hz, y, height, shade, { turn = false, hip = .47 } = {}) {
  const slope = [
    [hx + .37, hz + .37, y, .15],
    [hx + .08, hz + .08, y + .14, .09],
    [hx * .63, hz * .66, y + height * .32, .025],
    [hx * hip, .10, y + height, .07],
  ];
  // Reflect the long ridge into the port axis without changing its LOD silhouette.
  const point = turn ? (u, h, v) => [cx - v, h, cz + u] : (u, h, v) => [cx + u, h, cz + v];
  const rims = (mesh.detail ? slope : [slope[0], slope[1], slope[3]]).map(([a, b, h, curl]) => [
    point(-a, h + curl, -b), point(0, h, -b), point(a, h + curl, -b),
    point(a, h, 0), point(a, h + curl, b), point(0, h, b),
    point(-a, h + curl, b), point(-a, h, 0),
  ]);
  for (let j = 0; j < rims.length - 1; j++) for (let i = 0; i < 8; i++) {
    const a = rims[j][i], b = rims[j][(i + 1) % 8], c = rims[j + 1][(i + 1) % 8], d = rims[j + 1][i];
    const material = j ? S.roof : S.lacquer;
    mesh.quad([a, b, c], material, shade, [0, 1, 0]);
    mesh.quad([a, c, d], material, shade, [0, 1, 0]);
    if (j === 0) mesh.quad([a, b, [b[0], b[1] - .14, b[2]], [a[0], a[1] - .14, a[2]]], material, shade);
  }
  const ridge = hx * (hip + .025), xR = turn ? .124 : ridge, zR = turn ? ridge : .124;
  mesh.block(cx - xR, y + height - .018, cz - zR, cx + xR, y + height + .20, cz + zR, S.roof, 5);
  const x = turn ? hz : hx, z = turn ? hx : hz;
  mesh.block(cx - x, y - .18, cz - z, cx + x, y, cz + z, S.beam, shade, BOTTOM);
  mesh.obstruction(cx - x, y - .18, cz - z, cx + x, y, cz + z);
}

function pavilion(mesh, cx, cz, hx, hz, y, shade, module, lighting) {
  const { height, pitch, hip, turn, open } = module;
  for (let d = 0; d < 4; d++) {
    const v = frame(cx, cz, hx, hz, d), l = d & 1 ? hz : hx;
    beam(mesh, v, -l, y + height - .25, -.07, l, y + height, .22, S.lacquer, shade);
    const u = -l + .12;
    beam(mesh, v, u - .089, y, -.06, u + .089, y + height, .26, S.lacquer, shade, true);
    if (mesh.detail) beam(mesh, v, u - .16, y + height - .42, -.14, u + .16, y + height - .23, .36, S.beam, shade);
    const lit = lighting.paper === 'bright' || lighting.paper === 'warm' && d < 2;
    if (!open) screens(mesh, v, -l + .13, l - .13, y, height, shade, lit);
    else beam(mesh, v, -l + .13, y + .42, .07, l - .13, y + .51, .19, S.lattice, shade);
    if (lighting.exits & (1 << d)) {
      const [x, h, z] = v(l - .42, y + height - .66, -.36);
      lantern(mesh, x, h, z, .85, shade, true);
    }
  }
  roof(mesh, cx, cz, turn ? hz : hx, turn ? hx : hz, y + height, pitch, shade, { hip, turn });
}

function fixture(mesh, x, y, z, kind, dir) {
  if (!mesh.detail) return;
  mesh.fixtures.push(x, y, z, kind, dir);
  if (kind === 0) mesh.obstruction(x - .23, y, z - .23, x + .23, y + .72, z + .23);
}

function passageAxis(ports) {
  if ((ports & 5) === 5) return 0;
  if ((ports & 10) === 10) return 1;
  return (ports & 5) ? 0 : 1;
}

function paperOn(cell, d) {
  const paper = cell.lighting?.paper;
  return paper === 'bright' || paper === 'warm' && (d === passageAxis(cell.ports) || OPEN(cell, d));
}

function house(mesh, cx, cz, y, module, cell, shade) {
  const axis = passageAxis(cell.ports), { roof: profile, frame: style } = module;
  const arcade = style === 'arcade', gate = style === 'gate', eave = style === 'engawa';
  const edge = module.half - .27, h = gate ? 3.06 : arcade ? 2.96 : 2.79;
  for (let d = 0; d < 4; d++) {
    const v = frame(cx, cz, edge, edge, d);
    const open = OPEN(cell, d), lit = paperOn(cell, d);
    beam(mesh, v, -edge, y + h - .24, -.30, edge, y + h, .22, S.lacquer, shade, true);
    // One corner post per wall, not overlapping pairs at the four joins.
    beam(mesh, v, -edge, y, -.04, -edge + .23, y + h - .24, .27, S.lacquer, shade, true);
    if (open || eave) {
      for (const sign of [-1, 1]) {
        const u = sign * (GAP + .09);
        beam(mesh, v, u - .086, y, -.045, u + .086, y + h - .24, .24, S.lacquer, shade, true);
        if (mesh.detail) beam(mesh, v, u - .21, y + h - .53, -.13, u + .21, y + h - .24, .33, S.beam, shade);
      }
      if (!eave) {
        screens(mesh, v, -edge + .20, -GAP - .17, y, h - .23, shade, lit);
        screens(mesh, v, GAP + .17, edge - .05, y, h - .23, shade, lit);
      }
    } else screens(mesh, v, -edge + .20, edge - .045, y, h - .23, shade, lit);
  }
  if (arcade) {
    // An offset spine separates the two full-height lanes, with crossovers at both ends.
    const v = frame(cx, cz, 0, 0, axis);
    beam(mesh, v, .29, y, -1.42, .57, y + h - .16, 1.42, S.lattice, shade, true);
    if (mesh.detail) for (const u of [-.54, 1.00]) {
      beam(mesh, v, u - .044, y + h - .37, -edge, u + .044, y + h - .16, edge, S.lacquer, shade);
    }
  }
  const pitch = profile === 'lean' ? .48 : profile === 'long' ? .62 : profile === 'pyramid' ? .85 : .68;
  const hip = profile === 'pyramid' ? .31 : profile === 'long' ? .72 : .54;
  roof(mesh, cx, cz, edge + (arcade ? .19 : 0), edge, y + h, pitch, shade, { turn: axis === 0, hip });
  if (profile === 'twin') {
    const v = frame(cx, cz, 0, 0, axis);
    beam(mesh, v, -1.30, y + h + .27, -.55, 1.30, y + h + .70, .55, S.lattice, shade);
    roof(mesh, cx, cz, 1.44, .68, y + h + .70, .59, shade, { turn: axis === 1, hip: .74 });
  }
}

function dropEdge(mesh, view, half, y, shade, module) {
  const { span } = module;
  const reach = TILE / 2 - half + .66;
  const [x0, , z0, x1, , z1] = area(view(-span, y, -reach), view(span, y, 0));
  plank(mesh, x0, z0, x1, z1, y, shade, .30);
  rails(mesh, view, -half, -span, y, shade);
  rails(mesh, view, span, half, y, shade);
  beam(mesh, view, -span, y - .20, -reach - .024, span, y - .034, -reach + .021, S.brass, 7);
  // Inlaid arrows face the actual unguarded lip, visible from the court and from above.
  for (const v of [-reach + .29, -reach + .89]) for (const sign of [-1, 1]) {
    mesh.quad([view(0, y + .012, v), view(sign * .64, y + .012, v + .43),
      view(sign * .64, y + .012, v + .66), view(0, y + .012, v + .22)], S.flame, 7, UP);
  }
  for (const sign of [-1, 1]) {
    const rail = (u, h, v) => view(sign * (span - v), h, -u);
    rails(mesh, rail, 0, reach, y, shade);
  }
  if (module.portal) {
    for (const u of [-span - .12, span + .12]) {
      beam(mesh, view, u - .10, y, .06, u + .10, y + 3.16, .26, S.lacquer, shade, true);
      beam(mesh, view, u - .18, y, .02, u + .18, y + .24, .33, S.stone, shade, true);
    }
    beam(mesh, view, -span - .40, y + 2.98, -.02, span + .40, y + 3.18, .32, S.lacquer, shade, true);
    if (module.lintel) {
      beam(mesh, view, -span - .22, y + 2.57, .02, span + .22, y + 2.74, .26, S.lacquer, shade, true);
      beam(mesh, view, -.15, y + 2.73, -.03, .15, y + 3.02, .29, S.brass, shade);
    }
    beam(mesh, view, -span - .58, y + 3.18, -.07, span + .58, y + 3.29, .40, S.roof, shade);
  }
}

function dressDeck(mesh, cx, cz, y, module, cell, shade) {
  const { type, dir } = cell.fixture, { half, roof: profile } = module;
  if (type === 'none') return;
  if (type === 'lantern' || type === 'pair' || type === 'eaves' || type === 'bell') {
    const faces = type === 'pair' || type === 'eaves' ? [dir, opposite(dir)] : [dir];
    for (const d of faces) {
      const launch = cell.drop?.dir === d;
      const covered = profile !== 'none', hanging = covered || type === 'bell';
      const open = OPEN(cell, d), v = frame(cx, cz, half, half, d);
      const u = launch ? module.span - .08 : open ? GAP - .09 : Math.min(half - .28, 1.87);
      const inset = launch && !hanging ? half - TILE / 2 - .46 : hanging ? .07 : open ? -.51 : .08;
      const soffit = module.frame === 'gate' ? 2.82 : module.frame === 'arcade' ? 2.72 : 2.55;
      const dy = type === 'bell' ? (launch ? 2.99 : soffit) : covered ? soffit - .64 : 1.065;
      const [x, yy, z] = v(u, y + dy, inset);
      if (type === 'bell') fixture(mesh, x, yy, z, 1, d);
      else lantern(mesh, x, yy, z, hanging ? .98 : 1.13, shade, hanging);
    }
    return;
  }
  if (!mesh.detail && type !== 'standard') return;
  const reach = Math.min(half - .49, 2.29), v = frame(cx, cz, 0, 0, dir);
  const [x, yy, z] = v(reach, y, reach);
  if (type === 'brazier') fixture(mesh, x, yy, z, 0, dir);
  else if (type === 'tatami') {
    beam(mesh, v, reach - .47, y, reach - .42, reach + .47, y + .009, reach + .42, S.tatami, shade, false, TOP);
    beam(mesh, v, reach - .47, y, reach - .43, reach + .47, y + .013, reach - .39, S.lacquer, shade, false, TOP);
  } else if (type === 'store') {
    beam(mesh, v, reach - .23, y, reach - .24, reach + .23, y + .44, reach + .24, S.beam, shade, true);
    beam(mesh, v, reach - .25, y + .40, reach - .26, reach + .25, y + .47, reach + .26, S.lacquer, shade);
    beam(mesh, v, reach - .05, y + .30, reach - .256, reach + .05, y + .35, reach - .241, S.brass, shade);
  } else if (type === 'standard') {
    beam(mesh, v, reach - .09, y, reach - .09, reach + .09, y + 1.06, reach + .09, S.lacquer, shade, true);
    beam(mesh, v, reach - .16, y, reach - .16, reach + .16, y + .17, reach + .16, S.stone, shade);
    lantern(mesh, x, yy + 1.07, z, 1.24, shade);
  }
}

function walkDeck(mesh, cx, cz, y, cell, shade, module) {
  const { half, frame: style } = module;
  const covered = module.roof !== 'none', guarded = !covered || style === 'engawa';
  const openSpan = style === 'unrailed', truss = style === 'truss';
  const depth = cell.role === 'catch' ? .38 : .24;
  plank(mesh, cx - half, cz - half, cx + half, cz + half, y, shade, depth);
  for (let d = 0; d < 4; d++) {
    const v = frame(cx, cz, half, half, d), end = TILE / 2 - half;
    if (cell.drop?.dir === d) {
      dropEdge(mesh, v, half, y, shade, module);
      continue;
    }
    if (!OPEN(cell, d)) {
      if (!openSpan && guarded) rails(mesh, v, -half, half, y, shade);
      if (style === 'stone') beam(mesh, v, -half, y - .40, -.03, half, y - .09, .24, S.stone, shade);
      continue;
    }
    const gap = (cell.runway & (1 << d)) ? half : GAP;
    if (half > gap && guarded) {
      rails(mesh, v, -half, -gap, y, shade);
      rails(mesh, v, gap, half, y, shade);
    }
    const [x0, , z0, x1, , z1] = area(v(-gap, y, -end), v(gap, y, 0));
    plank(mesh, x0, z0, x1, z1, y, shade, depth);
    if (!openSpan) for (const side of [-1, 1]) {
      rails(mesh, (u, h, w) => v(side * (gap - w), h, -u), 0, end, y, shade);
    }
    if (truss && end > .6) for (const side of [-1, 1]) {
      const t = side * (GAP - .19);
      beam(mesh, v, t - .11, y - .65, -end, t + .11, y - .18, 0, S.beam, shade);
    }
  }
  if (covered) house(mesh, cx, cz, y, module, cell, shade);
  dressDeck(mesh, cx, cz, y, module, cell, shade);
}

function steps(mesh, view, l, r, a, b, y, dir, shade) {
  const n = mesh.detail ? 12 : 5;
  const climb = LEVEL / 2, pad = .30 / Math.abs(b - a);
  const rise = f => y + Math.max(0, Math.min(1, (f - pad) / (1 - 2 * pad))) * climb;
  const p = (u, h, f) => view(u, h, a + (b - a) * f);
  const [dx, dz] = DIRECTIONS[dir];
  for (let i = 0; i <= n; i++) {
    const f0 = i === 0 ? 0 : pad + (i - .5) * (1 - 2 * pad) / n;
    const f1 = i === n ? 1 : pad + (i + .5) * (1 - 2 * pad) / n;
    const h = y + climb * i / n;
    mesh.quad([p(l, h, f0), p(r, h, f0), p(r, h, f1), p(l, h, f1)], S.board, shade, [0, 1, 0]);
    if (i) mesh.quad([p(l, h - climb / n, f0), p(r, h - climb / n, f0), p(r, h, f0), p(l, h, f0)], S.lacquer, shade, [-dx, 0, -dz]);
  }
  mesh.quad([p(l, rise(pad) - .17, pad), p(r, rise(pad) - .17, pad), p(r, rise(1 - pad) - .17, 1 - pad),
    p(l, rise(1 - pad) - .17, 1 - pad)], S.beam, shade, [0, -1, 0]);
  for (const [from, to] of [[0, pad], [pad, 1 - pad], [1 - pad, 1]]) {
    const [x0, , z0, x1, , z1] = area(p(l, y, from), p(r, y, to));
    mesh.floor(x0, z0, x1, z1, rise(from), rise(to), dir);
  }
}

function skyFlight(mesh, cx, cz, y, cell, shade, module) {
  const { dir } = cell, { type, dir: lampDir } = cell.fixture;
  const timber = module.frame === 'timber', truss = module.frame === 'truss';
  const railMaterial = timber ? S.beam : S.lacquer;
  const half = TILE / 2, apron = .84;
  const point = frame(cx, cz, half, half, opposite(dir));
  const rise = s => y + LEVEL * Math.max(0, Math.min(1, (s - apron) / (TILE - 2 * apron)));
  const stations = [0, apron, TILE - apron, TILE];
  const [dx, dz] = DIRECTIONS[dir];
  const normals = [[0, -1, 0], [dz, 0, -dx], [0, 1, 0], [-dz, 0, dx]];
  if (mesh.detail) {
    const surface = {
      ambientBase: 255, collision: mesh.collision,
      face(points, normal, _strip, light, triangles) {
        const material = normal[1] > .5 ? S.board : Array.isArray(light) ? S.lacquer : S.beam;
        mesh.quad(points, material, shade, normal, triangles);
      },
      obstruction: (...box) => mesh.obstruction(...box),
      floor: (...floor) => mesh.floor(...floor),
    };
    stairSolid(surface, point, -GAP, GAP, TILE, y, LEVEL, dir, apron, .24);
  }
  function ribbon(u, a, b, low, high, width, material, ends = false) {
    const rim = s => [point(u - width, rise(s) + low, s), point(u + width, rise(s) + low, s),
      point(u + width, rise(s) + high, s), point(u - width, rise(s) + high, s)];
    const start = rim(a), end = rim(b);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) & 3;
      const mat = material === S.board && i !== 2 ? S.beam : material;
      mesh.quad([start[i], start[j], end[j], end[i]], mat, shade, normals[i]);
    }
    if (ends && a === 0) mesh.quad(start, material, shade, [-dx, 0, -dz]);
    if (ends && b === TILE) mesh.quad(end, material, shade, [dx, 0, dz]);
  }
  for (let i = 1; i < stations.length; i++) {
    const a = stations[i - 1], b = stations[i];
    if (!mesh.detail) ribbon(0, a, b, -.24, 0, GAP, S.board, true);
    for (const sign of [-1, 1]) {
      const u = sign * (GAP - .08);
      ribbon(u, a, b, .96, 1.063, .056, railMaterial, true);
      if (mesh.detail) {
        ribbon(u, a, b, .387, .462, .039, S.beam, true);
        const div = Math.ceil((b - a) / .86);
        for (let j = 0; j < div; j++) {
          const s = a + (b - a) * j / div, t = a + (b - a) * (j + 1) / div;
          mesh.obstruction(...area(point(u - .056, rise(s), s), point(u + .056, rise(t) + 1.05, t)));
        }
      }
    }
  }
  for (const sign of [-1, 1]) {
    const u = sign * (GAP - .08), count = mesh.detail ? 7 : 3;
    for (let j = 0; j < count; j++) {
      const s = .24 + (TILE - .48) * j / (count - 1), h = rise(s);
      beam(mesh, point, u - .059, h - .045, s - .057, u + .059, h + 1.04, s + .057, railMaterial, shade);
      if (truss && (mesh.detail || j === 1)) beam(mesh, point, u - .12, h - .47, s - .10, u + .12, h - .04, s + .10, S.beam, shade);
    }
    if (type === 'pair' || type === 'lantern' && sign === (lampDir & 1 ? 1 : -1)) {
      const s = (type === 'pair' ? sign < 0 : Boolean(lampDir & 2)) ? .24 : TILE - .24;
      const [x, h, z] = point(u, rise(s) + 1.075, s);
      lantern(mesh, x, h, z, 1.05, shade);
    }
  }
}

function stairTower(mesh, cx, cz, y, cell, shade, module) {
  const half = TILE / 2, f = frame(cx, cz, half, half, cell.dir);
  const front = 2.10, back = 6.35, wall = .26, middle = .17;
  for (const [a, b, h] of [[0, front, y], [back, TILE - wall, y + LEVEL / 2]]) {
    const [x0, , z0, x1, , z1] = area(f(-half + wall, h, a), f(half - wall, h, b));
    plank(mesh, x0, z0, x1, z1, h, shade, .19);
  }
  steps(mesh, f, -half + wall, -middle, front, back, y, opposite(cell.dir), shade);
  steps(mesh, f, middle, half - wall, back, front, y + LEVEL / 2, cell.dir, shade);
  beam(mesh, f, -middle, y - .17, front, middle, y + LEVEL, back, S.lacquer, shade, true);
  // Both flights share the door-side landing, with a lane for each direction.
  for (let d = 0; d < 4; d++) {
    const v = frame(cx, cz, half, half, d);
    const lit = paperOn(cell, d);
    if (OPEN(cell, d)) {
      screens(mesh, v, -half + .05, -GAP + .09, y, LEVEL, shade, lit);
      screens(mesh, v, GAP - .09, half - .05, y, LEVEL, shade, lit);
      beam(mesh, v, -GAP + .09, y + 2.65, 0, GAP - .09, y + LEVEL, .26, S.beam, shade, true);
    } else if (module.frame === 'lattice') {
      beam(mesh, v, -half + .02, y, .01, half - .02, y + LEVEL, .19, S.lattice, shade, true);
    } else {
      screens(mesh, v, -half + .02, half - .02, y, LEVEL, shade, lit);
      if (module.frame === 'court') beam(mesh, v, -half + .05, y, -.04, half - .05, y + .69, .16, S.lacquer, shade);
    }
    // Continuous corner posts also conceal the junction of the screen walls.
    beam(mesh, v, -half, y - .12, 0, -half + wall, y + LEVEL - .12, wall, S.lacquer, shade, true);
    beam(mesh, v, -half + wall, y - .14, -.06, half - wall, y + .033, wall, S.beam, shade);
  }
  const { type, dir } = cell.fixture;
  if (type !== 'none') for (const d of type === 'pair' ? [dir, opposite(dir)] : [dir]) {
    const v = frame(cx, cz, half, half, d), [x, h, z] = v(-2.87, y + 1.91, -.19);
    if (mesh.detail) beam(mesh, v, -2.91, y + 2.64, -.21, -2.83, y + 2.71, .12, S.lacquer, shade);
    lantern(mesh, x, h, z, 1.13, shade, true);
  }
}

function flippedMesh(mesh, origin) {
  const flip = y => 2 * origin - y;
  return {
    detail: mesh.detail,
    block(x0, y0, z0, x1, y1, z1, material, shade, mask = 63) {
      const reverse = (mask & 15) | ((mask & TOP) << 1) | ((mask & BOTTOM) >> 1);
      mesh.block(x0, flip(y1), z0, x1, flip(y0), z1, material, shade, reverse);
    },
    quad(points, material, shade, outward) {
      mesh.quad(points.map(([x, y, z]) => [x, flip(y), z]).reverse(), material, shade,
        outward && [outward[0], -outward[1], outward[2]]);
    },
    obstruction(x0, y0, z0, x1, y1, z1) { mesh.obstruction(x0, flip(y1), z0, x1, flip(y0), z1); },
    lamps: { push(x, y, z, s) { mesh.lamps.push(x, flip(y), z, s); } },
  };
}

function keep(mesh, cx, cz, y, cell, shade) {
  const module = KEEP_BY_NAME[cell.form], { hx, hz, lower, upper, finial, flip } = module;
  if (flip) mesh = flippedMesh(mesh, y + 1.91);
  mesh.block(cx - hx - .17, y - .23, cz - hz - .17, cx + hx + .17, y, cz + hz + .17, S.lacquer, shade);
  mesh.obstruction(cx - hx - .17, y - .23, cz - hz - .17, cx + hx + .17, y, cz + hz + .17);
  pavilion(mesh, cx, cz, hx, hz, y, shade, module, cell.lighting);
  if (mesh.detail) for (const x of [-hx + .31, hx - .31]) for (const z of [-hz + .31, hz - .31]) {
    mesh.block(cx + x - .19, y - .36, cz + z - .19, cx + x + .19, y - .21, cz + z + .19, S.beam, shade);
  }
  if (upper === 1) {
    const high = y + LEVEL - .21;
    mesh.block(cx - .47, y + module.height + module.pitch - .04, cz - .42, cx + .47, high, cz + .42, S.beam, shade);
  }
  if (lower === 2) mesh.block(cx - .31, y - .39, cz - .31, cx + .31, y + .04, cz + .31, S.beam, shade);
  if (finial) {
    const peak = y + module.height + module.pitch;
    mesh.block(cx - .062, peak + .12, cz - .062, cx + .062, peak + .65, cz + .062, S.brass, shade);
    mesh.block(cx - .17, peak + .31, cz - .17, cx + .17, peak + .40, cz + .17, S.brass, shade);
  }
}

export function* buildPalaceMesh(cells, detail) {
  const mesh = new PalaceMesh(detail, cells.length);
  for (const [i, cell] of cells.entries()) {
    const x = (cell.x + .5) * TILE, z = (cell.z + .5) * TILE, y = cell.y * LEVEL;
    const shade = cell.variation, module = DECK_BY_NAME[cell.form];
    if (cell.kind === 'core') stairTower(mesh, x, z, y, cell, shade, module);
    else if (cell.kind === 'stair') skyFlight(mesh, x, z, y, cell, shade, module);
    else if (cell.kind === 'keep') keep(mesh, x, z, y, cell, shade);
    else walkDeck(mesh, x, z, y, cell, shade, module);
    if ((i & 3) === 3) yield;
  }
  const geometry = yield* mesh.finishSteps();
  const { ambient, tint, surface, ...packed } = geometry;
  packed.palette = mesh.materials.slice(0, mesh.vertices);
  packed.fixtures = new Float32Array(mesh.fixtures);
  return packed;
}
