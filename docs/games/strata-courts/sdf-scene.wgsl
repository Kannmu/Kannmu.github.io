struct Shape { c: vec4f, h: vec4f }
struct Frame { eye:vec4f, right:vec4f, up:vec4f, front:vec4f, ring:vec4i, size:vec4u, ripple:array<vec4f,4>, options:vec4f }
@group(0) @binding(0) var<uniform> cam:Frame;
@group(0) @binding(1) var<storage,read> table:array<u32>;
@group(0) @binding(2) var<storage,read> shapes:array<Shape>;
@group(0) @binding(4) var tiles:texture_3d<u32>;
@group(0) @binding(5) var chunks:texture_3d<i32>;
const INF=10000.;const NONE=vec2f(INF,-INF);const ENTIRE=vec2f(-INF,INF);
fn ix(p:vec3u,n:u32)->u32{return p.x+n*(p.y+n*p.z);}
fn modulo(v:vec3i,n:i32)->vec3i{return ((v%n)+n)%n;}
fn chunkTex(cc:vec3i)->vec4i{return textureLoad(chunks,modulo(cc+cam.ring.xyz,9).xzy,0);}
fn chunkValid(c:vec4i,cc:vec3i)->bool{return all(c.xyz==modulo(cc+cam.ring.xyz,65536))&&c.w>0;}
fn tileAt(g:vec3i)->u32{return textureLoad(tiles,modulo(g+cam.ring.xyz*8,72).xzy,0).x;}
fn turn(p:vec3f,w:u32)->vec3f{switch (w>>8u)&3u {case 1u:{return vec3f(p.z,p.y,4.-p.x);}case 2u:{return vec3f(4.-p.x,p.y,4.-p.z);}case 3u:{return vec3f(4.-p.z,p.y,p.x);}default:{return p;}}}
fn spin(v:vec3f,w:u32)->vec3f{switch (w>>8u)&3u {case 1u:{return vec3f(v.z,v.y,-v.x);}case 2u:{return vec3f(-v.x,v.y,-v.z);}case 3u:{return vec3f(-v.z,v.y,v.x);}default:{return v;}}}
fn ray(uv:vec2f)->vec3f{return normalize(cam.front.xyz+cam.right.xyz*((uv.x*2.-1.)*cam.right.w)+cam.up.xyz*((1.-2.*uv.y)*cam.up.w));}
// Signed intervals along the ray are the zero sets of the same analytic solids
// used by collision. CSG is interval intersection/subtraction, not a step budget.
fn both(a:vec2f,b:vec2f)->vec2f{return vec2f(max(a.x,b.x),min(a.y,b.y));}
fn slab(x:f32,v:f32,h:f32)->vec2f{if(abs(v)<1e-8){return select(NONE,ENTIRE,abs(x)<=h);}let a=-x/v;let b=h/abs(v);return vec2f(a-b,a+b);}
fn ball(q:vec3f,v:vec3f,r:f32)->vec2f{let a=dot(v,v);let c=dot(q,q)-r*r;if(a<1e-12){return select(NONE,ENTIRE,c<=0.);}let b=dot(q,v);let disc=b*b-a*c;if(disc<0.){return NONE;}let t=sqrt(disc);return vec2f(-b-t,-b+t)/a;}
fn below(x:f32,v:f32)->vec2f{if(abs(v)<1e-8){return select(NONE,ENTIRE,x<=0.);}let t=-x/v;return select(vec2f(t,INF),vec2f(-INF,t),v>0.);}
fn first(a:vec2f)->f32{return select(INF,a.x,a.y>=a.x);}
fn minus(a:vec2f,b:vec2f)->vec2f{if(a.x>=b.x&&a.x<b.y){return vec2f(b.y,a.y);}return a;}
// Advancing out of one void can land in the other. Keep any solid gap.
fn minus2(a:vec2f,b:vec2f,c:vec2f)->vec2f{
  let order=b.x<=c.x;return minus(minus(a,select(c,b,order)),select(b,c,order));}
fn archSpan(x:f32,y:f32,dx:f32,dy:f32,r:f32)->vec2f{
  let door=both(slab(x,dx,r),below(y,dy));let cap=ball(vec3f(x,y,0),vec3f(dx,dy,0),r);
  return select(cap,vec2f(min(door.x,cap.x),max(door.y,cap.y)),door.x<=door.y);}
