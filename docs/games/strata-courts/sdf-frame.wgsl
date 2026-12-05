@group(0) @binding(10) var<storage,read> blue:array<u32>;
@group(0) @binding(12) var sceneOut:texture_storage_2d<rgba16float,write>;
@group(0) @binding(13) var scene:texture_2d<f32>;
@group(0) @binding(14) var lightTermsOut:texture_storage_2d<rgba16float,write>;
@group(0) @binding(15) var lightTerms:texture_2d<f32>;
@group(0) @binding(16) var aoOut:texture_storage_2d<rgba16float,write>;
@group(0) @binding(17) var aoField:texture_2d<f32>;
@group(0) @binding(18) var screen:texture_storage_2d<rgba8unorm,write>;
@group(0) @binding(19) var<storage,read_write> exposure:array<f32>;
@group(0) @binding(21) var previousScene:texture_2d<f32>;
@group(0) @binding(22) var previousField:texture_2d<f32>;
struct HistoryPose{project:mat4x4f,eye:vec4f}
@group(0) @binding(23) var<uniform> prev:HistoryPose;

fn signNotZero(v:vec2f)->vec2f{return select(vec2f(-1.),vec2f(1.),v>=vec2f(0.));}
fn oct(n:vec3f)->vec2f{let p=n.xy/(abs(n.x)+abs(n.y)+abs(n.z));return select((1.-abs(p.yx))*signNotZero(p),p,n.z>=0.);}
fn unOct(p:vec2f)->vec3f{let n=vec3f(p,1.-abs(p.x)-abs(p.y));return normalize(vec3f(n.xy-signNotZero(n.xy)*max(0.,-n.z),n.z));}
fn waterNormal(pos:vec3f)->vec3f{
  let uv=(pos.xz+32.*vec2f(cam.ring.xz%4))*.049087385;let t=cam.front.w;
  var slope=vec2f(.004,.0015)*cos(dot(uv,vec2f(37,13))+t*.45)+vec2f(-.0015,.003)*sin(dot(uv,vec2f(-21,45))-t*.34);
  for(var i=0u;i<4u;i++){let r=cam.ripple[i];let age=t-r.w;if(age<0.||age>=3.5||abs(pos.y-r.y)>.10){continue;}let d=pos.xz-r.xz;let len=length(d);let wave=len-age*1.1;slope+=d/max(.01,len)*(.10*cos(18.*wave)*exp(-9.*wave*wave-1.6*age));}
  return normalize(vec3f(slope.x,1,slope.y));
}
fn waterReflectance(rd:vec3f,n:vec3f)->f32{return .0204+.9796*pow(1.-clamp(dot(-rd,n),0.,1.),5.);}
// Outside the certified sphere, walk chunk tags (not tiles) to the FIRST absent
// page. A distant resident island must never be visible through unknown space.
fn knownRange(ro:vec3f,rd:vec3f,far:f32,certified:f32)->f32{
  if(far<=certified){return far;}
  let q=worldToLattice(ro)/8.;var cell=vec3i(select(floor(q),ceil(q)-1.,rd<vec3f(0.)));
  let step=vec3i(sign(rd));let moving=abs(rd)>vec3f(1e-8);let inv=32./select(vec3f(1.),rd,moving);
  var edges=select(vec3f(INF),(vec3f(cell)+select(vec3f(0.),vec3f(1.),rd>vec3f(0.))-q)*inv,moving);var t=0.;
  for(var i=0u;i<32u;i++){
    if(!chunkValid(chunkTex(cell),cell)){return clamp(t,0.,far);}
    t=min(edges.x,min(edges.y,edges.z));if(t>=far){return far;}
    let crossAxis=edges==vec3f(t);cell+=select(vec3i(0),step,crossAxis);edges+=select(vec3f(0.),abs(inv),crossAxis);
  }return min(t,far);
}
fn airEnergy(p:vec3f)->f32{
  // Fog scatters from the entire sphere; it has no receiving surface normal.
  let q=worldToLattice(p-PROBE_CENTER);let f=fract(q);var sum=0.;var total=0.;
  for(var j=0;j<8;j++){
    let off=vec3i(j&1,(j>>1)&1,j>>2);let g=vec3i(floor(q))+off;let cc=g>>vec3u(3);
    if(!chunkValid(chunkTex(cc),cc)){continue;}let rgb=recordAt(gridIndex(g));if(all(rgb==vec3u(0))){continue;}
    let w=select(1.-f,f,off==vec3i(1));let weight=w.x*w.y*w.z;
    let energy=dot(unpack2x16float(rgb.x)+unpack2x16float(rgb.y)+unpack2x16float(rgb.z),vec2f(1./6.));
    sum+=weight*min(.8,energy);total+=weight;
  }return sum/max(.2,total);
}
fn airLight(ro:vec3f,rd:vec3f,dist:f32)->f32{
  let end=ro+rd*max(0.,dist-.15);
  let air=.036+.15*airEnergy(ro+rd*(dist*.83));
  // An upward ray is evidence for sky only if the endpoint has a clear,
  // resident overhead and the ray continues in known space beyond it.
  let elevated=smoothstep(.04,.55,rd.y);if(elevated==0.){return air;}
  let continuation=knownRange(end,rd,8.,0.);if(continuation<.2){return air;}
  let up=vec3f(0,1,0);let headroom=knownRange(end,up,12.,0.);
  let opening=smoothstep(2.,10.,trace(end,up,headroom,true).t)*smoothstep(.2,6.,continuation);
  return mix(air,sky(rd),elevated*opening);
}
fn aerial(l:f32,ro:vec3f,rd:vec3f,t:f32,far:f32,certified:f32)->f32{
  let d=max(t-12.,0.);let local=mix(.042,l,exp(-.000115*d*d));
  if(t<=.65*min(far,certified)){return local;}
  let limit=knownRange(ro,rd,far,certified);let u=clamp((t/max(limit,.001)-.65)/.35,0.,1.);
  if(u<=0.){return local;}let transmission=exp(-2.*u*u/max(.0001,1.-u));
  return mix(airLight(ro,rd,limit),local,transmission);
}
fn reflected(ro:vec3f,rd:vec3f)->f32{
  let limit=knownRange(ro,rd,min(cam.eye.w,48.),0.);let h=trace(ro,rd,limit,true);if(h.word==0u){return airLight(ro,rd,limit);}if(shapes[h.op].c.w==8.){return aerial(2.2,ro,rd,h.t,limit,limit);}
  let p=ro+rd*h.t;let n=normal(h,rd);var l=.62*indirect(p,n)+lamps(p,n,vec2f(.5),2u);
  if(dot(n,SUN)>0.){l+=1.85*orenNayar(n,SUN,-rd)*visible(p+n*.006,SUN,42.);}return aerial(l,ro,rd,h.t,limit,limit);
}
struct Sample {terms:vec2f,n:vec3f,d:f32,kind:f32,sun:f32}
fn sampleView(uv:vec2f)->Sample{
  let rd=ray(uv);let limit=knownRange(cam.eye.xyz,rd,cam.eye.w,cam.options.z);let h=trace(cam.eye.xyz,rd,limit,false);
  if(h.word==0u){return Sample(vec2f(airLight(cam.eye.xyz,rd,limit),0.),-rd,-max(.001,limit),-1.,0.);}
  let p=cam.eye.xyz+rd*h.t;let n=normal(h,rd);let kind=shapes[h.op].c.w;
  if(kind==8.){return Sample(vec2f(2.2,0.),n,h.t,kind,0.);}
  if(kind==7.){
    let wn=waterNormal(p);let fres=waterReflectance(rd,wn);
    let through=refract(rd,wn,.7502);let origin=p+through*.006;let bed=trace(origin,through,1.2,true);
    var radiance=.014+fres*reflected(p+vec3f(0,.006,0),reflect(rd,wn));
    if(bed.word!=0u){
      let bp=origin+through*bed.t;let bn=normal(bed,through);let depth=max(0.,p.y-bp.y);
      let light=.62*indirect(bp,bn)+lamps(bp,bn,vec2f(.5),1u);
      let diffuse=1.85*orenNayar(bn,SUN,-through);var beam=0.;
      if(diffuse>0.){beam=diffuse*visible(bp+bn*.006,SUN,42.);}
      radiance+=(1.-fres)*exp(-2.8*bed.t)*(light*exp(-3.5*depth)+beam*exp(-2.8*depth/SUN.y));
    }
    return Sample(vec2f(radiance,0.),n,h.t,kind,0.);
  }
  return Sample(caustic(p,n)+vec2f(0.,.62*indirect(p,n)),n,h.t,kind,1.85*(orenNayar(n,SUN,-rd)+ggx(n,SUN,-rd)));
}
fn writeSurface(p:vec2u,s:Sample){
  let depth=unpack2x16float(pack2x16float(vec2f(s.d,0.))).x;
  textureStore(sceneOut,p,vec4f(s.sun,depth,oct(s.n)));
  // The residual keeps the reconstructed world origin outside the hit surface at distance.
  textureStore(lightTermsOut,p,vec4f(s.terms,s.d-depth,s.kind));
}
@compute @workgroup_size(8,8) fn primary(@builtin(global_invocation_id) id:vec3u){
  if(any(id.xy>=cam.size.xy)){return;}
  writeSurface(id.xy,sampleView((vec2f(id.xy)+.5)/vec2f(cam.size.xy)));
}
fn aoStep()->i32{return select(1,2,cam.options.y>0.);}
fn aoPixel(p:vec2i)->vec2i{return min(p*aoStep()+vec2i(aoStep()/2),vec2i(cam.size.xy)-1);}
fn pixel(p:vec2i)->vec4f{return textureLoad(scene,clamp(p,vec2i(0),vec2i(cam.size.xy)-1),0);}
fn accumulate(pos:vec3f,n:vec3f,fresh:vec3f)->vec4f{
  let reset=vec4f(fresh,1.);if(prev.eye.w==0.){return reset;}
  let v=prev.project*vec4f(pos,1.);if(v.z<=0.){return reset;}
  let uv=.5+.5*vec2f(v.x,-v.y)/v.z;
  if(any(uv<vec2f(0.))||any(uv>=vec2f(1.))){return reset;}
  // The half-resolution sample is recorded at aoPixel(), not at the cell corner.
  let q=(uv*vec2f(cam.size.xy)-.5-f32(aoStep()/2))/f32(aoStep());
  let base=vec2i(floor(q));let f=fract(q);let distanceToEye=distance(pos,prev.eye.xyz);
  var hist=vec4f(0.);var sum=0.;
  for(var j=0;j<4;j++){
    let off=vec2i(j&1,j>>1);let id=base+off;
    if(any(id<vec2i(0))||any(id>=vec2i(textureDimensions(previousField)))){continue;}
    let s=textureLoad(previousScene,aoPixel(id),0);
    if(s.y<0.||abs(s.y-distanceToEye)>.045+.002*distanceToEye||dot(n,unOct(s.zw))<.94){continue;}
    let old=textureLoad(previousField,id,0);if(old.w<1.){continue;}
    let w=select(1.-f,f,off==vec2i(1));hist+=w.x*w.y*old;sum+=w.x*w.y;
  }
  if(sum<.1){return reset;}
  hist/=sum;let age=min(8.,hist.w+1.);return vec4f(mix(hist.xyz,fresh,1./age),age);
}
@compute @workgroup_size(8,8) fn occlusion(@builtin(global_invocation_id) id:vec3u){
  if(any(id.xy>=textureDimensions(aoOut))){return;}
  let pixelId=aoPixel(vec2i(id.xy));let s=pixel(pixelId);let terms=textureLoad(lightTerms,pixelId,0);
  var value=vec4f(1.,0.,0.,0.);
  if(s.y>=0.&&terms.w!=8.&&terms.w!=7.){
    let rd=ray((vec2f(pixelId)+.5)/vec2f(cam.size.xy));let p=cam.eye.xyz+rd*(s.y+terms.z);let n=unOct(s.zw);
    let side=normalize(cross(n,select(vec3f(0.,1.,0.),vec3f(1.,0.,0.),abs(n.y)>.9)));let up=cross(n,side);
    let b=(id.x&15u)+16u*(id.y&15u);let rank=(blue[b/4u]>>(8u*(b%4u)))&255u;
    let phase=fract((f32(rank)+.5)/256.+f32(cam.size.z%1024u)*.61803399);
    let angle=phase*6.2831853;let count=select(2u,1u,cam.options.y>0.);var occ=0.;var bounce=0.;
    let radiusJitter=fract((f32(rank^181u)+.5)/256.+f32(cam.size.z%1024u)*.7548777);
    for(var j=0u;j<count;j++){
      let r=sqrt((f32(j)+radiusJitter)/f32(count));let a=angle+f32(j)*2.399963;
      let d=side*(r*cos(a))+up*(r*sin(a))+n*sqrt(1.-r*r);let origin=p+n*.006;
      let h=trace(origin,d,2.8,true);if(h.word==0u||h.t<=.00012){continue;}
      let w=(1.-smoothstep(.07,2.8,h.t))/f32(count);occ+=w;
      let hp=origin+d*h.t;let hn=normal(h,d);let g=worldToCell(hp+hn*.01);
      let l=select(directional(g,hn),2.2,shapes[h.op].c.w==8.);
      bounce+=l*w*max(dot(hn,-d),0.)*.1;
    }
    var direct=0.;if(cam.options.x==0.){
      direct=lamps(p,n,vec2f(phase,radiusJitter),1u);
      if(s.x>0.){let u=normalize(cross(SUN,vec3f(0,1,0)));let v=cross(SUN,u);
        let disk=(u*cos(angle)+v*sin(angle))*(.006*sqrt(fract(phase*7.31+.25)));
        direct+=s.x*visible(p+n*.006,normalize(SUN+disk),42.);}
    }
    value=accumulate(p,n,vec3f(1.-occ,bounce,direct));
  }
  textureStore(aoOut,id.xy,value);
}
fn compose(terms:vec2f,field:vec3f,depth:f32,rd:vec3f)->f32{
  if(depth<0.){return terms.x;}return aerial(terms.x+terms.y*field.x+field.y+field.z,cam.eye.xyz,rd,depth,cam.eye.w,cam.options.z);
}
var<workgroup> logL:array<f32,256>;
@compute @workgroup_size(16,16) fn meter(@builtin(local_invocation_id) id:vec3u,@builtin(local_invocation_index) i:u32){
  let p=vec2i((id.xy*2u+1u)*cam.size.xy/32u);
  let at=clamp(p,vec2i(0),vec2i(cam.size.xy)-1);let s=pixel(at);let terms=textureLoad(lightTerms,at,0);
  var field=vec3f(1.,0.,0.);if(s.y>=0.&&terms.w!=8.){field=textureLoad(aoField,at/aoStep(),0).xyz;}
  logL[i]=log(max(.0001,compose(terms.xy,field,s.y+terms.z,ray((vec2f(at)+.5)/vec2f(cam.size.xy)))));workgroupBarrier();
  for(var stride=128u;stride>0u;stride/=2u){if(i<stride){logL[i]+=logL[i+stride];}workgroupBarrier();}
  if(i==0u){exposure[0]=clamp(.13/exp(logL[0]/256.),.65,1.45);}
}
fn filteredAO(p:vec2i,c:vec4f,n:vec3f)->vec3f{
  if(c.y<0.){return vec3f(1.,0.,0.);}
  let center=p/aoStep();let limit=vec2i(textureDimensions(aoField))-1;
  let kernel=array<f32,5>(1.,4.,6.,4.,1.);
  var sum=vec3f(0.);var weight=0.;
  for(var y=0;y<5;y++){
    for(var x=0;x<5;x++){
      let q=clamp(center+vec2i(x-2,y-2),vec2i(0),limit);let s=pixel(aoPixel(q));
      if(s.y<0.){continue;}
      let align=max(0.,dot(n,unOct(s.zw)));let delta=abs(c.y-s.y)/(.035+.012*c.y);
      let w=kernel[x]*kernel[y]*pow(align,16.)*exp(-delta*delta);
      if(w<.0001){continue;}
      sum+=w*textureLoad(aoField,q,0).xyz;weight+=w;
    }
  }
  if(weight<.0001){return vec3f(1.,0.,0.);}return sum/weight;
}
fn discontinuity(c:vec4f,s:vec4f,n:vec3f)->bool{
  if(c.y<0.&&s.y<0.){return false;}
  return (c.y<0.)!=(s.y<0.)||abs(c.y-s.y)>.035+abs(c.y)*.045||dot(n,unOct(s.zw))<.88;
}
fn extraSamples(p:vec2i,c:vec4f,n:vec3f)->bool{
  return discontinuity(c,pixel(p+vec2i(0,-1)),n)||discontinuity(c,pixel(p+vec2i(0,1)),n)||
         discontinuity(c,pixel(p+vec2i(-1,0)),n)||discontinuity(c,pixel(p+vec2i(1,0)),n);
}
fn tone(l:f32)->f32{
  let x=max(l*exposure[0],0.);let a=clamp(x*(2.51*x+.03)/(x*(2.43*x+.59)+.14),0.,1.);
  return select(1.055*pow(a,1./2.4)-.055,12.92*a,a<=.0031308);
}
@compute @workgroup_size(8,8) fn present(@builtin(global_invocation_id) id:vec3u){
  if(any(id.xy>=cam.size.xy)){return;}
  let p=vec2i(id.xy);let c=pixel(p);let terms=textureLoad(lightTerms,p,0);let n=unOct(c.zw);
  let neutral=vec3f(1.,0.,0.);var ao=neutral;if(terms.w!=8.&&terms.w!=7.){ao=filteredAO(p,c,n);}
  var lum=compose(terms.xy,ao,c.y+terms.z,ray((vec2f(p)+.5)/vec2f(cam.size.xy)));
  if(extraSamples(p,c,n)){
    let center=vec2f(p)+.5;let size=vec2f(cam.size.xy);
    let offset=vec2f(.30,select(-.27,.27,((id.x^id.y)&1u)==0u));
    for(var i=0u;i<2u;i++){
      let uv=(center+select(-offset,offset,i==0u))/size;let s=sampleView(uv);
      let same=s.kind==terms.w&&s.d>=0.&&abs(s.d-c.y)<.035+c.y*.045&&dot(s.n,n)>.88;
       var field=select(neutral,ao,same);if(!same&&s.d>=0.&&s.kind!=8.&&s.kind!=7.){let rd=ray(uv);let point=cam.eye.xyz+rd*s.d;
         field.z=lamps(point,s.n,vec2f(.5),1u);
        if(s.sun>0.){field.z+=s.sun*visible(point+s.n*.006,SUN,42.);}}
      lum+=compose(s.terms,field,s.d,ray(uv));
    }
    lum/=3.;
  }
  textureStore(screen,p,vec4f(vec3f(tone(lum)),1.));
}

