import { DIRECTIONS, LEVEL, TILE } from './legacy/grid.js';
import { MeshWriter, POSITION_SCALE, SIDE_FACES, TOP, BOTTOM, extrude, lathe, moulding } from './legacy/kit-mesh.js';
import { DECK_BY_NAME, KEEP_BY_NAME } from './palace-catalog.js';
import { mountRotation, packFlightFaces, reflectedMesh, rigidWriter, roofFooting, structuralTimber, trimmedHandrail } from './palace-solids.js';
import { LEAF, SHOJI, leafBox } from './shoji.js';
import { suspensionBridge } from './suspension-bridge.js';
import { CELL_BOTTOM, CELL_TOP, EAVE_HEIGHT, PLANK_DEPTH, RAIL, paperLantern } from './palace-geometry.js';
import { buildMacroGeometry } from './palace-macro-geometry.js';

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
  // Only WFC-declared physical connections carry load. A dangling ornament
  // is neither a bearing nor a substitute for an unresolved support socket.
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
    this.macroBoxes = [];
    this.macroFaces = [];
    this.railPosts = new Set();
    this.timberInstances = [];
    this.orientedTimbers = [];
    this.bridgeFloors = [];
    this.timberBounds = [Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity];
    this.ornate = detail;
  }
  bridgeFloor(...record) { if (this.detail) this.bridgeFloors.push(...record); }
  orientedBox(center, axes, material, shade, contact = true) {
    this.orientedTimbers.push(...center, ...axes.flat(), material * 8 + shade);
    for (let k = 0; k < 3; k++) {
      const r = (Math.abs(axes[0][k])+Math.abs(axes[1][k])+Math.abs(axes[2][k]))*.5;
      this.timberBounds[k] = Math.min(this.timberBounds[k], center[k]-r);
      this.timberBounds[k+3] = Math.max(this.timberBounds[k+3], center[k]+r);
    }
    if (!this.detail || !contact) return;
    const vertices = Array.from({ length: 8 }, (_, m) => center.map((v,k) =>
      v + axes[0][k]*(m&1 ? .5 : -.5) + axes[1][k]*(m&2 ? .5 : -.5) + axes[2][k]*(m&4 ? .5 : -.5)));
    for (const face of [[0,4,6,2],[1,3,7,5],[0,1,5,4],[2,6,7,3],[0,2,3,1],[4,5,7,6]])
      this.skin(face.map(i => vertices[i]));
  }
  skin(points) {
    if (!this.detail) return;
    const p = points.map(v => v.map(x => Math.round(x * POSITION_SCALE) / POSITION_SCALE));
    for (let i = 1; i < p.length - 1; i++) this.flightFaces.push(...p[0], ...p[i], ...p[i + 1]);
  }
  roofFooting(surfaces) { roofFooting(this,surfaces); }
  macroBox(...box) { this.macroBoxes.push(...box); }
  macroSkin(ps) {
    for(let i=1;i<ps.length-1;i++) this.macroFaces.push(...ps[0],...ps[i],...ps[i+1]);
  }
  claimPost(p) {
    const key=p.map(v=>Math.round(v*POSITION_SCALE)).join(',');
    if(this.railPosts.has(key)) return false;
    this.railPosts.add(key); return true;
  }
  vertexTones(first,material,tones) {
    tones.forEach((v,i)=>{ this.materials[first+i]=material*8+v; });
  }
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
    if (!this.detail && mask === 63 && (material === S.beam || material === S.lacquer) &&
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

function beam(mesh, view, u0, y0, v0, u1, y1, v1, surface, shade, solid = false) {
  const box = area(view(u0, y0, v0), view(u1, y1, v1));
  mesh.block(...box, surface, shade);
  if (solid) mesh.obstruction(...box);
}

function timberColumn(mesh, view, u, v, y, h, shade) {
  const [x,,z] = view(u,y,v), r = .136;
  mesh.macroBox(x-r,y,z-r,x+r,y+h,z+r);
  if (!mesh.detail) {
    beam(mesh, view, u-r,y,v-r,u+r,y+h,v+r,S.lacquer,shade,true);
    return;
  }
  if (mesh.ornate) {
    painted(mesh,S.stone,shade,()=>lathe(mesh,x,z,[[.20,y],[.21,y+.045],[.175,y+.09],[.165,y+.15]],8,{caps:3}));
    painted(mesh,S.lacquer,shade,()=>lathe(mesh,x,z,[[r,y+.15],[r,y+.23],[r*.89,y+h-.28]],8,{caps:3,smooth:true}));
    painted(mesh,S.beam,shade,()=>moulding(mesh,x,z,.15,.15,[[0,y+h-.30],[.05,y+h-.22],
      [.035,y+h-.19],[.13,y+h-.12],[.13,y+h]],3));
  } else {
    mesh.block(x-.20,y,z-.20,x+.20,y+.15,z+.20,S.stone,shade);
    mesh.block(x-r,y+.15,z-r,x+r,y+h-.19,z+r,S.lacquer,shade);
    painted(mesh,S.beam,shade,()=>moulding(mesh,x,z,.20,.20,[[0,y+h-.20],[.08,y+h]],3));
  }
  mesh.obstruction(x-r,y,z-r,x+r,y+h,z+r);
  mesh.obstruction(x-.20,y,z-.20,x+.20,y+.15,z+.20);
  mesh.obstruction(x-.26,y+h-.19,z-.26,x+.26,y+h,z+.26);
}

function plank(mesh, x0, z0, x1, z1, y, shade, depth, sides = SIDE_FACES, coffered = false) {
  mesh.macroBox(x0,y-depth,z0,x1,y,z1);
  mesh.block(x0, y - depth, z0, x1, y, z1, S.beam, shade, sides);
  mesh.block(x0, y - depth, z0, x1, y, z1, S.board, shade, TOP | (coffered ? 0 : BOTTOM));
  mesh.obstruction(x0, y - depth, z0, x1, y, z1);
  mesh.floor(x0, z0, x1, z1, y);
}

function deckSlab(mesh,cx,cz,y,half,cell,shade) {
  const outer=TILE/2, bottom=y-PLANK_DEPTH, ports=cell.ports|cell.hallMask;
  const gap=d=>hasDirection(cell.runway,d)?half:GAP;
  const cuts=new Set([-outer,-half,half,outer]);
  if(cell.hallId){cuts.add(-outer+.084);cuts.add(outer-.084);}
  for(let d=0;d<4;d++) if(hasDirection(ports,d)) {cuts.add(-gap(d));cuts.add(gap(d));}
  const axis=[...cuts].sort((a,b)=>a-b), segments=axis.length-1;
  const occupied=(i,j)=>{
    if(i<0||j<0||i>=segments||j>=segments) return false;
    const x=(axis[i]+axis[i+1])/2,z=(axis[j]+axis[j+1])/2;
    if(Math.abs(x)<half && Math.abs(z)<half) return true;
    const d=Math.abs(x)>Math.abs(z)?(x>0?1:3):(z>0?2:0);
    return cell.drop?.dir!==d && hasDirection(ports,d) && Math.abs(d&1?z:x)<gap(d);
  };
  for(let j=0;j<segments;j++) for(let i=0;i<segments;i++) {
    if(!occupied(i,j)) continue;
    const x0=cx+axis[i],z0=cz+axis[j],x1=cx+axis[i+1],z1=cz+axis[j+1];
    const top=[[x0,y,z0],[x1,y,z0],[x1,y,z1],[x0,y,z1]],low=top.map(([x,,z])=>[x,bottom,z]);
    const border=cell.hallId&&[j===0,i===segments-1,j===segments-1,i===0].some((on,d)=>on&&!hasDirection(cell.hallMask,d));
    mesh.quad(top,cell.hallId?(border?S.lacquer:S.tatami):S.board,shade,UP);
    mesh.quad(low,S.board,shade,DOWN);
    for(let d=0;d<4;d++) {
      const [dx,dz]=DIRECTIONS[d],k=(d+1)&3;
      if(occupied(i+dx,j+dz)) continue;
      const edge=[j===0,i===segments-1,j===segments-1,i===0][d];
      if(edge && hasDirection(cell.flushMask,d)) continue;
      mesh.quad([top[d],top[k],low[k],low[d]],S.beam,shade,[dx,0,dz]);
    }
  }
  function solid(x0,z0,x1,z1) {
    mesh.macroBox(x0,bottom,z0,x1,y,z1);mesh.obstruction(x0,bottom,z0,x1,y,z1);
    mesh.floor(x0,z0,x1,z1,y);
  }
  solid(cx-half,cz-half,cx+half,cz+half);
  if(half<outer) for(let d=0;d<4;d++) if(hasDirection(ports,d)&&cell.drop?.dir!==d) {
    const at=frame(cx,cz,half,half,d),[x,,z,X,,Z]=area(at(-gap(d),y,half-outer),at(gap(d),y,0));
    solid(x,z,X,Z);
  }
}

function coffer(mesh, cx, cz, hx, y, depth, shade, along, hz = hx, limit = .444) {
  const lip = y - depth, low = y - limit, innerX = hx - .19, innerZ = hz - .19;
  const panel = Math.max(low + .045, lip - .066);
  const corner = (x, z, h) => [[cx - x, h, cz - z], [cx + x, h, cz - z], [cx + x, h, cz + z], [cx - x, h, cz + z]];
  const rim = corner(hx, hz, lip), inner = corner(innerX, innerZ, panel);
  mesh.quad(rim,S.beam,shade,UP);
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
  paperLantern(mesh,x,y,z,size,hanging,anchor,S);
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

function rails(mesh, view, a, b, y, shade, socket) {
  if (b-a < 2*RAIL.inset) return;
  const {post:r,inset:v,radius,top,depth}=RAIL;
  const u0=a+v, u1=b-(socket?.flush?r:v);
  const posts=[], count=Math.max(1,Math.ceil((u1-u0)/(mesh.detail?1.72:2.6)));
  for(let i=0;i<=count;i++) {
    const shared=i===count&&socket?.flush;
    if(shared&&!socket.owner) continue;
    const u=u0+(u1-u0)*i/count, w=i===0||i===count?r:.044;
    posts.push([u,w]);
    if(mesh.claimPost(view(u,y,v))) beam(mesh,view,u-w,y,v-w,u+w,y+top,v+w,S.lacquer,shade,true);
  }
  function horizontal(from,to) {
    if(to-from<.002) return;
    beam(mesh,view,from,y+top-depth,v-radius,to,y+top,v+radius,S.lacquer,shade,true);
    if(!mesh.inverted) beam(mesh,view,from,y+.39,v-.038,to,y+.47,v+.038,S.beam,shade,true);
  }
  let from=u0;
  for(const [u,w] of posts) { horizontal(from,u-w); from=u+w; }
  horizontal(from,socket?.flush&&!socket.owner?b:u1);
  mesh.obstruction(...area(view(a,y,v-radius),view(b,y+top,v+radius)),true);
}

function screens(mesh, view, a, b, y, h, shade, lit) {
  const d = .19;
  if (b - a < .16) return;
  const material = lit ? S.paper : S.dimPaper;
  mesh.macroBox(...area(view(a,y,.045),view(b,y+h,.115)));
  if (!mesh.detail) {
    beam(mesh, view, a, y, 0, b, y+h, d, material, shade);
    return;
  }
  const trim = SIDE_FACES;
  beam(mesh, view, a, y, 0, b, y + .27, d, S.lacquer, shade, false, trim | TOP);
  beam(mesh, view, a, y + h - .18, 0, b, y + h, d, S.beam, shade, false, trim | BOTTOM);
  // One sealed paper panel owns both faces, with no overlapping interior skins.
  beam(mesh, view, a, y + .27, .045, b, y + h - .18, .115, material, shade);
  if (!mesh.inverted) {
    const bays = Math.ceil((b - a) / 2.1);
    for (let i = 1; i < bays; i++) {
      const u = a + (b - a) * i / bays;
      beam(mesh, view, u - .034, y, .002, u + .048, y + h, .215, S.beam, shade);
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
  mesh.quad(rings.at(-1),S.roof,shade,[dx,0,dz]);
  for(let i=1;i<rings.length;i++) mesh.quad([rings[i-1][0],rings[i][0],rings[i][4],rings[i-1][4]],S.roof,shade,DOWN);
  for(let i=1;i<rings.length;i++) for(let j=0;j<4;j++) {
    mesh.quad([rings[i-1][j],rings[i][j],rings[i][j+1],rings[i-1][j+1]], S.roof, shade, UP);
  }
}

function roof(mesh, cx, cz, hx, hz, y, height, shade, { turn = false, hip = .47, roofMask = 0, capY = Infinity } = {}) {
  // Fit the pitch in design space, reserving room for the curled ridge ends.
  height = Math.min(height,capY-y-.54);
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
  const eave = rims[0].map(([x, h, z]) => [x, h - .14, z]);
  const ceiling = ring([hx, hz, y - .18, 0]);
  const surfaces = [];
  for (let j = 0; j < rims.length - 1; j++) for (let i = 0; i < 8; i++) {
    const side = ((i >> 1) + Number(turn)) & 3;
    if (hasDirection(roofMask, side)) continue;
    const k = (i + 1) & 7;
    const a = rims[j][i], b = rims[j][k], c = rims[j + 1][k], d = rims[j + 1][i];
    mesh.macroSkin([a,b,c,d]);
    if (mesh.detail) {
      const material = j ? S.roof : S.lacquer;
      mesh.quad([a, b, c], material, shade, UP);
      mesh.quad([a, c, d], material, shade, UP);
      mesh.skin([a,b,c,d]);
      surfaces.push([[a,b,c,d],UP]);
    } else mesh.quad([a, b, c, d], S.roof, shade, UP);
    if (j === 0) {
      const [nx,nz] = DIRECTIONS[side];
      mesh.quad([a, b, eave[k], eave[i]], S.lacquer, shade, [nx,0,nz]);
      if (mesh.detail) {
        mesh.skin([a,b,eave[k],eave[i]]);
        mesh.skin([eave[i],eave[k],ceiling[k],ceiling[i]]);
        surfaces.push([[eave[i],eave[k],ceiling[k],ceiling[i]],DOWN]);
      }
      mesh.quad([eave[i], eave[k], ceiling[k], ceiling[i]], mesh.detail ? S.beam : S.lacquer, shade, DOWN);
    }
  }
  const ridge = hx * (hip + .025), xR = turn ? .124 : ridge, zR = turn ? ridge : .124;
  const crest=rims.at(-1), peak=point(0,y+height+.07,0);
  for(let j=0;j<8;j++) {
    const t=[crest[j],crest[(j+1)&7],peak];
    mesh.quad(t,S.roof,shade,UP); mesh.macroSkin(t); mesh.skin(t);
  }
  if (mesh.detail) {
    const across=(u,h,v)=>point(v,h,u), top=y+height;
    painted(mesh,S.roof,5,()=>extrude(mesh,across,[[-.124,top-.012],[-.124,top+.088],[-.085,top+.16],
      [0,top+.20],[.085,top+.16],[.124,top+.088],[.124,top-.012]],-ridge,ridge));
    if (mesh.ornate) for(let i=0;i<8;i+=2) {
      const side=((i>>1)+Number(turn))&3;
      if(!hasDirection(roofMask,side) && !hasDirection(roofMask,(side+3)&3)) hipTile(mesh,rims.map(r=>r[i]),shade);
    }
  } else mesh.block(cx-xR,y+height-.018,cz-zR,cx+xR,y+height+.20,cz+zR,S.roof,5);
  const x = turn ? hz : hx, z = turn ? hx : hz;
  for(let i=0;i<8;i++) mesh.quad([ceiling[i],ceiling[(i+1)&7],[cx,y-.18,cz]],S.beam,shade,DOWN);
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
      const fin=(profile,sharedEdge)=>{
        painted(mesh,S.roof,shade,()=>extrude(mesh,crest,profile.map(([u,h])=>[end+sign*u,base+h]),-.098,.098,3,1<<sharedEdge));
        const front=profile.map(([u,h])=>crest(end+sign*u,base+h,-.098));
        const back=profile.map(([u,h])=>crest(end+sign*u,base+h,.098));
        mesh.skin(front); mesh.skin(back);
        for(let i=0;i<profile.length;i++) if(i!==sharedEdge) { const k=(i+1)%profile.length; mesh.skin([front[i],front[k],back[k],back[i]]); }
      };
      fin([[-.20,-.04],[.06,-.04],[.17,.10],[-.12,.13]],2);
      fin([[-.12,.13],[.17,.10],[.23,.32],[.13,.37]],0);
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

const wallHeight = () => EAVE_HEIGHT;

// Shared edges use the same height and packed XY endpoints in every tile.
// Only the perimeter gets an eave, including each reentrant courtyard edge.
function joinedHallRoof(mesh, cx, cz, y, mask, shade) {
  // Both ends of a shared edge have identical positions AND segmentation.
  // Only a declared hall joint omits its vertical face; perimeter fascia and
  // soffit terminate at the cell boundary (also at concave courtyard corners).
  const half=TILE/2, bottom=y-.18, rim=y+.29, hub=[cx,y+.62,cz], under=[cx,bottom,cz];
  const surfaces=[];
  for(let d=0;d<4;d++) {
    const at=frame(cx,cz,half,half,d),[dx,dz]=DIRECTIONS[d];
    for (const [a,b] of [[-half,0],[0,half]]) {
      const top=[at(a,rim,0),at(b,rim,0),hub], low=[at(a,bottom,0),at(b,bottom,0),under];
      mesh.quad(top,S.roof,shade,UP); mesh.skin(top); mesh.macroSkin(top); surfaces.push([top,UP]);
      mesh.quad(low,S.beam,shade,DOWN); mesh.skin(low);
      if (!hasDirection(mask,d)) {
        const face=[top[0],top[1],low[1],low[0]];
        mesh.quad(face,S.lacquer,shade,[dx,0,dz]); mesh.skin(face); mesh.macroSkin(face);
      }
    }
  }
  mesh.roofFooting(surfaces);
  mesh.obstruction(cx-half,bottom,cz-half,cx+half,y,cz+half,true);
}

function house(mesh, cx, cz, y, module, cell, shade) {
  const axis = passageAxis(cell.ports), ridgeAxis = cell.ridgeAxis ?? axis, { roof: profile, frame: style } = module;
  const arcade = style === 'arcade', eave = style === 'engawa';
  const edge = module.half - .30, h = EAVE_HEIGHT;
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
          mesh.fixtures.push(x,y+.018,z,SHOJI,d);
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
    if (cell.hallMask && cell.role !== 'great-hall') joinedHallRoof(mesh,cx,cz,y+h,cell.flushMask & cell.hallMask,shade);
    return;
  }
  const capY=y+(cell.clearance?.above ? LEVEL+CELL_TOP : CELL_TOP);
  const pitch = profile === 'lean' ? .48 : profile === 'long' ? .62 : profile === 'pyramid' ? .85 : .68;
  const hip = profile === 'pyramid' ? .31 : profile === 'long' ? .72 : .54;
  roof(mesh, cx, cz, Math.min(3.55,edge + (arcade ? .19 : 0)), Math.min(3.55,edge), y + h, pitch, shade, { turn: ridgeAxis === 0, hip, capY });
  if (profile === 'twin' && cell.clearance?.above) {
    const v = frame(cx, cz, 0, 0, axis);
    beam(mesh, v, -1.30, y + h + .27, -.55, 1.30, y + h + .70, .55, S.lattice, shade);
    roof(mesh, cx, cz, 1.44, .68, y + h + .70, .59, shade, { turn: ridgeAxis === 1, hip: .74, roofMask: cell.roofMask });
  }
}

function dropEdge(mesh, view, half, y, shade, module) {
  const { span } = module;
  const reach = TILE / 2 - half;
  const [x0, , z0, x1, , z1] = area(view(-span, y, -reach), view(span, y, 0));
  mesh.obstruction(x0,y-PLANK_DEPTH,z0,x1,y,z1);
  mesh.macroBox(x0,y-PLANK_DEPTH,z0,x1,y,z1);
  mesh.floor(x0,z0,x1,z1,y);
  rails(mesh, view, -half, -span, y, shade);
  rails(mesh, view, span, half, y, shade);
  beam(mesh, view, -span, y - .20, -reach, span, y - .034, -reach + .045, S.brass, 7);
  // The brass inlay and wood partition the same top face. No hovering decals,
  // depth offset or competing coplanar triangles at either viewing distance.
  const scale=Math.min(1,reach/1.65);
  const end=reach/scale, bands=[[0,0],[.17,.54],[.32,.69],[.85,1.22],[1.00,1.37],[end,end]];
  const lanes=[-span,-.64,0,.64,span];
  const row=(i,j,h)=>view(lanes[i],h,-reach+scale*bands[j][Number(lanes[i]!==0)]);
  for(let i=0;i<4;i++) for(let j=0;j<5;j++) {
    const corners=[[i,j],[i+1,j],[i+1,j+1],[i,j+1]];
    const hi=corners.map(([a,b])=>row(a,b,y)),lo=corners.map(([a,b])=>row(a,b,y-PLANK_DEPTH));
    const inlay=(i===1||i===2)&&(j===1||j===3);
    mesh.quad(hi,inlay?S.brass:S.board,inlay?7:shade,UP); mesh.quad(lo,S.board,shade,DOWN);
    for(let d=0;d<4;d++) if([j===0,i===3,j===4,i===0][d]) {
      const k=(d+1)&3, dx=hi[k][0]-hi[d][0],dz=hi[k][2]-hi[d][2];
      mesh.quad([hi[d],hi[k],lo[k],lo[d]],S.beam,shade,[dz,0,-dx]);
    }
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
      const v = frame(cx, cz, half, half, cell.drop.dir), reach = TILE / 2 - half;
      for (const sign of [-1, 1]) railLamp(v, sign * (module.span - .08), -reach + .23, 1.13);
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
        const inset = open ? Math.max(.21-(TILE/2-half),-Math.min(.43,(TILE/2-half)*.52)) : .08;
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
  const depth = PLANK_DEPTH;
  const mirror = cell.underside === 'mirror' && cell.clearance?.below && !cell.drop && cell.role !== 'catch' ? reflectedMesh(mesh, y - depth * .5) : null;
  const shallow = !mirror || openSpan;
  const portSides = (cell.flushMask ?? 0) & SIDE_FACES;
  deckSlab(mesh,cx,cz,y,half,cell,shade);
  if (shallow) coffer(mesh,cx,cz,half-.036,y,depth-.012,shade,passageAxis(cell.ports));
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
        if (hasRail && guarded) trimRails(v, a===gap?a-2*RAIL.inset:a, b===-gap?b+2*RAIL.inset:b);
      }
    }
    if (end < .001) continue;
    if (hasRail && !openSpan) for (const side of [-1, 1]) {
      const view = (u, h, w) => v(side * (gap - w), h, -u);
      const socket={flush:hasDirection(portSides,d),owner:d===0||d===3};
      rails(mesh, view, -2*RAIL.inset, end, y, shade,socket);
      if (mirror) rails(mirror, view,-2*RAIL.inset,end,y,shade,socket);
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
  const depth=PLANK_DEPTH;
  const rise=steps(mesh,point,-GAP,GAP,TILE,y,LEVEL,dir,apron,depth,shade,0);
  const stations=[0,.24,apron,...[1,2,3,4].map(t=>apron+(TILE-2*apron)*t/5),TILE-apron,TILE-.24,TILE];
  for(const sign of [-1,1]) {
    const u=sign*(GAP-RAIL.inset);
    for(let i=0;i<stations.length;i++) {
      const s=stations[i], end=i===0||i===stations.length-1, r=end?0:RAIL.post, h=rise(s);
      if(!end) {
        beam(mesh,point,u-r,h-.135,s-r,u+r,h+RAIL.top,s+r,railMaterial,shade,true);
        if(truss) beam(mesh,point,u-.12,h-.43,s-.10,u+.12,h-.06,s+.10,S.beam,shade,true);
      }
      if(i===0) continue;
      const t=stations[i-1],prev=i===1?0:RAIL.post;
      for(const [top,w,depth,mat] of [[RAIL.top,RAIL.radius,RAIL.depth,railMaterial],[.47,.038,.08,S.beam]])
        trimmedHandrail(mesh,point(u,rise(t)+top,t),point(u,h+top,s),prev,r,w,depth,mat,shade);
      mesh.obstruction(...area(point(u-RAIL.radius,rise(t),t),point(u+RAIL.radius,h+RAIL.top,s)),true);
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

function cascadeStair(mesh,span,shade) {
  let {from,to,width=5.6,platformHalf=2.8}=span;
  if(from[1]>to[1]) [from,to]=[to,from];
  const dir=DIRECTIONS.findIndex(([dx,dz])=>dx===Math.sign(to[0]-from[0])&&dz===Math.sign(to[2]-from[2]));
  if(dir<0) throw new RangeError('Cascade sockets must align with a cardinal grid axis');
  const [dx,dz]=DIRECTIONS[dir],length=Math.hypot(to[0]-from[0],to[2]-from[2])-2*platformHalf;
  if(length<=0) throw new RangeError('Cascade has overlapping platforms');
  const point=frame(from[0]+dx*platformHalf,from[2]+dz*platformHalf,0,0,opposite(dir));
  const height=to[1]-from[1], flights=Math.max(1,Math.round(height/(LEVEL*.8))),run=length/flights;
  for(let f=0;f<flights;f++) {
    const at=(u,h,s)=>point(u,h,s+f*run),y=from[1]+f*height/flights, apron=Math.min(.92,run*.15);
    const rise=steps(mesh,at,-width/2,width/2,run,y,height/flights,dir,apron,PLANK_DEPTH,shade);
    const count=Math.max(1,Math.ceil((run-2*apron)/1.6));
    const knots=[0,...Array.from({length:count+1},(_,i)=>apron+i*(run-2*apron)/count),run];
    for (const sign of [-1,1]) {
      const u=sign*(width/2-RAIL.inset);
      for(let j=0;j<knots.length;j++) {
        const s=knots[j], h=rise(s),post=j>0&&j<knots.length-1;
        if(post) beam(mesh,at,u-RAIL.post,h-.12,s-RAIL.post,u+RAIL.post,h+RAIL.top,s+RAIL.post,S.lacquer,shade,true);
        if(j){const t=knots[j-1];trimmedHandrail(mesh,at(u,rise(t)+RAIL.top,t),at(u,h+RAIL.top,s),j===1?0:RAIL.post,post?RAIL.post:0,RAIL.radius,RAIL.depth,S.lacquer,shade);}
      }
    }
  }
}

function stairTower(mesh, cx, cz, y, cell, shade, module) {
  const half = TILE / 2, f = frame(cx, cz, half, half, cell.dir);
  const front = 2.10, back = 6.35, wall = .26, middle = .17;
  for (const [a, b, h] of [[0, front, y], [back, TILE - wall, y + LEVEL / 2]]) {
    const [x0, , z0, x1, , z1] = area(f(-half + wall, h, a), f(half - wall, h, b));
    plank(mesh, x0, z0, x1, z1, h, shade, PLANK_DEPTH);
  }
  steps(mesh, (u, h, s) => f(u, h, front + s), -half + wall, -middle, back - front,
    y, LEVEL / 2, opposite(cell.dir), .30, PLANK_DEPTH, shade);
  if (cell.shaftTop) {
    // The upper socket is sealed for this band. End at the half landing;
    // spanning across the inactive second lane would expose a false exit.
    const landingY = y + LEVEL / 2;
    const atEdge = (u, h, v) => f(u, h, back + v);
    rails(mesh, atEdge, -middle, half - wall, landingY, shade);
    rails(mesh, (u,h,v) => f(-half + wall + u,h,back + v), -.04, .16, landingY, shade);
  } else {
    steps(mesh, (u, h, s) => f(u, h, back - s), middle, half - wall, back - front,
      y + LEVEL / 2, LEVEL / 2, cell.dir, .30, PLANK_DEPTH, shade);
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
      if (module.frame === 'court') beam(mesh, v, -half + .05, y, 0, half - .05, y + .69, .16, S.lacquer, shade);
    }
    // Continuous corner posts also conceal the junction of the screen walls.
    beam(mesh, v, -half, y - .12, 0, -half + wall, y + LEVEL - .12, wall, S.lacquer, shade, true);
    beam(mesh, v, -half + wall, y - .14, 0, half - wall, y + .033, wall, S.beam, shade);
  }
  const { type, dir } = cell.fixture;
  if (type !== 'none') for (const d of type === 'pair' || type === 'eaves' ? [dir, opposite(dir)] : [dir]) {
    const v = frame(cx, cz, half, half, d);
    eaveLantern(mesh, v, -2.87, .28, y + 2.82, 1.13, shade);
  }
}

function keepFrame(mesh,cx,cz,y,cell) {
  const { flip } = KEEP_BY_NAME[cell.form];
  const face = cell.orientation ?? (flip ? 5 : 4);
  const pivot=y+(CELL_TOP+CELL_BOTTOM)/2;
  if (face !== 4) mesh = rigidWriter(mesh, [cx, pivot, cz], mountRotation[face]);
  // Legacy catalog sockets join a hanging tail to its head independently of
  // free-standing decoration. Its reflection stays within the old socket datum.
  if (flip && face === 4) mesh = reflectedMesh(mesh,pivot);
  return mesh;
}

function keep(mesh, cx, cz, y, cell, shade) {
  const catalog=KEEP_BY_NAME[cell.form], {lower,upper,finial,flip}=catalog;
  const face=cell.orientation??(flip?5:4), ceiling=cell.clearance?.above ? LEVEL+CELL_TOP : CELL_TOP;
  // A horizontal shrine swaps a plan axis into the short vertical bay. Size
  // the timber plan before building it, not by clipping a completed roof.
  const narrow=(CELL_TOP-CELL_BOTTOM)/2-.46;
  const hx=face===1||face===3?Math.min(catalog.hx,narrow):catalog.hx;
  const hz=face===0||face===2?Math.min(catalog.hz,narrow):catalog.hz;
  const module={...catalog,hx,hz,pitch:Math.min(catalog.pitch,ceiling-catalog.height-(finial?.75:.54))};
  const depth=PLANK_DEPTH, pair=cell.clearance?.below && cell.underside==='mirror' && lower===0 && upper===0 && !flip && face===4;
  mesh = keepFrame(mesh,cx,cz,y,cell);
  const a = hx + .17, b = hz + .17;
  mesh.block(cx - a, y - depth, cz - b, cx + a, y, cz + b, S.lacquer, shade);
  mesh.obstruction(cx - a, y - depth, cz - b, cx + a, y, cz + b);
  mesh.macroBox(cx-a,y-depth,cz-b,cx+a,y,cz+b);
  if (!pair) coffer(mesh,cx,cz,a-.036,y,depth-.012,shade,Number(module.turn??false),b-.036,.36);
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
        [.09, peak + .57], [0, peak + .72]], 8, { caps: 3, smooth: true }));
      writer.obstruction(cx - .22, peak + .28, cz - .22, cx + .22, peak + .74, cz + .22);
    }
  }
  shape(mesh);
  if (pair) shape(reflectedMesh(mesh, y - depth * .5));
  if (upper === 1) {
    const high = y + (cell.clearance?.above ? LEVEL-PLANK_DEPTH : CELL_TOP-.01);
    mesh.block(cx - .47, y + module.height + module.pitch - .04, cz - .42, cx + .47, high, cz + .42, S.beam, shade);
    mesh.obstruction(cx-.47,y+module.height+module.pitch-.04,cz-.42,cx+.47,high,cz+.42);
    // The upper pagoda drum flares into a bracket capital at the base of
    // the next tier; four knee braces carry its corners back to the drum.
    const root = y + module.height + module.pitch;
    painted(mesh,S.lacquer,shade,()=>moulding(mesh,cx,cz,.48,.43,
      [[0,root+.06],[.12,root+.18],[.10,high-.12],[.32,high]],3));
    for (const [dx,dz] of [[1,1],[1,-1],[-1,1],[-1,-1]]) {
      structuralTimber(mesh,[cx+dx*.42,root+.10,cz+dz*.38],
        [cx+dx*1.10,high-.145,cz+dz*.99],.095,S.beam,shade);
    }
  }
  if (lower === 2) {
    mesh.block(cx-.31,y-.39,cz-.31,cx+.31,y+.04,cz+.31,S.beam,shade);
    mesh.obstruction(cx-.31,y-.39,cz-.31,cx+.31,y+.04,cz+.31);
  }
}

function mountedGallery(mesh,cx,cz,y,cell,shade,face) {
  // A full-length bay along the unrotated horizontal tangent. Its narrow
  // transverse plan sits wholly within the 4.2 m vertical bay after rotation.
  const alongZ=face===1||face===3,hx=alongZ?1.82:TILE/2,hz=alongZ?TILE/2:1.82;
  plank(mesh,cx-hx,cz-hz,cx+hx,cz+hz,y,shade,PLANK_DEPTH,SIDE_FACES & ~(cell.flushMask??0));
  for(let d=0;d<4;d++) {
    const at=frame(cx,cz,hx,hz,d), extent=d&1?hz:hx;
    if(OPEN(cell,d)) continue;
    rails(mesh,at,-extent,extent,y,shade);
    if(extent!==TILE/2) continue;
    for(const u of [-2.9,0,2.9]) timberColumn(mesh,at,u,.30,y,EAVE_HEIGHT,shade);
    eaveLantern(mesh,at,1.52,.23,y+EAVE_HEIGHT,1.05,shade);
  }
  roof(mesh,cx,cz,3.54,1.64,y+EAVE_HEIGHT,.52,shade,{turn:alongZ,hip:.74,capY:y+CELL_TOP});
}

export function* buildPalaceMesh(cells, detail, macro = {}) {
  const mesh = new PalaceMesh(detail, cells.length);
  // Concentrate fine carving on selected bays in dense palaces. Main roof
  // profiles, rail silhouettes, lighting and collision stay independent of it.
  const carvingPeriod = Math.max(1, Math.ceil(cells.length / 45));
  for (const [i, cell] of cells.entries()) {
    mesh.ornate = detail && Math.abs(7*cell.x + 17*cell.y + 13*cell.z) % carvingPeriod === 0;
    const x = (cell.x + .5) * TILE, z = (cell.z + .5) * TILE, y = cell.y * LEVEL;
    const shade = cell.variation, module = DECK_BY_NAME[cell.form];
    if(cell.macroMember) {
      mechanicalSupports(mesh,x,z,y,cell,shade);
      continue;
    }
    const face=cell.mountFace??cell.orientation??4;
    const mounted=cell.kind!=='keep'&&face!==4;
    const writer=mounted?rigidWriter(mesh,[x,y+(CELL_BOTTOM+CELL_TOP)/2,z],mountRotation[face],false,true):mesh;
    if (cell.kind === 'core') stairTower(writer, x, z, y, cell, shade, module);
    else if (cell.kind === 'stair') skyFlight(writer, x, z, y, cell, shade, module);
    else if (cell.kind === 'keep') keep(mesh, x, z, y, cell, shade);
    else if(mounted && face<4 && !(cell.clearance?.above&&cell.clearance?.below)) mountedGallery(writer,x,z,y,cell,shade,face);
    else walkDeck(writer, x, z, y, cell, shade, module);
    mechanicalSupports(mesh, x, z, y, cell, shade);
    const span=cell.span??cell.bridgeSpan;
    // A macro ownership tag alone is not a second bridge. Only an explicit
    // local span supplies endpoints; reserved macro bridges use their parts.
    if(span?.from && span?.to) {
      if(span.type==='cascade') cascadeStair(writer,span,shade);
      else suspensionBridge(writer,span,shade,S);
    }
    if (cell.hallCanopy) {
      const {center:[cx,cz],half:[hx,hz],ridgeAxis}=cell.hallCanopy, turn=ridgeAxis===0;
      roof(writer,cx,cz,(turn?hz:hx)-.19,(turn?hx:hz)-.19,y+EAVE_HEIGHT,.44,shade,{turn,hip:.60,capY:y+CELL_TOP});
    }
    if ((i & 3) === 3) yield;
  }
  if(macro.parts?.length) yield* buildMacroGeometry(mesh,macro.parts,macro.origin,S);
  const geometry = yield* mesh.finishSteps();
  const { ambient, tint, surface, ...packed } = geometry;
  packed.palette = mesh.materials.slice(0, mesh.vertices);
  packed.fixtures = new Float32Array(mesh.fixtures);
  packed.macroBoxes = Float32Array.from(mesh.macroBoxes);
  packed.macroFaces = Float32Array.from(mesh.macroFaces);
  if (detail) Object.assign(packed, yield* packFlightFaces(mesh));
  packed.timberInstances = Float32Array.from(mesh.timberInstances);
  packed.orientedTimbers = Float32Array.from(mesh.orientedTimbers);
  packed.bridgeFloors = Float32Array.from(mesh.bridgeFloors);
  if (packed.orientedTimbers.length) for (let k=0;k<3;k++) {
    packed.bounds[k] = Math.min(packed.bounds[k], mesh.timberBounds[k]);
    packed.bounds[k+3] = Math.max(packed.bounds[k+3], mesh.timberBounds[k+3]);
  }
  return packed;
}