fn corbel(q:vec3f,h:vec3f,arg:f32)->f32{return abs(arg)*(q.z+h.z)+select(q.y,-q.y,arg>=0.)-h.y;}
fn dressed(s:Shape,w:u32)->Shape{
  var p=s;
  if(s.c.w==12.){let corner=u32(s.c.x==4.)+2u*u32(s.c.z==4.);p.h.w+=.020*f32((w>>(10u+corner))&1u);}
  else if(s.h.w<0.&&(s.c.w==1.||s.c.w==2.)){p.h.w=abs(s.h.w)+.024*f32(w>>14u);}
  return p;
}
fn pierBands(s:Shape)->vec2f{return vec2f(-s.h.y,s.h.y);}
fn cheekGrade(s:Shape)->f32{return (select(2.25,4.25,s.h.y==2.)-abs(s.h.w))/(2.*s.h.z);}
fn cheekHeight(s:Shape,z:f32,grade:f32)->f32{return abs(s.h.w)+grade*(s.h.z-z);}
// Use one shared riser coordinate for both steps; centre +/- half can leave an f32 gap.
fn treadEdge(h:f32,run:f32,j:f32,n:f32)->f32{return select(fma(-j,run,h),-h,j==n);}
fn treadAt(z:f32,h:f32,run:f32,n:f32)->f32{
  let j=clamp(floor((h-z)/run),0.,n-1.);
  return clamp(j+f32(z<=treadEdge(h,run,j+1.,n))-f32(z>treadEdge(h,run,j,n)),0.,n-1.);}