fn idColor(id:u32)->vec3f{
  var bits=id*0x9e3779b1u+0x85ebca6bu;bits=(bits^(bits>>16u))*0x7feb352du;bits^=bits>>15u;
  return .23+.71*vec3f(vec3u(bits,bits>>8u,bits>>16u)&vec3u(255u))/255.;
}
fn inspectColor(h:Hit,rd:vec3f)->vec3f{
  if(h.word==0u){return vec3f(.095);}
  let mode=u32(cam.options.x);
  if(mode==5u){
    let g=vec3u(modulo(h.cell+cam.ring.xyz*8,4718592));
    return idColor((g.x*73856093u)^(g.y*19349663u)^(g.z*83492791u)^tileId(h.word));
  }
  if(mode==6u){return idColor(h.op+1u);}
  if(mode==7u){
    let d=clamp(log2(1.+h.t)/7.,0.,1.);
    let near=mix(vec3f(.13,.34,.95),vec3f(.20,.94,.79),min(1.,d*2.));
    return mix(near,vec3f(1.,.30,.10),max(0.,d*2.-1.));
  }
  let n=normal(h,rd);
  if(mode==2u){return .5+.5*n;}
  if(mode==4u){
    let probe=dot(reflect(rd,n),normalize(vec3f(.30,1.,.17)));
    return vec3f(mix(.065,.94,smoothstep(-.23,.23,sin(47.124*probe))));
  }
  let key=normalize(vec3f(.38,.83,-.41));
  var gray=.53+.30*dot(n,key)+.10*max(0.,dot(n,-rd));
  if(mode==3u){
    let p=fma(rd,vec3f(h.t),cam.eye.xyz);
    let gap=4.*abs(worldToLattice(p)-round(worldToLattice(p)));
    let transverse=select(vec3f(INF),gap,abs(n)<vec3f(.98));
    let width=clamp(h.t*cam.up.w/f32(cam.size.y),.005,.07);
    let line=1.-smoothstep(width*.4,width*1.4,min(transverse.x,min(transverse.y,transverse.z)));
    gray*=1.-.62*line;
  }
  return vec3f(gray);
}
@compute @workgroup_size(8,8) fn inspect(@builtin(global_invocation_id) id:vec3u){
  if(any(id.xy>=cam.size.xy)){return;}
  let rd=ray((vec2f(id.xy)+.5)/vec2f(cam.size.xy));
  let h=trace(cam.eye.xyz,rd,cam.eye.w,false);
  textureStore(screen,id.xy,vec4f(inspectColor(h,rd),1.));
}

