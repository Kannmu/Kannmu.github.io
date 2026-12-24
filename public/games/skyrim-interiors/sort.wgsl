// Stable LSD radix sort. One tile holds four consecutive rows of 256 keys.
// Each bin's membership bitset gives deterministic rank even on tied depths.
@group(0) @binding(0) var<storage,read> inputKeys:array<vec2u>;
@group(0) @binding(1) var<storage,read_write> outputKeys:array<vec2u>;
@group(0) @binding(2) var<storage,read_write> offsets:array<u32>;
@group(0) @binding(3) var<uniform> shift:u32;
var<workgroup> bins:array<atomic<u32>,16>;
fn digit(k:u32)->u32 {return (k>>shift)&15u;}
@compute @workgroup_size(256)
fn histogram(@builtin(workgroup_id) group:vec3u,@builtin(local_invocation_index) lane:u32){
  let tiles=arrayLength(&inputKeys)/1024u;
  for(var r=0u;r<4u;r++){atomicAdd(&bins[digit(inputKeys[group.x*1024u+r*256u+lane].x)],1u);}
  workgroupBarrier();
  if lane<16u {offsets[lane*tiles+group.x]=atomicLoad(&bins[lane]);}
}
var<workgroup> scan:array<u32,256>;
@compute @workgroup_size(256)
fn prefix(@builtin(workgroup_id) group:vec3u,@builtin(local_invocation_index) lane:u32) {
  let tiles=arrayLength(&inputKeys)/1024u;
  let stride=(tiles+255u)/256u;
  let lo=lane*stride;
  let hi=min(tiles,lo+stride);
  let base=group.x*tiles;
  var sum=0u;
  for(var i=lo;i<hi;i++){sum+=offsets[base+i];}
  scan[lane]=sum;
  workgroupBarrier();
  for(var s=1u;s<256u;s*=2u){
    let prev=scan[(lane+256u-s)&255u];
    workgroupBarrier();
    if lane>=s {scan[lane]+=prev;}
    workgroupBarrier();
  }
  var cursor=scan[lane]-sum;
  for(var i=lo;i<hi;i++){
    let count=offsets[base+i];
    offsets[base+i]=cursor;
    cursor+=count;
  }
  if lane==255u {offsets[tiles*16u+group.x]=scan[lane];}
}
var<workgroup> members:array<atomic<u32>,512>;
var<workgroup> starts:array<u32,16>;
var<workgroup> rowRank:array<u32,512>;
@compute @workgroup_size(256)
fn scatter(@builtin(workgroup_id) group:vec3u,@builtin(local_invocation_index) lane:u32){
  let tiles=arrayLength(&inputKeys)/1024u;
  var pairs:array<vec2u,4>;
  for(var r=0u;r<4u;r++){
    let j=lane+r*256u;
    let k=inputKeys[group.x*1024u+j];
    pairs[r]=k;
    atomicOr(&members[32u*digit(k.x)+j/32u],1u<<(j&31u));
  }
  if lane<16u {
    var base=offsets[tiles*lane+group.x];
    for(var i=0u;i<lane;i++){base+=offsets[tiles*16u+i];}
    starts[lane]=base;
  }
  workgroupBarrier();
  if lane<64u {
    let bin=lane/4u;
    let row=lane%4u;
    var start=starts[bin];
    for(var i=0u;i<8u*(row+1u);i++){
      let m=bin*32u+i;
      if i>=row*8u {rowRank[m]=start;}
      start+=countOneBits(atomicLoad(&members[m]));
    }
  }
  workgroupBarrier();
  for(var r=0u;r<4u;r++){
    let k=pairs[r];
    let m=32u*digit(k.x)+r*8u+lane/32u;
    let before=atomicLoad(&members[m])&((1u<<(lane&31u))-1u);
    outputKeys[rowRank[m]+countOneBits(before)]=k;
  }
}
