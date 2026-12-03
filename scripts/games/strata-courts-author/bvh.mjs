import { quant } from './quantize.mjs';
import { packBVHColumns } from './bvh-codec.mjs';

// Four-way prototype BLAS. The boxes round outwards, never towards a triangle.
export function packBVH(modules){
  const roots=new Uint32Array(modules.length).fill(0xffffffff),nodes=[],tris=[];
  for(const {id,lods:[g]} of modules){
    const coords=Uint16Array.from(g.position,quant),faces=[];
    for(let i=0;i<g.index.length;i+=3){
      const p=[];for(let j=0;j<3;j++)for(let d=0;d<3;d++)p.push(coords[3*g.index[i+j]+d]);
      faces.push({p,mat:g.material[g.index[i]],c:[0,1,2].map(d=>p[d]+p[d+3]+p[d+6])});
    }
    function node(items){
      const index=nodes.length/12;for(let j=0;j<4;j++)nodes.push(0,0,0xffffffff);
      function split(f){
        if(f.length<2)return [f];
        const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];for(const {c} of f)for(let d=0;d<3;d++){lo[d]=Math.min(lo[d],c[d]);hi[d]=Math.max(hi[d],c[d]);}
        const extent=hi.map((x,d)=>x-lo[d]),d=extent.indexOf(Math.max(...extent));f.sort((a,b)=>a.c[d]-b.c[d]);const mid=f.length>>>1;return [f.slice(0,mid),f.slice(mid)];
      }
      const groups=items.length<=8?[items]:split(items).flatMap(split);
      for(const [j,g] of groups.entries()){
        const lo=[65535,65535,65535],hi=[0,0,0];for(const {p} of g)for(let k=0;k<9;k++){const a=k%3;lo[a]=Math.min(lo[a],p[k]);hi[a]=Math.max(hi[a],p[k]);}
        const l=lo.map(v=>Math.floor(v/257)),h=hi.map(v=>Math.ceil(v/257));let ref;
        if(g.length<=8){ref=(0x80000000|(g.length<<24)|(tris.length/5))>>>0;
          for(const {p,mat} of g){for(let k=0;k<8;k+=2)tris.push((p[k]|p[k+1]<<16)>>>0);tris.push((p[8]|mat<<16)>>>0);}
        }else ref=node(g);
        const o=index*12+j*3;nodes[o]=(l[0]|l[1]<<8|l[2]<<16|h[0]<<24)>>>0;nodes[o+1]=h[1]|h[2]<<8;nodes[o+2]=ref;
      }return index;
    }
    if(faces.length)roots[id]=node(faces);
  }
  return packBVHColumns(roots,Uint32Array.from(nodes),Uint32Array.from(tris));
}
