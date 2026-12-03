// Same packed mesh, instance and frame formats in the vertex puller and lighting.
const resources = (group, writable = false) => `
struct VbFrame { eye:vec4f,right:vec4f,up:vec4f,forward:vec4f,lens:vec4f,size:vec4f,flags:vec4u,style:vec4f,buckets:vec4u,ripples:array<vec4f,8> }
@group(${group}) @binding(0) var<uniform> vbCam:VbFrame;
@group(${group}) @binding(1) var<storage,${writable?'read_write':'read'}> vbWorld:array<u32>;
@group(${group}) @binding(2) var<storage,read> vbGeo:array<u32>;
@group(${group}) @binding(3) var<storage,${writable?'read_write':'read'}> vbList:array<vec2u>;
fn vbHead(i:u32)->u32{return ((i&0xfffffu)>>9u)*2064u;}
fn vbTile(i:u32)->u32{return vbHead(i)+16u+(i&511u)*4u;}
fn vbVec(o:u32)->vec3f{return bitcast<vec3f>(vec3u(vbGeo[o],vbGeo[o+1u],vbGeo[o+2u]));}
fn vbPage(p:u32)->u32{return vbGeo[1]+16u*p;}
fn vbIndex(p:u32,k:u32)->u32{return vbGeo[vbGeo[2]+vbGeo[vbPage(p)]+k];}
fn vbVertex(index:u32)->u32{return vbGeo[3]+2u*index;}
fn vbPoint(o:u32)->vec3f{let xy=vbGeo[o];return vec3f(f32(xy&65535u),f32(xy>>16u),f32(vbGeo[o+1u]&65535u))*(4./65535.);}
fn vbNormal(o:u32)->vec3f{let e=unpack4x8snorm(vbGeo[o+1u]).zw;var n=vec3f(e,1.-abs(e.x)-abs(e.y));let t=max(-n.z,0.);n.x+=select(t,-t,n.x>=0.);n.y+=select(t,-t,n.y>=0.);return normalize(n);}
fn vbQuarter(p:vec3f,r:u32)->vec3f{switch r {case 1u:{return vec3f(-p.z,p.y,p.x);}case 2u:{return vec3f(-p.x,p.y,-p.z);}case 3u:{return vec3f(p.z,p.y,-p.x);}default:{return p;}}}
fn vbChunk(h:u32)->vec3f{return bitcast<vec3f>(vec3u(vbWorld[h],vbWorld[h+1u],vbWorld[h+2u]));}
fn vbAnchor(i:u32)->vec3f{let t=vbWorld[vbTile(i)];return vbChunk(vbHead(i))+4.*vec3f(f32(t&7u),f32((t>>6u)&7u),f32((t>>3u)&7u));}
fn vbCode(i:u32)->u32{return vbWorld[vbTile(i)+1u];}
fn vbView(p:vec3f)->vec3f{let d=p-vbCam.eye.xyz;return vec3f(dot(d,vbCam.right.xyz),dot(d,vbCam.up.xyz),dot(d,vbCam.forward.xyz));}
fn vbLOD(i:u32)->u32{let z=max(1.,length(vbView(vbAnchor(i)+2.))-3.56);if z<=5.{return 0u;}
  let desc=vbGeo[0]+12u*((vbCode(i)&255u)-1u);let px=vbCam.size.y/(2.*vbCam.lens.y*z);let tolerance=vbCam.right.w;
  if bitcast<f32>(vbGeo[desc+10u])*px<=tolerance && 4.*px<=96.*tolerance{return 2u;}
  if bitcast<f32>(vbGeo[desc+6u])*px<=tolerance && 4.*px<=196.*tolerance{return 1u;}return 0u;}
fn vbPosition(o:u32,anchor:vec3f,r:u32)->vec3f{return anchor+2.+vbQuarter(vbPoint(o)-2.,r);}
`;
export const vertex = resources(0) + `
override PRIMER:bool=false;
struct VbOut {@builtin(position) clip:vec4f,@location(0) @interpolate(flat) id:u32}
@vertex fn pull(@builtin(vertex_index) v:u32,@builtin(instance_index) inst:u32)->VbOut {
  var out=VbOut(vec4f(0,0,-1,1),0u);
  if PRIMER && v>=1728u {let j=v-1728u;return VbOut(vec4f(vec2f(f32((j<<1u)&2u),f32(j&2u))*2.-1.,0.,1.),0u);}
  let cmd=v/192u;let k=v%192u;let bucket=cmd%3u;let bank=cmd/3u;
  let list=bank*vbCam.buckets.w+vbCam.buckets[bucket]+inst;
  let item=vbList[list];let i=item.x;let page=item.y&0x00ffffffu;let lod=item.y>>24u;
  if !PRIMER && bank<2u {
    let h=vbHead(i);if (i>>20u)!=vbWorld[h+5u] || vbWorld[h+7u]==0u || vbLOD(i)!=lod{return out;}
  }
  if k>=vbGeo[vbPage(page)+1u]{return out;}
  let index=vbIndex(page,k);if (vbGeo[vbPage(page)+3u] & vbWorld[vbTile(i)+2u])!=0u{return out;}
  let o=vbVertex(index);let r=(vbCode(i)>>8u)&3u;let c=vbView(vbPosition(o,vbAnchor(i),r));
  out.clip=vec4f(c.xy/vbCam.lens.xy,vbCam.lens.z,c.z);out.id=1u+(list<<6u)+k/3u;return out;
}
@fragment fn visibilityPixel(in:VbOut)->@location(0) u32{return in.id;}
`;
export const visibilitySurface = resources(1) + `
@group(1) @binding(4) var vbID:texture_2d<u32>;
@group(1) @binding(5) var vbDepth:texture_depth_2d;
struct VisibilityHit { position:vec3f, normal:vec3f, albedo:f32, roughness:f32, material:u32, valid:bool, bary:vec3f, front:bool }
fn readSurface(pixel:vec2i)->VisibilityHit {
  var hit:VisibilityHit;let id=textureLoad(vbID,pixel,0).x;let d=textureLoad(vbDepth,pixel,0);
  if id==0u || d<=0.{return hit;}hit.valid=true;
  let uv=((vec2f(pixel)+.5)/vbCam.size.xy*2.-1.)*vbCam.lens.xy;
  let ray=vbCam.forward.xyz+vbCam.right.xyz*uv.x-vbCam.up.xyz*uv.y;
  hit.position=vbCam.eye.xyz+ray*(vbCam.lens.z/d);
  let item=vbList[(id-1u)>>6u];let p=item.y&0x00ffffffu;let k=((id-1u)&63u)*3u;
  let r=(vbCode(item.x)>>8u)&3u;let anchor=vbAnchor(item.x);
  let a=vbVertex(vbIndex(p,k));let b=vbVertex(vbIndex(p,k+1u));let c=vbVertex(vbIndex(p,k+2u));
  let va=vbPosition(a,anchor,r); let ab=vbQuarter(vbPoint(b)-vbPoint(a),r);let ac=vbQuarter(vbPoint(c)-vbPoint(a),r);
  let n=cross(ab,ac);let inv=1./max(dot(n,n),1e-20);let q=hit.position-va;
  let u=dot(cross(q,ac),n)*inv;let v=dot(cross(ab,q),n)*inv;hit.bary=vec3f(1.-u-v,u,v);hit.front=dot(n,ray)<0.;
  let na=vbNormal(a);let nb=vbNormal(b);let nc=vbNormal(c);
  hit.normal=normalize(vbQuarter(na*hit.bary.x+nb*u+nc*v,r)); hit.material=(vbGeo[vbPage(p)+3u]>>8u)&255u;
  hit.albedo=.84;hit.roughness=.88;
  if hit.material==1u {
    let t=vbCam.eye.w;let w=hit.position.xz+vbCam.style.xy;
    var slope=vec2f(.032*cos(dot(w,vec2f(40,24))*.0245436926+t),.026*sin(dot(w,vec2f(24,-40))*.0245436926-t*.74));
    for(var i=0u;i<8u;i++) {
      let event=vbCam.ripples[i];let age=event.w;
      if age<0. || age>3.7 || abs(event.y-hit.position.y)>.05 {continue;}
      let delta=hit.position.xz-event.xz;let radius=length(delta);let wave=radius-2.1*age;
      let amplitude=.24*exp(-age*1.22-abs(wave)*9.)*sin(wave*29.)*smoothstep(.0,.11,radius);
      slope+=delta*(amplitude/max(.03,radius));
    }
    hit.normal=normalize(vec3f(slope.x,1.,slope.y));hit.albedo=.08;hit.roughness=.18;
  }
  if hit.material==4u{hit.albedo=1.;hit.roughness=.54;}return hit;
}`;
export const cull = resources(0,true)+`
@group(0) @binding(4) var<storage,read_write> vbArgs:array<atomic<u32>>;
struct VbStamp {tick:atomic<u32>,page:u32}
@group(0) @binding(5) var<storage,read_write> vbStamp:array<VbStamp>;
@group(0) @binding(9) var vbPixels:texture_2d<u32>;
@group(0) @binding(6) var<storage,read_write> vbWork:array<vec2u>;
@group(0) @binding(7) var vbHiZ:texture_2d<f32>;
@group(0) @binding(8) var<storage,read_write> vbStats:array<atomic<u32>>;
@group(0) @binding(10) var<storage,read> vbAdj:array<u32>;
// Recompute the six rotated neighbour certificates only when streaming changes
// either side of a boundary. The near-frame collector then needs one AND/page.
@compute @workgroup_size(64) fn neighborMasks(@builtin(workgroup_id) g:vec3u,@builtin(local_invocation_index) lane:u32){
  let capacity=arrayLength(&vbAdj)/521u;let slot=vbAdj[capacity*520u+(g.x>>3u)];let h=slot*2064u;
  let j=(g.x&7u)*64u+lane;if j>=vbWorld[h+3u]{return;}
  let cell=h+16u+j*4u;let code=vbWorld[cell+1u];let t=vbWorld[cell];let r=(code>>8u)&3u;
  let base=vec3i(i32(t&7u),i32(t>>6u),i32((t>>3u)&7u));
  let delta=array<vec3i,6>(vec3i(0,0,-1),vec3i(1,0,0),vec3i(0,0,1),vec3i(-1,0,0),vec3i(0,1,0),vec3i(0,-1,0));var mask=0u;
  for(var f=0u;f<6u;f++){let side=select(f,(f+r)&3u,f<4u);let q=base+delta[side];var s=slot;
    if any(q<vec3i(0))||any(q>vec3i(7)){let tag=vbAdj[slot*520u+side];if tag==0u{continue;}s=tag-1u;}
    let c=vec3u(q)&vec3u(7);let adj=vbAdj[s*520u+8u+c.x+8u*c.z+64u*c.y];
    let opp=select(side^1u,(side+2u)&3u,side<4u);let face=select(opp,(opp+4u-((adj>>8u)&3u))&3u,opp<4u);
    if ((adj>>16u)&(1u<<face))!=0u{mask|=1u<<f;}
  }vbWorld[cell+2u]=mask;
}
fn vbExtent(e:vec3f)->vec3f{return vec3f(dot(abs(vbCam.right.xyz),e),dot(abs(vbCam.up.xyz),e),dot(abs(vbCam.forward.xyz),e));}
fn outside(c:vec3f,e:vec3f)->bool{return c.z+e.z<vbCam.lens.z || c.z-e.z>vbCam.lens.w || any(abs(c.xy)-e.xy>(c.z+e.z)*vbCam.lens.xy);}
fn hidden(c:vec3f,e:vec3f)->bool{
  let z=c.z-e.z;if z<=vbCam.lens.z{return false;}
  let a=(c.xy-e.xy)/vbCam.lens.xy;let b=(c.xy+e.xy)/vbCam.lens.xy;
  let lo=clamp(min(a/z,a/(c.z+e.z)),vec2f(-1),vec2f(1));let hi=clamp(max(b/z,b/(c.z+e.z)),vec2f(-1),vec2f(1));
  let l=max(vec2f(0),(vec2f(lo.x,-hi.y)*.5+.5)*vbCam.size.xy-1.);
  let h=min(vbCam.size.xy-1.,(vec2f(hi.x,-lo.y)*.5+.5)*vbCam.size.xy+1.);
  let span=max(h-l,vec2f(1));var mip=clamp(i32(floor(log2(max(span.x,span.y))))-1,0,i32(textureNumLevels(vbHiZ))-1);
  var unit=f32(1u<<u32(mip));var p=vec2i(l/unit);var q=vec2i(h/unit);
  while(any(q-p>vec2i(1))){mip++;unit*=2.;p=vec2i(l/unit);q=vec2i(h/unit);}
  let farthest=min(min(textureLoad(vbHiZ,p,mip).x,textureLoad(vbHiZ,q,mip).x),min(textureLoad(vbHiZ,vec2i(p.x,q.y),mip).x,textureLoad(vbHiZ,vec2i(q.x,p.y),mip).x));
  return farthest>(vbCam.lens.z/z)*1.0001+1e-8;
}
@compute @workgroup_size(64) fn chunks(@builtin(global_invocation_id) id:vec3u){
  let slot=id.x;if slot>=vbCam.flags.x{return;}let h=slot*2064u;let n=vbWorld[h+3u];if n==0u{return;}
  if vbWorld[h+7u]==0u {atomicAdd(&vbStats[1],n);return;}
  let low=vec3f(f32(vbWorld[h+8u]),f32(vbWorld[h+9u]),f32(vbWorld[h+10u]))*4.;
  let high=vec3f(f32(vbWorld[h+11u]),f32(vbWorld[h+12u]),f32(vbWorld[h+13u]))*4.;
  let center=vbView(vbChunk(h)+(high+low)*.5);let e=vbExtent((high-low)*.5+.07);
  if outside(center,e)||length(center)-length(e)>vbCam.style.z{atomicAdd(&vbStats[1],n);return;}
  if hidden(center,e){atomicAdd(&vbStats[2],n);return;}
  let groups=(n+63u)/64u;let w=atomicAdd(&vbArgs[36],groups);
  for(var j=0u;j<groups;j++){vbWork[w+j]=vec2u(slot*512u+j*64u,min(64u,n-j*64u));}
}
fn append(bank:u32,bucket:u32,item:vec2u)->u32{
  let k=atomicAdd(&vbArgs[(bank*3u+bucket)*4u+1u],1u);
  vbList[bank*vbCam.buckets.w+vbCam.buckets[bucket]+k]=item;return k;
}
@compute @workgroup_size(64) fn collect(@builtin(workgroup_id) g:vec3u,@builtin(local_invocation_index) lane:u32){
  let work=vbWork[g.x];if lane>=work.y{return;}let i=work.x+lane;let a=vbAnchor(i);let c=vbView(a+2.);let e=vbExtent(vec3f(2.07));
  if outside(c,e)||length(c)-3.56>vbCam.style.z {atomicAdd(&vbStats[1],1u);return;}
  if hidden(c,e){atomicAdd(&vbStats[2],1u);return;}
  let far=vbWorld[vbHead(i)+6u]!=0u;
  let lod=select(vbLOD(i),2u,far);let code=vbCode(i);let r=(code>>8u)&3u;let desc=vbGeo[0]+4u*(((code&255u)-1u)*3u+lod);
  let t=vbTile(i);let mask=vbWorld[t+2u];let stampBase=vbWorld[t+3u]+vbWorld[vbHead(i)+4u];var tri=0u;var padded=0u;var facing=0u;var inView=0u;
  for(var k=0u;k<vbGeo[desc+1u];k++){
    let page=vbGeo[desc]+k;let o=vbPage(page);if (mask & vbGeo[o+3u])!=0u{continue;}
    let lo=vbVec(o+4u);let hi=vbVec(o+8u);let p=a+2.+vbQuarter((lo+hi)*.5-2.,r);let halfSize=abs(vbQuarter((hi-lo)*.5,r))+.001;
    let pc=vbView(p);let ext=vbExtent(halfSize);if outside(pc,ext){continue;}inView++;
    let cone=bitcast<f32>(vbGeo[o+15u]);if cone>0. && vbCam.flags.z==0u {let dir=vbCam.eye.xyz-p;let axis=dot(vbQuarter(vbVec(o+12u),r),dir);
      if axis<0. && axis*cone+sqrt(max(0.,dot(dir,dir)-axis*axis))*sqrt(max(0.,1.-cone*cone))+length(halfSize)<-.001{continue;}}
    facing++;if !far && hidden(pc,ext){continue;}
    let item=vec2u(i|(vbWorld[vbHead(i)+5u]<<20u),page|(lod<<24u));let bucket=vbGeo[o+2u];let bank=1u-vbCam.flags.y;
    if far {append(2u,bucket,item);}else{
      let wasVisible=vbWorld[vbHead(i)+14u]!=vbCam.flags.w && atomicLoad(&vbStamp[stampBase+k].tick)+1u==vbCam.flags.w && vbStamp[stampBase+k].page==item.y;
      if !wasVisible {if vbCam.style.w!=0.{continue;}append(2u,bucket,item);}
    }
    tri+=vbGeo[o+1u]/3u;padded+=16u<<bucket;
  }
  if tri==0u{if inView==0u{atomicAdd(&vbStats[1],1u);}else if facing==0u{atomicAdd(&vbStats[9],1u);}else{atomicAdd(&vbStats[2],1u);}return;}
  atomicAdd(&vbStats[0],1u);atomicAdd(&vbStats[3u+lod],1u);atomicAdd(&vbStats[6],tri);atomicAdd(&vbStats[7],padded);
}
// Elect only pages that really reached the final depth buffer. A row run
// normally needs one atomic operation, even when it fills thousands of pixels.
@compute @workgroup_size(8,8) fn winners(@builtin(global_invocation_id) id:vec3u){
  if any(id.xy>=textureDimensions(vbPixels)){return;}let px=vec2i(id.xy);let raw=textureLoad(vbPixels,px,0).x;if raw==0u{return;}
  let li=(raw-1u)>>6u;if id.x!=0u{let left=textureLoad(vbPixels,px-vec2i(1,0),0).x;if left!=0u&&((left-1u)>>6u)==li{return;}}
  let item=vbList[li];let lod=item.y>>24u;let i=item.x;let page=item.y&0xffffffu;
  if vbWorld[vbHead(i)+6u]!=0u{return;}
  let desc=vbGeo[0]+4u*(((vbCode(i)&255u)-1u)*3u+lod);let k=page-vbGeo[desc];
  let stamp=vbWorld[vbTile(i)+3u]+vbWorld[vbHead(i)+4u]+k;
  if atomicExchange(&vbStamp[stamp].tick,vbCam.flags.w)==vbCam.flags.w{return;}
  vbStamp[stamp].page=item.y;let dest=append(1u-vbCam.flags.y,vbGeo[vbPage(page)+2u],item);
}
@compute @workgroup_size(1) fn counters(){
  var early=0u;var late=0u;var activeCount=0u;
  for(var b=0u;b<3u;b++){let prev=atomicLoad(&vbArgs[4u*(3u*vbCam.flags.y+b)+1u]);let fresh=atomicLoad(&vbArgs[4u*(6u+b)+1u]);
    let n=16u<<b;early+=prev*n;late+=fresh*n;activeCount+=u32(prev!=0u)+u32(fresh!=0u);}
  atomicStore(&vbStats[7],early+late);atomicStore(&vbStats[8],activeCount);atomicStore(&vbStats[10],late);atomicStore(&vbStats[11],early);
}`;