fn section(s:Shape,q:vec3f,v:vec3f,ab:vec2f)->f32{
  let h=s.h.xyz;let k=u32(s.c.w);let arg=s.h.w;
  switch k {
  case 1u,2u,16u,17u,19u:{let crossZ=k==2u||k==17u;let y=q.y+s.c.y-ARCH_SPRING;
  var hole=archSpan(select(q.x,q.z,crossZ),y,select(v.x,v.z,crossZ),v.y,arg);
  if(k==19u){return first(minus2(ab,hole,archSpan(q.z,y,v.z,v.y,arg)));}
  if(k>=16u){hole=both(hole,below(WINDOW_SILL-q.y-s.c.y,-v.y));}return first(minus(ab,hole));}
  case 15u:{return first(minus(ab,both(slab(q.x,v.x,arg),slab(q.z,v.z,arg))));}
  case 3u,12u:{let x=vec3f(q.x,0,q.z);let d=vec3f(v.x,0,v.z);var hit=first(both(ab,ball(x,d,arg)));let band=pierBands(s);
  for(var j=0;j<2;j++){let end=select(.20,.32,j==1);let rad=select(.34,.275,j==1);let ring=both(ab,ball(x,d,rad));let y=end*.5;
  hit=min(hit,min(first(both(ring,slab(q.y-band.y+y,v.y,y))),first(both(ring,slab(q.y-band.x-y,v.y,y)))));}return hit;}
  case 4u,14u:{let count=select(10.,19.,h.z<1.9);let run=2.*h.z/count;let rise=(2.*h.y-arg)/(count-1.);let y=q.y+s.c.y;
  var span=ab;if(k==14u){let slope=(2.*h.y-arg)/(2.*h.z);span=both(span,below(arg+slope*(h.z-q.z)-.70-y,-slope*v.z-v.y));if(span.y<span.x){return INF;}}
  var best=INF;let lo=treadAt(fma(v.z,span.x,q.z),h.z,run,count);let hi=treadAt(fma(v.z,span.y,q.z),h.z,run,count);
  for(var j=min(lo,hi);j<=max(lo,hi);j+=1.){
    let z=both(below(q.z-treadEdge(h.z,run,j,count),v.z),below(treadEdge(h.z,run,j+1.,count)-q.z,-v.z));
    best=min(best,first(both(both(span,z),below(y-arg-j*rise,v.y))));}return best;}
  case 18u:{let grade=cheekGrade(s);let y=q.y+s.c.y-cheekHeight(s,q.z,grade);let dy=v.y+grade*v.z;
  let upper=both(ab,below(y-FLIGHT_GUARD,dy));return first(select(upper,both(upper,below(-y-.70,-dy)),arg<0.));}
  case 5u:{let shell=both(both(ab,below(-q.y,-v.y)),ball(q,v,h.x));let inner=ball(q,v,h.x-.13);
  if(arg<=0.){return first(minus(shell,inner));}
  return first(minus2(shell,inner,ball(vec3f(q.x,0,q.z),vec3f(v.x,0,v.z),arg)));}
  case 6u:{return first(minus(ab,ball(vec3f(q.x,0,q.z),vec3f(v.x,0,v.z),arg)));}
  case 10u:{let p=q+s.c.xyz;let a=vec3f(p.x-4.,p.y+.26,0);let b=vec3f(p.z-4.,p.y+.26,0);let u=vec3f(v.xy,0);let w=vec3f(v.z,v.y,0);
  let outer=both(ball(a,u,4.),ball(b,w,4.));let inner=both(ball(a,u,3.74),ball(b,w,3.74));return first(minus(both(ab,outer),inner));}
  case 11u:{return first(both(ab,below(corbel(q,h,arg),corbel(v,vec3f(0.),arg))));}
  case 13u:{let x=select(q.z,q.x,arg>0.);let dx=select(v.z,v.x,arg>0.);let a=select(h.z,h.x,arg>0.);
  return first(both(both(ab,below(x+q.y-a-h.y+.024,dx+v.y)),below(-x+q.y-a-h.y+.024,-dx+v.y)));}
  default:{return ab.x;}}
}
struct Hit {t:f32,op:u32,word:u32,q:vec3f,cell:vec3i}
// Specialize these writes out of gameplay and the secondary lighting rays.
override TRACK_TRACE:bool=false;
var<private> traceFlags:u32;
var<private> traceSteps:u32;
var<private> traceEntry:f32;
fn trace(ro:vec3f,rd:vec3f,far:f32,solid:bool)->Hit{
  let track=TRACK_TRACE&&!solid;
  if(track){traceFlags=0u;traceSteps=0u;traceEntry=0.;}
  let moving=abs(rd)>vec3f(1e-8);let inv=1./select(vec3f(1.),rd,moving);var t=0.;
  // On a lattice plane the ray owns the cell it enters. Carry that integer
  // across faces; a floating-point nudge can skip a grazing cell or revisit it.
  var g=vec3i(select(floor(ro*.25),ceil(ro*.25)-1.,rd<vec3f(0.)));var entered=vec3<bool>(false);
  for(var i=0u;i<96u&&t<far;i++){let cc=g>>vec3u(3);let c=chunkTex(cc);let resident=chunkValid(c,cc);var span=32.;var cell=cc;var word=0u;
  if(resident){span=16.;cell=g>>vec3u(2);let o=vec3u(cell)&vec3u(1);if((u32(c.w)&(1u<<(o.x+2u*o.z+4u*o.y)))!=0u){span=4.;cell=g;word=tileAt(g);}}
  let origin=vec3f(cell)*span;let local=select(clamp(fma(rd,vec3f(t),ro-origin),vec3f(0.),vec3f(span)),select(vec3f(span),vec3f(0.),rd>vec3f(0.)),entered);let edge=origin+select(vec3f(0.),vec3f(span),rd>vec3f(0.));let edges=select(vec3f(INF),(edge-ro)*inv,moving);let exitT=min(edges.x,min(edges.y,edges.z));let stop=min(far,exitT)-t;
  if(track){traceSteps++;if(stop>0.){traceFlags|=select(1u,0u,resident)|select(0u,2u,word>=2u);}}
  if(word>=2u){let id=((word&255u)-1u)*4u;let start=table[id];let end=start+table[id+1u];let u=turn(local,word);let v=spin(rd,word);let movingLocal=abs(v)>vec3f(1e-8);let iv=1./select(vec3f(1.),v,movingLocal);var best=stop+.000004;var found=0u;
  for(var m=start;m<end;m++){let op=table[m];let s=shapes[op];if(solid&&s.c.w==7.){continue;}let q=u-s.c.xyz;let h=s.h.xyz;
  if(any((abs(q)>h)&!movingLocal)){continue;}let a=(-h-q)*iv;let b=(h-q)*iv;let lo=select(vec3f(-INF),min(a,b),movingLocal);let hi=select(vec3f(INF),max(a,b),movingLocal);
  let ab=vec2f(max(0.,max(lo.x,max(lo.y,lo.z))),min(best,min(hi.x,min(hi.y,hi.z))));if(ab.y<ab.x){continue;}let d=section(dressed(s,word),q,v,ab);if(d<best){best=d;found=op+1u;if(d==0.){break;}}}
  if(found!=0u){if(track){traceEntry=best;}return Hit(t+best,found-1u,word,fma(v,vec3f(best),u-shapes[found-1u].c.xyz),g);}}
  if(exitT>=far){break;}t=exitT;let width=i32(span*.25);let base=cell*width;let at=(ro+rd*t)*.25;
  let inside=clamp(vec3i(select(floor(at),ceil(at)-1.,rd<vec3f(0.))),base,base+width-1);
  entered=edges==vec3f(exitT);g=select(inside,select(base-1,base+width,rd>vec3f(0.)),entered);}
  return Hit(far,0u,0u,vec3f(0),vec3i(0));}
