// Low byte: primitive and optional fixture flag. An expression is a root
// followed by its operands. Only roots are leaves in the spatial hierarchy.
import { CHAMFER, FRAME, FLIGHT, HANDRAIL, GABLE, TREAD_RISE, TREAD_RUN, TREAD_HALF, RIDGE_HALF, RIDGE_RISE, boxDistance, frameDistance } from './sdf-joinery.js';

export const ROOF=68, TURNED=72, EAVE=76, DIFFERENCE=1<<16, SMOOTH_UNION=2<<16;
export const operandCount = a => (a[3]>>>8)&255;
export const primitiveKind = a => a[3]&253;
const invPitch2=1/(TREAD_RISE*TREAD_RISE+TREAD_RUN*TREAD_RUN);
const ridgeSlope=8/(3*Math.sqrt(3))*RIDGE_RISE/RIDGE_HALF;
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(x,hi));

// Functions are signed bounds (1-Lipschitz outside); the zero set, not a
// coarse brick or a separate collision proxy, defines the visible surface.
export function primitiveDistance(a,x,y,z){
  const cellY=y; x-=a[0];y-=a[1];z-=a[2];
  let u=x*a[4]+y*a[5]+z*a[6];const v=x*a[8]+y*a[9]+z*a[10],w=x*a[12]+y*a[13]+z*a[14];
  const kind=primitiveKind(a), hx=a[7],hy=a[11],hz=a[15],pitch=a[18],n=a[19];
  if(kind===FRAME)return frameDistance(u,v,w,hx,hy,pitch,n);
  if(kind===FLIGHT){
    const half=(n-1)*.5,nearest=clamp(Math.round((v*TREAD_RISE+w*pitch*TREAD_RUN)*invPitch2+half),0,n-1);
    const r=Math.min(a[17],TREAD_HALF,TREAD_RUN/2,hx);let best=Infinity;
    for(let i=Math.max(0,nearest-1);i<=Math.min(n-1,nearest+1);i++){
      const j=i-half;
      best=Math.min(best,boxDistance(Math.abs(u)-hx+r,Math.abs(v-j*TREAD_RISE)-TREAD_HALF+r,Math.abs(w-pitch*j*TREAD_RUN)-TREAD_RUN/2+r)-r);
    }return best;
  }
  if(kind===HANDRAIL)return Math.max(Math.abs(u)-hx,Math.abs(v)-hy,Math.abs(w)-hz,Math.abs(cellY)-3,(Math.abs(v-pitch*w)-n)/Math.hypot(1,pitch));
  if(kind===GABLE)return Math.max(boxDistance(Math.abs(u)-hx,Math.abs(v)-hy,Math.abs(w)-hz),(v+pitch*Math.abs(w)-hy)/Math.hypot(1,pitch));
  if(kind===ROOF||kind===EAVE){
    const t=Math.min(1,Math.abs(u)/hx),period=Math.abs(pitch),ang=period?Math.PI*2*u/period:0;
    const ripple=period ? .012*(1-Math.cos(ang)) : 0;
    const profile=.16-.60*t+.21*t*t+ripple;
    const slope=.60/hx+(period ? .012*2*Math.PI/period : 0);
    if(kind===EAVE)return Math.max(boxDistance(Math.abs(u)-hx,Math.abs(v)-hy,Math.abs(w)-hz),(v-profile-n)/Math.hypot(1,slope));
    const cap=RIDGE_RISE*Math.max(0,1-(u/RIDGE_HALF)**2)**2;
    return Math.max(Math.abs(u)-hx,Math.abs(w)-hz,v-.184-RIDGE_RISE-n,-.23-n-v,pitch>=0?(Math.abs(u)-w-hz)*Math.SQRT1_2:-Infinity,
      (v-profile-n-cap)/Math.hypot(1,slope+ridgeSlope),(profile-v-n)/Math.hypot(1,slope));
  }
  if(kind===TURNED){
    const t=clamp(v/hy,-1,1),rad=Math.hypot(u,w),angle=Math.atan2(w,u);
    const radius=hx*(1-.22*t*t)*(1-.018*Math.min(1,4*(rad/hx)**2)*(1-Math.cos(12*angle)));
    // At the surface the radial slope is bounded by the taper and fluting.
    return Math.max(Math.abs(u)-hx,Math.abs(w)-hz,Math.abs(v)-hy,(rad-radius)/Math.hypot(1,.44*hx/hy,.30));
  }
  if(pitch>0)u-=(clamp(Math.round(u/pitch+n),0,2*n)-n)*pitch;
  if(kind===CHAMFER)return Math.max(boxDistance(Math.abs(u)-hx,Math.abs(v)-hy,Math.abs(w)-hz),(Math.abs(u)+Math.abs(w)-hx-hz+a[17])*Math.SQRT1_2);
  const cyl=kind===1,r=Math.min(a[17],hx,hy,hz);
  return boxDistance((cyl?Math.hypot(u,w):Math.abs(u))-hx+r,Math.abs(v)-hy+r,cyl?-1e3:Math.abs(w)-hz+r)-r;
}

