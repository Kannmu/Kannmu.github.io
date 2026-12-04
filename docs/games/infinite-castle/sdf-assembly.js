import { modules, ROT, FACE, cross, dot } from './sdf-lattice.js';

// WFC words are compact socket catalogue entries. Resident geometry is a
// separate ABI: geometry id + orientation, then the untouched appearance word.
export const orientations = [...ROT];
for (const up of FACE) for (const right of FACE) {
  if (dot(right,up) || up[1]===1) continue;
  orientations.push([right,up,cross(right,up)]);
}
export const shapes = modules.map(m=>({...m,cap:false,base:false}));
const ids = modules.map((m,id)=>{
  const row=[id,id,id,id];
  if(m.family==='hall'||m.family==='gallery')for(let mask=1;mask<4;mask++){
    row[mask]=shapes.length;
    shapes.push({...m,cap:!!(mask&1),base:!!(mask&2)});
  }
  return row;
});

export function shapeWord(word,above,below) {
  if(!word)return 0;
  const id=word&63;
  // Only like footprints seal together. Atrium wells and stairs must stay open.
  const family=modules[id].family;
  const matches=w=>!!w && modules[w&63].family===family;
  const mask=Number(matches(above)) | (Number(matches(below))<<1);
  return ids[id][mask] | (((word>>>6)&3)<<16);
}

export function assembleRows(topology,above,below,packet=new Uint32Array(1024),row=-1) {
  let changed=false;
  for(let z=0;z<8;z++)for(let y=row<0?0:row;y<=(row<0?7:row);y++)for(let x=0;x<8;x++){
    const i=x+y*8+z*64, w=topology[i];
    const shape=shapeWord(w,y===7?above?.[i-56]:topology[i+8],y===0?below?.[i+56]:topology[i-8]);
    if(packet[i*2]!==shape)changed=true;
    packet[i*2]=shape;
    packet[i*2+1]=w;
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