fn sdCyl(r:f32,y:f32,rad:f32,half:f32)->f32{let d=vec2f(r-rad,abs(y)-half);return length(max(d,vec2f(0.)))+min(max(d.x,d.y),0.);}
fn density(s:Shape,q:vec3f,weld:vec3<bool>)->f32{let h=s.h.xyz;let b=abs(q)-h;let clip=select(b,vec3f(-INF),weld);let outer=max(clip.x,max(clip.y,clip.z));let arg=s.h.w;let p=q+s.c.xyz;
  switch u32(s.c.w){case 1u,2u,16u,17u,19u:{
    let x=select(q.x,q.z,s.c.w==2.||s.c.w==17.);
    let opening=arg-length(vec2f(select(x,min(abs(x),abs(q.z)),s.c.w==19.),max(p.y-ARCH_SPRING,0.)));
    return max(outer,select(opening,min(opening,p.y-WINDOW_SILL),s.c.w==16.||s.c.w==17.));}
   case 15u:{return max(outer,arg-max(abs(q.x),abs(q.z)));}
  case 3u,12u:{let r=length(q.xz);let b=pierBands(s);let body=sdCyl(r,q.y,arg,h.y);let lower=sdCyl(r,q.y-b.x-.10,.34,.10);let upper=sdCyl(r,q.y-b.y+.10,.34,.10);let lower2=sdCyl(r,q.y-b.x-.16,.275,.16);let upper2=sdCyl(r,q.y-b.y+.16,.275,.16);let d=min(body,min(min(lower,upper),min(lower2,upper2)));
   if(s.c.w!=12.){return d;}let quadrant=select(-p.xz,p.xz-4.,s.c.xz==vec2f(4.));
   let bounds=select(quadrant,vec2f(-INF),weld.xz);return max(d,max(bounds.x,bounds.y));}
  case 4u,14u:{let n=select(10.,19.,h.z<1.9);let run=2.*h.z/n;let z=q.z;let j=treadAt(z,h.z,run,n);let rise=(2.*h.y-arg)/(n-1.);let top=p.y-arg-j*rise;
  // The last tread repeats the cap when the flight starts at y=0.
    let joined=weld.y&&q.y>0.&&s.c.y==h.y;
    let current=max(select(top,-INF,joined&&j==n-1.),select(z-treadEdge(h.z,run,j,n),-INF,j==0.));
   let prev=select(INF,max(top+rise,z-treadEdge(h.z,run,j-1.,n)),j>0.);
   let next=select(INF,max(select(top-rise,-INF,joined&&j==n-2.),z-treadEdge(h.z,run,j+1.,n)),j+1.<n);
   let tread=max(outer,min(current,min(prev,next)));
  if(s.c.w!=14.){return tread;}let slope=(2.*h.y-arg)/(2.*h.z);return max(tread,(arg+slope*(h.z-q.z)-.70-p.y)*inverseSqrt(1.+slope*slope));}
  case 18u:{let grade=cheekGrade(s);let y=p.y-cheekHeight(s,q.z,grade);
    let field=select(y-FLIGHT_GUARD,max(y-FLIGHT_GUARD,-y-.70),arg<0.);
    return max(outer,field*inverseSqrt(1.+grade*grade));}
   case 5u:{let shell=max(abs(length(q)-h.x+.065)-.065,-q.y);return select(shell,max(shell,arg-length(q.xz)),arg>0.);}
   case 6u:{return max(outer,arg-length(q.xz));}
  case 10u:{let shell=max(length(p.xy-vec2f(4,-.26)),length(p.zy-vec2f(4,-.26)));return max(outer,abs(shell-3.87)-.13);}
  case 11u:{return max(outer,corbel(q,h,arg)*inverseSqrt(1.+arg*arg));}
  case 13u:{let side=select(b.z,b.x,arg>0.);return max(outer,(side+q.y-h.y+.024)*.70710678);}
  default:{return outer;}}}
