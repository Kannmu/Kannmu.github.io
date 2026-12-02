import { common } from './gpu-raster-wgsl.js';
import { buffer } from './gpu-raster-atlas.js';

// Software inner raster: the selected patches are actual opaque surfaces of
// exactly the LOD being drawn. A covered sample can never be nearer than the
// conservative depth bound written for that patch. No previous camera data.
const code =
  common +
  `
@group(0) @binding(3) var<storage,read> spans:array<vec2u>;
@group(0) @binding(4) var<storage,read_write> candidates:array<u32>;
@group(0) @binding(5) var<storage,read_write> dispatch:array<atomic<u32>>;
@group(0) @binding(6) var<storage,read> patches:array<vec4f>;
@group(0) @binding(7) var<storage,read_write> coverage:array<atomic<u32>>;
@group(0) @binding(8) var result:texture_storage_2d<r32float,write>;
@compute @workgroup_size(64) fn choose(@builtin(global_invocation_id) id:vec3u){
  let i=id.x;if i>=cam.flags.x {return;}
  let word=tileAt(i);if (word&255u)<=1u {return;}
  let c=cameraSpace(anchor(i)+2.);let r=cam.style.w;
  if c.z+r<cam.lens.z || c.z-r>cam.lens.w || length(c)-r>min(60.,cam.style.z) ||
     any(abs(c.xy)>c.z*cam.lens.xy+r*sqrt(1.+cam.lens.xy*cam.lens.xy)){return;}
  let j=atomicAdd(&dispatch[1],1u);candidates[j]=i;
}
@compute @workgroup_size(64) fn raster(@builtin(workgroup_id) group:vec3u,@builtin(local_invocation_index) lane:u32){
  let i=candidates[group.y]; let word=tileAt(i);let center=anchor(i)+2.;
  let distance=length(cameraSpace(center)); let pixels=4.*cam.size.y/(2.*cam.lens.y*max(distance-2.,1.));
  let lod=select(select(2u,1u,pixels>66.*cam.right.w),0u,pixels>154.*cam.right.w || distance<15.);
  let span=spans[((word&255u)-1u)*3u+lod];if group.x>=span.y{return;}
  let first=(span.x+group.x)*4u;let n=u32(patches[first].w);if n<3u || n>4u{return;}
  let turn=(word>>8u)&3u;var xy:array<vec2f,4>;var edges:array<vec3f,4>;
  var lo=cam.size.xy;var hi=vec2f(0);var farZ=0.;
  for(var k=0u;k<n;k++){
    let c=cameraSpace(center+quarter(patches[first+k].xyz-2.,turn));
    // Dropping near/far-clipped patches only loses occlusion opportunities.
    if c.z<=cam.lens.z+.002 || c.z>=cam.lens.w-.002{return;}
    let uv=c.xy/(cam.lens.xy*c.z)*vec2f(.5,-.5)+.5;let p=uv*cam.size.xy;
    if any(abs(p)>vec2f(32768.)){return;}
    xy[k]=p;lo=min(lo,p);hi=max(hi,p);farZ=max(farZ,c.z);
  }
  if any(hi<lo) || any(hi<vec2f(0)) || any(lo>=cam.size.xy){return;}
  let d1=xy[1]-xy[0];let d2=xy[2]-xy[0];
  // Front faces are clockwise after flipping the viewport Y axis.
  if d1.x*d2.y-d1.y*d2.x>=-.04{return;}
  for(var k=0u;k<n;k++){
    let a=xy[k];let diff=xy[(k+1u)%n]-a;let norm=vec2f(diff.y,-diff.x);
    // Shrink edges by 1/8 pixel, more than raster fixed-point quantization.
    edges[k]=vec3f(norm,-dot(norm,a)-.125*length(norm));
  }
  let cell=cam.size.w;let step=cell*.25;
  let dims=vec2u(ceil(cam.size.xy/cell));let l=vec2u(max(lo,vec2f(0))/cell);
  let h=min(vec2u(hi/cell),dims-1u);let extent=h-l+1u;
  let reverse=bitcast<u32>(max(0.,1.-clipZ(farZ)/farZ-.000002));
  let band=min(7u,u32(floor(farZ/8.)));
  for(var j=lane;j<extent.x*extent.y;j+=64u){
    let b=l+vec2u(j%extent.x,j/extent.x);let at=(b.y*dims.x+b.x)*9u;
    let mid=(vec2f(b)+.5)*cell;var allInside=true;var outside=false;
    for(var k=0u;k<n;k++){
      let e=edges[k];let v=dot(e.xy,mid)+e.z;let span1=(cell-1.)*.5*(abs(e.x)+abs(e.y));
      allInside=allInside && v>span1;outside=outside || v < -span1;
    }
    if allInside {atomicMax(&coverage[at],reverse);continue;}
    if outside || farZ>=64.{continue;}
    // A tile crossed by two surfaces can still be certified. Per-sample masks
    // combine only within bounded depth bands; unproven samples remain sky.
    var mask=0u;
    for(var s=0u;s<16u;s++){
      let p=mid+(vec2f(f32(s&3u),f32(s>>2u))-1.5)*step;var inside=true;
      for(var k=0u;k<n;k++){let e=edges[k];inside=inside && dot(e.xy,p)+e.z>(step-1.)*.5*(abs(e.x)+abs(e.y));}
      if inside{mask|=1u<<s;}
    }
    if mask!=0u{atomicOr(&coverage[at+1u+band],mask);}
  }
}
@compute @workgroup_size(8,8) fn resolve(@builtin(global_invocation_id) id:vec3u){
  if any(id.xy>=textureDimensions(result)){return;}
  let dims=vec2u(ceil(cam.size.xy/cam.size.w));var depth=1.;
  if all(id.xy<dims){let at=(id.y*dims.x+id.x)*9u;
    depth=1.-bitcast<f32>(atomicLoad(&coverage[at]));var mask=0u;
    for(var b=0u;b<8u;b++){mask|=atomicLoad(&coverage[at+b+1u]);if mask==65535u{
      let z=f32(b+1u)*8.;depth=min(depth,clipZ(z)/z+.000002);break;}}
  }textureStore(result,id.xy,vec4f(depth));
}`;