fn rgb(hex:u32)->vec3f{return vec3f((vec3u(hex)>>vec3u(16u,8u,0u))&vec3u(255u))/255.;}
fn band(t:f32)->vec3f{
  let x=2.*clamp(t,0.,1.);
  return mix(mix(rgb(0x232444u),rgb(0x16c7aeu),min(x,1.)),rgb(0xffd75eu),max(x-1.,0.));
}
const FAMILY=array<u32,20>(0xaab3c2u,0xf6ae4bu,0xf6ae4bu,0x3fcddbu,0xf87399u,
  0x8a90f5u,0x51cea1u,0xaab3c2u,0xaab3c2u,0xaab3c2u,0xf3e06cu,0xc57bedu,
  0x3fcddbu,0x7dbaeau,0xf87399u,0xc9eb82u,0xf07c56u,0xf07c56u,0x78af58u,0xdb91acu);
const TURN_COLORS=array<u32,4>(0xb9c9d9u,0x3fcddbu,0xf6ae4bu,0xc57bedu);
const WELD_COLORS=array<u32,6>(0x30343bu,0x858fa0u,0x658cffu,0x22dfb1u,0xf6ae4bu,0xf05abbu);
fn weldColor(h:Hit,s:Shape)->vec3f{
  let p=h.q+s.c.xyz;let edge=min(p,4.-p)<vec3f(.0008);let clip=clipAxes(s,h.q,edge);
  let reverse=inverseWord(h.word);let u=turn(p,reverse);
  var state=0u;
  for(var i=0u;i<3u;i++){if(clip[i]){state=max(state,clipJoin(h,p,u,reverse,s.c.w==7.,i,edge[i]));}}
  return rgb(WELD_COLORS[state]);
}
fn coverageColor(hit:bool)->vec3f{
  if((traceFlags&1u)!=0u){return rgb(select(0xf05abbu,0xf6ae4bu,hit));}
  if(hit){return rgb(0x16c7aeu);}
  return rgb(select(0x181818u,0x4565bfu,(traceFlags&2u)!=0u));
}
fn residual(h:Hit,s:Shape)->f32{return density(dressed(s,h.word),h.q,vec3<bool>(false));}

