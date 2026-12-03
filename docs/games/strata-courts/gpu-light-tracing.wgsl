struct RayHit { t:f32, code:u32, normal:vec3f, material:u32 }
fn miss(farT:f32)->RayHit {return RayHit(farT,0u,vec3f(0,1,0),0u);}
fn inverseDir(d:vec3f)->vec3f {return select(vec3f(-1),vec3f(1),d>=vec3f(0))/max(abs(d),vec3f(1e-9));}
fn nextBoundary(o:vec3f,inv:vec3f,cell:vec3i,span:i32)->f32 {
  let base=cell&vec3i(-span); let upper=vec3i(inv>vec3f(0))*span;
  let t=(4.*vec3f(base+upper)-o)*inv; return min(t.x,min(t.y,t.z));
}
fn sdfNormal(p:vec3f,code:u32,dir:vec3f)->vec3f {
  let e=vec3f(.075,0,0); return safeUnit(vec3f(
    distanceLocal(p+e.xyz,code)-distanceLocal(p-e.xyz,code),
    distanceLocal(p+e.yxz,code)-distanceLocal(p-e.yxz,code),
    distanceLocal(p+e.yzx,code)-distanceLocal(p-e.yzx,code)),-dir);
}
fn roleAt(p:vec3f,code:u32,n:vec3f)->u32 {
  let light=roles[(code&255u)-1u]; let c=canonical(p,code);let role=u32(light.centerRole.w);
  if role==4u && n.y<-.5 && abs(c.y-light.centerRole.y)<.15 && all(abs(c.xz-light.centerRole.xz)<light.halfSize.xy+.03){return 4u;}
  if role==1u && n.y>.7 && abs(c.y-.29)<.07{return 1u;} return 0u;
}
fn traceSDF(o:vec3f,d:vec3f,limit:f32)->RayHit {
  let inv=inverseDir(d);var t=.001;
  for(var step=0;step<select(48,28,u.origin.w!=0) && t<limit;step++) {
    let cell=vec3i(floor((o+t*d)*.25)); let span=spanCells(cell);
    let endT=min(limit,nextBoundary(o,inv,cell,span));
    if span==1 {let code=tileAt(cell);
      if (code&255u)>1u {
        let local=o-4.*vec3f(cell);
        for(var j=0;j<24 && t<endT;j++) {
          let p=local+t*d;let dist=distanceLocal(p,code);
          if dist<=.024 {let n=sdfNormal(p,code,d);return RayHit(t,code,n,roleAt(p,code,n));}
          t=min(endT,t+max(.022,.95*dist));
        }
      }
    }
    t=max(t+.0001,endT+.00015);
  }
  return miss(limit);
}
// The coarse hierarchy skips empty air. Within an occupied prototype take a
// few distance samples: a clerestory and its lintel share the same 4 m cell.
fn skyVisibility(origin: vec3f) -> f32 {
  let inv = inverseDir(SUN);
  var t = .025;
  for (var i = 0; i < 18 && t < 48.; i++) {
    let cell = vec3i(floor((origin + t * SUN) * .25));
    let span = spanCells(cell);
    let end = min(48., nextBoundary(origin, inv, cell, span));
    if span == 1 {
      let code = tileAt(cell);
      if (code & 255u) > 1u {
        let local = origin - 4. * vec3f(cell);
        for (var j = 0; j < 4 && t < end; j++) {
          let distance = distanceLocal(local + t * SUN, code);
          if distance < .04 { return .12; }
          t += max(.04, distance * .95);
        }
      }
    }
    t = end + .001;
  }
  return 1.;
}
@group(0) @binding(8) var<storage,read> blas:array<u32>;
// Header offsets name the root table, BVH4 child records and triangle records.
fn quantPoint(a:u32,b:u32,c:u32)->vec3f { return (4./65535.)*vec3f(f32(a&65535u),f32(b&65535u),f32(c&65535u)); }
fn intersectLeaf(childRef:u32,o:vec3f,d:vec3f,lo:f32,code:u32,skipLiquid:bool,best:ptr<function,RayHit>){
  let first=childRef&0xffffffu;let count=(childRef>>24)&127u;
  for(var i=0u;i<count;i++){
    let t0=blas[2]+5u*(first+i);let t4=blas[t0+4u];let mat=t4>>16;
    if skipLiquid && mat==1u {continue;}
    let t1=blas[t0+1u];let t2=blas[t0+2u];let t3=blas[t0+3u];let v0=blas[t0];
    let a=quantPoint(v0,v0>>16,t1);let e1=quantPoint(t1>>16,t2,t2>>16)-a;let e2=quantPoint(t3,t3>>16,t4)-a;
    let h=cross(d,e2);let determinant=dot(e1,h);if abs(determinant)<1e-9{continue;}
    let s=o-a;let u0=dot(s,h)/determinant;let q=cross(s,e1);let v=dot(d,q)/determinant;
    if min(u0,v)<-.00001 || u0+v>1.00001{continue;}
    let t=dot(e2,q)/determinant;
    if t>=lo && t<(*best).t {let n=safeUnit(cross(e1,e2),-d);
      (*best)=RayHit(t,code,rotateQuarter(select(-n,n,dot(n,d)<0.),(code>>8u)&3u),mat);}
  }
}
fn prototypeHit(start:vec3f,dir:vec3f,lo:f32,hi:f32,code:u32,skipLiquid:bool,anyHit:bool)->RayHit {
  var best=miss(hi);let root=blas[blas[0]+(code&255u)-1u];if root==0xffffffffu{return best;}
  let o=canonical(start,code);let d=rotateQuarter(dir,0u-(code>>8));let inv=inverseDir(d);
  // The offline builder splits groups of four to leaves of at most 8 faces.
  var stack:array<u32,48>;stack[0]=root;var top=1u;
  while top>0u {top--;let node=stack[top];
    for(var c=0u;c<4u;c++){
      let off=blas[1]+node*12u+c*3u;let childRef=blas[off+2u];if childRef==0xffffffffu{continue;}
      let x=blas[off];let y=blas[off+1u];
      // Enclose quantized triangle vertices even when a parallel ray starts on
      // a shared slab face. This margin only enlarges the broad-phase box.
      let a=((4./255.)*vec3f(vec3u(x,x>>8,x>>16)&vec3u(255u))-.0001-o)*inv;
      let b=((4./255.)*vec3f(vec3u(x>>24,y,y>>8)&vec3u(255u))+.0001-o)*inv;
      let low=min(a,b);let high=max(a,b);
      if max(lo,max(low.x,max(low.y,low.z)))>min(best.t,min(high.x,min(high.y,high.z)))+.0001{continue;}
      if (childRef&0x80000000u)!=0u {intersectLeaf(childRef,o,d,lo,code,skipLiquid,&best);
        if anyHit && best.code!=0u{return best;}
      }else if top<48u {stack[top]=childRef;top++;}
    }
  }return best;
}
fn traceGeometry(o:vec3f,d:vec3f,limit:f32,skipLiquid:bool,anyHit:bool)->RayHit {
  let inv=inverseDir(d);var t=.0001;
  for(var step=0;step<select(48,28,u.origin.w!=0) && t<limit;step++){
    let cell=vec3i(floor((o+t*d)*.25));let span=spanCells(cell);let endT=min(limit,nextBoundary(o,inv,cell,span));
    if span==1 {let code=tileAt(cell);if (code&255u)>1u {
      let hit=prototypeHit(o-4.*vec3f(cell),d,max(.00001,t-.00025),endT+.00025,code,skipLiquid,anyHit);
      if hit.code!=0u && hit.t<=limit{return hit;}
    }}t=max(t+.0001,endT+.00015);
  }return miss(limit);
}
fn traceExact(o:vec3f,d:vec3f,limit:f32,skipLiquid:bool)->RayHit {
  return traceGeometry(o,d,limit,skipLiquid,false);
}
fn contactVisibility(p:vec3f,n:vec3f)->f32 {
  var sum=0.;var scale=.16;
  for(var i=0;i<4;i++){let q=p+n*scale;let c=vec3i(floor(q*.25));let code=tileAt(c);
    if (code&255u)>1u {sum+=clamp((scale-distanceLocal(q-4.*vec3f(c),code)-.045)/scale,0.,1.);}
    scale*=1.81;
  } return clamp(1.-.18*sum,.28,1.);
}
fn edgeIntegral(a:vec3f,b:vec3f)->vec3f {
  let v=cross(a,b);return v*(atan2(length(v),dot(a,b))/max(length(v),1e-6));
}
fn nearestLamp(p:vec3f,n:vec3f)->f32 {
  let c=vec3i(floor(.25*p));var best=1e12;var lamp=vec3f(0);var turn=0u;var halfSize=vec2f(0);
  for(var y=-1;y<=1;y++){for(var z=-1;z<=1;z++){for(var x=-1;x<=1;x++){
    let cell=c+vec3i(x,y,z);let code=tileAt(cell);if (code&255u)<=1u{continue;}
    let light=roles[(code&255u)-1u];if light.centerRole.w!=4.{continue;}
    let r=(code>>8u)&3u;let center=4.*vec3f(cell)+2.+rotateQuarter(light.centerRole.xyz-2.,r);
    let offset=center-p;let ds=dot(offset,offset);
    if offset.y>.015 && dot(n,offset)>0. && ds<best {best=ds;lamp=center;turn=r;halfSize=light.halfSize.xy;}
  }}}
  if best>1e10{return 0.;}
  let x=rotateQuarter(vec3f(halfSize.x,0,0),turn);let z=rotateQuarter(vec3f(0,0,halfSize.y),turn);
  let center=lamp-p;let a=normalize(center-x-z);let b=normalize(center+x-z);
  let c1=normalize(center+x+z);let d=normalize(center-x+z);
  let omega=edgeIntegral(a,b)+edgeIntegral(b,c1)+edgeIntegral(c1,d)+edgeIntegral(d,a);
  let irradiance=abs(dot(n,omega))*(4./(2.*PI));
  if irradiance<.0001{return 0.;}
  let dir=normalize(center);let o=biased(p,n,dir);
  if traceGeometry(o,dir,max(.001,dot(lamp-o,dir)-.012),true,true).code!=0u{return 0.;}
  return irradiance;
}