fn occupied(w:u32,u:vec3f,water:bool)->bool{
  if((w&255u)<2u){return false;}
  let id=((w&255u)-1u)*4u;let start=table[id];let end=start+table[id+1u];
  for(var i=start;i<end;i++){
    let s=shapes[table[i]];let q=u-s.c.xyz;
    if((s.c.w==7.)!=water||any(abs(q)>s.h.xyz+.00016)){continue;}
    if(density(dressed(s,w),q,vec3<bool>(false))<=.00016){return true;}
  }
  return false;
}
fn clipAxes(s:Shape,q:vec3f,edge:vec3<bool>)->vec3<bool>{
  let quadrant=select(vec3<bool>(false),vec3<bool>(true,false,true),s.c.w==12.);
  return (abs(abs(q)-s.h.xyz)<vec3f(.0008))|(edge&quadrant);
}
// Clip state: exposed local face, same-cell overlap, welded neighbor,
// resident neighbor with no continuation, or unstreamed neighbor.
fn clipJoin(h:Hit,p:vec3f,u:vec3f,reverse:u32,water:bool,i:u32,edge:bool)->u32{
  var side=vec3f(0.);
  if(!edge){side[i]=select(-1.,1.,h.q[i]>0.);return select(1u,2u,occupied(h.word,p+.0012*side,water));}
  side[i]=select(-1.,1.,p[i]>2.);let step=spin(side,reverse);
  let g=h.cell+vec3i(step);let cc=g>>vec3u(3);
  if(!chunkValid(chunkTex(cc),cc)){return 5u;}
  let w=tileAt(g);let next=clamp(u-3.9988*step,vec3f(0.),vec3f(4.));
  return select(4u,3u,occupied(w,turn(next,w),water));
}
fn normal(h:Hit,rd:vec3f)->vec3f{
  let s=dressed(shapes[h.op],h.word);let q=h.q;let e=vec2f(.0004,0);
  let reverse=(4u-((h.word>>8u)&3u))<<8u;let p=q+s.c.xyz;
  // A clipping face is internal when the same solid continues across it.
  let edge=min(p,4.-p)<vec3f(.0008);
  let clip=clipAxes(s,q,edge);
  let k=u32(s.c.w);
  if((k==0u||k==7u||k==8u||k==9u)&&h.t>.0012&&!any(clip&edge)){
    let axis=select(vec3f(0.),sign(q),clip);let n=spin(axis,reverse);
    // A single exposed box face has no competing constraint to differentiate.
    if(dot(axis,axis)==1.&&dot(n,rd)<-.0001){return n;}
  }
  var weld=vec3<bool>(false);
  if(any(clip)){
    let u=turn(p,reverse);
    for(var i=0u;i<3u;i++){
      if(!clip[i]){continue;}
      let join=clipJoin(h,p,u,reverse,k==7u,i,edge[i]);
      weld[i]=join==2u||join==3u;
    }
  }
  let g=vec3f(density(s,q+e.xyy,weld)-density(s,q-e.xyy,weld),density(s,q+e.yxy,weld)-density(s,q-e.yxy,weld),density(s,q+e.yyx,weld)-density(s,q-e.yyx,weld));
  let n=spin(g,reverse);return select(-rd,normalize(n),dot(n,n)>1e-14);
}
