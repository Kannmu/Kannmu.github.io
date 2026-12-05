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
// Matching sockets agree on the physical face section, not just occupancy.
export const CLOSED=0, OPEN_WALK=1, HALL=2, SHAFT=3, TIMBER=7, ATRIUM=8, FLOOR_JOIN=9, COVERED_WALK=10;
export const WALK=OPEN_WALK;
export const socketKind = label => Number.isInteger(label) && label >= SHAFT && label < TIMBER ? SHAFT : label;
export const isWalkPort = (label, face) => (face >> 1) === 1 ? socketKind(label) === SHAFT :
  label === OPEN_WALK || label === COVERED_WALK || label === HALL;
export const socketFitsFace = (label, face) => label === CLOSED || isWalkPort(label, face) ||
  ((face >> 1) === 1 && (label === TIMBER || label === ATRIUM || label === FLOOR_JOIN));

// Yaw remains at bits 6-7; the three former reserve bits extend the module ID.
export const TOPOLOGY_MASK = 2047;
export const topologyWord = (id, rot) => (id & 63) | (rot << 6) | ((id & 448) << 2);
export const modules=[], states=[], labels=[], byWord=new Map();
export const stateOf = word => byWord.get(word & TOPOLOGY_MASK);
function add(family, sockets){
  const id=modules.length, ports=sockets.flatMap((label,f)=>label?[[f,label]]:[]);
  if(id>=512 || !sockets.every(socketFitsFace))throw Error(`Invalid module sockets: ${family}`);
  modules.push({family,ports,sockets});
  const seen=new Set();
  for(let r=0;r<4;r++){
    const row=Array(6).fill(CLOSED);
    for(const [f,label] of ports){
      const world=global(ROT[r],FACE[f]);
      row[FACE.findIndex(axis=>dot(world,axis)===1)]=label===SHAFT?SHAFT+r:label;
    }
    const word=topologyWord(id,r), key=row.join(',');
    const state={id,r,word,ports:row,family};
    byWord.set(word,state);
    if(!seen.has(key)){seen.add(key);states.push(state);labels.push(row);}
  }
}
function* rings(alphabet, accept = () => true){
  const radix=alphabet.length;
  for(let code=1;code<radix**4;code++){
    const ring=horizontal.map((_,i)=>Math.floor(code/radix**i)%radix);
    const key=Math.min(...ring.map((_,turn)=>ring.reduce((n,v,i)=>n+v*radix**((i+turn)%4),0)));
    if(code!==key)continue;
    const sockets=Array(6).fill(CLOSED);
    horizontal.forEach((f,i)=>{sockets[f]=alphabet[ring[i]];});
    if(accept(sockets))yield sockets;
  }
}
function vertical(family, sockets, up, down){
  add(family, [sockets[0],sockets[1],up,down,sockets[4],sockets[5]]);
}

add('void',[0,0,0,0,0,0]);
const openRings=[...rings([CLOSED,OPEN_WALK])];
for(const sockets of rings([CLOSED,COVERED_WALK])) add('gallery',sockets);
for(const sockets of openRings) add('bridge',sockets);
for(const sockets of rings([CLOSED,OPEN_WALK,HALL])) add('hall',sockets);
add('stair-foot',[0,0,SHAFT,0,0,OPEN_WALK]);
add('stair-head',[0,0,0,SHAFT,0,OPEN_WALK]);
add('pillar',[0,0,TIMBER,TIMBER,0,0]);
const atriumRings=[[HALL,0,HALL,0],[HALL,HALL,HALL,0],[OPEN_WALK,HALL,HALL,0],[HALL,HALL,HALL,HALL]];
for(const [family,up,down] of [['atrium-floor',ATRIUM,CLOSED],['atrium-ring',CLOSED,ATRIUM]]){
  for(const [a,b,c,d] of atriumRings)vertical(family,[a,c,0,0,b,d],up,down);
}
for(const sockets of openRings) vertical('pillar',sockets,TIMBER,TIMBER);
add('atrium-through',[HALL,HALL,ATRIUM,ATRIUM,0,0]);
add('timber-gate',[HALL,HALL,TIMBER,TIMBER,0,0]);

