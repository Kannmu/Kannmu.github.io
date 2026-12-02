import { DIRECTIONS, LEVEL, TILE } from '../foldlight/grid.js';
import { MeshWriter, POSITION_SCALE, SIDE_FACES, TOP, BOTTOM, extrude, lathe, moulding } from '../foldlight/kit-mesh.js';
import { DECK_BY_NAME, KEEP_BY_NAME } from './palace-catalog.js';
import { mountRotation, packFlightFaces, reflectedMesh, rigidWriter, roofFooting, structuralTimber } from './palace-solids.js';
import { LEAF, SHOJI, leafBox } from './shoji.js';
import { suspensionBridge } from './suspension-bridge.js';

// The palette index travels with the packed mesh; window mullions and grain are
// shaded in world units so near and distant versions share the same facade.
export const S = { beam: 0, board: 1, lacquer: 2, roof: 3, paper: 4, dimPaper: 5, flame: 6, brass: 7,
  stone: 8, tatami: 9, lattice: 10 };
const UP = [0, 1, 0];
const DOWN = [0, -1, 0];
const opposite = d => (d + 2) & 3;
const OPEN = (cell, d) => (cell.ports & (1 << d)) !== 0;
const GAP = 1.52;
const hasDirection = (mask, direction) => Boolean(mask & (1 << direction));

// Port, runway, dressing and support coordinates are already in world axes.
// Only free-standing decorative keeps use a separate six-face mount frame.

function mechanicalSupports(mesh, cx, cz, y, cell, shade) {
  if (cell.drop) return;
  if (cell.floating) {
    if (cell.kind === 'keep') mesh = keepFrame(mesh, cx, cz, y, cell);
    // Keep this entirely within the reserved shallow soffit. It reads as a
    // suspended counterweight, not a pillar cut off halfway through the air.
    const r = .22, bottom = y - .60;
    painted(mesh, S.lacquer, shade, () => moulding(mesh, cx, cz, r, r,
      [[-.11, bottom+.19], [.04,bottom+.25], [0,bottom+.28], [.14,y-.21]], 1));
    if(mesh.detail) painted(mesh,S.brass,shade,()=>lathe(mesh,cx,cz,
      [[.10,bottom], [.11,bottom+.035], [.055,bottom+.12], [.024,bottom+.14], [.024,bottom+.20]],8,{caps:1}));
    mesh.obstruction(cx-r,bottom,cz-r,cx+r,y-.20,cz+r);
    return;
  }
  for (const [parts, width] of [[cell.supports, .135], [cell.struts, .087]]) {
    for (const { from, to } of parts ?? []) {
      structuralTimber(mesh, [cx + from[0], y + from[1], cz + from[2]],
        [cx + to[0], y + to[1], cz + to[2]], width, S.beam, shade);
    }
  }
}

