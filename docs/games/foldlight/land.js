import { MODULE_CATALOG, STRUCTURAL_MODULES } from './core/catalog.js';
import { CUBE_CORNERS, getMarchingSurface } from './core/marchingCubes.js';
import { CHUNK_HEIGHT as H, CHUNK_SIZE as N } from './core/types.js';

export { H, N };
export const TILE = 6, LAYER = 5.2, WIDTH = TILE * N, EYE = 1.64;
export const coord = (x, z) => `${x},${z}`;
export const mod = (x, n) => ((x % n) + n) % n;
const slot = (x, y, z) => (y * N + mod(z, N)) * N + mod(x, N);
const valid = new Set(STRUCTURAL_MODULES);
export const FORMS = [...new Set(STRUCTURAL_MODULES.map(i => MODULE_CATALOG[i].feature))].filter(f => f !== 'void');
export const formOf = mask => MODULE_CATALOG[mask].feature;

// This is the same six-tetrahedra split used by the visible surface. Inside
// each tetrahedron its four ordered corners interpolate a linear stone field.
const toCorner = [0, 1, 3, 2, 4, 5, 7, 6];
export function density(mask, x, y, z) {
  let hi, mid, lo, a, b;
  if (x >= y && x >= z) { hi = x; a = 1; if (y >= z) { mid = y; lo = z; b = 5; } else { mid = z; lo = y; b = 3; } }
  else if (y >= z) { hi = y; a = 4; if (x >= z) { mid = x; lo = z; b = 5; } else { mid = z; lo = x; b = 6; } }
  else { hi = z; a = 2; if (x >= y) { mid = x; lo = y; b = 3; } else { mid = y; lo = x; b = 6; } }
  return (mask & 1) * (1-hi) + (mask >> toCorner[a] & 1) * (hi-mid) + (mask >> toCorner[b] & 1) * (mid-lo) + (mask >> 6 & 1) * lo;
}

export function incident(vx, vy, vz) {
  return CUBE_CORNERS.flatMap(([dx, dy, dz], bit) => {
    const y = vy - dy;
    return y < 0 || y >= H ? [] : [{ x: vx-dx, y, z: vz-dz, bit }];
  });
}

export function applyEdits(base, cx, cz, edits) {
  const masks = base.slice();
  for (const key of edits) {
    const [vx, vy, vz] = key.split(',').map(Number);
    if (vx < cx*N || vx > (cx+1)*N || vz < cz*N || vz > (cz+1)*N) continue;
    for (const {x,y,z,bit} of incident(vx, vy, vz)) {
      if (Math.floor(x/N) === cx && Math.floor(z/N) === cz) masks[slot(x,y,z)] ^= 1 << bit;
    }
  }
  return masks;
}

// Keep one mesh per chunk. Face indices point back to the very same cells
// used by printing and collisions. Normals need inverse (non-uniform) scale.
const templates = MODULE_CATALOG.map(m => {
  const { positions:p, normals:n } = getMarchingSurface(m.cornerMask);
  const v = Float32Array.from(p, (a, i) => a * (i % 3 === 1 ? LAYER : TILE));
  const normals = new Float32Array(n.length), floors = [];
  for (let i=0; i<v.length; i+=9) {
    const nx=n[i]/TILE, ny=n[i+1]/LAYER, nz=n[i+2]/TILE, l=Math.hypot(nx,ny,nz);
    for (let k=i; k<i+9; k+=3) normals.set([nx/l,ny/l,nz/l], k);
    if (ny/l < .52) continue;
    const ax=v[i], ay=v[i+1], az=v[i+2];
    const bx=v[i+3]-ax, by=v[i+4]-ay, bz=v[i+5]-az;
    const cx=v[i+6]-ax, cy=v[i+7]-ay, cz=v[i+8]-az;
    floors.push({ ax, ay, az, bx, by, bz, cx, cy, cz, inv:1/(bx*cz-cx*bz) });
  }
  return {v,n:normals,floors};
});

