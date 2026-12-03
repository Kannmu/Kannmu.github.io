import { readColumns,invalid } from './kit-columns.js';
export const MESH_MAGIC=0x31434d46;
export function unpackMeshDetail(buffer){
  if(buffer.byteLength<4)invalid();
  if(new Uint32Array(buffer,0,1)[0]!==MESH_MAGIC)return buffer;
  const [header,verts,dict,ids,...tail]=readColumns(buffer,MESH_MAGIC,11);
  if(header.length!==6||header[1]!==verts.length||header[2]!==3*ids.length||dict.length%3)invalid();
  const words=6+verts.length+3*ids.length+tail.reduce((n,a)=>n+a.length,0);
  if(words>32*1024*1024)invalid();
  const raw=new Uint32Array(words);raw.set(header);raw.set(verts,6);let off=6+verts.length;
  for(const id of ids){const k=id*3;if(k>=dict.length)invalid();raw[off++]=dict[k];raw[off++]=dict[k+1];raw[off++]=dict[k+2];}
  for(const a of tail){raw.set(a,off);off+=a.length;}return raw.buffer;
}