export class PalaceMesh extends MeshWriter {
  constructor(detail, size) {
    super(detail, detail, size, true);
    this.materials = new Uint8Array(this.positions.length / 3);
    this.fixtures = [];
    this.flightFaces = [];
    this.walkOnly = [];
    this.timberInstances = [];
    this.ornate = detail;
  }
  skin(points) {
    if (!this.detail) return;
    const p = points.map(v => v.map(x => Math.round(x * POSITION_SCALE) / POSITION_SCALE));
    for (let i = 1; i < p.length - 1; i++) this.flightFaces.push(...p[0], ...p[i], ...p[i + 1]);
  }
  roofFooting(surfaces) { roofFooting(this,surfaces); }
  obstruction(x, y, z, X, Y, Z, walkOnly = false) {
    if (this.detail && walkOnly) this.walkOnly.push(this.boxes.length / 6);
    super.obstruction(x, y, z, X, Y, Z);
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
    const w=x1-x0, h=y1-y0, d=z1-z0;
    if (!this.detail && (material === S.beam || material === S.lacquer) &&
        Math.min(w,h,d) > .015 && ((h > .65 && w < .42 && d < .42) ||
        (h < .31 && Math.min(w,d) < .55 && Math.max(w,d) > .65))) {
      this.timberInstances.push((x0+x1)/2,(y0+y1)/2,(z0+z1)/2,w,h,d,material*8+shade);
      return;
    }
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

function painted(mesh, material, shade, write) {
  const first = mesh.vertices;
  write();
  mesh.tag?.(first, material, shade);
}

function beam(mesh, view, u0, y0, v0, u1, y1, v1, surface, shade, solid = false, mask = 63) {
  const box = area(view(u0, y0, v0), view(u1, y1, v1));
  mesh.block(...box, surface, shade, mask);
  if (solid) mesh.obstruction(...box);
}

function timberColumn(mesh, view, u, v, y, h, shade) {
  const [x,,z] = view(u,y,v), r = .136;
  if (!mesh.detail) {
    beam(mesh, view, u-r,y,v-r,u+r,y+h,v+r,S.lacquer,shade,true);
    return;
  }
  if (mesh.ornate) {
    painted(mesh,S.stone,shade,()=>lathe(mesh,x,z,[[.20,y],[.21,y+.045],[.175,y+.09],[.165,y+.15]],8,{caps:2}));
    painted(mesh,S.lacquer,shade,()=>lathe(mesh,x,z,[[r,y+.15],[r,y+.23],[r*.89,y+h-.28]],8,{caps:0,smooth:true}));
    painted(mesh,S.beam,shade,()=>moulding(mesh,x,z,.15,.15,[[0,y+h-.30],[.05,y+h-.22],
      [.035,y+h-.19],[.13,y+h-.12],[.13,y+h]],3));
  } else {
    mesh.block(x-.20,y,z-.20,x+.20,y+.15,z+.20,S.stone,shade,SIDE_FACES|TOP);
    mesh.block(x-r,y+.15,z-r,x+r,y+h-.19,z+r,S.lacquer,shade,SIDE_FACES);
    painted(mesh,S.beam,shade,()=>moulding(mesh,x,z,.20,.20,[[0,y+h-.20],[.08,y+h]],1));
  }
  mesh.obstruction(x-r,y,z-r,x+r,y+h,z+r);
  mesh.obstruction(x-.20,y,z-.20,x+.20,y+.15,z+.20);
  mesh.obstruction(x-.26,y+h-.19,z-.26,x+.26,y+h,z+.26);
}

function plank(mesh, x0, z0, x1, z1, y, shade, depth, sides = SIDE_FACES, coffered = false) {
  mesh.block(x0, y - depth, z0, x1, y, z1, S.beam, shade, sides);
  mesh.block(x0, y - depth, z0, x1, y, z1, S.board, shade, TOP | (coffered ? 0 : BOTTOM));
  mesh.obstruction(x0, y - depth, z0, x1, y, z1);
  mesh.floor(x0, z0, x1, z1, y);
}

function hallPaving(mesh, cx, cz, y, shade, depth, sides, shared) {
  const h=TILE/2, trim=.085, x0=cx-h, z0=cz-h, x1=cx+h, z1=cz+h;
  const l=x0+((shared&8)?0:trim), r=x1-((shared&2)?0:trim);
  const n=z0+((shared&1)?0:trim), s=z1-((shared&4)?0:trim);
  mesh.block(x0,y-depth,z0,x1,y,z1,S.beam,shade,sides);
  const panel=(a,b,c,d,material)=>{
    if(c>a && d>b) mesh.block(a,y-depth,b,c,y,d,material,5,TOP);
  };
  panel(l,n,r,s,S.tatami);
  panel(x0,z0,x1,n,S.lacquer); panel(x0,s,x1,z1,S.lacquer);
  panel(x0,n,l,s,S.lacquer); panel(r,n,x1,s,S.lacquer);
  mesh.obstruction(x0,y-depth,z0,x1,y,z1);
  mesh.floor(x0,z0,x1,z1,y);
}

function coffer(mesh, cx, cz, hx, y, depth, shade, along, hz = hx, limit = .444) {
  const lip = y - depth, low = y - limit, innerX = hx - .19, innerZ = hz - .19;
  const panel = Math.max(low + .045, lip - .066);
  const corner = (x, z, h) => [[cx - x, h, cz - z], [cx + x, h, cz - z], [cx + x, h, cz + z], [cx - x, h, cz + z]];
  const rim = corner(hx, hz, lip), inner = corner(innerX, innerZ, panel);
  for (let d = 0; d < 4; d++) {
    const next = (d + 1) & 3;
    mesh.quad([rim[d], rim[next], inner[next], inner[d]], S.lacquer, shade, DOWN);
  }
  mesh.quad(inner, S.board, shade, DOWN);
  const view = frame(cx, cz, 0, 0, along);
  const rib = .104, across = along & 1 ? innerZ : innerX, length = along & 1 ? innerX : innerZ;
  // The main keel owns the intersections; secondary ribs end against it.
  beam(mesh, view, -rib, low, -length, rib, panel, length, S.beam, shade, true,
    (mesh.detail ? SIDE_FACES : SIDE_FACES ^ longSides(view)) | BOTTOM);
  if (!mesh.detail) return;
  for (const sign of [-1, 1]) {
    const v = sign * length * .38;
    for (const [a, b] of [[-across, -rib], [rib, across]]) {
      beam(mesh, view, a, low + .018, v - .082, b, panel, v + .082, S.beam, shade, true, SIDE_FACES | BOTTOM);
    }
    beam(mesh, view, -.048, low - .002, v - .045, .048, low, v + .045, S.brass, 6, false, BOTTOM);
  }
  mesh.obstruction(cx - innerX, panel, cz - innerZ, cx + innerX, lip, cz + innerZ);
}

function lantern(mesh, x, y, z, size = 1, shade = 5, hanging = false, anchor) {
  const r = .15 * size, h = .46 * size;
  mesh.lamps.push(x, y + h * .53, z, size);
  if (!mesh.detail) return;
  mesh.block(x - r, y, z - r, x + r, y + h, z + r, S.flame, shade, SIDE_FACES);
  // Two turned bezels; a continuous brass cylinder would hide the luminous paper.
  if (mesh.ornate) for (const [low, high] of [[y - .035 * size, y + .060 * size], [y + h - .055 * size, y + h + .025 * size]]) {
    painted(mesh, S.brass, 5, () => lathe(mesh, x, z, [[r * 1.24, low], [r * 1.31, low + .025 * size],
      [r * 1.14, high]], 8, { caps: 0, smooth: true }));
  }
  for (const [yy, cap] of [[y - .045 * size, BOTTOM], [y + h, TOP]]) {
    mesh.block(x - r * 1.27, yy, z - r * 1.27, x + r * 1.27, yy + .056 * size, z + r * 1.27, S.beam, 5, SIDE_FACES | cap);
  }
  if (size >= 1 && mesh.ornate) {
    const w = .022 * size;
    for (const i of [-1, 1]) for (const j of [-1, 1]) {
      const cx = x + i * r, cz = z + j * r;
      const outerSides = (i < 0 ? 8 : 2) | (j < 0 ? 1 : 4);
      mesh.block(cx - w, y, cz - w, cx + w, y + h, cz + w, S.beam, 5, outerSides);
    }
  }
  const base = hanging ? y + h + .05 * size : y - .042 * size;
  const mount = anchor ?? base + (hanging ? .17 : -.16) * size;
  mesh.block(x - .03, Math.min(base, mount), z - .03, x + .03, Math.max(base, mount), z + .03, S.brass, 4, SIDE_FACES);
}

function eaveLantern(mesh, view, u, v, y, size, shade) {
  const mount = y - .18;
  if (mesh.detail) {
    beam(mesh, view, u - .056, mount, v - .055, u + .056, mount + .078, v + .41, S.lacquer, shade);
    painted(mesh, S.lacquer, shade, () => extrude(mesh, view, [[u - .09, mount], [u + .09, mount], [u + .068, mount + .11],
      [u - .068, mount + .11]], v - .072, v + .072, 3));
  }
  const [x, h, z] = view(u, mount - .66 * size, v);
  lantern(mesh, x, h, z, size, shade, true, mount);
}

function rails(mesh, view, a, b, y, shade) {
  if (b - a < .22) return;
  const r = .055, h = .96, v = .08;
  const length = b - a;
  const sides = longSides(view);
  if (!mesh.detail) {
    beam(mesh, view, a, y + h, v - r, b, y + h + .103, v + r, S.lacquer, shade, false, sides | TOP);
    for (const t of length < .45 ? [] : length < 2.8 ? [.5] : [.18, .82]) {
      const u = a + t * length;
      beam(mesh, view, u - .07, y, v - .070, u + .07, y + h, v + .070, S.lacquer, shade, false, sides);
    }
    mesh.obstruction(...area(view(a, y, v - r), view(b, y + h + .1, v + r)));
    return;
  }
  beam(mesh, view, a, y + h, v - r, b, y + h + .103, v + r, S.lacquer, shade, true);
  if (!mesh.inverted) beam(mesh, view, a, y + .389, v - .038, b, y + .468, v + .038, S.beam, shade, true);
  // Walking is intentionally guarded from stepping through a balustrade.
  // Flight and lighting use only the real timbers and gaps above and below.
  mesh.obstruction(...area(view(a, y, v - r), view(b, y + h + .103, v + r)), true);
  const posts = Math.ceil(length / (mesh.inverted ? 2.25 : 1.65));
  for (let i = 0; i <= posts; i++) {
    const u = a + length * i / posts;
    const w = i === 0 || i === posts ? .071 : .041;
    beam(mesh, view, u - w, y, v - w, u + w, y + h + .09, v + w, S.lacquer, shade, true,
      SIDE_FACES | (w > r ? TOP : 0));
    if (mesh.ornate && !mesh.inverted && length > 2.4 && i === 0) {
      const [x,,z]=view(u,y,v), base=y+h+.093;
      painted(mesh,S.brass,5,()=>lathe(mesh,x,z,[[.066,base],[.077,base+.029],[.057,base+.054],
        [.079,base+.098],[.048,base+.15],[0,base+.20]],8,{caps:0,smooth:true}));
    }
  }
}

function screens(mesh, view, a, b, y, h, shade, lit) {
  const d = .19;
  if (b - a < .16) return;
  const material = lit ? S.paper : S.dimPaper;
  if (!mesh.detail) {
    beam(mesh, view, a, y, 0, b, y+h, d, material, shade);
    return;
  }
  const trim = mesh.inverted ? longSides(view) : SIDE_FACES;
  beam(mesh, view, a, y, 0, b, y + .27, d, S.lacquer, shade, false, trim | TOP);
  beam(mesh, view, a, y + h - .18, 0, b, y + h, d, S.beam, shade, false, trim | BOTTOM);
  // One sealed paper panel owns both faces, with no overlapping interior skins.
  beam(mesh, view, a, y + .27, .045, b, y + h - .18, .115, material, shade);
  if (!mesh.inverted) {
    const bays = Math.ceil((b - a) / 2.1);
    for (let i = 1; i < bays; i++) {
      const u = a + (b - a) * i / bays;
      beam(mesh, view, u - .034, y, -.015, u + .048, y + h, .215, S.beam, shade);
    }
  }
  mesh.obstruction(...area(view(a, y, .01), view(b, y + h, d)));
}

function longSides(view) {
  const a = view(0, 0, 0), b = view(1, 0, 0);
  return a[0] !== b[0] ? 5 : 10;
}

// A raised hip tile follows each change of pitch and the lifted corner.
// The open bottom is owned by the roof; a short rounded nose seals the eave.
function hipTile(mesh, path, shade) {
  const [a,b]=path, dx=b[0]-a[0], dz=b[2]-a[2], len=Math.hypot(dx,dz);
  if(len<.001) return;
  const ux=-dz/len, uz=dx/len;
  const rings=path.map(([x,y,z])=>[[-.067,-.007],[-.045,.043],[0,.061],[.045,.043],[.067,-.007]]
    .map(([u,h])=>[x+ux*u,y+h,z+uz*u]));
  mesh.quad(rings[0],S.roof,shade,[-dx,0,-dz]);
  for(let i=1;i<rings.length;i++) for(let j=0;j<4;j++) {
    mesh.quad([rings[i-1][j],rings[i][j],rings[i][j+1],rings[i-1][j+1]], S.roof, shade, UP);
  }
}

function roof(mesh, cx, cz, hx, hz, y, height, shade, { turn = false, hip = .47, roofMask = 0 } = {}) {
  const slope = [
    [hx + .37, hz + .37, y + .065, .24],
    [hx + .08, hz + .08, y + .09, .09],
    [hx * .63, hz * .66, y + height * .32, .025],
    [hx * hip, .10, y + height, .07],
  ];
  // Turn the ridge into the port axis while keeping the curled corners in both LODs.
  const point = turn ? (u, h, v) => [cx - v, h, cz + u] : (u, h, v) => [cx + u, h, cz + v];
  const ring = ([a, b, h, curl]) => [
    point(-a, h + curl, -b), point(0, h, -b), point(a, h + curl, -b),
    point(a, h, 0), point(a, h + curl, b), point(0, h, b),
    point(-a, h + curl, b), point(-a, h, 0),
  ];
  const rims = (mesh.detail ? slope : [slope[0], slope[3]]).map(ring);
  const eave = mesh.detail ? rims[0].map(([x, h, z]) => [x, h - .14, z]) : rims[0];
  const ceiling = ring([hx, hz, y - .18, 0]);
  const surfaces = [];
  for (let j = 0; j < rims.length - 1; j++) for (let i = 0; i < 8; i++) {
    const side = ((i >> 1) + Number(turn)) & 3;
    if (hasDirection(roofMask, side)) continue;
    const k = (i + 1) & 7;
    const a = rims[j][i], b = rims[j][k], c = rims[j + 1][k], d = rims[j + 1][i];
    if (mesh.detail) {
      const material = j ? S.roof : S.lacquer;
      mesh.quad([a, b, c], material, shade, UP);
      mesh.quad([a, c, d], material, shade, UP);
      mesh.skin([a,b,c,d]);
      surfaces.push([[a,b,c,d],UP]);
    } else mesh.quad([a, b, c, d], S.roof, shade, UP);
    if (j === 0) {
      if (mesh.detail) {
        const [nx,nz] = DIRECTIONS[side];
        mesh.quad([a, b, eave[k], eave[i]], S.lacquer, shade, [nx,0,nz]);
        mesh.skin([a,b,eave[k],eave[i]]);
        mesh.skin([eave[i],eave[k],ceiling[k],ceiling[i]]);
        surfaces.push([[eave[i],eave[k],ceiling[k],ceiling[i]],DOWN]);
      }
      mesh.quad([eave[i], eave[k], ceiling[k], ceiling[i]], mesh.detail ? S.beam : S.lacquer, shade, DOWN);
    }
  }
  const ridge = hx * (hip + .025), xR = turn ? .124 : ridge, zR = turn ? ridge : .124;
  if (mesh.detail) {
    const across=(u,h,v)=>point(v,h,u), top=y+height;
    painted(mesh,S.roof,5,()=>extrude(mesh,across,[[-.124,top-.012],[-.124,top+.088],[-.085,top+.16],
      [0,top+.20],[.085,top+.16],[.124,top+.088],[.124,top-.012]],-ridge,ridge));
    if (mesh.ornate) for(let i=0;i<8;i+=2) {
      const side=((i>>1)+Number(turn))&3;
      if(!hasDirection(roofMask,side) && !hasDirection(roofMask,(side+3)&3)) hipTile(mesh,rims.map(r=>r[i]),shade);
    }
  } else mesh.block(cx-xR,y+height-.018,cz-zR,cx+xR,y+height+.20,cz+zR,S.roof,5,SIDE_FACES|TOP);
  const x = turn ? hz : hx, z = turn ? hx : hz;
  mesh.block(cx - x, y - .18, cz - z, cx + x, y, cz + z, S.beam, shade, BOTTOM);
  mesh.obstruction(cx - x, y - .18, cz - z, cx + x, y, cz + z);
  if (mesh.detail) {
    surfaces.push([[ceiling[0], ceiling[2], ceiling[4], ceiling[6]],DOWN]);
    mesh.roofFooting(surfaces);
    const crest = turn ? (u,h,v)=>[cx-v,h,cz+u] : (u,h,v)=>[cx+u,h,cz+v];
    const base=y+height+.16;
    for (const sign of [-1,1]) {
      const end=sign*ridge;
      // Short ridge-end tiles flare out and turn up at the tip. Use two
      // convex sections so the back of the tail never fans over its notch.
      const fin=(profile)=>{
        painted(mesh,S.roof,shade,()=>extrude(mesh,crest,profile.map(([u,h])=>[end+sign*u,base+h]),-.098,.098));
        const front=profile.map(([u,h])=>crest(end+sign*u,base+h,-.098));
        const back=profile.map(([u,h])=>crest(end+sign*u,base+h,.098));
        mesh.skin(front); mesh.skin(back);
        for(let i=0;i<profile.length;i++) { const k=(i+1)%profile.length; mesh.skin([front[i],front[k],back[k],back[i]]); }
      };
      fin([[-.20,-.04],[.06,-.04],[.17,.10],[-.12,.13]]);
      fin([[-.12,.13],[.17,.10],[.23,.32],[.13,.37]]);
    }
  }
  // Only walking uses these inscribed solids. The glider uses the curved skin.
  if (mesh.detail) {
    for (let i = 1; i < slope.length; i++) {
      const [a, b, high] = slope[i], [, , low] = slope[i - 1];
      mesh.obstruction(...area(point(-a + .04, low, -b + .024), point(a - .04, high, b - .024)), true);
    }
    mesh.obstruction(cx - xR, y + height - .018, cz - zR, cx + xR, y + height + .20, cz + zR);
  }
}

function pavilion(mesh, cx, cz, hx, hz, y, shade, module, lighting, cell = {}) {
  const { height, pitch, hip, open } = module;
  const turn = cell.ridgeAxis == null ? module.turn : cell.ridgeAxis === 0;
  for (let d = 0; d < 4; d++) {
    if (hasDirection(cell.hallMask, d)) continue;
    const wallOpen = open;
    const v = frame(cx, cz, hx, hz, d), l = d & 1 ? hz : hx;
    beam(mesh, v, -l, y + height - .25, -.07, l, y + height, .22, S.lacquer, shade, true,
      mesh.detail ? longSides(v) | BOTTOM : 1 << d);
    const u = -l + .12;
    timberColumn(mesh,v,u,.10,y,height,shade);
    const lit = lighting.paper === 'bright' || lighting.paper === 'warm' && d < 2;
    if (!wallOpen) screens(mesh, v, -l + .13, l - .13, y, height, shade, lit);
    else if (!hasDirection(cell.railMask, d)) {
      beam(mesh, v, -l + .13, y + .42, .07, l - .13, y + .51, .19, S.lattice, shade, true, longSides(v) | TOP);
    }
    if (lighting.exits & (1 << d)) {
      eaveLantern(mesh, v, l - .42, -.22, y + height, .93, shade);
    }
  }
  if (cell.hallRoof !== false) roof(mesh, cx, cz, turn ? hz : hx, turn ? hx : hz, y + height, pitch, shade, { hip, turn, roofMask: cell.roofMask });
}

const cornerSides = d => (1 << d) | (1 << ((d + 3) & 3));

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

const wallHeight = style => style === 'gate' ? 3.06 : style === 'arcade' ? 2.96 : 2.79;

// Shared edges use the same height and packed XY endpoints in every tile.
// Only the perimeter gets an eave, including each reentrant courtyard edge.
function joinedHallRoof(mesh, cx, cz, y, mask, shade) {
  const half = TILE / 2, under = y - .18, datum = y + .44;
  const crown = [cx, datum + (mask === 15 ? 0 : .19), cz], bottom = [cx, under, cz];
  const panel = (ps, material, outward) => { mesh.quad(ps, material, shade, outward); mesh.skin(ps); };
  const roofSurfaces = [];
  for (let d = 0; d < 4; d++) {
    const at = frame(cx, cz, half, half, d), [dx, dz] = DIRECTIONS[d];
    const left = [at(-half,datum,0), at(-half,under,0)], right = [at(half,datum,0), at(half,under,0)];
    const joins = hasDirection(mask, d);
    const mid = [at(0,datum,0), at(0,under,0)];
    const spans = joins ? [[left,right]] : [[left,mid],[mid,right]];
    for (const [a,b] of spans) {
      const slope = [a[0], b[0], crown];
      panel(slope, S.roof, UP);
      roofSurfaces.push([slope, UP]);
      panel([a[1], b[1], bottom], S.beam, DOWN);
    }
    if (joins) continue;
    const joinLeft = hasDirection(mask, (d + 3) & 3), joinRight = hasDirection(mask, (d + 1) & 3);
    const lo = -half - (joinLeft ? 0 : .28), hi = half + (joinRight ? 0 : .28);
    const wing = (u,h) => at(u,y+h,-.28);
    const low = [wing(lo,.16),wing(0,.075),wing(hi,.16)];
    const top = [wing(lo,.29),wing(0,.205),wing(hi,.29)];
    const edgeTop = at(0,datum,0), edgeBottom = at(0,under,0);
    // Half-panels meet the matching half on an exposed convex corner.
    for (const [j,a,b] of [[0,left,[edgeTop,edgeBottom]],[1,[edgeTop,edgeBottom],right]]) {
      const slope = [a[0],b[0],top[j+1],top[j]];
      panel(slope,S.roof,UP); roofSurfaces.push([slope,UP]);
      panel([a[1],b[1],low[j+1],low[j]],S.beam,DOWN);
      panel([top[j],top[j+1],low[j+1],low[j]],S.lacquer,[dx,0,dz]);
    }
  }
  mesh.roofFooting(roofSurfaces);
  mesh.obstruction(cx-half,under,cz-half,cx+half,y,cz+half,true);
}

function house(mesh, cx, cz, y, module, cell, shade) {
  const axis = passageAxis(cell.ports), ridgeAxis = cell.ridgeAxis ?? axis, { roof: profile, frame: style } = module;
  const arcade = style === 'arcade', eave = style === 'engawa';
  const edge = module.half - .27, h = cell.role==='great-hall' ? 2.99 : wallHeight(style);
  // Only free-facing galleries get this secondary sliding leaf. The centre
  // remains at least 2.32 m wide even with the leaf in its closed position.
  const door = !mesh.inverted && !cell.hallId && !cell.role && edge >= 2.78 &&
    (style === 'shoji' || style === 'gate') ? [0,1,2,3].find(d => OPEN(cell,d)) : -1;
  for (let d = 0; d < 4; d++) {
    if (hasDirection(cell.hallMask, d)) continue;
    const v = frame(cx, cz, edge, edge, d);
    const left=hasDirection(cell.hallMask,(d+3)&3), right=hasDirection(cell.hallMask,(d+1)&3);
    const a=left?-module.half:-edge, b=right?module.half:edge;
    const open = OPEN(cell, d), lit = paperOn(cell, d);
    beam(mesh, v, a, y + h - .24, -.30, b, y + h, .22, S.lacquer, shade, true,
      mesh.detail ? longSides(v) | BOTTOM : 1 << d);
    // One corner post per wall, not overlapping pairs at the four joins.
    if (!left && eave) timberColumn(mesh,v,-edge+.115,.115,y,h-.22,shade);
    else if (!left) beam(mesh, v, -edge, y, -.04, -edge + .23, y + h - .24, .27, S.lacquer, shade, true,
      mesh.detail ? SIDE_FACES : cornerSides(d));
    if (open || eave) {
      if (d === door) {
        const u = GAP - .25, v = .36;
        const [x,,z] = frame(cx,cz,edge,edge,d)(u,y,v);
        const bounds = leafBox(x, y+.018, z, d);
        if (mesh.detail) {
          const index = mesh.boxes.length / 6;
          mesh.obstruction(...bounds);
          mesh.fixtures.push(x,y+.018,z,SHOJI,index*4+d);
        } else mesh.block(...bounds,S.paper,shade);
        const wall=frame(cx,cz,edge,edge,d);
        beam(mesh,wall,u-LEAF.half-.02,y+LEAF.height+.014,v-.066,
          u+LEAF.half+LEAF.travel+.02,y+LEAF.height+.095,v+.066,S.lacquer,shade,true);
      }
      for (const sign of [-1, 1]) {
        const u = sign * (GAP + .09);
        const openingSide = (d + (sign > 0 ? 3 : 1)) & 3;
        beam(mesh, v, u - .086, y, -.045, u + .086, y + h - .24, .24, S.lacquer, shade, true,
          mesh.detail || eave ? SIDE_FACES : (1 << d) | (1 << openingSide));
        if (mesh.detail && !mesh.inverted) beam(mesh, v, u - .21, y + h - .53, -.13, u + .21, y + h - .24, .33, S.beam, shade);
      }
      if (!eave) {
        screens(mesh, v, a+(left?0:.20), -GAP - .17, y, h - .23, shade, lit);
        screens(mesh, v, GAP + .17, b-(right?0:.05), y, h - .23, shade, lit);
      }
    } else screens(mesh, v, a+(left?0:.20), b-(right?0:.045), y, h - .23, shade, lit);
  }
  if (arcade && !cell.hallId) {
    // An offset spine separates the two full-height lanes, with crossovers at both ends.
    const v = frame(cx, cz, 0, 0, axis);
    beam(mesh, v, .29, y, -1.42, .57, y + h - .16, 1.42, S.lattice, shade, true, SIDE_FACES);
    if (mesh.detail && !mesh.inverted) for (const u of [-.54, 1.00]) {
      beam(mesh, v, u - .044, y + h - .37, -edge, u + .044, y + h - .16, edge, S.lacquer, shade);
    }
  }
  if (cell.hallRoof === false) {
    if (cell.hallMask && cell.role !== 'great-hall') joinedHallRoof(mesh,cx,cz,y+h,cell.hallMask,shade);
    return;
  }
  const pitch = profile === 'lean' ? .48 : profile === 'long' ? .62 : profile === 'pyramid' ? .85 : .68;
  const hip = profile === 'pyramid' ? .31 : profile === 'long' ? .72 : .54;
  roof(mesh, cx, cz, edge + (arcade ? .19 : 0), edge, y + h, pitch, shade, { turn: ridgeAxis === 0, hip, roofMask: cell.roofMask });
  if (profile === 'twin') {
    const v = frame(cx, cz, 0, 0, axis);
    beam(mesh, v, -1.30, y + h + .27, -.55, 1.30, y + h + .70, .55, S.lattice, shade);
    roof(mesh, cx, cz, 1.44, .68, y + h + .70, .59, shade, { turn: ridgeAxis === 1, hip: .74, roofMask: cell.roofMask });
  }
}

function dropEdge(mesh, view, half, y, shade, module) {
  const { span } = module;
  const reach = TILE / 2 - half + .66;
  const [x0, , z0, x1, , z1] = area(view(-span, y, -reach), view(span, y, 0));
  mesh.block(x0,y-.30,z0,x1,y,z1,S.beam,shade,SIDE_FACES|BOTTOM);
  mesh.obstruction(x0,y-.30,z0,x1,y,z1);
  mesh.floor(x0,z0,x1,z1,y);
  rails(mesh, view, -half, -span, y, shade);
  rails(mesh, view, span, half, y, shade);
  beam(mesh, view, -span, y - .20, -reach - .024, span, y - .034, -reach + .021, S.brass, 7);
  // The brass inlay and wood partition the same top face. No hovering decals,
  // depth offset or competing coplanar triangles at either viewing distance.
  const scale=Math.min(1,reach/1.65);
  for (const sign of [-1,1]) {
    const row=(u,v)=>view(sign*u,y,-reach+v*scale);
    const end=reach/scale, bands=[[0,0],[.17,.54],[.32,.69],[.85,1.22],[1.00,1.37],[end,end]];
    for(let i=1;i<bands.length;i++) {
      const [a,b]=bands[i-1],[c,d]=bands[i], inlay=i===2 || i===4;
      mesh.quad([row(0,a),row(.64,b),row(.64,d),row(0,c)],inlay?S.brass:S.board,inlay?7:shade,UP);
    }
    mesh.quad([row(.64,0),row(span,0),row(span,end),row(.64,end)],S.board,shade,UP);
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
  if (type === 'bell') {
    if (!mesh.inverted && !hasDirection(cell.hallMask, dir)) {
      const v = frame(cx, cz, half, half, dir);
      const [x, h, z] = v(OPEN(cell, dir) ? GAP - .09 : Math.min(half - .28, 1.87),
        y + (cell.drop?.dir === dir ? 2.99 : wallHeight(module.frame) - .24), .07);
      fixture(mesh, x, h, z, 1, dir);
    }
    return;
  }
  if (type === 'lantern' || type === 'pair' || type === 'eaves') {
    function railLamp(view, u, v, size) {
      const [x, h, z] = view(u, y + 1.22, v);
      lantern(mesh, x, h, z, size, shade, false, y + 1.063);
    }
    if (cell.drop && type === 'pair') {
      const v = frame(cx, cz, half, half, cell.drop.dir), reach = TILE / 2 - half + .66;
      for (const sign of [-1, 1]) railLamp(v, sign * (module.span - .08), -reach + .18, 1.13);
      return;
    }
    const covered = profile !== 'none';
    const faces = type === 'pair' || type === 'eaves' ? [dir, opposite(dir)] : [dir];
    for (const d of faces) {
      if (hasDirection(cell.railMask | cell.hallMask, d)) continue;
      const open = OPEN(cell, d), v = frame(cx, cz, half, half, d);
      const gap = (cell.runway & (1 << d)) ? half : GAP;
      if (covered) {
        const u = Math.min(half - .58, open ? GAP + .14 : 1.92);
        eaveLantern(mesh, v, u, .11, y + wallHeight(module.frame), type === 'eaves' ? 1.11 : 1.03, shade);
      } else {
        const free = module.frame === 'unrailed' || cell.hallId;
        const u = open ? gap - .08 : Math.min(half - .18, 1.87);
        // Keep a mirrored sconce above its reflected connector rail, away from the tile edge.
        const inset = open ? -Math.min(.43, (TILE / 2 - half) * .52) : .08;
        if (free) beam(mesh, v, u - .073, y, inset - .077, u + .073, y + 1.063, inset + .077,
          S.lacquer, shade, true, SIDE_FACES | TOP);
        railLamp(v, u, inset, 1.05);
      }
    }
    return;
  }
  if (mesh.inverted && type === 'brazier') return;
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
    lantern(mesh, x, yy + 1.25, z, 1.24, shade, false, yy + 1.06);
  }
}

function walkDeck(mesh, cx, cz, y, cell, shade, module) {
  if (cell.hallId) module = { ...module, half: TILE / 2, frame:'shoji',roof:'hip' };
  const { half, frame: style } = module;
  const covered = module.roof !== 'none', guarded = !covered || style === 'engawa';
  const openSpan = style === 'unrailed';
  const depth = cell.role === 'catch' ? .38 : .24;
  const mirror = cell.underside === 'mirror' && !cell.drop && cell.role !== 'catch' ? reflectedMesh(mesh, y - depth * .5) : null;
  const shallow = !mirror || openSpan;
  const portSides = (cell.ports | cell.hallMask) & SIDE_FACES & ~(cell.drop ? 1 << cell.drop.dir : 0);
  // Forward plank owns TOP only: a coffer closes the soffit, or the mirrored
  // upper skin closes it once at y-depth without a coplanar forward BOTTOM.
  if(cell.hallId) hallPaving(mesh,cx,cz,y,shade,depth,SIDE_FACES^portSides,cell.hallMask);
  else plank(mesh,cx-half,cz-half,cx+half,cz+half,y,shade,depth,SIDE_FACES^portSides,true);
  if(mirror && !shallow) mirror.block(cx-half,y-depth,cz-half,cx+half,y,cz+half,S.board,shade,TOP);
  if (shallow) coffer(mesh, cx, cz, half, y, depth, shade, passageAxis(cell.ports));
  function trimRails(view, a, b) {
    rails(mesh, view, a, b, y, shade);
    if (mirror) rails(mirror, view, a, b, y, shade);
  }
  for (let d = 0; d < 4; d++) {
    const v = frame(cx, cz, half, half, d), end = TILE / 2 - half;
    const shared = hasDirection(cell.hallMask ?? 0, d), open = OPEN(cell, d) || shared;
    if (shared) continue;
    const hasRail = !hasDirection(cell.railMask, d);
    if (cell.drop?.dir === d) {
      dropEdge(mesh, v, half, y, shade, module);
      continue;
    }
    if (!open) {
      if (hasRail && !openSpan && guarded) trimRails(v, -half, half);
      if (style === 'stone') beam(mesh, v, -half, y - .40, -.03, half, y - .09, .24, S.stone, shade);
      continue;
    }
    const gap = (cell.runway & (1 << d)) ? half : GAP;
    if (half > gap) {
      for (const [a, b] of [[-half, -gap], [gap, half]]) {
        beam(mesh, v, a, y - depth, 0, b, y, .01, S.beam, shade, false, 1 << d);
        if (hasRail && guarded) trimRails(v, a, b);
      }
    }
    if (end < .001) continue;
    const [x0, , z0, x1, , z1] = area(v(-gap, y, -end), v(gap, y, 0));
    plank(mesh, x0, z0, x1, z1, y, shade, depth, SIDE_FACES & ~((1 << d) | (1 << opposite(d))));
    if (hasRail && !openSpan) for (const side of [-1, 1]) {
      const view = (u, h, w) => v(side * (gap - w), h, -u);
      rails(mesh, view, 0, end, y, shade);
      if (mirror) rails(mirror, view, 0, end, y, shade);
    }
    if (shallow && end > .6 && mesh.detail) {
      const t = Math.min(end * .55, end - .26);
      beam(mesh, v, -gap + .13, y - .444, -t - .096, gap - .13, y - depth, -t + .096,
        S.beam, shade, true, SIDE_FACES | BOTTOM);
    }
  }
  if (covered) {
    house(mesh, cx, cz, y, module, cell, shade);
    if (mirror) house(mirror, cx, cz, y, module, cell, shade);
  }
  dressDeck(mesh, cx, cz, y, module, cell, shade);
  if (mirror) {
    dressDeck(mirror, cx, cz, y, module, cell, shade);
  }
}

const ramp = (length, y, height, apron) => s => y + height * Math.max(0, Math.min(1, (s - apron) / (length - 2 * apron)));

function steps(mesh, point, left, right, length, y, height, dir, apron, depth, shade, joinedDepth = 0, cheeks = 3) {
  const n = Math.ceil(height / (mesh.detail ? .213 : .337)), lift = height / n;
  const rise = ramp(length, y, height, apron), run = (length - 2 * apron) / n;
  const [dx, dz] = DIRECTIONS[dir];
  const uphill = [dx, 0, dz], downhill = [-dx, 0, -dz];
  const a = point(left, y, 0), b = point(right, y, 0);
  const outward = [b[0] - a[0], 0, b[2] - a[2]];
  const faces = [[], []], indices = [];
  function tread(s, lo, t, hi, material, normal, tint = shade) {
    const face = [point(left, lo, s), point(right, lo, s), point(right, hi, t), point(left, hi, t)];
    mesh.quad(face, material, tint, normal);
    mesh.skin(face);
  }
  for (let i = 0; i <= n; i++) {
    const s = i === 0 ? 0 : apron + (i - .5) * run;
    const t = i === n ? length : apron + (i + .5) * run;
    const h = y + lift * i, low = h - depth;
    tread(s, h, t, h, S.board, UP);
    tread(s, low, t, low, S.board, DOWN, Math.max(0, shade - 1));
    if (i) {
      tread(s, h - lift, s, h, S.lacquer, downhill);
      tread(s, low - lift, s, low, S.lacquer, uphill);
    }
    // Both cheeks triangulate the same profile. Split each boundary at its
    // neighbor's tread so the riser corners don't leave a T-junction.
    if (cheeks) {
      const start = faces[cheeks & 1 ? 0 : 1].length, upper = start + 3, lower = start + 1;
      const inLip = i ? start + 4 : upper, outLip = i < n ? start + 4 + Number(i > 0) : lower;
      for (let k = 0; k < 2; k++) if (cheeks & (1 << k)) {
        const face = faces[k], u = k ? right : left;
        face.push(point(u, low, s), point(u, low, t), point(u, h, t), point(u, h, s));
        if (i) face.push(point(u, h - lift, s));
        if (i < n) face.push(point(u, low + lift, t));
      }
      indices.push(start, outLip, inLip, inLip, outLip, start + 2);
      if (i) indices.push(inLip, start + 2, upper);
      if (i < n) indices.push(start, lower, outLip);
    }
    if (mesh.detail) {
      // Match the visible underside exactly. Keep the top of each box under
      // the continuous foot ramp even when the capsule overlaps the next tread.
      const top = Math.min(h, rise(s - .26)) - .008;
      if (top > low) mesh.obstruction(...area(point(left, low, s), point(right, top, t)));
    }
  }
  if (cheeks & 1) mesh.quad(faces[0], S.beam, shade, [-outward[0], 0, -outward[2]], indices);
  if (cheeks & 2) mesh.quad(faces[1], S.beam, shade, outward, indices);
  tread(0, y - depth, 0, y - joinedDepth, S.beam, downhill);
  tread(length, y + height - depth, length, y + height - joinedDepth, S.beam, uphill);
  for (const [from, to] of [[0, apron], [apron, length - apron], [length - apron, length]]) {
    const [x0, , z0, x1, , z1] = area(point(left, y, from), point(right, y, to));
    mesh.floor(x0, z0, x1, z1, rise(from), rise(to), dir);
  }
  return rise;
}

function skyFlight(mesh, cx, cz, y, cell, shade, module) {
  const { dir } = cell, { type, dir: lampDir } = cell.fixture;
  const timber = module.frame === 'timber', truss = module.frame === 'truss';
  const railMaterial = timber ? S.beam : S.lacquer;
  const half = TILE / 2, apron = .84;
  const point = frame(cx, cz, half, half, opposite(dir));
  const depth = .38;
  const rise = steps(mesh, point, -GAP, GAP, TILE, y, LEVEL, dir, apron, depth, shade, .24);
  const stations = [0, apron, TILE - apron, TILE];
  const [dx, dz] = DIRECTIONS[dir];
  const normals = [[0, -1, 0], [dz, 0, -dx], [0, 1, 0], [-dz, 0, dx]];
  function ribbon(u, a, b, low, high, width, material) {
    const rim = s => [point(u - width, rise(s) + low, s), point(u + width, rise(s) + low, s),
      point(u + width, rise(s) + high, s), point(u - width, rise(s) + high, s)];
    const start = rim(a), end = rim(b);
    const face = (ps, normal) => { mesh.quad(ps, material, shade, normal); mesh.skin(ps); };
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) & 3;
      face([start[i], start[j], end[j], end[i]], normals[i]);
    }
    if (a === 0) face(start, [-dx, 0, -dz]);
    if (b === TILE) face(end, [dx, 0, dz]);
  }
  for (let i = 1; i < stations.length; i++) {
    const a = stations[i - 1], b = stations[i];
    for (const sign of [-1, 1]) {
      const u = sign * (GAP - .08);
      ribbon(u, a, b, .96, 1.063, .056, railMaterial);
      if (mesh.detail) {
        ribbon(u, a, b, .387, .462, .039, S.beam);
        const div = Math.ceil((b - a) / .86);
        for (let j = 0; j < div; j++) {
          const s = a + (b - a) * j / div, t = a + (b - a) * (j + 1) / div;
          mesh.obstruction(...area(point(u - .056, rise(s), s), point(u + .056, rise(t) + 1.05, t)), true);
        }
      }
    }
  }
  for (const sign of [-1, 1]) {
    const u = sign * (GAP - .08), count = mesh.detail ? 7 : 3;
    for (let j = 0; j < count; j++) {
      const s = .24 + (TILE - .48) * j / (count - 1), h = rise(s);
      beam(mesh, point, u - .059, h - .135, s - .057, u + .059, h + 1.04, s + .057, railMaterial, shade, true, SIDE_FACES);
      if (truss && (mesh.detail || j === 1)) beam(mesh, point, u - .12, h - .43, s - .10, u + .12, h - .06, s + .10, S.beam, shade, true);
    }
    const pair = type === 'pair' || type === 'eaves';
    if (pair || type === 'lantern' && sign === (lampDir & 1 ? 1 : -1)) {
      const s = (pair ? sign < 0 : Boolean(lampDir & 2)) ? .24 : TILE - .24;
      const [x, h, z] = point(u, rise(s) + 1.22, s);
      lantern(mesh, x, h, z, 1.05, shade, false, rise(s) + 1.063);
    }
  }
  if (type === 'pair' || type === 'lantern' || type === 'eaves') {
    // The top apron is flat in both LODs, so this mount meets the actual tread.
    const mount = y + LEVEL - depth;
    const [x, h, z] = point((lampDir & 1 ? 1 : -1) * (GAP - .26), mount - .55, TILE - .45);
    lantern(mesh, x, h, z, .82, shade, true, mount);
  }
}