export async function compileOcclusion(d) {
  const module = d.createShaderModule({ label: 'Certified current-frame coverage', code });
  return Promise.all(
    ['choose', 'raster', 'resolve'].map((entryPoint) =>
      d.createComputePipelineAsync({
        label: `Occluder ${entryPoint}`,
        layout: 'auto',
        compute: { module, entryPoint },
      })
    )
  );
}
const group = (d, p, resources) =>
  d.createBindGroup({
    layout: p.getBindGroupLayout(0),
    entries: resources.map(([binding, r]) => ({
      binding,
      resource: r instanceof GPUBuffer ? { buffer: r } : r,
    })),
  });

export class OccluderPass {
  constructor(d, p) {
    this.d = d;
    this.p = p;
    const U = GPUBufferUsage;
    this.dispatch = buffer(d, 'Occluder dispatch', 16, U.STORAGE | U.INDIRECT | U.COPY_DST);
    this.reset = buffer(d, 'Empty occluder dispatch', 16, U.COPY_SRC, new Uint32Array([48, 0, 1, 0]));
  }
  bind(r) {
    const d = this.d,
      U = GPUBufferUsage,
      bytes = Math.ceil(r.width / r.cell) * Math.ceil(r.height / r.cell) * 36;
    if (this.cover?.size !== bytes) {
      this.cover?.destroy();
      this.cover = buffer(d, 'Masked inner coverage', bytes, U.STORAGE | U.COPY_DST);
    }
    if (this.capacity !== r.capacity) {
      this.ids?.destroy();
      this.capacity = r.capacity;
      this.ids = buffer(d, 'Occluding tile instances', r.capacity * 512 * 4, U.STORAGE);
    }
    const common = [
        [0, r.u],
        [1, r.tiles],
        [2, r.chunks],
      ],
      a = r.atlas;
    this.g = [
      group(d, this.p[0], [...common, [4, this.ids], [5, this.dispatch]]),
      group(d, this.p[1], [...common, [3, a.patchRanges], [4, this.ids], [6, a.patches], [7, this.cover]]),
      group(d, this.p[2], [
        [0, r.u],
        [7, this.cover],
        [8, r.hiz.createView({ baseMipLevel: 0, mipLevelCount: 1 })],
      ]),
    ];
  }
  encode(enc, r) {
    enc.clearBuffer(this.cover);
    enc.copyBufferToBuffer(this.reset, 0, this.dispatch, 0, 16);
    let pass = enc.beginComputePass({ label: 'Choose current-frame occluders' });
    pass.setPipeline(this.p[0]);
    pass.setBindGroup(0, this.g[0]);
    if (r.slots.length) pass.dispatchWorkgroups(r.slots.length * 8);
    pass.end();
    pass = enc.beginComputePass({ label: 'Certify sample coverage' });
    pass.setPipeline(this.p[1]);
    pass.setBindGroup(0, this.g[1]);
    pass.dispatchWorkgroupsIndirect(this.dispatch, 0);
    pass.end();
    pass = enc.beginComputePass({ label: 'Certified depth pyramid' });
    pass.setPipeline(this.p[2]);
    pass.setBindGroup(0, this.g[2]);
    pass.dispatchWorkgroups(Math.ceil(r.hiz.width / 8), Math.ceil(r.hiz.height / 8));
    for (const m of r.mips) {
      pass.setPipeline(m.pipe);
      pass.setBindGroup(0, m.group);
      pass.dispatchWorkgroups(m.x, m.y);
    }
    pass.end();
  }
  destroy() {
    for (const b of [this.dispatch, this.reset, this.cover, this.ids]) b?.destroy();
  }
}
