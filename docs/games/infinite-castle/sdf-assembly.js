import { modules, ROT, FACE, cross, dot, SIDE, unpack } from './sdf-lattice.js';

// The renderer consumes a geometry ID and orientation, then the untouched
// appearance word. A collapsed module already owns its geometry on all faces.
export const orientations = [...ROT];
for (const up of FACE) for (const right of FACE) {
  if (dot(right,up) || up[1]===1) continue;
  orientations.push([right,up,cross(right,up)]);
}
export const shapes = modules;

export function shapeWord(word) {
  const { id, rot } = unpack(word);
  return id | (rot << 16);
}

// Keep the packet and row-update API. Neighbor words no longer affect it.
export function assembleRows(topology, _above, _below, packet=new Uint32Array(2*SIDE**3), row=-1) {
  let changed=false;
  for(let z=0;z<SIDE;z++)for(let y=row<0?0:row;y<=(row<0?SIDE-1:row);y++)for(let x=0;x<SIDE;x++){
    const i=x+y*SIDE+z*SIDE**2, word=topology[i], shape=shapeWord(word);
    if(packet[i*2]!==shape||packet[i*2+1]!==word)changed=true;
    packet[i*2]=shape;
    packet[i*2+1]=word;
  }
  return row<0?packet:changed;
}

// Every brick side is 32 texels. Minimize allocation without assuming a
// device can exceed the guaranteed 256-texel 3D texture dimension.
export function brickLayout(count){
  let best=null,capacity=Infinity;
  for(let x=8;x>=1;x--)for(let y=x;y>=1;y--){
    const z=Math.ceil(count/(x*y)),size=x*y*z;
    if(z<=8 && size<capacity){best=[x,y,z];capacity=size;}
  }
  if(!best)throw new RangeError('Module brick pool exceeds 8 cubed');
  return best;
}
export const atlasGrid=brickLayout(shapes.length);