export function makeSurface(masks) {
  let len=0;
  for (const m of masks) len += templates[m].v.length;
  const position = new Float32Array(len), normal = new Float32Array(len);
  const tint = new Uint8Array(len), cells = new Uint8Array(len/9);
  const occluded=(px,py,pz)=>{
    if(py<0)return 1;
    const ix=Math.floor(px/TILE), iy=Math.floor(py/LAYER), iz=Math.floor(pz/TILE);
    if(ix<0||ix>=N||iz<0||iz>=N||iy>=H)return 0;
    return density(masks[(iy*N+iz)*N+ix],px/TILE-ix,py/LAYER-iy,pz/TILE-iz)>.5?1:0;
  };
  const shades=new Map();
  let w=0;
  masks.forEach((mask, index) => {
    const {v,n}=templates[mask], y=Math.floor(index/(N*N)), x=index%N, z=Math.floor(index/N)%N;
    const chalk=MODULE_CATALOG[mask].recipe.surfaceMaterial==='plaster';
    const above=y+1<H ? masks[index+N*N] : 0;
    normal.set(n,w); cells.fill(index,w/9,(w+v.length)/9);
    for (let i=0; i<v.length; i+=3) {
      const vx=v[i], vy=v[i+1], vz=v[i+2];
      position[w+i]=x*TILE+vx; position[w+i+1]=y*LAYER+vy; position[w+i+2]=z*TILE+vz;
      // Bake contact shadows at shared vertices, on the worker, not per pixel.
      const shelter=density(above, vx/TILE, .05, vz/TILE);
      const px=position[w+i],py=position[w+i+1],pz=position[w+i+2], nx=n[i],ny=n[i+1],nz=n[i+2];
      const code=(((Math.round(px*2/TILE)*32+Math.round(pz*2/TILE))*8+Math.round(py*2/LAYER))*125)+((Math.sign(nx)+1)*25+(Math.sign(ny)+1)*5+Math.sign(nz)+1);
      let baked=shades.get(code);
      if(baked===undefined){
        const ax=px+nx*.65,ay=py+ny*.65,az=pz+nz*.65;
        let blocked=0;for(const [dx,dy,dz] of rays)blocked+=occluded(ax+dx,ay+dy,az+dz);
        const edge=Math.min(1,px/3,pz/3,(WIDTH-px)/3,(WIDTH-pz)/3);
        baked=1-.40*blocked/rays.length*edge;shades.set(code,baked);
      }
      const ao=baked*(1-.19*shelter*(1-Math.max(0,ny)*.45));
      // Topology, not scattered props, decides which faces expose red clay.
      tint[w+i]=Math.round((chalk?235:196)*ao);
      tint[w+i+1]=Math.round((chalk?227:121)*ao);
      tint[w+i+2]=Math.round((chalk?201:83)*ao);
    }
    w+=v.length;
  });
  return {position,normal,tint,cells};
}

export class Land {
  chunks = new Map();
  constructor(edits = []) { this.edits = new Set(edits); }
  cell(x,y,z) {
    if (y<0) return 255;
    if (y>=H) return 0;
    return this.chunks.get(coord(Math.floor(x/N),Math.floor(z/N)))?.masks[slot(x,y,z)];
  }
  solid(x,y,z) {
    const gx=x/TILE, gy=y/LAYER, gz=z/TILE;
    const ix=Math.floor(gx), iy=Math.floor(gy), iz=Math.floor(gz);
    const mask=this.cell(ix,iy,iz);
    return mask === undefined || density(mask,gx-ix,gy-iy,gz-iz) > .5001;
  }
  floor(x,z,limit=Infinity) {
    const ix=Math.floor(x/TILE), iz=Math.floor(z/TILE), px=x-ix*TILE, pz=z-iz*TILE;
    let best=0;
    for (let iy=0; iy<H && iy*LAYER<=limit+.001; iy++) {
      const mask=this.cell(ix,iy,iz); if (mask===undefined) return undefined;
      for (const t of templates[mask].floors) {
        const dx=px-t.ax, dz=pz-t.az;
        const u=(dx*t.cz-dz*t.cx)*t.inv, v=(t.bx*dz-t.bz*dx)*t.inv;
        if (u<-.0001 || v<-.0001 || u+v>1.0001) continue;
        const h=iy*LAYER+t.ay+t.by*u+t.cy*v;
        if (h<=limit+.001 && h>best) best=h;
      }
    }
    return best;
  }
  canStand(x, foot, z) {
    if (!this.chunks.has(coord(Math.floor(x/WIDTH), Math.floor(z/WIDTH)))) return false;
    for (const [dx,dz] of footprint) {
      for (const dy of [.32,.85,1.38,1.72]) if (this.solid(x+dx,foot+dy,z+dz)) return false;
    }
    return true;
  }
  canFlip(v, player) {
    const [vx,vy,vz]=v;
    if (vy<0 || vy>=H) return false;
    for (const {x,y,z,bit} of incident(vx,vy,vz)) {
      const mask=this.cell(x,y,z);
      if (mask===undefined || !valid.has(mask^(1<<bit))) return false;
      if (player && player.x>x*TILE-.36 && player.x<(x+1)*TILE+.36 && player.z>z*TILE-.36 && player.z<(z+1)*TILE+.36 && player.y+.2>y*LAYER && player.y-EYE<(y+1)*LAYER+.1) return false;
    }
    return true;
  }
  flip(v, player) {
    if (!this.canFlip(v, player)) return [];
    const key=v.join(',');
    if (this.edits.has(key)) this.edits.delete(key); else this.edits.add(key);
    const changed=new Set();
    for (const {x,y,z,bit} of incident(...v)) {
      const chunk=this.chunks.get(coord(Math.floor(x/N),Math.floor(z/N)));
      chunk.masks[slot(x,y,z)]^=1<<bit; changed.add(chunk);
    }
    return [...changed];
  }
  corner(hit, player) {
    const { x,y,z, point }=hit;
    const vertices=CUBE_CORNERS.map(([dx,dy,dz])=>[x+dx,y+dy,z+dz]);
    const distance=v=>(v[0]*TILE-point.x)**2+(v[1]*LAYER-point.y)**2+(v[2]*TILE-point.z)**2;
    return vertices.sort((a,b)=>distance(a)-distance(b)).find(v=>this.canFlip(v,player));
  }
}
const footprint = [[0,0],[.25,0],[-.25,0],[0,.25],[0,-.25]];
const rays=[[0,3.4,0],[2.3,1.65,0],[-2.3,1.65,0],[0,1.65,2.3],[0,1.65,-2.3],[0,6.5,0]];