fn detailColor(h:Hit,rd:vec3f,mode:u32)->vec3f{
  if(mode==14u){return coverageColor(h.word!=0u);}
  if(mode==20u){let steps=f32(traceSteps);return band(.5*min(steps/16.,1.)+.5*max(steps-16.,0.)/80.);}
  if(h.word==0u){return rgb(0x181818u);}
  let s=shapes[h.op];let k=u32(s.c.w);let p=fma(rd,vec3f(h.t),cam.eye.xyz);
  switch mode {
    case 8u:{return rgb(FAMILY[k]);}
    case 9u:{return rgb(TURN_COLORS[tileTurn(h.word)])*select(1.,.53,tileMirror(h.word));}
    case 10u:{return idColor(tileMicro(h.word));}
    case 11u:{let q=worldToLattice(p)/8.;let gap=32.*abs(q-round(q));return band(1.-.5*min(gap.x,min(gap.y,gap.z)));}
    case 12u:{return weldColor(h,s);}
    case 13u:{
      if(h.t<=.00012){return rgb(0xf05abbu);}
      let d=residual(h,s);
      if(traceEntry<=.00012&&d<-.001){return rgb(0xf6ae4bu);}
      if(d<-.001){return rgb(0xc57bedu);}
      if(d>.001){return rgb(0xf35b54u);}
      return rgb(select(0x30343bu,0x3fcddbu,traceEntry<=.00012));
    }
    case 21u:{if(k!=7u){return rgb(0x30343bu);}return band(waterReflectance(rd,waterNormal(p)));}
    case 22u,23u:{
      if(k!=3u){return rgb(0x30343bu);}
      if(mode==22u){let g=vec3u(modulo(h.cell+8*cam.ring.xyz,4718592));return idColor((g.x*73856093u)^(g.y*19349663u)^(g.z*83492791u));}
      return rgb(select(select(0x22dfb1u,0xffd166u,h.q.y>s.h.y-.32),0x658cffu,h.q.y<.32-s.h.y));
    }
    default:{
      if(k==8u){return band(0.);} // Emission is neither direct nor probe light.
      let n=normal(h,rd);
      var c=vec2f(0.);if(k!=7u){c=caustic(p,n);}
      if(mode==15u){return band((sunRadiance(p,n,-rd)+lamps(p,n,vec2f(.5),16u)+c.x)/1.5);}
      return band((.62*indirect(p,n)+c.y)/.5);
    }
  }
}
@compute @workgroup_size(8,8) fn inspectDetail(@builtin(global_invocation_id) id:vec3u){
  if(any(id.xy>=cam.size.xy)){return;}
  let rd=ray((vec2f(id.xy)+.5)/vec2f(cam.size.xy));
  let h=trace(cam.eye.xyz,rd,cam.eye.w,false);
  textureStore(screen,id.xy,vec4f(detailColor(h,rd,u32(cam.options.x)),1.));
}
// Match the gameplay G-buffer without evaluating light that these views never read.
@compute @workgroup_size(8,8) fn inspectSurface(@builtin(global_invocation_id) id:vec3u){
  if(any(id.xy>=cam.size.xy)){return;}
  let rd=ray((vec2f(id.xy)+.5)/vec2f(cam.size.xy));
  let h=trace(cam.eye.xyz,rd,cam.eye.w,false);
  if(h.word==0u){writeSurface(id.xy,Sample(vec2f(0.),-rd,-h.t,-1.,0.));return;}
  writeSurface(id.xy,Sample(vec2f(0.),normal(h,rd),h.t,shapes[h.op].c.w,0.));
}
@compute @workgroup_size(8,8) fn inspectScreen(@builtin(global_invocation_id) id:vec3u){
  if(any(id.xy>=cam.size.xy)){return;}
  let p=vec2i(id.xy);let c=pixel(p);let n=unOct(c.zw);let mode=u32(cam.options.x);
  var color=rgb(0x181818u);
  if(mode==18u){color=rgb(select(0x30343bu,0xf6ae4bu,extraSamples(p,c,n)));}
  else if(c.y>=0.){
    var ao=vec3f(1.,0.,1.);
    if(textureLoad(lightTerms,p,0).w!=8.){ao=filteredAO(p,c,n);}
    color=band(select(1.-ao.x,ao.y/.08,mode==19u));
  }
  textureStore(screen,p,vec4f(color,1.));
}

// One exact optical-center ray, with camera-local f32 data and integer ownership.
@group(0) @binding(20) var<storage,read_write> center:array<vec4u,5>;
@compute @workgroup_size(1) fn centerProbe(){
  let rd=ray(vec2f(.5));let limit=knownRange(cam.eye.xyz,rd,cam.eye.w,cam.options.z);let h=trace(cam.eye.xyz,rd,limit,false);
  var kind=0u;var n=vec3f(0.);var d=0.;
  if(h.word!=0u){let s=shapes[h.op];kind=u32(s.c.w);n=normal(h,rd);d=residual(h,s);}
  center[0]=vec4u(h.word,h.op,kind,traceFlags|u32(h.word==0u&&limit<cam.eye.w));
  center[1]=vec4u(bitcast<vec3u>(h.cell),traceSteps);
  center[2]=bitcast<vec4u>(vec4f(fma(rd,vec3f(h.t),cam.eye.xyz),h.t));
  center[3]=bitcast<vec4u>(vec4f(n,d));
  center[4]=bitcast<vec4u>(vec4f(traceEntry,cam.eye.w,limit,cam.options.z));
}
