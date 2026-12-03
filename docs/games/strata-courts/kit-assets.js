import { unpackMeshDetail } from './kit-mesh-codec.js';
import { decodeKitBVH } from './kit-bvh-codec.js';
export { decodeKitBVH };
import { KIT_MODULES, KIT_SDF_SIZE } from './kit-catalog.js';

const assetURL=name=>{const url=new URL(`./assets/${name}`,import.meta.url);url.search=new URL(import.meta.url).search;return url;};
const fail=()=>{throw Error('Incompatible Strata Courts architecture archive');};
export function decodeKitAtlas(buffer){
  buffer=unpackMeshDetail(buffer);
  const h=new Uint32Array(buffer,0,6),[magic,v,i,p,c,n]=h;if(magic!==0x34414b46||c!==0||n!==KIT_MODULES.length||v%2||i%3)fail();
  let off=24;
  const take=(Type,count)=>{const a=new Type(buffer,off,count);off+=a.byteLength;return a;};
  const U=Uint32Array,F=Float32Array;
  const atlas={vertices:take(U,v),indices:take(U,i),pages:take(U,2*p),lods:take(U,12*n),pageBounds:take(F,8*p),normalCones:take(F,4*p),pageMeta:take(U,p),moduleMasks:take(U,n),lodErrors:take(F,3*n)};
  if(off!==buffer.byteLength)fail();return atlas;
}
export function combineKitAtlases(preview,detail){
  const atlas={...detail,lods:detail.lods.slice()};
  for(const key of ['vertices','indices','pages','pageBounds','normalCones','pageMeta']){
    const a=preview[key],b=detail[key],merged=new a.constructor(a.length+b.length);merged.set(a);merged.set(b,a.length);atlas[key]=merged;
  }
  for(let id=0;id<KIT_MODULES.length;id++){
    let at=id*12+8;atlas.lods.set(preview.lods.subarray(at,at+4),at);
  }return atlas;
}
// CPU inspection only. Native rendering uploads the packed words without vertex decoding.
export function unpackKitMeshes(atlas){
  return {modules:KIT_MODULES.map(asset=>{
    const bounds=asset.id?[4,4,4,0,0,0]:[0,0,0,0,0,0];
    const lods=[0,1,2].map(level=>{
      const slot=(asset.id*3+level)*4,start=atlas.lods[slot],num=atlas.lods[slot+1]+atlas.lods[slot+2];
      const remap=new Map(),index=new Uint32Array(atlas.lods[slot+3]*3),p=[],n=[],m=[];let out=0;
      for(let page=start;page<start+num;page++){
        const mat=(atlas.pageMeta[page]>>>8)&255,begin=atlas.pages[2*page],end=begin+atlas.pages[2*page+1];
        for(let i=begin;i<end;i++){
          const v=atlas.indices[i],key=v*256+mat;let local=remap.get(key);
          if(local===undefined){local=m.length;remap.set(key,local);m.push(mat);
            const a=atlas.vertices[v*2],b=atlas.vertices[v*2+1],xyz=[a&65535,a>>>16,b&65535].map(q=>Math.fround(q*4/65535));
            for(let d=0;d<3;d++){p.push(xyz[d]);bounds[d]=Math.min(bounds[d],xyz[d]);bounds[d+3]=Math.max(bounds[d+3],xyz[d]);}
            let x=(b<<8>>24)/127,y=(b>>24)/127,z=1-Math.abs(x)-Math.abs(y);if(z<0){const u=x;x=(1-Math.abs(y))*(u<0?-1:1);y=(1-Math.abs(u))*(y<0?-1:1);}
            const k=127/(Math.hypot(x,y,z)||1);n.push(Math.round(x*k),Math.round(y*k),Math.round(z*k));
          }index[out++]=local;
        }
      }return {position:Float32Array.from(p),normal:Int8Array.from(n),material:Uint8Array.from(m),index};
    });return {...asset,bounds,lods};
  })};
}
export const decodeKitMeshes=buffer=>unpackKitMeshes(decodeKitAtlas(buffer));
async function request(name){const url=assetURL(name),r=await fetch(url);if(!r.ok||!r.body)throw Error(`Asset ${url.pathname}: HTTP ${r.status}`);return r.body;}
const inflate=stream=>new Response(stream.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
async function beginMesh(){
  const reader=(await request('architecture.fkm')).getReader();let tail=new Uint8Array();
  async function take(size){
    const bytes=new Uint8Array(size);let offset=0;
    while(offset<size){if(!tail.length){const next=await reader.read();if(next.done)throw Error('Truncated architecture archive');tail=next.value;}
      const count=Math.min(size-offset,tail.length);bytes.set(tail.subarray(0,count),offset);tail=tail.subarray(count);offset+=count;
    }return bytes;
  }
  try{
    const h=new Uint32Array((await take(20)).buffer);if(h[0]!==0x33474b46||h[1]!==2||h.subarray(2).some(n=>!n||n>128*1024*1024))fail();
    const decode=async n=>decodeKitAtlas(await inflate(new Blob([await take(n)]).stream()));
    const preview=await decode(h[2]);
    let detail, bvh;
    const consumeDetail=()=>detail??=take(h[3]).catch(async error=>{await reader.cancel();throw error;});
    return {
      preview,
      detail:async()=>combineKitAtlases(preview,decodeKitAtlas(await inflate(new Blob([await consumeDetail()]).stream()))),
      bvh:()=>bvh??=consumeDetail().then(()=>take(h[4])).then(bytes=>inflate(new Blob([bytes]).stream())).then(decodeKitBVH).finally(()=>reader.cancel()),
    };
  }catch(error){await reader.cancel();throw error;}
}
let stream,full,meshes,fields,blas;
const startMesh=()=>stream??=beginMesh().catch(e=>{stream=undefined;throw e;});
export function loadKitAtlas(preview=true){
  const start=startMesh();
  if(preview)return start.then(s=>s.preview);
  return full??=start.then(s=>s.detail()).catch(e=>{stream=full=undefined;throw e;});
}
export function loadKitMeshes(){return meshes??=loadKitAtlas(false).then(unpackKitMeshes).catch(e=>{meshes=undefined;throw e;});}
export function loadKitSDF(){return fields??=request('architecture.fks').then(inflate).then(buffer=>{if(buffer.byteLength!==KIT_MODULES.length*KIT_SDF_SIZE**3)fail();return new Int8Array(buffer);}).catch(e=>{fields=undefined;throw e;});}
export function loadKitBVH(){return blas??=startMesh().then(s=>s.bvh()).catch(e=>{blas=stream=undefined;throw e;});}
export async function loadKit(){const [geometry,sdf]=await Promise.all([loadKitMeshes(),loadKitSDF()]);return {...geometry,sdf};}
