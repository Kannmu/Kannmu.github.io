import { DIRECTIONS, TILE } from './grid.js';
import { BOTTOM, SIDE_FACES, TOP, bounds, extrude, lathe, moulding } from './kit-mesh.js';
import { kitInstance, SURFACE } from './kit-architecture.js';

const withSurface = (mesh, material, emit) => {
  const previous = mesh.material;
  mesh.material = material;
  emit();
  mesh.material = previous;
};

// A mitred rectangular vessel, with a continuous stone coping and a recessed
// water surface. The two widths can be varied without changing the construction.
export function stoneBasin(mesh, x, y, z, halfX, halfZ, height = .46) {
  const profile = [[.02,y],[.02,y+.075],[-.045,y+.14],[-.045,y+height-.12],[0,y+height-.077],
    [0,y+height],[-.17,y+height],[-.216,y+height-.07],[-.24,y+.095]];
  moulding(mesh, x, z, halfX, halfZ, profile);
  withSurface(mesh, SURFACE.WATER, () => {
    const rx = halfX - .214, rz = halfZ - .214, water = y + height - .107;
    mesh.face([[x-rx,water,z-rz],[x+rx,water,z-rz],[x+rx,water,z+rz],[x-rx,water,z+rz]], [0,1,0]);
  });
  mesh.obstruction(x-halfX-.02,y,z-halfZ-.02,x+halfX+.02,y+height,z+halfZ+.02);
}

// The sheet falls into the lower basin as a closed, slightly splayed prism.
// Collision follows its visible wall on the same axis-aligned height slices
// used by arches and stair cheeks. It never fills the receiving basin.
export function waterfall(mesh, x, top, z, dir, height) {
  const [dx,dz] = DIRECTIONS[dir & 3], ux = -dz, uz = dx;
  const p = (s,h,u) => [x+dx*s+ux*u,h,z+dz*s+uz*u];
  const stations = [[0,0],[.19,-.30],[.31,-.82],[.36,-height+.42],[.53,-height]];
  const depth = .24, half = 1.21;
  const profile = [...stations.map(([s,h]) => [s,top+h]),
    ...stations.slice().reverse().map(([s,h]) => [s+depth,top+h])];
  // The folded ribbon is not convex: extrude each convex segment, omitting
  // the internal horizontal spokes while retaining the two side returns.
  withSurface(mesh, SURFACE.WATER, () => {
    for (let i=1;i<stations.length;i++) {
      const a = i-1, b = i, mirror = index => profile.length - 1 - index;
      const polygon = [profile[a],profile[b],profile[mirror(b)],profile[mirror(a)]];
      extrude(mesh, p, polygon, -half, half, 3, (i > 1 ? 8 : 0) | (i < stations.length-1 ? 2 : 0));
      if (!mesh.collision) continue;
      const [s0,y0] = profile[a], [s1,y1] = profile[b], count = Math.ceil((y0-y1)/.18);
      for (let j=0;j<count;j++) {
        const l = j/count, r = (j+1)/count;
        mesh.obstruction(...bounds(p(s0+(s1-s0)*l,y0+(y1-y0)*r,-half),
          p(s0+(s1-s0)*r+depth,y0+(y1-y0)*l,half)));
      }
    }
  });
}

function plinth(mesh, x, y, z, halfX, halfZ, height) {
  moulding(mesh,x,z,halfX,halfZ,[[.04,y],[.04,y+.067],[-.048,y+.105],[-.048,y+height-.088],
    [.021,y+height-.049],[.021,y+height]],2);
  mesh.obstruction(x-halfX-.04,y,z-halfZ-.04,x+halfX+.04,y+height,z+halfZ+.04);
}

function topiary(mesh, x, y, z, w, h, depth, yaw = 0) {
  kitInstance(mesh,'topiary',x,y,z,yaw,w,h,depth);
  mesh.obstruction(x-w*.40,y+.10,z-depth*.40,x+w*.40,y+h*.94,z+depth*.40);
}

function steppedGarden(mesh, x, y, z, tall) {
  plinth(mesh,x,y,z,1.31,1.10,.28);
  plinth(mesh,x+.32,y+.277,z+.15,.88,.84,.29);
  plinth(mesh,x+.59,y+.564,z+.18,.56,.58,.23);
  if (tall) {
    withSurface(mesh,SURFACE.WOOD,() => lathe(mesh,x+.59,z+.18,[[.13,y+.792],[.10,y+1.49]],5));
    mesh.obstruction(x+.46,y+.792,z+.05,x+.72,y+1.49,z+.31);
    topiary(mesh,x+.59,y+1.39,z+.18,1.44,.95,1.35);
    topiary(mesh,x+.61,y+2.18,z+.19,.96,.53,.90);
  } else {
    topiary(mesh,x+.61,y+.792,z+.18,.93,.62,.91);
    topiary(mesh,x-.37,y+.568,z-.15,.37,.45,.48);
  }
  topiary(mesh,x-.88,y+.28,z+.20,.52,.45,.72);
}

function stoneGarden(mesh, x, y, z, variation) {
  plinth(mesh,x,y,z,1.30,1.04,.21);
  for (const [dx,dz,w,h] of [[-.67,-.17,.37,.91],[.20,-.35,.49,1.39],[.52,.40,.48,.67]]) {
    moulding(mesh,x+dx,z+dz,w,w*.81,[[.016,y+.209],[.008,y+h-.212],[-.089,y+h-.071],[-.14,y+h]],2);
    mesh.obstruction(x+dx-w,y+.21,z+dz-w*.81,x+dx+w,y+h,z+dz+w*.81);
  }
  if (variation > .43) topiary(mesh,x-.43,y+.21,z+.52,.51,.51,.61);
}

export function pocket(mesh, cell, { x, y, z, variation }, green) {
  // Keep the crossing axes clear. Variation is bounded inside the corner pocket.
  const corner = cell.variant ?? 0;
  const dx = 1.66 + variation*.24, dz = 1.68 + (1-variation)*.24;
  x += corner & 1 ? TILE-dx : dx;
  z += corner & 2 ? TILE-dz : dz;
  if (green < .42) stoneGarden(mesh,x,y,z,variation);
  else if (green < .54 && variation > .63) stoneBasin(mesh,x,y,z,1.21,.98);
  else steppedGarden(mesh,x,y,z,green > .59 || variation > .67);
}
