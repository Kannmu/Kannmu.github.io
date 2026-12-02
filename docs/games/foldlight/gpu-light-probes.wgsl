// Each directional bin stores cosine-convolved irradiance/pi, mean distance,
// squared-distance moment and validity. Ping-pong storage prevents rays from
// reading neighbours that were already updated in this dispatch.
struct Probe { lobe: array<vec4f,6> };
@group(0) @binding(5) var<storage, read> previousField: array<Probe>;
@group(0) @binding(6) var<storage, read_write> nextField: array<Probe>;

fn probeIndex(c: u32, p: vec3i) -> u32 {
  return c*512u + u32(p.x+8*(p.z+8*p.y));
}
fn axisDir(a: u32) -> vec3f {
  let axis = vec3f(select(0.,1.,a/2u==0u),select(0.,1.,a/2u==1u),select(0.,1.,a/2u==2u));
  return select(axis,-axis,(a&1u)!=0u);
}
fn directional(id: u32, dir: vec3f) -> vec4f {
  let side = vec3u(dir < vec3f(0));
  let w = dir*dir;
  return previousField[id].lobe[side.x]*w.x + previousField[id].lobe[2u+side.y]*w.y + previousField[id].lobe[4u+side.z]*w.z;
}
fn gatherLevel(c: u32, grid: vec4f, position: vec3f, n: vec3f) -> vec2f {
  let cell = (position-grid.xyz)/grid.w;
  let base = vec3i(floor(cell));
  let f = fract(cell);
  var sum = 0.0; var weights = 0.0;
  for (var i=0u;i<8u;i++) {
    let d = vec3i(vec3u(i&1u,(i>>1u)&1u,i>>2u));
    let p = base+d;
    if (any(p<vec3i(0)) || any(p>vec3i(7))) { continue; }
    let idx = probeIndex(c,p);
    if (previousField[idx].lobe[0].w<0.5) { continue; }
    let toPoint = position-(grid.xyz + vec3f(p)*grid.w);
    let distance = length(toPoint);
    let dir = safeUnit(toPoint,n);
    let m = directional(idx,dir).yz;
    let variance = max(0.0025,m.y-m.x*m.x);
    let delta = max(0.,distance-m.x);
    let cheb = variance/(variance+delta*delta);
    let trilinear = select(1.0-f,f,d>vec3i(0));
    let hemi = max(0.07,0.5-0.5*dot(n,dir));
    let weight = trilinear.x*trilinear.y*trilinear.z*hemi*hemi*cheb*cheb*cheb;
    sum += directional(idx,n).x*weight;
    weights += weight;
  }
  return vec2f(sum,weights);
}
fn indirect(position: vec3f,n: vec3f,old: bool) -> f32 {
  var value=0.0; var covered=0.0;
  for (var c=0u;c<3u;c++) {
    let grid = select(u.probes[c],u.oldProbes[c],old);
    let p = (position-grid.xyz)/grid.w;
    let border = min(p,7.0-p);
    let blend = smoothstep(-0.2,1.0,min(min(border.x,border.y),border.z));
    if (blend>0.0) {
      let g = gatherLevel(c,grid,position,n);
      if (g.y>0.00005) {
        let coverage = (1.0-covered)*blend;
        value += coverage*g.x/g.y;
        covered += coverage;
        if (covered>0.999) { break; }
      }
    }
  }
  // Residual diffuse floor only outside the finite volumes or during warmup.
  return value + (1.0-covered)*0.18;
}
@compute @workgroup_size(64) fn updateProbes(@builtin(global_invocation_id) gid: vec3u) {
  let idx=gid.x;
  if (idx>=1536u) { return; }
  let c=idx/512u;
  let k=idx%512u;
  let p=vec3i(i32(k%8u),i32(k/64u),i32((k/8u)%8u));
  let grid=u.probes[c];
  let w=grid.xyz+vec3f(p)*grid.w;
  let old=vec3i(round((w-u.oldProbes[c].xyz)/grid.w));
  let inOld=u.tick.z>0.5 && all(old>=vec3i(0)) && all(old<=vec3i(7));
  let oldId=probeIndex(c,clamp(old,vec3i(0),vec3i(7)));
  var result: Probe;
  if (inOld) { result=previousField[oldId]; }
  // A stratified schedule, not a random subset: every probe receives fresh
  // samples each 16 frames. Entering slabs never inherit unrelated history.
  if (((u32(p.x)*5u + u32(p.y)*3u + u32(p.z)*7u + c) & 15u)!=(u32(u.tick.x)&15u)) {
    nextField[idx]=result; return;
  }
  let cell=vec3i(floor(w/4.0)); let code=tileAt(cell);
  if ((code & 255u)>1u && distanceLocal(w-4.0*vec3f(cell),code)<0.08) {
    var empty: Probe; nextField[idx]=empty; return;
  }
  var bins: array<vec4f,6>; var momentWeights: array<f32,6>;
  let seed=hash32(idx + u32(u.tick.x)*1537u);
  let rotation=random(seed)*2.0*PI;
  let shift=random(seed+1u);
  let farT=grid.w*6.0;
  for (var j=0u;j<24u;j++) {
    let y=1.0-2.0*(f32(j)+shift)/24.0;
    let r=sqrt(max(0.,1.-y*y)); let a=rotation+f32(j)*2.39996323;
    let dir=vec3f(cos(a)*r,y,sin(a)*r);
    let h=trace(w,dir,farT);
    var radiance=sky(dir);
    if (h.code!=0u) {
      let n=hitNormal(h,dir);
      let pt=w+dir*h.t;
      let role=materials[(h.code&255u)-1u]&255u;
      // Water bricks also contain dry plaster banks: only the liquid face is dark.
      let wet=role==1u && abs(h.local.y-.29)<.09 && n.y>.68;
      let albedo=select(PLASTER_ALBEDO,0.14,wet);
      let bounce=indirect(pt+n*0.16,n,true);
      radiance=emission(h,n)+albedo*(beam(pt,n,seed+j)+bounce);
    }
    for (var axis=0u;axis<6u;axis++) {
      let cosine=max(0.0,dot(dir,axisDir(axis)));
      let mw=pow(cosine,8.0);
      bins[axis] += vec4f(cosine*radiance,mw*h.t,mw*h.t*h.t,cosine);
      momentWeights[axis]+=mw;
    }
  }
  for (var axis=0u;axis<6u;axis++) {
    let b=bins[axis];
    let measure=vec4f(b.x/max(0.001,b.w),b.yz/max(0.001,momentWeights[axis]),1.);
    let keep=select(0.,0.68,result.lobe[axis].w>0.5);
    result.lobe[axis]=mix(measure,result.lobe[axis],keep);
  }
  nextField[idx]=result;
}
