import { TILE } from './grid.js';
import { lathe } from './kit-mesh.js';
import { STONE, SOIL, LEAF, WOOD, WATER, shade } from './kit-architecture.js';

const UP = [0, 1, 0], TAU = Math.PI * 2;
const fraction = n => n - Math.floor(n);
const jitter = (n, v) => fraction((n * .61803398875 + v) * 13.137);

// Every landscape piece fits inside a corner pocket, outside the two crossing
// routes. Perimeter samples are shared by all rings and do not touch sockets.
function outlines(x, z, v, profile) {
  const n = 7, phase = v * TAU;
  const ring = Array.from({ length: n }, (_, i) => {
    const a = (i + (jitter(i, v) - .5) * .28) / n * TAU + phase;
    const r = .82 + jitter(i + 7, v) * .29;
    return [Math.cos(a) * r, Math.sin(a) * r * .88];
  });
  return profile.map(([r, h, rough = 0]) => ring.map(([u, w], i) => [x + r * u, h + rough * jitter(i + 14, v), z + r * w]));
}

function rings(mesh, x, z, v, profile, surface, color, cap) {
  const levels = outlines(x, z, v, profile), n = levels[0].length;
  for (let j = 0; j < levels.length - 1; j++) for (let i = 0; i < n; i++) {
    const a = levels[j][i], b = levels[j + 1][i], k = (i + 1) % n;
    const d = levels[j][k], c = levels[j + 1][k];
    const tint = shade(color, .90 + jitter(i + j * 7, v) * .17);
    mesh.face([a, b, d], surface, tint);
    mesh.face([d, b, c], surface, tint);
  }
  if (cap) {
    const top = levels.at(-1), h = profile.at(-1)[1];
    for (let i = 0; i < n; i++) mesh.face([[x, h, z], top[i], top[(i + 1) % n]], surface, color, UP);
  }
}

function scrub(mesh, x, y, z, r, v, colors) {
  rings(mesh, x, z, v, [[r * .58, y], [r, y + .17], [r * .68, y + r * .69, .11], [r * .16, y + r * .94]], LEAF, colors[LEAF], true);
}

function rockery(mesh, x, y, z, v, colors) {
  const stone = shade(colors[STONE], .87);
  rings(mesh, x, z, v, [[1.14, y], [.99, y + .31, .12], [.69, y + .63, .22], [.26, y + .77, .09]], STONE, stone, true);
  rings(mesh, x + .59, z - .47, v + .31, [[.47, y], [.44, y + .20, .09], [.20, y + .31, .06]], STONE, shade(stone, 1.05), true);
  scrub(mesh, x - .69, y, z + .57, .41, v, colors);
  mesh.obstruction(x - .81, y, z - .73, x + .88, y + .63, z + .71);
}

function grove(mesh, x, y, z, v, colors, tree) {
  rings(mesh, x, z, v, [[1.24, y], [1.31, y + .095], [1.16, y + .18], [.97, y + .19]], STONE, colors[STONE], false);
  rings(mesh, x, z, v, [[.99, y + .17], [.70, y + .28, .10], [.24, y + .31]], SOIL, colors[SOIL], true);
  if (tree) {
    lathe(mesh, x, z, [[.145, y + .26], [.124, y + .9], [.088, y + 1.83]], 5, WOOD, colors[WOOD]);
    rings(mesh, x, z, v, [[.41, y + 1.08], [.85, y + 1.54, .23], [.63, y + 2.26, .21], [.16, y + 2.57]], LEAF, colors[LEAF], true);
    mesh.obstruction(x - .14, y + .1, z - .14, x + .14, y + 1.65, z + .14);
    mesh.obstruction(x - .56, y + 1.25, z - .45, x + .56, y + 2.35, z + .45);
  }
  scrub(mesh, x - .54, y + .16, z - .22, tree ? .27 : .48, v + .19, colors);
  scrub(mesh, x + .41, y + .17, z + .30, .43, v + .41, colors);
  mesh.obstruction(x - .99, y, z - .86, x + .99, y + .275, z + .86);
}

function rainPool(mesh, x, y, z, v, colors) {
  rings(mesh, x, z, v, [[1.14, y], [1.20, y + .11], [1.10, y + .36], [1.16, y + .43], [.93, y + .43], [.89, y + .20]],
    STONE, shade(colors[STONE], 1.035), false);
  rings(mesh, x, z, v, [[.918, y + .344]], WATER, colors[WATER], true);
  scrub(mesh, x - .58, y + .31, z - .45, .23, v + .67, colors);
  mesh.obstruction(x - .93, y, z - .82, x + .93, y + .43, z + .82);
}

export function pocket(mesh, cell, { x, y, z, colors, variation }, green) {
  const corner = cell.variant ?? 0;
  const dx = 1.53 + jitter(31, variation) * .42, dz = 1.53 + jitter(41, variation) * .42;
  x += corner & 1 ? TILE - dx : dx;
  z += corner & 2 ? TILE - dz : dz;
  if (green < .42) rockery(mesh, x, y, z, variation, colors);
  else if (green < .54 && variation > .63) rainPool(mesh, x, y, z, variation, colors);
  else grove(mesh, x, y, z, variation, colors, green > .59 || variation > .67);
}
