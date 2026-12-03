import { writeColumns } from './columns.mjs';
import { BVH_MAGIC } from '../../../docs/games/strata-courts/kit-bvh-codec.js';

const EMPTY=0xffffffff;
export function packBVHColumns(roots,nodes,tris){
  const tree=[],vertices=[],corners=[],materials=[];
  const branches=new Map(),leaves=new Map(),points=new Map();
  function vertex(xy,z){
    // Both unsigned components fit losslessly into a 48-bit JS integer key.
    const key=xy*65536+z;let id=points.get(key);
    if(id===undefined){id=vertices.length/2;points.set(key,id);vertices.push(xy,z);}return id;
  }
  function visit(ref){
    if(ref===EMPTY)return EMPTY;
    if(ref>>>31){
      const count=(ref>>>24)&127,start=5*(ref&0xffffff),end=start+5*count;
      const key=tris.subarray(start,end).join('/');let first=leaves.get(key);
      if(first===undefined){
        first=materials.length;leaves.set(key,first);
        for(let i=start;i<end;i+=5){
          const a=tris[i],b=tris[i+1],c=tris[i+2],d=tris[i+3],e=tris[i+4];
          corners.push(vertex(a,b&65535),vertex(((b>>>16)|(c<<16))>>>0,c>>>16),vertex(d,e&65535));materials.push(e>>>16);
        }
      }
      return (0x80000000|count<<24|first)>>>0;
    }
    const child=nodes.slice(12*ref,12*ref+12);
    for(let i=2;i<12;i+=3)child[i]=visit(child[i]);
    const key=child.join('/');let index=branches.get(key);
    if(index===undefined){index=tree.length/12;branches.set(key,index);tree.push(...child);}return index;
  }
  const sharedRoots=roots.map(visit);
  return writeColumns(BVH_MAGIC,[[sharedRoots,4],[Uint32Array.from(tree),12],
    [Uint32Array.from(vertices),8],[Uint32Array.from(corners),12],[Uint32Array.from(materials),4]]);
}