// Cross horizontal and vertical profiles only where the family can build them.
for(const sockets of rings([CLOSED,OPEN_WALK,COVERED_WALK],s=>s.includes(OPEN_WALK)&&s.includes(COVERED_WALK))) add('porch',sockets);
for(const [up,down] of [[TIMBER,CLOSED],[CLOSED,TIMBER]]){
  for(const sockets of [modules[0].sockets,...openRings]) vertical('pillar',sockets,up,down);
  vertical('timber-gate',[HALL,HALL,0,0,0,0],up,down);
}
for(const [up,down] of [[FLOOR_JOIN,CLOSED],[CLOSED,FLOOR_JOIN],[FLOOR_JOIN,FLOOR_JOIN]]){
  for(const sockets of rings([CLOSED,HALL])) vertical('hall',sockets,up,down);
}
const straightHall=[HALL,HALL,0,0,0,0];
vertical('atrium-floor',straightHall,ATRIUM,FLOOR_JOIN);
vertical('atrium-ring',straightHall,FLOOR_JOIN,ATRIUM);
vertical('timber-gate',straightHall,TIMBER,FLOOR_JOIN);
vertical('timber-gate',straightHall,FLOOR_JOIN,TIMBER);
export const unpack=word=>({id:(word&63)|((word>>>2)&448),rot:(word>>>6)&3,light:(word>>>11)&255,variation:word>>>19});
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

// A horizontal precinct sets sightlines, not modules. Its axis, proportions,
// and offset vary by district; crossing bays migrate between storeys. All
// classes feed weights only. The far field uses the same integer recipe.
function courtAt(phase,x,y,z){
  const px=Math.floor(x+phase[0]),pz=Math.floor(z+phase[2]),level=Math.floor(y+phase[1]);
  const bx=Math.floor(px/16),bz=Math.floor(pz/16),h=hash(bx,phase[1],bz);
  const sx=px-bx*16-7-((h>>>2)%3),sz=pz-bz*16-7-((h>>>5)%3);
  const axis=(h&1)*2,across=axis?sz:sx,along=axis?sx:sz;
  const half=2+((h>>>8)&1),length=5+((h>>>9)&1);
  if(Math.abs(along)>length||Math.abs(across)>half+1)return null;
  const rise=(level+(h>>>12&1))&1,section=Math.floor((level+(h>>>12&1))/2);
  const bay=hash(bx,section,bz,h),crossing=(bay%5)-2;
  const side=(bay&256)?1:-1;
  const stair=across===side*(half-1)&&along===crossing-side;
  const kind=stair?4:Math.abs(across)>=half?3:along===crossing?2:1;
  return {across,along,kind,axis,rise,section};
}

const courtDensity=(base,kind)=>kind===1?Math.min(base,-.37):kind===2?.32+.08*base:kind===3?.42+.18*base:kind===4?.40:base;
export const castleCourtWGSL=`
fn courtAt(p:vec3f,phase:vec3f)->vec3f {
  let q=vec3i(floor(p)+phase);let block=vec2i(floor(vec2f(q.xz)/16.));
  let h=spatialHash(vec3i(block.x,i32(phase.y),block.y),0u);
  let s=q.xz-block*16-vec2i(7)-vec2i(i32((h>>2)%3u),i32((h>>5)%3u));
  let a=select(s,s.yx,(h&1u)!=0u);let half=2+i32((h>>8)&1u);let length=5+i32((h>>9)&1u);
  if(abs(a.y)>length||abs(a.x)>half+1){return vec3f(0.);}
  let section=(q.y+i32((h>>12)&1u))>>1u;
  let bay=spatialHash(vec3i(block.x,section,block.y),h);let crossing=i32(bay%5u)-2;
  let side=select(-1,1,(bay&256u)!=0u);
  var cellKind=0u;
  if(a.x==side*(half-1)&&a.y==crossing-side){cellKind=4u;}
  else if(abs(a.x)>=half){cellKind=3u;}
  else if(a.y==crossing){cellKind=2u;}
  else {cellKind=1u;}
  return vec3f(vec2f(a),f32(cellKind));
}
fn courtDensity(base:f32,court:vec3f)->f32 {
  switch u32(court.z){case 1u:{return min(base,-.37);}case 2u:{return .32+.08*base;}
  case 3u:{return .42+.18*base;}case 4u:{return .40;}default:{return base;}}
}`;

export function fieldAt(offsets, x, y, z) {
  const [main, detail, warp] = offsets;
  const bend = valueNoise(.028 * x + warp[0], .018 * y + warp[1], .035 * z + warp[2]);
  const mass = valueNoise(.066 * (x + 7 * bend) + main[0], .022 * y + main[1], .058 * (z - 9 * bend) + main[2]);
  const style = valueNoise(.16 * x + detail[0], .091 * y + detail[1], .13 * z + detail[2]);
  const ledge = valueNoise(.082 * x + warp[2], .21 * y + warp[0], .089 * z + warp[1]);
  const base = .12 + .79 * mass + .22 * style + .16 * ledge;
  const court = courtAt(main, x, y, z), density = courtDensity(base, court?.kind ?? 0);
  return { density, hall: density > .39, style, court };
}
