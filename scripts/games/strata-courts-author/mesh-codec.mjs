import { writeColumns } from './columns.mjs';
import { MESH_MAGIC } from '../../../docs/games/strata-courts/kit-mesh-codec.js';

// Winding matters. Index dictionaries never merge permutations, vertices, or normals.
export function packMeshDetail([header,verts,indices,pages,slots,bounds,cones,meta,masks,errors]){
  const dict=[],ids=new Uint32Array(indices.length/3),map=new Map();
  for(let i=0;i<ids.length;i++){
    const a=indices[3*i],b=indices[3*i+1],c=indices[3*i+2],key=`${a}/${b}/${c}`;
    let id=map.get(key);if(id===undefined){id=dict.length/3;map.set(key,id);dict.push(a,b,c);}ids[i]=id;
  }
  return writeColumns(MESH_MAGIC,[[header,4],[verts,8],[Uint32Array.from(dict),12],[ids,4],
    [pages,8],[slots,48],[bounds,32],[cones,16],[meta,4],[masks,4],[errors,12]]);
}
