// Binary payloads are independent: rooms may be drawn before lighting bricks arrive.
import { KIT_MODULES, KIT_SDF_SIZE } from './kit-catalog.js';

const assetURL=name=>{
  const url=new URL(`./assets/${name}`,import.meta.url);
  url.search=new URL(import.meta.url).search;
  return url;
};
const volume=KIT_SDF_SIZE ** 3;
export function decodeKitAtlas(buffer) {
  const h=new Uint32Array(buffer,0,5);
  if(h[0]!==0x32414b46 || h[4]!==12*KIT_MODULES.length) throw Error('Incompatible Foldlight mesh archive');
  let off=20;
  const take=i=>{const a=new Uint32Array(buffer,off,h[i]);off+=a.byteLength;return a;};
  const result={vertices:take(1),indices:take(2),pages:take(3),lods:take(4)};
  if(off<buffer.byteLength){
    const count=result.pages.length/2;
    result.pageBounds=new Float32Array(buffer,off,count*8);off+=count*32;
    result.normalCones=new Float32Array(buffer,off,count*4);off+=count*16;
  }
  if(off<buffer.byteLength){
    const signature=new Uint32Array(buffer,off,2);off+=8;
    if(signature[0]!==0x31434f46) throw Error('Invalid Foldlight occluder records');
    result.occluderRanges=new Uint32Array(buffer,off,6*KIT_MODULES.length);off+=result.occluderRanges.byteLength;
    result.occluderPatches=new Float32Array(buffer,off,16*signature[1]);off+=result.occluderPatches.byteLength;
  }
  if(off!==buffer.byteLength) throw Error('Trailing mesh archive data');
  return result;
}
// CPU inspection interface. The renderer uses loadKitAtlas() directly, without rebuilding arrays.
export function decodeKitMeshes(buffer) {return unpackKitMeshes(decodeKitAtlas(buffer));}
function unpackKitMeshes(atlas) {
  const bits=atlas.vertices, xyz=new Float32Array(bits.buffer,bits.byteOffset,bits.length);
  return {modules:KIT_MODULES.map(asset=>{
    const bounds=asset.id?[4,4,4,0,0,0]:[0,0,0,0,0,0];
    const lods=[0,1,2].map(level=>{
      const slot=(asset.id*3+level)*4,start=atlas.pages[2*atlas.lods[slot]],size=3*atlas.lods[slot+3];
      const remap=new Map(),index=new Uint32Array(size),p=[],n=[],m=[];
      for(let i=0;i<size;i++){
        const v=atlas.indices[start+i]*4;
        let local=remap.get(v);
        if(local===undefined){
          local=m.length;remap.set(v,local);
          const attr=bits[v+3];m.push(attr>>>24);n.push(attr<<24>>24,attr<<16>>24,attr<<8>>24);
          for(let d=0;d<3;d++){const x=xyz[v+d];p.push(x);bounds[d]=Math.min(bounds[d],x);bounds[d+3]=Math.max(bounds[d+3],x);}
        }
        index[i]=local;
      }
      return {position:Float32Array.from(p),normal:Int8Array.from(n),material:Uint8Array.from(m),index};
    });
    return {...asset,bounds,lods};
  })};
}
async function readArchive(url){
  const response=await fetch(url);
  if(!response.ok) throw Error(`Asset ${url.pathname}: HTTP ${response.status}`);
  return new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}
const atlases=[];
export function loadKitAtlas(preview=true){
  const i=+Boolean(preview),name=i?'architecture-preview.fkm':'architecture.fkm';
  return atlases[i]??=readArchive(assetURL(name)).then(decodeKitAtlas).catch(error=>{atlases[i]=undefined;throw error;});
}
let meshes, fields;
export function loadKitMeshes(){return meshes??=loadKitAtlas(false).then(unpackKitMeshes).catch(error=>{meshes=undefined;throw error;});}
export function loadKitSDF(){return fields??=readArchive(assetURL('architecture.fks')).then(buffer=>{
  if(buffer.byteLength!==KIT_MODULES.length*volume*2) throw Error('Incomplete Foldlight signed distance archive');
  return new Uint16Array(buffer);
}).catch(error=>{fields=undefined;throw error;});}
export async function loadKit(){const [geometry,sdf]=await Promise.all([loadKitMeshes(),loadKitSDF()]);return {...geometry,sdf};}
