// Face order and the packed cell are shared by workers, physics and WGSL.
export const FACE = [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
export const CELL = 6, SIDE = 8, FLOOR = -1.5;
export const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
export const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
export const unit = v => { const length = Math.hypot(...v)||1; return v.map(x=>x/length); };
export const local = (basis,v) => basis.map(axis=>dot(axis,v));
export const global = (basis,v) => [0,1,2].map(i=>basis[0][i]*v[0]+basis[1][i]*v[1]+basis[2][i]*v[2]);
export const ROT = [FACE[0],FACE[4],FACE[1],FACE[5]].map(right=>[right,FACE[2],cross(right,FACE[2])]);
export const horizontal = [0,4,1,5];
export const WALK=1, HALL=2, SHAFT=3, TIMBER=7, ATRIUM=8;
export const modules=[], states=[], labels=[], byWord=new Map();
function add(family, sockets){
  const id=modules.length, ports=sockets.flatMap((label,f)=>label?[[f,label]]:[]);
  modules.push({family,ports,sockets});
  const seen=new Set();
  for(let r=0;r<4;r++){
    const row=Array(6).fill(0);
    for(const [f,label] of ports){
      const world=global(ROT[r],FACE[f]);
      row[FACE.findIndex(axis=>dot(world,axis)===1)]=label===SHAFT?SHAFT+r:label;
    }
    const word=id|(r<<6), key=row.join(',');
    const state={id,r,word,ports:row,family};
    byWord.set(word,state);
    if(!seen.has(key)){seen.add(key);states.push(state);labels.push(row);}
  }
}
add('void',[0,0,0,0,0,0]);
// Generate rotational equivalence classes of four edge labels, not room plans.
for(const family of ['gallery','bridge','hall']){
  const radix=family==='hall'?3:2, seen=new Set();
  for(let code=1;code<radix**4;code++){
    const ring=horizontal.map((_,i)=>Math.floor(code/radix**i)%radix);
    const key=Math.min(...ring.map((_,turn)=>ring.reduce((n,v,i)=>n+v*radix**((i+turn)%4),0)));
    if(seen.has(key))continue;
    seen.add(key);
    const sockets=Array(6).fill(0);
    horizontal.forEach((f,i)=>{sockets[f]=ring[i];});
    add(family,sockets);
  }
}
add('stair-foot',[0,0,SHAFT,0,0,WALK]);
add('stair-head',[0,0,0,SHAFT,0,WALK]);
add('pillar',[0,0,TIMBER,TIMBER,0,0]);
// Matching vertical sockets remove both the lower ceiling and upper deck center.
for (const mode of ['atrium-floor', 'atrium-ring']) {
  for (const ring of [[HALL,0,HALL,0],[HALL,HALL,HALL,0],[WALK,HALL,HALL,0],[HALL,HALL,HALL,HALL]]) {
    const sockets = [ring[0],ring[2],0,0,ring[1],ring[3]];
    sockets[mode === 'atrium-floor' ? 2 : 3] = ATRIUM;
    add(mode, sockets);
  }
}
// Reuse every nonempty WALK ring. A bracket may carry a corridor without
// ever turning the vertical TIMBER joint into a walkable shaft.
for(const m of modules.filter(m=>m.family==='bridge')){
  const sockets=m.sockets.slice();sockets[2]=sockets[3]=TIMBER;
  add('pillar',sockets);
}
// Keep existing packed IDs stable. Unlike a capped ring this gallery can pass
// the well through; the bent carries a TIMBER column across two HALL openings.
add('atrium-through',[HALL,HALL,ATRIUM,ATRIUM,0,0]);
add('timber-gate',[HALL,HALL,TIMBER,TIMBER,0,0]);
export const unpack=word=>({id:word&63,rot:(word>>>6)&3,light:(word>>>11)&255,variation:word>>>19});
export function hash(x,y,z,seed=0){
  let h=Math.imul(x,0x1f123bb5)^Math.imul(y,0x5f356495)^Math.imul(z,0x2c1b3c6d)^seed;
  h=Math.imul(h^(h>>>16),0x7feb352d); h=Math.imul(h^(h>>>15),0x846ca68b);return (h^(h>>>16))>>>0;
}
export function seedNumber(text){let h=2166136261; for(const c of text) h=Math.imul(h^c.codePointAt(0),16777619); return h>>>0;}
export function waves(seed) {
  return Array.from({ length: 3 }, (_, band) => [
    hash(band, 0, 37, seed) & 1023,
    hash(band, 1, 37, seed) & 1023,
    hash(band, 2, 37, seed) & 1023,
    0,
  ]);
}

const mix = (a, b, t) => a + (b - a) * t;
const smooth = t => t * t * (3 - 2 * t);

function valueNoise(x, y, z) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  const u = smooth(x - ix), v = smooth(y - iy), w = smooth(z - iz);
  const corner = (dx, dy, dz) => (hash(ix + dx, iy + dy, iz + dz) >>> 8) / 8388608 - 1;
  const row = (dy, dz) => mix(corner(0, dy, dz), corner(1, dy, dz), u);
  return mix(mix(row(0, 0), row(1, 0), v), mix(row(0, 1), row(1, 1), v), w);
}

export function fieldAt(offsets, x, y, z) {
  const [main, detail, warp] = offsets;
  const bend = valueNoise(.028 * x + warp[0], .018 * y + warp[1], .035 * z + warp[2]);
  const mass = valueNoise(.066 * (x + 7 * bend) + main[0], .022 * y + main[1], .058 * (z - 9 * bend) + main[2]);
  const style = valueNoise(.16 * x + detail[0], .091 * y + detail[1], .13 * z + detail[2]);
  const ledge = valueNoise(.082 * x + warp[2], .21 * y + warp[0], .089 * z + warp[1]);
  const density = .12 + .79 * mass + .22 * style + .16 * ledge;
  return { density, hall: density > .39, style };
}