function stairTower(mesh, cx, cz, y, cell, shade, module) {
  const half = TILE / 2, f = frame(cx, cz, half, half, cell.dir);
  const front = 2.10, back = 6.35, wall = .26, middle = .17;
  for (const [a, b, h] of [[0, front, y], [back, TILE - wall, y + LEVEL / 2]]) {
    const [x0, , z0, x1, , z1] = area(f(-half + wall, h, a), f(half - wall, h, b));
    plank(mesh, x0, z0, x1, z1, h, shade, .19);
  }
  steps(mesh, (u, h, s) => f(u, h, front + s), -half + wall, -middle, back - front,
    y, LEVEL / 2, opposite(cell.dir), .30, .34, shade, .19, mesh.detail ? 1 : 0);
  if (cell.shaftTop) {
    // The upper socket is sealed for this band. End at the half landing;
    // spanning across the inactive second lane would expose a false exit.
    const landingY = y + LEVEL / 2;
    const atEdge = (u, h, v) => f(u, h, back + v);
    rails(mesh, atEdge, -middle, half - wall, landingY, shade);
    rails(mesh, (u,h,v) => f(-half + wall + u,h,back + v), -.04, .16, landingY, shade);
  } else {
    steps(mesh, (u, h, s) => f(u, h, back - s), middle, half - wall, back - front,
      y + LEVEL / 2, LEVEL / 2, cell.dir, .30, .34, shade, .19, mesh.detail ? 2 : 0);
  }
  beam(mesh, f, -middle, y - .17, front, middle, cell.shaftTop ? y + LEVEL / 2 + 1.063 : y + LEVEL, back, S.lacquer, shade, true);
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
  if (type !== 'none') for (const d of type === 'pair' || type === 'eaves' ? [dir, opposite(dir)] : [dir]) {
    const v = frame(cx, cz, half, half, d);
    eaveLantern(mesh, v, -2.87, -.19, y + 2.82, 1.13, shade);
  }
}

