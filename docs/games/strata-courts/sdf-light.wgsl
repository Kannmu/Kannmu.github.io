@group(0) @binding(6) var<storage,read> lightGrid:array<u32>;
@group(0) @binding(7) var<storage,read_write> lightPublish:array<u32>;
@group(0) @binding(8) var<storage,read_write> probeResult:array<u32>;
@group(0) @binding(9) var<storage,read> jobs:array<vec4i>;

const SUN=vec3f(-.417,.837,.354);
const SUN_DISK=array<vec3f,3>(vec3f(-.0031,.0004,-.0046),vec3f(.0048,.0021,.0006),vec3f(-.0017,-.0025,.0040));
const PROBE_CENTER=vec3f(2.,PROBE_HEIGHT,2.);
const PROBE_WORDS=9u; // Six halfs each: irradiance, E[d], E[d*d].
fn gridIndex(g:vec3i)->u32{
  let c=vec3u(modulo(g+(cam.ring.xyz%9)*8,72));
  return PROBE_WORDS*(512u*ix(c>>vec3u(3),9u)+ix(c&vec3u(7),8u));
}
fn recordAt(i:u32)->vec3u{return vec3u(lightGrid[i],lightGrid[i+1u],lightGrid[i+2u]);}
fn axes(words:vec3u,n:vec3f)->vec3f{
  let x=unpack2x16float(words.x);let y=unpack2x16float(words.y);let z=unpack2x16float(words.z);
  return vec3f(select(x.y,x.x,n.x>=0.),select(y.y,y.x,n.y>=0.),select(z.y,z.x,n.z>=0.));
}
fn lobe(words:vec3u,n:vec3f)->f32{return dot(n*n,axes(words,n));}
fn directional(g:vec3i,n:vec3f)->f32{let cc=g>>vec3u(3);if(!chunkValid(chunkTex(cc),cc)){return 0.;}return lobe(recordAt(gridIndex(g)),n);}
fn sky(rd:vec3f)->f32{
  let below=.02+.04*smoothstep(-.35,-.02,rd.y);
  let above=.36+.64*pow(max(rd.y,0.),.7);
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
fn sources(o:vec3i,shift:u32)->bool{
  let cc=o>>vec3u(1);let tag=chunkTex(cc);let b=vec3u(o)&vec3u(1);
  return chunkValid(tag,cc)&&((u32(tag.w)>>(shift+b.x+2u*b.z+4u*b.y))&1u)!=0u;
}
fn lamps(p:vec3f,n:vec3f,phaseUV:vec2f,samples:u32)->f32{
  let phase=worldToLattice(p-vec3f(2.,4.,2.));
  let base=vec3i(i32(round(phase.x)),i32(ceil(phase.y)),i32(round(phase.z)));var sum=0.;
  let lo=base-vec3i(1,0,1);let hi=base+1;let first=lo>>vec3u(2);let last=hi>>vec3u(2);
  for(var y=first.y;y<=last.y;y++){for(var z=first.z;z<=last.z;z++){for(var x=first.x;x<=last.x;x++){
    let o=vec3i(x,y,z);if(!sources(o,9u)){continue;}let a=max(lo,4*o);let b=min(hi,4*o+3);
    for(var gy=a.y;gy<=b.y;gy++){for(var gz=a.z;gz<=b.z;gz++){for(var gx=a.x;gx<=b.x;gx++){
    let g=vec3i(gx,gy,gz);
    let w=tileAt(g);let id=tileId(w)*4u;let emitter=table[id+2u];if(emitter==0u){continue;}
    let s=shapes[emitter-1u];let inv=inverseWord(w);
    let center=cellOrigin(g)+turn(s.c.xyz-vec3f(0,s.h.y,0),inv)-p;let r=length(center);
    if(center.y<=0.||r>=5.){continue;}
    let fade=1.-smoothstep(3.8,5.,r);let seed=f32(ix(vec3u(modulo(g,8)),8u));
    for(var k=0u;k<samples;k++){
      let u=fract(phaseUV+vec2f(seed*.371,seed*.577)+vec2f(f32(k)/f32(samples),f32(k)*.618034))-.5;
      let v=center+spin(vec3f(u.x*s.h.x,0.,u.y*s.h.z)*2.,inv);let d=length(v);let d2=d*d;
      let e=8.8*s.h.x*s.h.z*max(0.,dot(n,v))*v.y*fade/(d2*max(.04,d2));
      if(e>0.){sum+=e*visible(p+n*.006,v/d,max(.001,d-.022));}
    }
  }}}}}}
  return sum/f32(samples);
}
// Sample in camera-local coordinates to retain interpolation precision in remote districts.
fn chebyshev(m:f32,m2:f32,d:f32)->f32{
  let delta=max(0.,d-m-.04);let variance=max(.001,m2-m*m);
  let upper=variance/(variance+delta*delta);
  return smoothstep(.18,1.,upper);
}
fn indirect(p:vec3f,n:vec3f)->f32{
  let biased=p+n*.14;let q=worldToLattice(biased-PROBE_CENTER);let base=vec3i(floor(q));let f=fract(q);
  var sum=0.;var total=0.;
  for(var j=0i;j<8;j++){
    let off=vec3i(j&1,(j>>1)&1,j>>2);let g=base+off;let cc=g>>vec3u(3);
    if(!chunkValid(chunkTex(cc),cc)){continue;}
    let i=gridIndex(g);let packed=recordAt(i);
    if(all(packed==vec3u(0))){continue;}
    let m=recordAt(i+3u);let raw=recordAt(i+6u);
    // Squared distances never use the sign bit. Decode the stored origin
    // before comparing the receiver against the probe's visibility moments.
    let shift=vec3f(f32((raw.x>>15u)&1u)-f32(raw.x>>31u),0.,f32((raw.z>>15u)&1u)-f32(raw.z>>31u));
    let w=select(1.-f,f,off==vec3i(1));let delta=biased-cellOrigin(g)-PROBE_CENTER-shift;
    let dist=length(delta);let dir=delta/max(.0001,dist);
    // The donor direction is not an incident light direction. Sample its normal-facing
    // irradiance even at grazing angles; distance moments still veto occluded donors.
    let wrap=.5-.5*dot(n,dir);let blend=dir*dir;let means=abs(axes(m,dir));let mean=dot(blend,means);
    // Interpolate within-lobe variance. Mixing raw second moments would give
    // an unrelated open axis enough variance to see through a nearby wall.
    let variance=dot(blend,max(vec3f(0.),abs(axes(raw,dir))-means*means));
    let vis=chebyshev(mean,mean*mean+variance,dist);
    let weight=w.x*w.y*w.z*(.20+wrap*wrap)*vis;
    sum+=weight*lobe(packed,n)*vis;total+=weight;
  }
  return sum/max(total,1e-8);
}
fn clearProbe(word:u32,at:vec3f)->bool{
  if(tileId(word)==0u){return true;}let u=turn(at,word);
  let id=tileId(word)*4u;let start=table[id];let end=start+table[id+1u];
  for(var j=start;j<end;j++){
    let s=dressed(shapes[table[j]],word);if(s.c.w!=7.&&density(s,u-s.c.xyz,vec3<bool>(false))<.09){return false;}
  }
  return true;
}
fn probeCell(id:vec3u)->vec3i{return jobs[id.z/8u].xyz*8+vec3i(vec3u(id.xy,id.z&7u));}
fn probeIndex(id:vec3u)->u32{return PROBE_WORDS*(id.x+8u*(id.y+8u*id.z));}
fn storePair(i:u32,a:vec3f,b:vec3f){for(var k=0u;k<3u;k++){probeResult[i+k]=pack2x16float(vec2f(a[k],b[k]));}}
@compute @workgroup_size(4,4,4) fn probe(@builtin(global_invocation_id) id:vec3u){
  let g=probeCell(id);let index=probeIndex(id);
  let word=tileAt(g);var shift=vec3f(0.);
  if(!clearProbe(word,PROBE_CENTER)){
    var found=false;for(var q=0u;q<4u;q++){
      shift=vec3f(f32(2u*(q&1u))-1.,0.,f32(q&2u)-1.);
      if(clearProbe(word,PROBE_CENTER+shift)){found=true;break;}}
    if(!found){for(var k=0u;k<PROBE_WORDS;k++){probeResult[index+k]=0u;}return;}
  }
  let ro=cellOrigin(g)+PROBE_CENTER+shift;
  var pos=vec3f(0.);var neg=vec3f(0.);var wp=vec3f(0.);var wn=vec3f(0.);
  var mp=vec3f(0.);var mn=vec3f(0.);var sp=vec3f(0.);var sn=vec3f(0.);var wp2=vec3f(0.);var wn2=vec3f(0.);
  for(var j=0u;j<16u;j++){
    var rd=vec3f(0.);
    if(j<6u){rd[j/2u]=select(1.,-1.,j%2u==1u);}
    else{let y=1.-2.*((f32(j)-5.5)/10.);let phi=f32(j)*2.399963;let r=sqrt(1.-y*y);rd=vec3f(r*cos(phi),y,r*sin(phi));}
    let h=trace(ro,rd,28.,true);var l=sky(rd);
    if(h.word!=0u){
      let p=ro+rd*h.t;let n=normal(h,rd);
      if(shapes[h.op].c.w==8.){l=2.2;}else{
        // The probe stores diffuse return, not the view-dependent specular highlight.
        let incident=orenNayar(n,SUN,-rd);var beam=0.;
        if(incident>0.){beam=1.85*incident*visible(p+n*.006,SUN,42.);}
        l=max(.035,beam+lamps(p,n,fract(rd.xz*.5+.5),1u)+.68*indirect(p,n));}
    }
    let a=max(rd,vec3f(0.));let b=max(-rd,vec3f(0.));pos+=a*l;neg+=b*l;wp+=a;wn+=b;
    // Narrow visibility lobes; rays longer than the trilinear support cannot occlude a query.
    let ap=pow(a,vec3f(16.));let an=pow(b,vec3f(16.));let d=min(h.t,7.);
    mp+=ap*d;mn+=an*d;sp+=ap*d*d;sn+=an*d*d;wp2+=ap;wn2+=an;
  }
  let a=pos/wp;let b=neg/wn;
  let x=pack2x16float(vec2f(a.x,b.x));let y=pack2x16float(vec2f(a.y,b.y));let z=pack2x16float(vec2f(a.z,b.z));
  // A valid completely dark record uses a half -0 sign bit, not a light floor.
  probeResult[index]=select(x,0x8000u,(x|y|z)==0u);probeResult[index+1u]=y;probeResult[index+2u]=z;
  storePair(index+3u,mp/wp2,mn/wn2);storePair(index+6u,sp/wp2,sn/wn2);
  probeResult[index+6u]|=select(0u,32768u,shift.x>0.)|select(0u,0x80000000u,shift.x<0.);
  probeResult[index+8u]|=select(0u,32768u,shift.z>0.)|select(0u,0x80000000u,shift.z<0.);
}
@compute @workgroup_size(4,4,4) fn publishProbes(@builtin(global_invocation_id) id:vec3u){
  let i=probeIndex(id);let j=gridIndex(probeCell(id));
  for(var k=0u;k<PROBE_WORDS;k++){lightPublish[j+k]=probeResult[i+k];}
}
// Trace both legs of a water reflection. The phase repeats exactly at the
// integer chunk wrap, even when the camera is many kilometres from origin.
fn caustic(p:vec3f,n:vec3f)->vec2f{
  if(n.y>.55){return vec2f(0.);}
  let g=worldToCell(p);var best=0.;var source=vec3f(0.);
  for(var j=0;j<2;j++){
    let gy=g.y-j;let waterY=cellOrigin(vec3i(0,gy,0)).y+WATER_LEVEL;
    let height=p.y-waterY;if(height<=.035||height>6.5){continue;}
    let aim=p.xz+SUN.xz*(height/SUN.y);let candidate=vec3f(aim.x,waterY,aim.y);
    let owner=worldToCell(candidate);let offset=candidate.xz-cellOrigin(owner).xz-2.;
    for(var side=0;side<4;side++){
      let choose=vec2i(side&1,side>>1);
      if(any((choose==vec2i(1))&(abs(offset)<vec2f(.65)))){continue;}
      let step=choose*vec2i(sign(offset));let cell=owner+vec3i(step.x,0,step.y);
      if(!sources(cell>>vec3u(2),17u)){continue;}
      let word=tileAt(cell);if(word<2u){continue;}
      let h=tileId(word)*4u;if(table[h+3u]==0u){continue;}
      let origin=cellOrigin(cell);let u=turn(candidate-origin,word);
      for(var k=table[h];k<table[h]+table[h+1u];k++){
        let s=shapes[table[k]];if(s.c.w!=7.){continue;}
        let wet=s.c.xz+clamp(u.xz-s.c.xz,-s.h.xz+.012,s.h.xz-.012);
        let point=origin+turn(vec3f(wet.x,s.c.y+s.h.y+.012,wet.y),inverseWord(word));
        let delta=point-p;let d=length(delta);let focus=exp(-2.*dot(wet-u.xz,wet-u.xz));
        let strength=focus*max(0.,dot(n,delta/max(.01,d)))*(1.-smoothstep(2.,6.5,d));
        if(strength>best){best=strength;source=point;}
      }
    }
  }
  if(best<.005){return vec2f(0.);}
  let delta=p+n*.008-source;let dist=length(delta);
  if(visible(source,SUN,42.)==0.||visible(source,delta/dist,dist-.018)==0.){return vec2f(0.);}
  let v=(p+32.*vec3f(cam.ring.xyz%4))*.049087385;let t=cam.front.w;
  let a=sin(dot(v,vec3f(43,7,17))+t*.83);let b=sin(dot(v,vec3f(-21,11,53))-t*.61);
  let filament=pow(max(0.,1.-abs(a+b)*.88),5.);
  return best*vec2f(.47*filament,.075*(.22+filament));
}
