import { DIRECTIONS, LEVEL, TILE } from '../foldlight/grid.js';
import { MeshWriter, TOP, BOTTOM, stairSolid } from '../foldlight/kit-mesh.js';

// The palette index travels with the packed mesh; window mullions and grain are
// shaded in world units so near and distant versions share the same facade.
export const S = { beam: 0, board: 1, lacquer: 2, roof: 3, paper: 4, dimPaper: 5, flame: 6, brass: 7 };
const opposite = d => (d + 2) & 3;
const OPEN = (cell, d) => (cell.ports & (1 << d)) !== 0;
const GAP = 1.52;

export class PalaceMesh extends MeshWriter {
  constructor(detail, size) {
    super(detail, detail, size, true);
    this.materials = new Uint8Array(this.positions.length / 3);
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

function beam(mesh, view, u0, y0, v0, u1, y1, v1, surface, shade, solid = false) {
  const box = area(view(u0, y0, v0), view(u1, y1, v1));
  mesh.block(...box, surface, shade);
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
  mesh.block(x - r, y, z - r, x + r, y + h, z + r, S.flame, shade);
  for (const yy of [y - .035 * size, y + h]) {
    mesh.block(x - r * 1.27, yy, z - r * 1.27, x + r * 1.27, yy + .056 * size, z + r * 1.27, S.beam, 5);
  }
  for (const i of [-1, 1]) for (const j of [-1, 1]) {
    mesh.block(x + i * r - .022, y, z + j * r - .022, x + i * r + .022, y + h, z + j * r + .022, S.beam, 3);
  }
  const rod = hanging ? y + h : y - .20 * size;
  mesh.block(x - .03, rod, z - .03, x + .03, rod + .22 * size, z + .03, S.brass, 4);
}

function rails(mesh, view, a, b, y, shade, withLight = false, v = .08) {
  if (b - a < .22) return;
  const r = .055, h = .96;
  beam(mesh, view, a, y + h, v - r, b, y + h + .103, v + r, S.lacquer, shade);
  if (mesh.detail) {
    beam(mesh, view, a, y + .389, v - .038, b, y + .468, v + .038, S.beam, shade);
    mesh.obstruction(...area(view(a, y, v - r), view(b, y + h + .1, v + r)));
  }
  const steps = Math.max(1, Math.ceil((b - a) / (mesh.detail ? 1.38 : 10)));
  for (let i = 0; i <= steps; i++) {
    const u = a + .055 + (b - a - .11) * i / steps;
    const w = i === 0 || i === steps ? .071 : .041;
    beam(mesh, view, u - w, y, v - w, u + w, y + h + .09, v + w, S.lacquer, shade);
  }
  if (withLight) {
    const [x, yy, z] = view((a + b) / 2, y + h + .13, v);
    lantern(mesh, x, yy, z, .77, shade);
  }
}

function screens(mesh, view, a, b, y, h, shade, lit) {
  const d = .19;
  if (b - a < .16) return;
  beam(mesh, view, a, y, 0, b, y + .27, d, S.lacquer, shade);
  beam(mesh, view, a, y + h - .18, 0, b, y + h, d, S.beam, shade);
  // Use two faces for the paper; screen shadows, mullions and fibers are shader details.
  const material = lit ? S.paper : S.dimPaper;
  for (const [v, flip] of [[.06, false], [.12, true]]) {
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

function roof(mesh, cx, cz, hx, hz, y, height, shade) {
  const slope = [
    [hx + .37, hz + .37, y, .15],
    [hx + .08, hz + .08, y + .14, .09],
    [hx * .63, hz * .66, y + height * .32, .025],
    [hx * .47, .10, y + height, .07],
  ];
  // The eaves lift at their corners; shorter bands break up the roof silhouette.
  const rims = slope.map(([a, b, h, curl]) => [
    [cx - a, h + curl, cz - b], [cx, h, cz - b], [cx + a, h + curl, cz - b],
    [cx + a, h, cz], [cx + a, h + curl, cz + b], [cx, h, cz + b],
    [cx - a, h + curl, cz + b], [cx - a, h, cz],
  ]);
  for (let j = 0; j < rims.length - 1; j++) for (let i = 0; i < 8; i++) {
    const a = rims[j][i], b = rims[j][(i + 1) % 8], c = rims[j + 1][(i + 1) % 8], d = rims[j + 1][i];
    const material = j ? S.roof : S.lacquer;
    mesh.quad([a, b, c], material, shade, [0, 1, 0]);
    mesh.quad([a, c, d], material, shade, [0, 1, 0]);
    if (j === 0) mesh.quad([a, b, [b[0], b[1] - .14, b[2]], [a[0], a[1] - .14, a[2]]], material, shade);
  }
  mesh.block(cx - hx * .5, y + height - .018, cz - .124, cx + hx * .5, y + height + .20, cz + .124, S.roof, 5);
  mesh.block(cx - hx, y - .18, cz - hz, cx + hx, y, cz + hz, S.beam, shade, BOTTOM);
  mesh.obstruction(cx - hx, y - .18, cz - hz, cx + hx, y, cz + hz);
}

function pavilion(mesh, cx, cz, hx, hz, y, open, shade, { height = 3.1, lit = true, depth = .88, gable = true } = {}) {
  for (let d = 0; d < 4; d++) {
    const v = frame(cx, cz, hx, hz, d), l = d & 1 ? hz : hx;
    const aperture = open & (1 << d) ? GAP - .15 : 0;
    beam(mesh, v, -l, y + height - .25, -.07, l, y + height, .22, S.lacquer, shade);
    for (const u of [-l + .12, l - .12, ...(aperture > 0 ? [-aperture - .10, aperture + .10] : [])]) {
      beam(mesh, v, u - .089, y, -.06, u + .089, y + height, .26, S.lacquer, shade, true);
      beam(mesh, v, u - .16, y + height - .42, -.14, u + .16, y + height - .23, .36, S.beam, shade);
    }
    if (aperture > 0) {
      screens(mesh, v, -l + .13, -aperture - .16, y, height, shade, lit);
      screens(mesh, v, aperture + .16, l - .13, y, height, shade, lit);
    } else screens(mesh, v, -l + .13, l - .13, y, height, shade, lit);
    if (lit && (mesh.detail || d < 2)) for (const s of open ? [-1, 1] : [1]) {
      const [x, h, z] = v(s * (l - .42), y + height - .66, -.36);
      lantern(mesh, x, h, z, .85, shade, true);
    }
  }
  if (gable) roof(mesh, cx, cz, hx, hz, y + height, depth, shade);
}

function dropEdge(mesh, view, half, y, shade, style) {
  const span = style === 'balcony' ? 1.46 : .98;
  const reach = TILE / 2 - half + 1.18;
  const [x0, , z0, x1, , z1] = area(view(-span, y, -reach), view(span, y, 0));
  plank(mesh, x0, z0, x1, z1, y, shade, .30);
  rails(mesh, view, -half, -span, y, shade);
  rails(mesh, view, span, half, y, shade);
  beam(mesh, view, -span, y - .125, -reach - .026, span, y - .025, -reach + .021, S.brass, 7);
  for (const sign of [-1, 1]) {
    const rail = (u, h, v) => view(sign * (span - v), h, -u);
    rails(mesh, rail, 0, reach, y, shade);
    const [x, h, z] = rail(reach - .14, y + 1.06, .08);
    lantern(mesh, x, h, z, 1.23, 7);
  }
}

function walkDeck(mesh, cx, cz, y, cell, shade) {
  const covered = cell.canopy && cell.form !== 'bridge';
  const half = cell.form === 'bridge' ? GAP : cell.form === 'court' ? 3.24 :
    cell.form === 'catch-court' ? 3.66 : covered ? 2.91 : cell.form === 'stair-porch' ? 2.63 : 2.18;
  plank(mesh, cx - half, cz - half, cx + half, cz + half, y, shade);
  for (let d = 0; d < 4; d++) {
    const v = frame(cx, cz, half, half, d), end = TILE / 2 - half;
    if (cell.drop?.dir === d && !OPEN(cell, d)) {
      dropEdge(mesh, v, half, y, shade, cell.drop.style);
      continue;
    }
    if (!OPEN(cell, d)) {
      rails(mesh, v, -half, half, y, shade, !covered && ((cell.variation >>> (d * 4)) & 3) !== 0);
      continue;
    }
    if (half > GAP) {
      rails(mesh, v, -half, -GAP, y, shade);
      rails(mesh, v, GAP, half, y, shade);
    }
    const [x0, , z0, x1, , z1] = area(v(-GAP, y, -end), v(GAP, y, 0));
    plank(mesh, x0, z0, x1, z1, y, shade);
    const cross = (side, u, h, w) => v(side * (GAP - w), h, -u);
    for (const side of [-1, 1]) rails(mesh, (u, h, w) => cross(side, u, h, w), 0, end, y, shade,
      !covered && (side === 1 || cell.form === 'bridge'));
    if (end > .6) for (const side of [-1, 1]) {
      const t = side * (GAP - .17);
      beam(mesh, v, t - .10, y - .73, -end, t + .10, y - .18, 0, S.beam, shade);
    }
  }
  if (covered) pavilion(mesh, cx, cz, half - .32, half - .32, y, cell.ports, shade, {
    lit: cell.form !== 'veranda' || (cell.variation & 6) !== 0,
    depth: cell.form === 'gatehouse' ? 1.08 : .78,
  });
  if (cell.form === 'court' && mesh.detail) {
    // Two lantern standards mark the program's first bridge from either direction.
    for (const s of [-1, 1]) {
      const x = cx + s * 2.65, z = cz - 2.54;
      mesh.block(x - .065, y, z - .065, x + .065, y + 1.10, z + .065, S.lacquer, shade);
      mesh.obstruction(x - .08, y, z - .08, x + .08, y + 1.1, z + .08);
      lantern(mesh, x, y + 1.12, z, 1.24, 6);
    }
  }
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

function skyFlight(mesh, cx, cz, y, dir, shade) {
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
      ribbon(u, a, b, .96, 1.063, .056, S.lacquer, true);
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
      beam(mesh, point, u - .059, h - .045, s - .057, u + .059, h + 1.04, s + .057, S.lacquer, shade);
    }
    const s = sign < 0 ? .24 : TILE - .24;
    const [x, h, z] = point(u, rise(s) + 1.075, s);
    lantern(mesh, x, h, z, 1.05, 6);
  }
}

function stairTower(mesh, cx, cz, y, cell, shade) {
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
    if (OPEN(cell, d)) {
      screens(mesh, v, -half + .05, -GAP + .09, y, LEVEL, shade, true);
      screens(mesh, v, GAP - .09, half - .05, y, LEVEL, shade, true);
      beam(mesh, v, -GAP + .09, y + 2.65, 0, GAP - .09, y + LEVEL, .26, S.beam, shade, true);
    } else screens(mesh, v, -half + .02, half - .02, y, LEVEL, shade, d !== 3);
    // Continuous corner posts also conceal the junction of the screen walls.
    beam(mesh, v, -half, y - .12, 0, -half + wall, y + LEVEL - .12, wall, S.lacquer, shade, true);
    beam(mesh, v, -half + wall, y - .14, -.06, half - wall, y + .033, wall, S.beam, shade);
  }
  const [x, h, z] = f(-2.87, y + 1.91, .39);
  lantern(mesh, x, h, z, 1.13, 7, true);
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
  const form = cell.form, large = (cell.variation & 7) < 3;
  const hx = large ? 3.48 : 2.81 + ((cell.variation >>> 4) & 3) * .17;
  const hz = large ? 3.46 : 2.72 + ((cell.variation >>> 7) & 3) * .20;
  const tiers = cell.canopy ? 2 : 1;
  const height = tiers === 2 ? 2.59 : 2.98;
  if (form === 'inverted') mesh = flippedMesh(mesh, y + (tiers === 2 ? 3.39 : 2.37));
  for (let j = 0; j < tiers; j++) {
    const a = hx - j * .47, b = hz - j * .46, h = y + j * 2.99;
    mesh.block(cx - a - .17, h - .32, cz - b - .17, cx + a + .17, h, cz + b + .17, S.lacquer, shade);
    mesh.obstruction(cx - a - .17, h - .32, cz - b - .17, cx + a + .17, h, cz + b + .17);
    pavilion(mesh, cx, cz, a, b, h, 0, shade, { height, lit: form !== 'stack' || j === 0 || (cell.variation & 8) === 0,
      depth: form === 'pagoda' ? 1.0 : .57 });
    for (const x of [-a + .31, a - .31]) for (const z of [-b + .31, b - .31]) {
      mesh.block(cx + x - .19, h - .94, cz + z - .19, cx + x + .19, h - .26, cz + z + .19, S.beam, shade);
    }
  }
}

export function* buildPalaceMesh(cells, detail) {
  const mesh = new PalaceMesh(detail, cells.length);
  for (const [i, cell] of cells.entries()) {
    const x = (cell.x + .5) * TILE, z = (cell.z + .5) * TILE, y = cell.y * LEVEL;
    const shade = 2 + ((cell.variation >>> 28) % 5);
    if (cell.kind === 'core') stairTower(mesh, x, z, y, cell, shade);
    else if (cell.kind === 'stair') skyFlight(mesh, x, z, y, cell.dir, shade);
    else if (cell.kind === 'keep') keep(mesh, x, z, y, cell, shade);
    else walkDeck(mesh, x, z, y, cell, shade);
    if ((i & 3) === 3) yield;
  }
  const geometry = yield* mesh.finishSteps();
  const { ambient, tint, surface, ...packed } = geometry;
  packed.palette = mesh.materials.slice(0, mesh.vertices);
  return packed;
}