function keepFrame(mesh,cx,cz,y,cell) {
  const { flip } = KEEP_BY_NAME[cell.form];
  const face = cell.orientation ?? (flip ? 5 : 4);
  if (face !== 4) mesh = rigidWriter(mesh, [cx, y + LEVEL * .5, cz], mountRotation[face]);
  // Legacy catalog sockets join a hanging tail to its head independently of
  // free-standing decoration. Its reflection stays within the old socket datum.
  if (flip && face === 4) mesh = reflectedMesh(mesh, y + 1.91);
  return mesh;
}

function keep(mesh, cx, cz, y, cell, shade) {
  const module = KEEP_BY_NAME[cell.form], { hx, hz, lower, upper, finial, flip } = module;
  const depth = .23, pair = cell.underside === 'mirror' && lower === 0 && upper === 0 && !flip;
  mesh = keepFrame(mesh,cx,cz,y,cell);
  const a = hx + .17, b = hz + .17;
  mesh.block(cx - a, y - depth, cz - b, cx + a, y, cz + b, S.lacquer, shade, SIDE_FACES | TOP | (pair ? BOTTOM : 0));
  mesh.obstruction(cx - a, y - depth, cz - b, cx + a, y, cz + b);
  if (!pair) coffer(mesh, cx, cz, a, y, depth, shade, Number(module.turn ?? false), b, .36);
  function shape(writer) {
    pavilion(writer, cx, cz, hx, hz, y, shade, module, cell.lighting, cell);
    if (writer.detail && pair) for (const d of [0, 2]) {
      const view = frame(cx, cz, hx, hz, d);
      beam(writer, view, -.75, y, .20, .75, y + .33, .54, S.beam, shade, true, SIDE_FACES);
      beam(writer, view, -.82, y + .33, .17, .82, y + .415, .59, S.lacquer, shade);
    }
    if (finial) {
      const peak = y + module.height + module.pitch;
      writer.block(cx - .062, peak + .12, cz - .062, cx + .062, peak + .65, cz + .062, S.brass, shade);
      painted(writer, S.brass, shade, () => lathe(writer, cx, cz, [[.19, peak + .29], [.23, peak + .35], [.12, peak + .43],
        [.09, peak + .57], [0, peak + .72]], 8, { caps: 2, smooth: true }));
      writer.obstruction(cx - .22, peak + .28, cz - .22, cx + .22, peak + .74, cz + .22);
    }
  }
  shape(mesh);
  if (pair) shape(reflectedMesh(mesh, y - depth * .5));
  if (upper === 1) {
    const high = y + LEVEL - .21;
    mesh.block(cx - .47, y + module.height + module.pitch - .04, cz - .42, cx + .47, high, cz + .42, S.beam, shade);
    mesh.obstruction(cx-.47,y+module.height+module.pitch-.04,cz-.42,cx+.47,high,cz+.42);
    // The upper pagoda drum flares into a bracket capital at the base of
    // the next tier; four knee braces carry its corners back to the drum.
    const root = y + module.height + module.pitch;
    painted(mesh,S.lacquer,shade,()=>moulding(mesh,cx,cz,.48,.43,
      [[0,root+.06],[.12,root+.18],[.10,high-.12],[.32,high]],0));
    for (const [dx,dz] of [[1,1],[1,-1],[-1,1],[-1,-1]]) {
      structuralTimber(mesh,[cx+dx*.42,root+.10,cz+dz*.38],
        [cx+dx*1.10,high-.04,cz+dz*.99],.095,S.beam,shade);
    }
  }
  if (lower === 2) {
    mesh.block(cx-.31,y-.39,cz-.31,cx+.31,y+.04,cz+.31,S.beam,shade);
    mesh.obstruction(cx-.31,y-.39,cz-.31,cx+.31,y+.04,cz+.31);
  }
}