export function solidDistance(parts,i,x,y,z){
  const root=parts[i],n=operandCount(root);let d=primitiveDistance(root,x,y,z);
  for(let j=1;j<=n;j++){
    const b=parts[i+j],s=primitiveDistance(b,x,y,z);
    if(b[3]&DIFFERENCE)d=Math.max(d,-s);
    else {const k=b[17];const h=Math.max(k-Math.abs(d-s),0);d=Math.min(d,s)-(k>0?h*h/(4*k):0);}
  }return d;
}

export function primitiveBounds(a){
  const kind=primitiveKind(a), repeat=kind<=1?a[18]*a[19]:0;
  // The roof height is the profile's image, independent of the beam envelope.
  // Include the full tile ripple even for pitches not dividing the roof width.
  const y0=kind===ROOF ? -.23-a[19] : -a[11],y1=kind===ROOF ? .16+(a[18]!==0 ? .024 : 0)+RIDGE_RISE+a[19] : a[11];
  const extent=[0,1,2].map(k=>Math.abs(a[4+k])*(a[7]+repeat)+Math.abs(a[8+k])*(y1-y0)/2+Math.abs(a[12+k])*a[15]);
  const center=extent.map((_,k)=>a[k]+a[8+k]*(y1+y0)/2);
  const b=[...extent.map((e,k)=>center[k]-e),...extent.map((e,k)=>center[k]+e)];
  if(kind===HANDRAIL){b[1]=Math.max(-3,b[1]);b[4]=Math.min(3,b[4]);}
  return b;
}
export function solidBounds(parts,i){
  const root=parts[i],b=primitiveBounds(root);
  for(let j=1;j<=operandCount(root);j++){
    const child=parts[i+j];if(!(child[3]&SMOOTH_UNION))continue;
    const c=primitiveBounds(child),blend=child[17]*.25;
    for(let k=0;k<3;k++){b[k]=Math.min(b[k],c[k])-blend;b[k+3]=Math.max(b[k+3],c[k+3])+blend;}
  }return b;
}

