@group(0) @binding(6) var<storage,read> lightGrid:array<u32>;
@group(0) @binding(7) var<storage,read_write> lightPublish:array<u32>;
@group(0) @binding(8) var<storage,read_write> probeResult:array<u32>;
@group(0) @binding(9) var<storage,read> jobs:array<vec4i>;

const SUN=vec3f(-.417,.837,.354);
const SUN_DISK=array<vec3f,3>(vec3f(-.0031,.0004,-.0046),vec3f(.0048,.0021,.0006),vec3f(-.0017,-.0025,.0040));
const PROBE_CENTER=vec3f(2.,1.75,2.);
fn gridIndex(g:vec3i)->u32{
  let c=vec3u(modulo(g+(cam.ring.xyz%9)*8,72));
  return 3u*(512u*ix(c>>vec3u(3),9u)+ix(c&vec3u(7),8u));
}
fn recordAt(g:vec3i)->vec3u{let i=gridIndex(g);return vec3u(lightGrid[i],lightGrid[i+1u],lightGrid[i+2u]);}
fn lobe(words:vec3u,n:vec3f)->f32{
  let x=unpack2x16float(words.x);let y=unpack2x16float(words.y);let z=unpack2x16float(words.z);
  return dot(n*n,vec3f(select(x.y,x.x,n.x>=0.),select(y.y,y.x,n.y>=0.),select(z.y,z.x,n.z>=0.)));
}
fn directional(g:vec3i,n:vec3f)->f32{return lobe(recordAt(g),n);}
fn sky(rd:vec3f)->f32{
  let below=.02+.04*smoothstep(-.35,-.02,rd.y);
  let above=.26+.44*pow(max(rd.y,0.),.7);
  return mix(below,above,smoothstep(-.02,0.,rd.y));
}
fn visible(ro:vec3f,rd:vec3f,far:f32)->f32{return select(0.,1.,trace(ro,rd,far,true).word==0u);}
fn orenNayar(n:vec3f,ld:vec3f,view:vec3f)->f32{
  let nl=max(0.,dot(n,ld));let nv=max(0.,dot(n,view));
  let s=dot(ld,view)-nl*nv;
  return nl*(.76087+.28085*max(0.,s)/max(.001,max(nv,nl)));
}
fn ggx(n:vec3f,ld:vec3f,view:vec3f)->f32{
  let nl=max(0.,dot(n,ld));let nv=max(0.,dot(n,view));if(min(nl,nv)<=0.){return 0.;}
  let h=normalize(ld+view);let nh=max(0.,dot(n,h));let vh=max(0.,dot(view,h));
  let a2=.55*.55*.55*.55;let m=nh*nh*(a2-1.)+1.;let d=a2/(3.141593*m*m);
  let x=1.-vh;let x2=x*x;let f=.025+.975*x2*x2*x;
  let vis=.5/max(.001,nl*sqrt(a2+nv*nv*(1.-a2))+nv*sqrt(a2+nl*nl*(1.-a2)));
  return nl*d*f*vis;
}
fn sunRadiance(p:vec3f,n:vec3f,view:vec3f)->f32{
  if(dot(n,SUN)<-.006){return 0.;}
  let origin=p+n*.006;var sum=0.;
  for(var i=0u;i<3u;i++){
    let l=normalize(SUN+SUN_DISK[i]);let soft=orenNayar(n,l,view)+ggx(n,l,view);
    if(soft>0.){sum+=soft*visible(origin,l,42.);}
  }
  return sum*(1.85/3.);
}
fn lamps(p:vec3f,n:vec3f)->f32{
  let phase=(p-vec3f(2.,3.713,2.))*.25;
  let base=vec3i(i32(round(phase.x)),i32(ceil(phase.y)),i32(round(phase.z)));var sum=0.;
  for(var j=0i;j<18;j++){
    let g=base+vec3i(j%3-1,j/9,(j/3)%3-1);let v=(vec3f(g)-phase)*4.;let r2=dot(v,v);let nl=dot(n,v);
    if(v.y<=.001||r2>=100.||nl<=0.){continue;}
    let cc=g>>vec3u(3);if(!chunkValid(chunkTex(cc),cc)){continue;}
    let w=tileAt(g);if(w<2u||table[((w&255u)-1u)*4u+2u]==0u){continue;}
    let r=sqrt(r2);let fade=1.-smoothstep(7.5,10.,r);
    sum+=7.5*nl*v.y*fade/(r2*(r2+.6))*visible(p+n*.006,v/r,max(.001,r-.04));
  }
  return sum;
}
// Sample in camera-local coordinates to retain interpolation precision in remote districts.
fn indirect(p:vec3f,n:vec3f)->f32{
  let q=(p+n*.35-PROBE_CENTER)*.25;let base=vec3i(floor(q));let f=fract(q);
  var sum=0.;var total=0.;
  for(var j=0i;j<8;j++){
    let off=vec3i(j&1,(j>>1)&1,j>>2);let g=base+off;let packed=recordAt(g);
    if(all(packed==vec3u(0))){continue;}
    let w=select(1.-f,f,off==vec3i(1));let d=vec3f(g)*4.+PROBE_CENTER-p;
    let facing=max(.05,dot(n,d)*inverseSqrt(max(dot(d,d),1e-8)));let weight=w.x*w.y*w.z*facing;
    sum+=weight*lobe(packed,n);total+=weight;
  }
  return sum/max(total,.000001);
}
fn solidProbe(g:vec3i)->bool{
  let word=tileAt(g);if(word<2u){return false;}
  let id=((word&255u)-1u)*4u;let start=table[id];let end=start+table[id+1u];
  for(var j=start;j<end;j++){
    let s=dressed(shapes[table[j]],word);if(s.c.w!=7.&&density(s,turn(PROBE_CENTER,word)-s.c.xyz,vec3<bool>(false))<-.0001){return true;}
  }
  return false;
}
fn probeCell(id:vec3u)->vec3i{return jobs[id.z/8u].xyz*8+vec3i(vec3u(id.xy,id.z&7u));}
fn probeIndex(id:vec3u)->u32{return 3u*(id.x+8u*(id.y+8u*id.z));}
@compute @workgroup_size(4,4,4) fn probe(@builtin(global_invocation_id) id:vec3u){
  let g=probeCell(id);let index=probeIndex(id);
  if(solidProbe(g)){probeResult[index]=0u;probeResult[index+1u]=0u;probeResult[index+2u]=0u;return;}
  let ro=vec3f(g)*4.+PROBE_CENTER;
  var pos=vec3f(0.);var neg=vec3f(0.);var wp=vec3f(0.);var wn=vec3f(0.);
  for(var j=0u;j<16u;j++){
    let y=1.-2.*((f32(j)+.5)/16.);let phi=f32(j)*2.399963;let r=sqrt(1.-y*y);
    let rd=vec3f(r*cos(phi),y,r*sin(phi));let h=trace(ro,rd,28.,true);var l=sky(rd);
    if(h.word!=0u){
      let p=ro+rd*h.t;let n=normal(h,rd);
      if(shapes[h.op].c.w==8.){l=2.2;}else{l=sunRadiance(p,n,-rd)+lamps(p,n)+.58*indirect(p,n);}
    }
    let a=max(rd,vec3f(0.));let b=max(-rd,vec3f(0.));pos+=a*l;neg+=b*l;wp+=a;wn+=b;
  }
  let a=pos/wp;let b=neg/wn;
  let x=pack2x16float(vec2f(a.x,b.x));let y=pack2x16float(vec2f(a.y,b.y));let z=pack2x16float(vec2f(a.z,b.z));
  // A valid completely dark record uses a half -0 sign bit, not a light floor.
  probeResult[index]=select(x,0x8000u,(x|y|z)==0u);probeResult[index+1u]=y;probeResult[index+2u]=z;
}
@compute @workgroup_size(4,4,4) fn publishProbes(@builtin(global_invocation_id) id:vec3u){
  let i=probeIndex(id);let j=gridIndex(probeCell(id));
  lightPublish[j]=probeResult[i];lightPublish[j+1u]=probeResult[i+1u];lightPublish[j+2u]=probeResult[i+2u];
}
fn directLight(p:vec3f,n:vec3f,rd:vec3f)->f32{return sunRadiance(p,n,-rd)+lamps(p,n);}
fn indirectLight(p:vec3f,n:vec3f)->f32{return .62*indirect(p,n);}
fn diffuse(p:vec3f,n:vec3f,rd:vec3f)->vec2f{return vec2f(directLight(p,n,rd),indirectLight(p,n));}