export function* buildPalaceMesh(cells, detail) {
  const mesh = new PalaceMesh(detail, cells.length);
  // Concentrate fine carving on selected bays in dense palaces. Main roof
  // profiles, rail silhouettes, lighting and collision stay independent of it.
  const carvingPeriod = Math.max(1, Math.ceil(cells.length / 45));
  for (const [i, cell] of cells.entries()) {
    mesh.ornate = detail && Math.abs(7*cell.x + 17*cell.y + 13*cell.z) % carvingPeriod === 0;
    const x = (cell.x + .5) * TILE, z = (cell.z + .5) * TILE, y = cell.y * LEVEL;
    const shade = cell.variation, module = DECK_BY_NAME[cell.form];
    if (cell.kind === 'core') stairTower(mesh, x, z, y, cell, shade, module);
    else if (cell.kind === 'stair') skyFlight(mesh, x, z, y, cell, shade, module);
    else if (cell.kind === 'keep') keep(mesh, x, z, y, cell, shade);
    else walkDeck(mesh, x, z, y, cell, shade, module);
    mechanicalSupports(mesh, x, z, y, cell, shade);
    if (cell.bridgeSpan) suspensionBridge(mesh,cell.bridgeSpan,shade,S);
    if (cell.hallCanopy) {
      const {center:[cx,cz],half:[hx,hz],ridgeAxis}=cell.hallCanopy, turn=ridgeAxis===0;
      roof(mesh,cx,cz,turn?hz:hx,turn?hx:hz,y+2.99,.44,shade,{turn,hip:.60});
    }
    if ((i & 3) === 3) yield;
  }
  const geometry = yield* mesh.finishSteps();
  const { ambient, tint, surface, ...packed } = geometry;
  packed.palette = mesh.materials.slice(0, mesh.vertices);
  packed.fixtures = new Float32Array(mesh.fixtures);
  if (detail) Object.assign(packed, yield* packFlightFaces(mesh));
  else packed.timberInstances = Float32Array.from(mesh.timberInstances);
  return packed;
}
