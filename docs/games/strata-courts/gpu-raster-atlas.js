// The 8-byte quantized vertex is never expanded on the CPU. Raster and lighting
// share this immutable atlas and the same GPU decoder.
export const BUCKETS = [16, 32, 64];
export const bucketOf = triangles => triangles <= 16 ? 0 : triangles <= 32 ? 1 : 2;
export function buffer(device,label,size,usage,data) {
  const b=device.createBuffer({label,size:Math.max(16,Math.ceil(size/4)*4),usage,mappedAtCreation:!!data});
  if(data){new Uint8Array(b.getMappedRange()).set(new Uint8Array(data.buffer,data.byteOffset,data.byteLength));b.unmap();}return b;
}
const worldMask = m => (m&15)|((m&16)<<1)|((m&32)>>1);
export function makeAtlas(device,data,modules) {
  const {vertices,indices,pages,lods,pageBounds,normalCones,pageMeta,moduleMasks,lodErrors}=data;
  if(!pageMeta||!moduleMasks||!lodErrors)throw Error('Missing packed meshlet metadata');
  const count=pages.length/2,lodStart=4,pageStart=lodStart+lods.length,indexStart=pageStart+16*count,vertexStart=indexStart+indices.length;
  if(count>=0x1000000)throw Error('Too many meshlets for a visibility record');
  const words=new Uint32Array(vertexStart+vertices.length),floats=new Float32Array(words.buffer);
  words.set([lodStart,pageStart,indexStart,vertexStart]);words.set(vertices,vertexStart);words.set(indices,indexStart);
  const costs=[],water=[],sealed=[],pageBuckets=new Uint8Array(count),levels=new Uint32Array(lods.length);
  for(let p=0;p<count;p++){
    const first=pages[2*p],n=pages[2*p+1],o=pageStart+16*p,meta=pageMeta[p],bucket=bucketOf(n/3);
    if(!n||n%3||n>192||BUCKETS[bucket]!==((meta>>>16)&255))throw Error(`Invalid meshlet bucket ${p}`);
    pageBuckets[p]=bucket;words.set([first,n,bucket,worldMask(meta)|(meta&0xff00)],o);
    floats.set(pageBounds.subarray(p*8,p*8+3),o+4);floats.set(pageBounds.subarray(p*8+4,p*8+7),o+8);floats.set(normalCones.subarray(p*4,p*4+4),o+12);
  }
  for(const {id,role} of modules){const cost=[0,0,0,0];water[id]=role==='water';sealed[id]=worldMask(moduleMasks[id]);
    for(let l=0;l<3;l++){const o=(id*3+l)*4,first=lods[o],n=lods[o+1]+lods[o+2],sizes=[0,0,0];
      for(let j=0;j<n;j++)sizes[pageBuckets[first+j]]++;
      for(let j=0;j<3;j++)cost[j]=Math.max(cost[j],sizes[j]);cost[3]=Math.max(cost[3],n);
      levels.set([first,n,0,lods[o+3]],o);words.set(levels.subarray(o,o+4),lodStart+o);floats[lodStart+o+2]=lodErrors[id*3+l];
    }costs[id]=cost;
  }
  const geometry=buffer(device,'Packed meshlet / triangle / vertex atlas',words.byteLength,GPUBufferUsage.STORAGE,words);
  return {geometry,costs,water,sealed,levels,pageBuckets,pages,pageMeta,destroy(){geometry.destroy();}};
}