export const kernelWGSL=`
struct Prim { c:vec4f, x:vec4f, y:vec4f, z:vec4f, m:vec4f };
@group(0) @binding(1) var<storage,read> prims:array<Prim>;
@group(0) @binding(2) var<storage,read> spans:array<vec2u>;
fn primKind(a:Prim)->u32 {return u32(a.c.w)&253u;}
fn operands(a:Prim)->u32 {return (u32(a.c.w)>>8u)&255u;}
fn boxD(e:vec3f)->f32{return length(max(e,vec3f(0.)))+min(0.,max(e.x,max(e.y,e.z)));}
fn repeatLocal(u:f32,pitch:f32,n:f32)->f32{return u-(clamp(floor(u/pitch+n+.5),0.,2.*n)-n)*pitch;}
fn primPoint(a:Prim,p:vec3f)->vec3f {
  let t=p-a.c.xyz;return vec3f(dot(t,a.x.xyz),dot(t,a.y.xyz),dot(t,a.z.xyz));
}
fn oneShape(a:Prim,p:vec3f)->f32 {
  var q=primPoint(a,p);let h=vec3f(a.x.w,a.y.w,a.z.w);let k=primKind(a);let pitch=a.m.z;let n=a.m.w;
  if(k==${FRAME}u){let b=abs(q.xz);let y=abs(q.y)-h.y;
    return min(boxD(vec3f(b.x-h.x,y,abs(b.y-pitch)-n)),boxD(vec3f(abs(b.x-pitch)-n,y,b.y-h.x)));}
  if(k==${FLIGHT}u){let half=(n-1.)*.5;
    let nearest=i32(clamp(floor((q.y*${TREAD_RISE}+q.z*pitch*${TREAD_RUN})*${invPitch2}+half+.5),0.,n-1.));
    let r=min(a.m.y,min(h.x,${Math.min(TREAD_HALF,TREAD_RUN/2)}));var best=1000.;
    for(var i=max(0,nearest-1);i<=min(i32(n)-1,nearest+1);i++){let j=f32(i)-half;
      best=min(best,boxD(abs(q-vec3f(0.,j*${TREAD_RISE},pitch*j*${TREAD_RUN}))-vec3f(h.x,${TREAD_HALF},${TREAD_RUN/2})+r)-r);
    }return best;}
  if(k==${HANDRAIL}u){let e=abs(q)-h;return max(max(e.y,max(e.x,e.z)),max(abs(p.y)-3.,(abs(q.y-pitch*q.z)-n)*inverseSqrt(1.+pitch*pitch)));}
  if(k==${GABLE}u){return max(boxD(abs(q)-h),(q.y+pitch*abs(q.z)-h.y)*inverseSqrt(1.+pitch*pitch));}
  if(k==${ROOF}u||k==${EAVE}u){let t=min(1.,abs(q.x)/h.x);let freq=select(0.,6.283185307/max(abs(pitch),1e-10),pitch!=0.);
    let profile=.16-.60*t+.21*t*t+.012*(1.-cos(freq*q.x));let slope=.60/h.x+.012*freq;
    if(k==${EAVE}u){return max(boxD(abs(q)-h),(q.y-profile-n)*inverseSqrt(1.+slope*slope));}
    let b=max(0.,1.-q.x*q.x/${RIDGE_HALF**2});let cap=${RIDGE_RISE}*b*b;let upperSlope=slope+${ridgeSlope};
    let shell=max((q.y-profile-n-cap)*inverseSqrt(1.+upperSlope*upperSlope),(profile-q.y-n)*inverseSqrt(1.+slope*slope));
    return max(max(q.y-${.184+RIDGE_RISE}-n,-.23-n-q.y),max(max(abs(q.x)-h.x,abs(q.z)-h.z),max(select(-1e10,(abs(q.x)-q.z-h.z)*.70710678,pitch>=0.),shell)));}
  if(k==${TURNED}u){let t=clamp(q.y/h.y,-1.,1.);let angle=select(0.,atan2(q.z,q.x),any(q.xz!=vec2f(0.)));
    let relief=min(1.,4.*dot(q.xz,q.xz)/(h.x*h.x));let radius=h.x*(1.-.22*t*t)*(1.-.018*relief*(1.-cos(12.*angle)));let slope=.44*h.x/h.y;
    return max(max(abs(q.x)-h.x,abs(q.z)-h.z),max(abs(q.y)-h.y,(length(q.xz)-radius)*inverseSqrt(1.09+slope*slope)));}
  if(pitch>0.){q.x=repeatLocal(q.x,pitch,n);}
  var e=abs(q)-h;
  if(k==${CHAMFER}u){return max(boxD(e),(e.x+e.z+a.m.y)*.70710678);}
  if(k==1u){e.x=length(q.xz)-h.x;e.z=-1000.;}
  let r=min(a.m.y,min(h.x,min(h.y,h.z)));
  return boxD(e+r)-r;
}
fn expression(i:u32,p:vec3f)->f32 {
  var part=prims[i];let last=i+operands(part);var d=0.;var j=i;
  loop {
    let s=oneShape(part,p);
    if(j==i){d=s;}
    else if((u32(part.c.w)&${DIFFERENCE}u)!=0u){d=max(d,-s);}
    else{let h=max(part.m.y-abs(d-s),0.);d=min(d,s)-h*h/(4.*max(part.m.y,1e-10));}
    if(j==last){break;}
    j++;part=prims[j];
  }return d;
}
`;
