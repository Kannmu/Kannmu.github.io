struct Shape { c:vec4f, h:vec4f }
struct Frame { eye:vec4f, right:vec4f, up:vec4f, front:vec4f, ring:vec4i, size:vec4u, ripple:array<vec4f,4>, options:vec4f, worldChunk:vec4i }
@group(0) @binding(0) var<uniform> cam:Frame;
@group(0) @binding(1) var<storage,read> table:array<u32>;
@group(0) @binding(2) var<storage,read> shapes:array<Shape>;
@group(0) @binding(4) var tiles:texture_3d<u32>;
@group(0) @binding(5) var chunks:texture_3d<i32>;
// The metric generator stores oriented solids directly, not catalogue rotations.
// Specialize at pipeline creation; the analytical fixtures also exercise the catalogue.
override COURT:bool=false;
const INF=1e20;const BEVEL=.018;
fn ix(p:vec3u,n:u32)->u32{return p.x+n*(p.y+n*p.z);}
fn modulo(v:vec3i,n:i32)->vec3i{return ((v%n)+n)%n;}
fn chunkTex(cc:vec3i)->vec4i{return textureLoad(chunks,modulo(cc+cam.ring.xyz,9).xzy,0);}
fn chunkValid(c:vec4i,cc:vec3i)->bool{return all(c.xyz==((cc+cam.ring.xyz)&vec3i(65535)))&&(u32(c.w)&256u)!=0u;}
fn binAt(g:vec3i)->u32{return textureLoad(tiles,modulo(g+cam.ring.xyz*8,72).xzy,0).x;}
fn tileAt(g:vec3i)->u32{let b=binAt(g);return select(b,select(0u,2u,b!=0u),COURT);}
fn worldToLattice(p:vec3f)->vec3f{return p*.25+.5;}
fn latticeToWorld(g:vec3f)->vec3f{return g*4.-2.;}
fn worldToCell(p:vec3f)->vec3i{return vec3i(floor(worldToLattice(p)));}
fn cellOrigin(g:vec3i)->vec3f{return latticeToWorld(vec3f(g));}
fn tileId(w:u32)->u32{return max(w&1023u,1u)-1u;}
fn address(word:u32,g:vec3i,c:vec4i)->u32{
  let slot=u32(c.w)>>25u;if(slot==0u){return tileId(word)*4u;}
  return table[3]+(slot-1u)*2048u+4u*ix(vec3u(g.xzy)&vec3u(7),8u);
}
fn tileTurn(w:u32)->u32{return (w>>10u)&3u;}
fn tileMirror(w:u32)->bool{return (w&4096u)!=0u;}
fn tileMicro(w:u32)->u32{return (w>>13u)&7u;}
fn spin(v:vec3f,w:u32)->vec3f{
  var p=v;switch tileTurn(w){case 1u:{p=vec3f(v.z,v.y,-v.x);}case 2u:{p=vec3f(-v.x,v.y,-v.z);}case 3u:{p=vec3f(-v.z,v.y,v.x);}default:{}}
  if(tileMirror(w)){p.x=-p.x;}return p;
}
fn turn(p:vec3f,w:u32)->vec3f{return 2.+spin(p-2.,w);}
fn inverseWord(w:u32)->u32{return select(((4u-tileTurn(w))&3u)<<10u,w,tileMirror(w));}
fn ray(uv:vec2f)->vec3f{return normalize(cam.front.xyz+cam.right.xyz*((uv.x*2.-1.)*cam.right.w)+cam.up.xyz*((1.-2.*uv.y)*cam.up.w));}
fn dressed(s:Shape,w:u32)->Shape{return s;}
fn sdBox(b:vec3f)->f32{return length(max(b,vec3f(0.)))+min(max(b.x,max(b.y,b.z)),0.);}
fn sdSection(d:vec2f)->f32{return length(max(d,vec2f(0.)))+min(max(d.x,d.y),0.);}
fn smoothUnion(a:f32,b:f32,k:f32)->f32{let e=max(k-abs(a-b),0.);return min(a,b)-e*e/(4.*k);}
fn realFaces(s:Shape,q:vec3f)->vec3<bool>{return select((s.c.xyz+s.h.xyz<vec3f(3.999999)),(s.c.xyz-s.h.xyz>vec3f(.000001)),q<vec3f(0.));}
fn slabFlat(s:Shape,q:vec3f)->bool{let e=(abs(q)>s.h.xyz-BEVEL)&realFaces(s,q);return !any(e&e.yzx);}
fn treadD(y:f32,z:f32,base:f32)->f32{
  let run=4./12.;let rise=2./12.;let k=4.-z;let j=clamp(round((k*run+(y-base-rise)*rise)/(run*run+rise*rise)),0.,11.);
  var d=INF;for(var m=max(0.,j-1.);m<=min(11.,j+1.);m+=1.){
    let uv=vec2f(k-m*run,y-base-(m+1.)*rise);d=min(d,length(uv-vec2f(clamp(uv.x,0.,run),0.)));
    if(m>0.){d=min(d,length(uv-vec2f(0.,clamp(uv.y,-rise,0.))));}}
  let top=base+(clamp(floor(k/run),0.,11.)+1.)*rise;return select(-d,d,y>top);
}
fn density(s:Shape,q:vec3f,weld:vec3<bool>)->f32{
  let h=s.h.xyz;let b=select(abs(q)-h,vec3f(-INF),weld);let outer=sdBox(b);let p=s.c.xyz+q;let arg=s.h.w;let k=u32(s.c.w);
  if(k==0u||k==9u){let d=select(vec3f(-INF),b,realFaces(s,q));return max(outer,(max(d.x+d.y,max(d.y+d.z,d.x+d.z))+BEVEL)*.707106781);}
  if(k==7u&&arg>0.){return max(outer,length(q.xz)-arg);}if(k==8u||k==7u){return outer;}if(k==22u||k==23u){let u=select(q.x,q.z,k==23u);return max(outer,max(arg-length(vec2f(u,max(0.,q.y-h.y+.16+arg))),.56*arg-abs(u)));}
  if(k==24u||k==25u){let u=select(q.x,q.z,k==25u);let d=length(vec2f(u,q.y+h.y));
    return max(outer,max(max(d-select(h.x,h.z,k==25u),abs(arg)-d),select(-INF,-.46*arg-abs(u),arg<0.)));}
  if(k==21u){let s=h.x/(2.*h.y);let radial=length(q.xz);let d=length(vec2f(radial,(q.y+h.y)*s));return max(outer,max(max(d-h.x,h.x-.52-d)/s,arg-radial));}
  if(k==19u||k==20u){let r=length(q.xz);return max(outer,max(arg-r,select(-INF,r-h.x,k==19u)));}if(k==17u){return max(p.y,max(b.x,b.z));}
  if(k==3u){let r=length(q.xz);let ends=u32(arg);var d=sdSection(vec2f(r-.42,b.y));
    if((ends&1u)!=0u){d=min(d,sdBox(vec3f(b.x,max(b.y,q.y+h.y-.24),b.z)));}
    if((ends&2u)!=0u){let y=clamp(q.y,h.y-.26,h.y);let f=-smoothUnion(0.,-.55*(y-h.y+.19),.035);
      d=min(d,sdSection(vec2f((r-sqrt(.42*.42+.84*f))/1.15,max(h.y-.26-q.y,q.y-h.y))));}return d;
  }
  if(k==4u||k==18u){let slope=p.y-arg-.5*(4.-p.z);var top=(slope-.96)*.89442719;if(k==4u){top=treadD(p.y,p.z,arg);}return max(outer,max(top,(-slope-.36)*.89442719));}
  if(k==11u){let a=abs(fract(p.xz)-.5)-.39;return max(outer,-max(max(a.x,a.y),q.y+h.y-.30));}
  let zx=k==2u||k==6u||k==13u;let axes=select(q.xz,q.zx,zx);let rise=max(0.,q.y-h.y+select(.16,.32,k==12u||k==13u)+arg);let radius=length(vec2f(axes.x,rise));
  if(k==12u||k==13u){let depth=abs(axes.y);let half=select(h.z,h.x,zx);var d=INF;
    for(var j=0u;j<3u;j++){let f=f32(j);d=min(d,max(max(select(-INF,half*f/3.-depth,j>0u),depth-half*(f+1.)/3.),arg+.1*f-radius));}return max(outer,d);}
  var d=arg-radius;if(k==10u||k==14u){d=max(d,arg-length(vec2f(q.z,rise)));}if(k==14u){d=max(d,.98-max(abs(q.x),abs(q.z)));}return max(outer,d);
}
struct Hit {t:f32,op:u32,word:u32,q:vec3f,cell:vec3i}
fn surfaceMaterial(h:Hit)->u32{let k=shapes[h.op].c.w;return select(select(0u,1u,k==3.),2u,k==7.);}
override TRACK_TRACE:bool=false;
var<private> traceFlags:u32;var<private> traceSteps:u32;var<private> traceEntry:f32;
fn under(v:f32,d:f32)->vec2f{if(d==0.){return select(vec2f(INF,-INF),vec2f(-INF,INF),v<=0.);}let t=-v/d;return select(vec2f(t,INF),vec2f(-INF,t),d>0.);}
fn intersectSpan(a:vec2f,b:vec2f)->vec2f{return vec2f(max(a.x,b.x),min(a.y,b.y));}
fn sliceSpan(q:f32,d:f32,h:f32)->vec2f{return intersectSpan(under(q-h,d),under(-h-q,-d));}
fn earliest(ab:vec2f)->f32{return select(INF,ab.x,ab.x<=ab.y);}
fn archSpan(p:vec2f,v:vec2f,r:f32,inner:bool)->vec2f{
  let miss=vec2f(INF,-INF);let vv=dot(v,v);if(vv==0.){let u=vec2f(p.x,max(p.y,0.));return select(miss,vec2f(-INF,INF),dot(u,u)<r*r);}
  if(v.x==0.&&abs(p.x)>=r){return miss;}var ab=intersectSpan(sliceSpan(p.x,v.x,r),under(p.y,v.y));
  let det=p.x*v.y-p.y*v.x;let disc=r*r*vv-det*det;
  if(disc>0.){let root=sqrt(disc);let disk=(-dot(p,v)+vec2f(-root,root))/vv;if(ab.x>ab.y){return disk;}ab=vec2f(min(ab.x,disk.x),max(ab.y,disk.y));}return ab;
}
fn leaveHole(t:f32,h:vec2f)->f32{return select(t,h.y,t>h.x&&t<h.y);}
fn quadratic(a:f32,b:f32,c:f32,ab:vec2f)->f32{
  if(ab.x>ab.y){return INF;}if(fma(fma(a,ab.x,b),ab.x,c)<=0.){return ab.x;}
  if(abs(a)<1e-12){return earliest(intersectSpan(ab,under(c,b)));}let disc=b*b-4.*a*c;if(disc<0.){return INF;}
  let q=-.5*(b+select(-1.,1.,b>=0.)*sqrt(disc));let x=q/a;let y=select(c/q,x,q==0.);let l=min(x,y);let h=max(x,y);
  return select(select(INF,h,h>=ab.x&&h<=ab.y),l,l>=ab.x&&l<=ab.y);
}
fn diskInterval(p:vec2f,d:vec2f,r:f32)->vec2f{
  let A=dot(d,d);if(A==0.){return select(vec2f(INF,-INF),vec2f(-INF,INF),dot(p,p)<r*r);}
  let det=p.x*d.y-p.y*d.x;let disc=r*r*A-det*det;if(disc<=0.){return vec2f(INF,-INF);}
  let root=sqrt(disc);return (vec2f(-root,root)-dot(p,d))/A;
}
fn sphereInterval(p:vec3f,v:vec3f,r:f32)->vec2f{
  let a=dot(v,v);let b=dot(p,v);let det=b*b-a*(dot(p,p)-r*r);if(det<=0.){return vec2f(INF,-INF);}
  let root=sqrt(det);return (vec2f(-root,root)-b)/a;
}
fn section(s:Shape,q:vec3f,v:vec3f,span:vec2f)->f32{
  let k=u32(s.c.w);let h=s.h.xyz;let arg=s.h.w;let p=q+s.c.xyz;
  if(!COURT&&(k==0u||k==9u)){if(slabFlat(s,fma(v,vec3f(span.x),q))){return span.x;}var ab=span;
    for(var i=0u;i<3u;i++){for(var j=i+1u;j<3u;j++){for(var mask=0u;mask<4u;mask++){
      let a=select(-1.,1.,(mask&1u)!=0u);let b=select(-1.,1.,(mask&2u)!=0u);
      if(!select(s.c[i]-h[i]>.000001,s.c[i]+h[i]<3.999999,a>0.)||!select(s.c[j]-h[j]>.000001,s.c[j]+h[j]<3.999999,b>0.)){continue;}
      ab=intersectSpan(ab,under(a*q[i]+b*q[j]-h[i]-h[j]+BEVEL,a*v[i]+b*v[j]));}}}return earliest(ab);
  }
  if(k==7u&&arg>0.){return earliest(intersectSpan(span,diskInterval(q.xz,v.xz,arg)));}
  if(k==7u||k==8u||k==17u){return span.x;}
  if(!COURT&&(k==22u||k==23u)){let u=select(q.x,q.z,k==23u);let du=select(v.x,v.z,k==23u);
    let vault=archSpan(vec2f(u,q.y-h.y+.16+arg),vec2f(du,v.y),arg,true);let slot=sliceSpan(u,du,.56*arg);
    let t=leaveHole(leaveHole(leaveHole(span.x,vault),slot),vault);return select(INF,t,t<=span.y);}
  if(k==24u||k==25u){let zx=k==25u;let u=select(q.x,q.z,zx);let du=select(v.x,v.z,zx);
    let p0=vec2f(u,q.y+h.y);let v0=vec2f(du,v.y);let ab=intersectSpan(span,diskInterval(p0,v0,select(h.x,h.z,zx)));
    let hole=diskInterval(p0,v0,abs(arg));var t=leaveHole(ab.x,hole);
    if(arg<0.){t=leaveHole(leaveHole(t,sliceSpan(u,du,-.46*arg)),hole);}return select(INF,t,t<=ab.y);}
  if(k==21u){let scale=h.x/(2.*h.y);let p0=vec3f(q.x,(q.y+h.y)*scale,q.z);let v0=vec3f(v.x,v.y*scale,v.z);
    let ab=intersectSpan(span,sphereInterval(p0,v0,h.x));let hole=sphereInterval(p0,v0,h.x-.52);
    let t=leaveHole(leaveHole(leaveHole(ab.x,hole),diskInterval(q.xz,v.xz,arg)),hole);return select(INF,t,t<=ab.y);}
  if(k==19u||k==20u){var ab=span;if(k==19u){ab=intersectSpan(ab,diskInterval(q.xz,v.xz,h.x));}
    var t=ab.x;if(arg>0.){t=leaveHole(t,diskInterval(q.xz,v.xz,arg));}return select(INF,t,t<=ab.y);}

  if(!COURT&&(k==3u)){let ends=u32(arg);let A=dot(v.xz,v.xz);let B=2.*dot(q.xz,v.xz);let C=dot(q.xz,q.xz)-.42*.42;
    var t=quadratic(A,B,C,span);if((ends&1u)!=0u){t=min(t,earliest(intersectSpan(span,under(q.y+h.y-.24,v.y))));}
    if((ends&2u)==0u){return t;}
    // In the small collar the difference of the two squared radial quadrics is
    // linear in y. Polynomial smooth-min therefore remains a closed quadratic.
    let u=.55*(q.y-h.y+.19);let du=.55*v.y;let x=u+.035;let f=.42/(2.*.035);
    let blend=intersectSpan(span,sliceSpan(u,du,.035));t=min(t,quadratic(A-f*du*du,B-2.*f*x*du,C-f*x*x,blend));
    return min(t,quadratic(A,B-.84*du,C-.84*u,intersectSpan(span,under(.035-u,-du))));
  }
  if(k==11u){
    // Local 2-D regular-grid DDA: the first pocket exit hits a rib or its
    // ceiling. A nonzero .22 m separating rib rules out any second empty cell.
    let pocket=floor(fma(v.xz,vec2f(span.x),p.xz))+.5;let u=p.xz-pocket;
    let hole=intersectSpan(intersectSpan(sliceSpan(u.x,v.x,.39),sliceSpan(u.y,v.z,.39)),under(q.y+h.y-.30,v.y));
    let t=leaveHole(span.x,hole);return select(INF,t,t<=span.y);
  }
  if(!COURT&&(k==4u||k==18u)){let slope=p.y-(arg+.5*(4.-p.z));let d=v.y+.5*v.z;let ab=intersectSpan(span,under(-slope-.36,-d));
    if(k==18u){return earliest(intersectSpan(ab,under(slope-.96,d)));}if(ab.y<ab.x){return INF;}
    let run=4./12.;let rise=2./12.;let steps=clamp(floor((4.-fma(vec2f(v.z),ab,vec2f(p.z)))/run),vec2f(0.),vec2f(11.));var t=INF;
    for(var j=min(steps.x,steps.y);j<=max(steps.x,steps.y);j+=1.){
      let z=intersectSpan(under(4.-(j+1.)*run-p.z,-v.z),under(p.z-4.+j*run,v.z));
      t=min(t,earliest(intersectSpan(intersectSpan(ab,z),under(p.y-arg-(j+1.)*rise,v.y))));}return t;
  }
  let zx=k==2u||k==6u||k==13u;let axes=select(q.xz,q.zx,zx);let dirs=select(v.xz,v.zx,zx);
  let sy=q.y-h.y+select(.16,.32,k==12u||k==13u)+arg;let uv=vec2f(axes.x,sy);let rd=vec2f(dirs.x,v.y);
  // A throat is convex. If both endpoints lie in the same smallest bore,
  // the entire clipped ray is air, regardless of stepped rings or a second cut.
  let p0=fma(rd,vec2f(span.x),uv);let p1=fma(rd,vec2f(span.y),uv);
  let e0=dot(vec2f(p0.x,max(0.,p0.y)),vec2f(p0.x,max(0.,p0.y)));let e1=dot(vec2f(p1.x,max(0.,p1.y)),vec2f(p1.x,max(0.,p1.y)));
  let r2=arg*arg;if(max(e0,e1)<r2){return INF;}
  if(k==12u||k==13u){var best=INF;let half=select(h.z,h.x,zx);
    if(e0>=(arg+.2)*(arg+.2)){return span.x;}
    // A stepped reveal is a union of three *centred* extrusions. As
    // depth grows so does the opening, hence the smaller solid on either
    // side is a subset of the preceding one inside its overlap. There is
    // no need to intersect six disjoint half-intervals or sort endpoints.
    for(var j=0u;j<3u;j++){
      var cut=span;
      if(j<2u){cut=intersectSpan(span,sliceSpan(axes.y,dirs.y,half*(f32(j)+1.)/3.));}
      if(cut.x>min(cut.y,best)){continue;}
      let hole=archSpan(uv,rd,arg+.10*f32(j),true);let t=leaveHole(cut.x,hole);
      if(t<=cut.y){best=min(best,t);if(best==span.x){break;}}
    }return best;
  }
  if(k!=10u&&k!=14u&&e0>=r2){return span.x;}
  let hx=archSpan(uv,rd,arg,true);var t=leaveHole(span.x,hx);
  if(k==10u||k==14u){let hz=archSpan(vec2f(q.z,sy),vec2f(v.z,v.y),arg,true);t=leaveHole(leaveHole(t,hz),hx);
    if(k==14u){let shaft=intersectSpan(sliceSpan(q.x,v.x,.98),sliceSpan(q.z,v.z,.98));t=leaveHole(leaveHole(leaveHole(t,shaft),hx),hz);}}
  return select(INF,t,t<=span.y);
}
fn candidates(end:u32,lo:vec3f,hi:vec3f)->u32{
  let a=vec3u(clamp(lo,vec3f(0.),vec3f(3.)));let b=vec3u(clamp(hi,vec3f(0.),vec3f(3.)));
  let ix3=b*(b+1u)/2u+a;return table[end+ix3.x]&table[end+10u+ix3.y]&table[end+20u+ix3.z];
}
fn certifiedBlock(mask:u32,lo:vec3f,hi:vec3f)->bool{
  let low=(lo<=vec3f(.02))&(hi>=vec3f(.02));let high=(lo<=vec3f(3.98))&(hi>=vec3f(3.98));
  let crossed=select(vec3u(0),vec3u(1,4,16),low)|select(vec3u(0),vec3u(2,8,32),high);
  return (mask&(64u|crossed.x|crossed.y|crossed.z))!=0u;
}
fn chordLocal(v:vec3f,t:f32)->vec3f{
  let c=cos(t);let s=sin(t);return vec3f(c*v.x+s*v.z,v.y,c*v.z-s*v.x);
}
fn chordAngle(s:Shape)->f32{return (s.c.w-32.)*(3.14159265/48.);}
fn gridTrace(ro:vec3f,rd:vec3f,far:f32,solid:bool,stopMissing:bool,anyHit:bool)->Hit{
  let track=TRACK_TRACE&&!solid&&!stopMissing;if(track){traceFlags=0u;traceSteps=0u;traceEntry=0.;}
  let moving=rd!=vec3f(0.);let inv=1./select(vec3f(1.),rd,moving);var t=0.;let lattice=worldToLattice(ro);
  var g=vec3i(select(floor(lattice),ceil(lattice)-1.,rd<vec3f(0.)));var entered=vec3<bool>(false);
  // In the estate every bin already contains its complete row interval.
  // Transform to torus coordinates once per signed page. A regular cell step
  // is addition only; re-evaluate boundary t from integer faces (no drift).
  var page=vec3i(0x7fffffffi);var c=vec4i(0);var resident=false;var offset=vec3i(0);
  let step=select(vec3i(-1),vec3i(1),rd>vec3f(0.));
  for(var i=0u;i<256u&&t<=far;i++){
    let cc=g>>vec3u(3);
    if(any(cc!=page)){
      page=cc;let a=cc+cam.ring.xyz;
      // 589824 is divisible by both 9 and 65536. The camera ring is
      // nonnegative; bias the small signed ray offset before unsigned mod.
      let slot=vec3i(vec3u(a+144)%vec3u(9));offset=(slot-cc)*8;
      c=textureLoad(chunks,slot.xzy,0);resident=chunkValid(c,cc);
      if(!resident&&stopMissing){return Hit(-max(.001,t),0u,0u,vec3f(0),g);}
    }
    var width=1;var base=g;var bin=0u;
    if(COURT){if(resident){bin=textureLoad(tiles,(g+offset).xzy,0).x;}}
    else{
      width=8;base=cc*8;
      if(resident&&(u32(c.w)&255u)!=0u){width=4;base=(g>>vec3u(2))*4;let o=vec3u(g>>vec3u(2))&vec3u(1);
        if((u32(c.w)&(1u<<(o.x+2u*o.z+4u*o.y)))!=0u){width=1;base=g;bin=binAt(g);}}
    }
    let word=select(bin,select(0u,2u,bin!=0u),COURT);
    let origin=cellOrigin(base);let span=f32(4*width);
    let edge=origin+select(vec3f(0.),vec3f(span),rd>vec3f(0.));let edges=select(vec3f(INF),(edge-ro)*inv,moving);let exitT=min(edges.x,min(edges.y,edges.z));let stop=min(far,exitT)-t;
    if(track){traceSteps++;if(stop>0.){traceFlags|=select(1u,0u,resident)|select(0u,2u,word>=2u);}}
    if(tileId(word)>0u){
      let local=select(clamp(fma(rd,vec3f(t),ro-origin),vec3f(0.),vec3f(span)),select(vec3f(span),vec3f(0.),rd>vec3f(0.)),entered);
      let dynamic=COURT||(u32(c.w)>>25u)!=0u;let id=address(word,g,c);
      var start=0u;var end=0u;var metadata=0u;
      if(COURT){start=bin&0xfffffu;end=start+(bin>>20u)+1u;}
      else{start=table[id];end=start+table[id+1u];metadata=table[id+2u];}
      let u=select(turn(local,word),local,COURT);let v=select(spin(rd,word),rd,COURT);
      let tail=fma(v,vec3f(stop),u);let low=min(u,tail);let high=max(u,tail);
      if(!COURT&&anyHit&&(metadata&0x80000000u)!=0u&&certifiedBlock(metadata,low,high)){return Hit(0.,0u,word,vec3f(0),vec3i(0));}
      var bits=select((1u<<(end-start))-1u,0xffffffffu,end-start==32u);
      if(!COURT&&(metadata&0x80000000u)!=0u&&end-start>=4u){bits=candidates(end,low,high);}
      let activeAxis=select(v!=vec3f(0.),moving,COURT);let iv=select(1./select(vec3f(1.),v,activeAxis),inv,COURT);var best=stop;var found=0u;
      var next=start;
      loop{var op=0u;if(dynamic){if(next>=end){break;}op=next;next++;}else{if(bits==0u){break;}let m=start+firstTrailingBit(bits);bits&=bits-1u;op=table[m];}let s=shapes[op];if(solid&&s.c.w==7.){continue;}
        var q=u-s.c.xyz;var dir=v;var axes=activeAxis;var inverse=iv;
        if(s.c.w>=32.){let angle=chordAngle(s);q=chordLocal(q,angle);dir=chordLocal(v,angle);axes=dir!=vec3f(0);inverse=1./select(vec3f(1),dir,axes);}
        let h=s.h.xyz;if(any((abs(q)>h)&!axes)){continue;}
        let a=(-h-q)*inverse;let b=(h-q)*inverse;let lo=select(vec3f(-INF),min(a,b),axes);let hi=select(vec3f(INF),max(a,b),axes);
        let ab=vec2f(max(0.,max(lo.x,max(lo.y,lo.z))),min(best,min(hi.x,min(hi.y,hi.z))));if(ab.y<ab.x){continue;}
        var d=ab.x;if(s.c.w!=8.){d=section(s,q,dir,ab);}if(anyHit&&d<=ab.y){return Hit(0.,0u,word,vec3f(0),vec3i(0));}if(d<best||(found==0u&&d==best)){best=d;found=op+1u;if(d==0.){break;}}}
      if(found!=0u){if(track){traceEntry=best;}return Hit(t+best,found-1u,word|select(0u,65536u,dynamic),fma(v,vec3f(best),u-shapes[found-1u].c.xyz),g);}}
    if(exitT>=far){break;}t=exitT;entered=edges==vec3f(t);
    if(COURT){g+=select(vec3i(0),step,entered);continue;}
    let at=worldToLattice(fma(rd,vec3f(t),ro));
    let inside=clamp(vec3i(select(floor(at),ceil(at)-1.,rd<vec3f(0.))),base,base+width-1);
    g=select(inside,select(base-1,base+width,rd>vec3f(0.)),entered);
  }return Hit(far,0u,0u,vec3f(0),vec3i(0));
}
fn trace(ro:vec3f,rd:vec3f,far:f32,solid:bool)->Hit{return gridTrace(ro,rd,far,solid,false,false);}
fn traceTransport(ro:vec3f,rd:vec3f,far:f32,solid:bool)->Hit{return gridTrace(ro,rd,far,solid,true,false);}
fn shadowTrace(ro:vec3f,rd:vec3f,far:f32)->f32{let h=gridTrace(ro,rd,far,true,true,true);return select(min(0.,h.t),1.,h.word!=0u);}
fn occupied(w:u32,u:vec3f,water:bool)->bool{
  if(tileId(w)==0u){return false;}let id=tileId(w)*4u;let start=table[id];let end=start+table[id+1u];
  for(var i=start;i<end;i++){let s=shapes[table[i]];let q=u-s.c.xyz;if((s.c.w==7.)!=water||any(abs(q)>s.h.xyz+.00016)){continue;}
    if(density(s,q,vec3<bool>(false))<=.00016){return true;}}return false;
}
fn clipAxes(s:Shape,q:vec3f,edge:vec3<bool>)->vec3<bool>{return abs(abs(q)-s.h.xyz)<vec3f(.0008);}
fn clipJoin(h:Hit,p:vec3f,u:vec3f,reverse:u32,water:bool,i:u32,edge:bool)->u32{
  var side=vec3f(0.);if(!edge){side[i]=select(-1.,1.,h.q[i]>0.);return select(1u,2u,occupied(h.word,p+.0012*side,water));}
  side[i]=select(-1.,1.,p[i]>2.);let step=spin(side,reverse);let g=h.cell+vec3i(step);let cc=g>>vec3u(3);
  if(!chunkValid(chunkTex(cc),cc)){return 5u;}let w=tileAt(g);let next=clamp(u-3.9988*step,vec3f(0.),vec3f(4.));return select(4u,3u,occupied(w,turn(next,w),water));
}
fn normal(h:Hit,rd:vec3f)->vec3f{
  let s=shapes[h.op];var q=h.q;if(s.c.w>=32.){q=chordLocal(q,chordAngle(s));}let e=vec2f(.0002,0);let reverse=inverseWord(h.word);let p=q+s.c.xyz;
  if(COURT||h.word>=65536u){
    let k=u32(s.c.w);
    let b=abs(q)-s.h.xyz;
    // A plain arch has only the extruded box and the circular bore.
    // Choose its active face directly, including on chords of the drum;
    // six finite differences here used to dominate secondary light hits.
    let arch=k==1u||k==2u||k>=32u;
    if(arch){
      let u=select(q.x,q.z,k==2u);
      let v=vec2f(u,max(0.,q.y-s.h.y+.16+s.h.w));
      if(s.h.w-length(v)>=max(b.x,max(b.y,b.z))){
        let d=-normalize(v);let n=select(vec3f(d,0.),vec3f(0.,d.y,d.x),k==2u);
        if(k>=32u){return chordLocal(n,-chordAngle(s));}return n;
      }
    }
    if(k==8u||k==7u||arch){
      let axis=select(select(2u,1u,b.y>=b.z),0u,b.x>=max(b.y,b.z));
      var n=vec3f(0);n[axis]=sign(q[axis]);if(k>=32u){return chordLocal(n,-chordAngle(s));}return n;
    }
    if(k==19u){let r=length(q.xz);let side=max(r-s.h.x,s.h.w-r);
      if(b.y>=side){return vec3f(0,sign(q.y),0);}return normalize(vec3f(q.x,0,q.z))*select(-1.,1.,r-s.h.x>s.h.w-r);}
    if(COURT){
      // Active constraints of the court solids. The evaluator uses max for
      // intersections: at a smooth boundary its normal is the winning gradient.
      let face=max(b.x,max(b.y,b.z));let r=length(q.xz);
      if(k==20u&&s.h.w-r>face){return -normalize(vec3f(q.x,0,q.z));}
      if(k==21u){
        let scale=s.h.x/(2.*s.h.y);let y=(q.y+s.h.y)*scale;let d=length(vec3f(q.xz,y));
        let outer=d-s.h.x;let shell=max(outer,-.52-outer)/scale;
        if(s.h.w-r>max(face,shell)){return -normalize(vec3f(q.x,0,q.z));}
        if(shell>face){return normalize(vec3f(q.x,y*scale,q.z))*select(-1.,1.,outer>-.26);}
      }
      if(k==24u||k==25u){
        let z=k==25u;let u=select(q.x,q.z,z);let v=vec2f(u,q.y+s.h.y);let d=length(v);
        let outer=d-select(s.h.x,s.h.z,z);let inner=abs(s.h.w)-d;
        if(s.h.w<0.&&-.46*s.h.w-abs(u)>max(face,max(outer,inner))){return select(vec3f(-sign(u),0,0),vec3f(0,0,-sign(u)),z);}
        if(max(outer,inner)>face){let n=normalize(v)*select(-1.,1.,outer>inner);return select(vec3f(n,0),vec3f(0,n.y,n.x),z);}
      }
      if(k==11u){let uv=fract(p.xz)-.5;let a=abs(uv)-.39;let lid=q.y+s.h.y-.30;
        if(-max(max(a.x,a.y),lid)>face){if(lid>=max(a.x,a.y)){return vec3f(0,-1,0);}
          return select(vec3f(-sign(uv.x),0,0),vec3f(0,0,-sign(uv.y)),a.y>a.x);}}
      if(k==10u||k==12u||k==13u){let step=k!=10u;let z=k==13u||(!step&&abs(q.z)<abs(q.x));
        let v=vec2f(select(q.x,q.z,z),max(0.,q.y-s.h.y+select(.16,.32,step)+s.h.w));
        var cut=s.h.w-length(v);
        if(step){let h=select(s.h.z,s.h.x,z)/3.;let t=select(q.z,q.x,z);
          // At the return between two archivolts the normal points out along the extrusion.
          let depth=abs(t);let tier=min(2.,floor(depth/h));
          let lip=clamp(round(depth/h),1.,2.);
          if(abs(depth-lip*h)<.0001&&cut+.1*lip>0.&&cut+.1*(lip-1.)<0.){
            return select(vec3f(0,0,sign(t)),vec3f(sign(t),0,0),z);}
          cut+=.1*tier;
        }
        if(cut>face){let n=-normalize(v);return select(vec3f(n,0),vec3f(0,n.y,n.x),z);}
      }
      let axis=select(select(2u,1u,b.y>=b.z),0u,b.x>=max(b.y,b.z));var n=vec3f(0);n[axis]=sign(q[axis]);return n;
    }
    let ex=vec2f(.0008,0.);let w=vec3<bool>(false);
    let grad=vec3f(density(s,q+ex.xyy,w)-density(s,q-ex.xyy,w),density(s,q+ex.yxy,w)-density(s,q-ex.yxy,w),density(s,q+ex.yyx,w)-density(s,q-ex.yyx,w));
    var gradient=grad;if(s.c.w>=32.){gradient=chordLocal(grad,-chordAngle(s));}
    return select(-rd,normalize(gradient),dot(gradient,gradient)>1e-14);
  }
  if(s.c.w==17.){return vec3f(0,1,0);}let edge=min(p,4.-p)<vec3f(.0008);let clip=clipAxes(s,q,edge);
  if((s.c.w==7.||((s.c.w==0.||s.c.w==9.)&&slabFlat(s,q)))&&h.t>.0012){
    let axis=select(vec3f(0.),sign(q),clip);let n=spin(axis,reverse);if(dot(axis,axis)==1.&&dot(n,rd)<-.0001){return n;}}
  let k=u32(s.c.w);
  if(!any(clip)){
    if(k==3u&&q.y>s.h.y*(-1.)+.24&&q.y<s.h.y-.26){return spin(normalize(vec3f(q.x,0,q.z)),reverse);}
    if(k==1u||k==2u||k==5u||k==6u||k==10u||k==14u){let zx=k==2u||k==6u||((k==10u||k==14u)&&abs(q.z)<abs(q.x));let sy=max(0.,q.y-s.h.y+.16+s.h.w);
      if(k==14u&&.98-max(abs(q.x),abs(q.z))>=s.h.w-length(vec2f(min(abs(q.x),abs(q.z)),sy))){return spin(select(vec3f(-sign(q.x),0,0),vec3f(0,0,-sign(q.z)),abs(q.z)>abs(q.x)),reverse);}
      return spin(normalize(-select(vec3f(q.x,sy,0),vec3f(0,sy,q.z),zx)),reverse);}
    if(k==11u){let uv=fract(p.xz)-.5;let delta=abs(uv)-.39;let top=q.y+s.h.y-.30;
      if(top>=max(delta.x,delta.y)){return vec3f(0,-1,0);}return spin(select(vec3f(-sign(uv.x),0,0),vec3f(0,0,-sign(uv.y)),delta.y>delta.x),reverse);}
  }
  var weld=vec3<bool>(false);if(any(clip)){let u=turn(p,reverse);for(var i=0u;i<3u;i++){if(clip[i]){let join=clipJoin(h,p,u,reverse,s.c.w==7.,i,edge[i]);weld[i]=join==2u||join==3u;}}}
  let g=vec3f(density(s,q+e.xyy,weld)-density(s,q-e.xyy,weld),density(s,q+e.yxy,weld)-density(s,q-e.yxy,weld),density(s,q+e.yyx,weld)-density(s,q-e.yyx,weld));
  let n=spin(g,reverse);return select(-rd,normalize(n),dot(n,n)>1e-14);
}
